import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { parseNotes } from "../notes";
import { openPdf } from "./pdf";
import { Canvas } from "./Canvas";
import { Stage } from "./Stage";
import type { Deck } from "./deck";

function useDeck() {
  const pdf = useSignal<File>();
  const note = useSignal<File>();
  const deck = useSignal<Deck>();
  const warning = useSignal("");
  const loading = useSignal(false);
  const file = pdf.value,
    notesFile = note.value;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      warning.value = "";
      loading.value = !!file;
      let message = "ノートを UTF-8 の .md または .txt で保存してください。";
      try {
        if (notesFile && !/\.(md|txt)$/i.test(notesFile.name)) throw Error();
        const notes = notesFile ? parseNotes(await notesFile.arrayBuffer()) : [];
        if (!file || signal.aborted) return;
        message = "PDF を開けません。暗号化されていない PDF を選び直してください。";
        const slides = await openPdf(file, signal);
        if (signal.aborted) return;
        deck.value = { ...slides, notes, markdown: !!notesFile && /\.md$/i.test(notesFile.name) };
        const diff = notes.length - slides.pdf.numPages;
        if (notesFile && diff)
          warning.value =
            diff > 0
              ? "末尾のノート " + diff + " ページ分は使用しません。"
              : "最後の " + -diff + " ページはノートなしで表示します。";
      } catch (error) {
        if (!signal.aborted)
          warning.value =
            error instanceof RangeError && /^\d+$/.test(error.message)
              ? error.message + " ページ目のノートが 64 KiB を超えています。"
              : message;
      } finally {
        if (!signal.aborted) loading.value = false;
      }
    }
    void load();
    return () => controller.abort();
  }, [file, notesFile]);
  function select(id: "pdf" | "note", file?: File) {
    const target = id === "pdf" ? pdf : note;
    if (target.value === file) return;
    deck.value = undefined;
    target.value = file;
  }
  return {
    file,
    notesFile,
    deck: deck.value,
    loading: loading.value,
    warning: warning.value,
    select,
  };
}

function FileInput({
  id,
  file,
  onSelect,
}: {
  id: "pdf" | "note";
  file?: File;
  onSelect: ReturnType<typeof useDeck>["select"];
}) {
  const required = id === "pdf";
  return (
    <>
      <label for={id}>
        {required ? "スライド" : "スピーカーノート"} <small>{required ? "必須" : "任意"}</small>
      </label>
      <label class="file">
        <input
          type="file"
          id={id}
          accept={required ? ".pdf,application/pdf" : ".md,.txt"}
          onChange={(e) => onSelect(id, e.currentTarget.files?.[0])}
        />
        <span>{file?.name ?? (required ? "PDF を選択" : "Markdown またはテキスト")}</span>
        <b>参照</b>
      </label>
    </>
  );
}

export default function Host() {
  const { file, notesFile, deck, loading, warning, select } = useDeck();
  const mode = useSignal<"solo" | "pair">();
  function start(next: "solo" | "pair") {
    void document.documentElement.requestFullscreen?.().catch(() => {});
    mode.value = next;
  }
  if (deck && mode.value)
    return (
      <Stage
        deck={deck}
        pair={mode.value === "pair"}
        onEnd={() => {
          if (document.fullscreenElement) void document.exitFullscreen();
          mode.value = undefined;
          select("pdf");
          select("note");
        }}
      />
    );
  return (
    <section id="setup">
      <header>
        <b>
          <i /> Presenter Companion
        </b>
        <small>PC / プレゼンター</small>
      </header>
      <div class="intro">
        <h1>発表の準備</h1>
        <p>スライドを PC に映し、手元のスマホでノートを見ながら操作できます。</p>
      </div>
      <div class="grid">
        <div>
          <FileInput id="pdf" file={file} onSelect={select} />
          <FileInput
            key={notesFile ? "selected" : "empty"}
            id="note"
            file={notesFile}
            onSelect={select}
          />
          {notesFile && (
            <button id="remove" onClick={() => select("note")}>
              ノートを外す
            </button>
          )}
          <p>
            UTF-8 の .md / .txt に対応。<code>---</code> だけの行でページを区切ります。
          </p>
        </div>
        <div>
          {deck ? (
            <Canvas id="preview" canvas={deck.first} />
          ) : (
            <div id="preview">
              <div class="placeholder">
                <div class="paper">PDF</div>スライドのプレビュー
              </div>
            </div>
          )}
          <p id="summary">
            {loading
              ? "読み込み中…"
              : deck && (
                  <>
                    全 {deck.pdf.numPages} ページ　/　
                    {notesFile ? "ノート " + deck.notes.length + " ページ" : "ノートなし"}
                  </>
                )}
          </p>
        </div>
      </div>
      <p id="warning" role="alert">
        {warning}
      </p>
      <div class="actions">
        <button class="primary" id="begin" disabled={!deck} onClick={() => start("pair")}>
          全画面で接続を開始　→
        </button>
        <button id="solo" disabled={!deck} onClick={() => start("solo")}>
          PC だけで開始
        </button>
      </div>
      <p class="privacy">
        PDF は PC 内で開きます。スマホ接続時は、表示中の画像とノートだけを Cloudflare
        経由で送信します。
      </p>
    </section>
  );
}
