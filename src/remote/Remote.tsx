import { useEffect, useMemo } from "preact/hooks";
import { useSignal } from "@preact/signals";
import { useRoute } from "preact-iso";
import MarkdownIt from "markdown-it";
import { createController } from "./controller";

const markdown = new MarkdownIt({ html: false, breaks: true }).disable([
  "image",
  "link",
  "autolink",
]);
const labels = {
  connecting: "接続中…",
  pending: "PC で番号を確認して許可してください",
  syncing: "同期中…",
  offline: "切断中 · 再接続しています",
  online: "● 接続中",
};

function Notes({ text, md }: { text: string; md: boolean }) {
  const html = useMemo(() => (md && text.trim() ? markdown.render(text) : ""), [text, md]);
  if (html) return <article id="notes" dangerouslySetInnerHTML={{ __html: html }} />;
  return (
    <article id="notes" class="plain">
      {text.trim() ? text : "ノートなし"}
    </article>
  );
}

function Preview({ url, sync }: { url?: string; sync: () => void }) {
  const retry = useSignal(false);
  useEffect(() => {
    if (url) return;
    const timer = setTimeout(() => (retry.value = true), 2500);
    return () => clearTimeout(timer);
  }, [url]);
  if (url) return <img id="shot" src={url} alt="現在のスライド" />;
  return retry.value ? (
    <button id="retry" onClick={sync}>
      画像を再取得
    </button>
  ) : null;
}

export default function Remote() {
  const {
    params: { id },
  } = useRoute();
  const controller = useMemo(() => createController(), [id]);
  useEffect(() => {
    const disconnect = controller.connect(id);
    // Scanning a replacement QR in the same tab may only change its fragment.
    function rescan() {
      if (location.hash) location.reload();
    }
    window.addEventListener("hashchange", rescan);
    return () => {
      disconnect?.();
      window.removeEventListener("hashchange", rescan);
    };
  }, [controller, id]);
  const phase = controller.phase.value;
  const slide = controller.slide.value;
  const enabled = controller.enabled.value;
  if (phase === "ended")
    return (
      <section class="message">
        接続が終了しました。
        <br />
        PC の QR コードを読み直してください。
      </section>
    );
  return (
    <section id="remote">
      <header>
        <span id="status">
          {phase === "online" && slide?.failed ? "描画できませんでした" : labels[phase]}
        </span>
        <strong id="number">
          {slide && (
            <>
              {slide.page} / {slide.total}
            </>
          )}
        </strong>
      </header>
      <section id="image">
        {slide && (
          <Preview key={slide.revision} url={controller.preview.value} sync={controller.sync} />
        )}
      </section>
      {slide ? (
        <Notes key={slide.revision} text={slide.note} md={slide.markdown} />
      ) : (
        <article id="notes">
          {controller.code.value
            ? "確認番号　" + controller.code.value
            : "PC で接続を許可してください"}
        </article>
      )}
      <footer>
        <button
          id="prev"
          disabled={!enabled || !slide || slide.page <= 1}
          onClick={() => controller.move(-1)}
        >
          ← 前へ
        </button>
        <button
          class="primary"
          id="next"
          disabled={!enabled || !slide || slide.page >= slide.total}
          onClick={() => controller.move(1)}
        >
          次へ →
        </button>
      </footer>
    </section>
  );
}
