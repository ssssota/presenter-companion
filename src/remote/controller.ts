import { signal, computed } from "@preact/signals";
import { link } from "../link";
import { secret, type Server } from "../protocol";

type State = Extract<Server, { type: "state" }>;
type Phase = "connecting" | "pending" | "syncing" | "online" | "offline" | "ended";

export function createController() {
  const phase = signal<Phase>("connecting");
  const slide = signal<State>();
  const preview = signal<string>();
  const code = signal("");
  const pending = signal("");
  const enabled = computed(() => phase.value === "online" && !pending.value);
  let room: ReturnType<typeof link> | undefined;
  let timer = 0;

  function pause() {
    phase.value = "offline";
    pending.value = "";
    clearTimeout(timer);
  }
  function sync() {
    room?.send({ type: "sync" });
  }
  function move(delta: 1 | -1) {
    if (!enabled.value || !slide.value) return;
    pending.value = secret();
    room?.send({ type: "move", delta, id: pending.value, revision: slide.value.revision });
    timer = window.setTimeout(() => {
      pause();
      sync();
    }, 5000);
  }
  function update(event: State) {
    const revision = slide.value?.revision ?? -1;
    if (event.revision < revision) return;
    if (event.ack === pending.value) {
      clearTimeout(timer);
      pending.value = "";
    }
    if (event.revision !== revision) preview.value = undefined;
    slide.value = event;
    phase.value = "online";
  }

  function connect(id: string) {
    const invite = location.hash.slice(1);
    history.replaceState(history.state, "", location.pathname);
    const token = invite ? secret() : sessionStorage.getItem(id);
    let approved = !invite;
    function end() {
      clearTimeout(timer);
      sessionStorage.removeItem(id);
      slide.value = preview.value = undefined;
      phase.value = "ended";
    }
    if (!token || ![id, invite || token].every((value) => /^[a-f0-9]{32}$/.test(value)))
      return end();
    room = link(
      id,
      () => (approved ? { type: "resume", token } : { type: "join", token: invite, resume: token }),
      (event) => {
        switch (event.type) {
          case "ended":
            end();
            break;
          case "pending":
            phase.value = "pending";
            code.value = event.code;
            break;
          case "paired":
            approved = true;
            sessionStorage.setItem(id, token);
            phase.value = "syncing";
            break;
          case "left":
            pause();
            break;
          case "state":
            update(event);
            break;
          case "preview":
            if (event.revision === slide.value?.revision) preview.value = event.url;
            break;
        }
      },
      pause,
    );
    return () => {
      clearTimeout(timer);
      room?.stop();
    };
  }
  return { phase, slide, preview, code, enabled, move, sync, connect };
}
