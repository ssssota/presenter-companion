import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc = worker;

export async function openPdf(file: File, abort: AbortSignal) {
  const data = await file.arrayBuffer();
  abort.throwIfAborted();
  const task = getDocument({ data, useWasm: false });
  abort.addEventListener("abort", () => void task.destroy(), { once: true });
  const pdf = await task.promise;
  const first = await render(pdf, 1);
  return { pdf, first };
}
export type Slides = Awaited<ReturnType<typeof openPdf>>;
export async function render(doc: PDFDocumentProxy, num: number) {
  const p = await doc.getPage(num),
    base = p.getViewport({ scale: 1 });
  const scale = Math.min(
    (innerWidth / base.width) * devicePixelRatio,
    (innerHeight / base.height) * devicePixelRatio,
    4096 / Math.max(base.width, base.height),
  );
  const viewport = p.getViewport({ scale }),
    canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await p.render({ canvas, viewport }).promise;
  return canvas;
}

export function thumbnail(slide: HTMLCanvasElement) {
  const thumb = document.createElement("canvas");
  const scale = Math.min(1, 1024 / Math.max(slide.width, slide.height));
  thumb.width = Math.max(1, slide.width * scale);
  thumb.height = Math.max(1, slide.height * scale);
  thumb.getContext("2d")!.drawImage(slide, 0, 0, thumb.width, thumb.height);
  for (const quality of [0.84, 0.64, 0.4, 0.2]) {
    const url = thumb.toDataURL("image/jpeg", quality);
    if (url.length < 349500) {
      return url;
    }
  }
}
