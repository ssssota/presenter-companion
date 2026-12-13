import { signal } from "@preact/signals";
import { link } from "../link";
import { secret, type Server } from "../protocol";
import { thumbnail } from "./pdf";
import type { Player } from "./deck";

type Pairing =
  | { type: "loading" | "expired" | "offline" }
  | { type: "qr"; url: string }
  | Extract<Server, { type: "pending" }>;
export function createSession(player: Player) {
  const pairing = signal<Pairing>();
  const status = signal<"idle" | "paired" | "offline">("idle");
  let room: ReturnType<typeof link> | undefined;
  let id = "",
    invite = "",
    ready = false,
    previewTimer = 0;

  function publish(ack?: string) {
    if (status.value !== "paired") return;
    const state = player.snapshot(ack);
    room?.send(state);
    clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => {
      const { revision, canvas } = player.current.value;
      if (status.value !== "paired" || revision !== state.revision) return;
      const url = thumbnail(canvas);
      if (url) room?.send({ type: "preview", revision, url });
    }, 0);
  }

  async function move(delta: number, request?: Extract<Server, { type: "move" }>) {
    await player.move(delta, request);
    publish(request?.id);
  }

  function connect() {
    if (!room) {
      id = secret();
      const token = secret();
      room = link(
        id,
        () => ({ type: "host", token }),
        receive,
        () => {
          ready = false;
          status.value = "offline";
          if (pairing.value) pairing.value = { type: "offline" };
        },
      );
    }
    status.value = "idle";
    pairing.value = { type: "loading" };
    if (ready) {
      invite = secret();
      room.send({ type: "invite", token: invite });
    }
  }

  function receive(event: Server) {
    switch (event.type) {
      case "ready":
        ready = true;
        if (pairing.value) connect();
        break;
      case "invited":
        pairing.value = { type: "qr", url: location.origin + "/remote/" + id + "#" + invite };
        break;
      case "pending":
        pairing.value = event;
        break;
      case "expired":
        pairing.value = { type: "expired" };
        break;
      case "paired":
        pairing.value = undefined;
        status.value = "paired";
        publish();
        break;
      case "left":
        status.value = "offline";
        if (pairing.value?.type === "pending") connect();
        break;
      case "ended":
        close();
        break;
      case "sync":
        publish();
        break;
      case "move":
        if (status.value === "paired") void move(event.delta, event);
        break;
    }
  }
  function approve() {
    const pending = pairing.value;
    if (pending?.type === "pending") room?.send({ type: "approve", ticket: pending.ticket });
  }
  function close() {
    clearTimeout(previewTimer);
    room?.send({ type: "end" });
    room?.stop();
    room = undefined;
    ready = false;
    pairing.value = undefined;
    status.value = "idle";
  }
  return { pairing, status, connect, approve, close, move };
}
export type Session = ReturnType<typeof createSession>;
