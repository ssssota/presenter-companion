import { useSignal } from "@preact/signals";
import { useEffect, useLayoutEffect, useMemo, useRef } from "preact/hooks";
import QR from "qrcode";
import { Canvas } from "./Canvas";
import { createPlayer, type Deck } from "./deck";
import { createSession, type Session } from "./session";

const guide = {
  loading: "接続を準備しています…",
  offline: "切断中 · 再接続しています",
  expired: "有効期限が切れました。QR を更新してください。",
  pending: "スマホと同じ番号ですか？",
  qr: ["localhost", "127.0.0.1"].includes(location.hostname)
    ? "ローカル環境です。実機では公開 HTTPS URL をご利用ください。"
    : "スマホのカメラで読み取ってください（5 分間有効）",
};
function Pairing({ session }: { session: Session }) {
  const qr = useRef<HTMLCanvasElement>(null);
  const state = session.pairing.value;
  useLayoutEffect(() => {
    if (state?.type === "qr") void QR.toCanvas(qr.current!, state.url, { width: 260, margin: 4 });
  }, [state]);
  if (!state) return null;
  return (
    <div id="pair">
      <div class="card">
        <h2>スマホを接続</h2>
        {state.type === "qr" && <canvas id="qr" ref={qr} />}
        <p id="guide">{guide[state.type]}</p>
        {state.type === "pending" && <strong id="code">{state.code}</strong>}
        <div>
          {state.type === "pending" && (
            <button class="primary" id="approve" onClick={session.approve}>
              接続を許可
            </button>
          )}
          <button id="renew" onClick={session.connect}>
            {state.type === "pending" ? "拒否して更新" : "QR を更新"}
          </button>
        </div>
        <button id="skip" onClick={session.close}>
          投影に戻る
        </button>
      </div>
    </div>
  );
}

function useControls(session: Session) {
  const visible = useSignal(true);
  const fullscreen = useSignal(!!document.fullscreenElement);
  const timer = useRef(0);
  function show() {
    visible.value = true;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (visible.value = false), 3000);
  }
  useLayoutEffect(() => {
    let resizeTimer = 0;
    function resize() {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => void session.move(0), 200);
    }
    function change() {
      fullscreen.value = !!document.fullscreenElement;
      show();
    }
    function keydown(e: KeyboardEvent) {
      if (session.pairing.value || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const forward = ["ArrowRight", "ArrowDown", " ", "PageDown"].includes(e.key);
      if (!forward && !["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) return;
      e.preventDefault();
      void session.move(forward ? 1 : -1);
    }
    window.addEventListener("resize", resize);
    document.addEventListener("keydown", keydown);
    document.addEventListener("fullscreenchange", change);
    return () => {
      clearTimeout(resizeTimer);
      clearTimeout(timer.current);
      window.removeEventListener("resize", resize);
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("fullscreenchange", change);
    };
  }, [session]);
  const pairing = session.pairing.value;
  useEffect(show, [pairing]);
  function toggle() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(show);
  }
  return { show, toggle, fullscreen: fullscreen.value, hidden: !pairing && !visible.value };
}

const labels = { idle: "スマホを接続", paired: "再ペアリング", offline: "切断中 · 再接続" };
export function Stage({ deck, pair, onEnd }: { deck: Deck; pair: boolean; onEnd: () => void }) {
  const player = useMemo(() => createPlayer(deck), [deck]);
  const session = useMemo(() => createSession(player), [player]);
  useLayoutEffect(() => {
    if (pair) session.connect();
    return session.close;
  }, [session, pair]);
  const controls = useControls(session);
  const { page, canvas } = player.current.value;
  return (
    <section id="stage" onPointerMove={controls.show}>
      <Canvas id="screen" canvas={canvas} />
      <Pairing session={session} />
      <nav id="bar" hidden={controls.hidden}>
        <button id="back" disabled={page === 1} onClick={() => session.move(-1)}>
          ←
        </button>
        <span id="count">
          {page} / {player.total}
        </span>
        <button id="forward" disabled={page === player.total} onClick={() => session.move(1)}>
          →
        </button>
        <button id="connect" onClick={session.connect}>
          {labels[session.status.value]}
        </button>
        <button id="full" onClick={controls.toggle}>
          {controls.fullscreen ? "全画面解除" : "全画面"}
        </button>
        <button id="end" onClick={onEnd}>
          発表を終了
        </button>
      </nav>
      {player.failed.value && <div id="error">描画できません。もう一度操作してください。</div>}
    </section>
  );
}
