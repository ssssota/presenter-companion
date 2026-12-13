import { signal } from "@preact/signals";
import type { Server } from "../protocol";
import { render, type Slides } from "./pdf";

export type Deck = Slides & { notes: string[]; markdown: boolean };
type Move = Extract<Server, { type: "move" }>;
type State = Extract<Server, { type: "state" }>;

export function createPlayer({ pdf, first, notes, markdown }: Deck) {
  const current = signal({ page: 1, revision: 0, canvas: first });
  const failed = signal(false);
  const total = pdf.numPages;
  let queue = Promise.resolve();
  let next = preload(2);

  function preload(page: number) {
    if (page <= total) return render(pdf, page).catch(() => undefined);
  }
  function snapshot(ack?: string): State {
    const { page, revision } = current.value;
    return {
      type: "state",
      page,
      revision,
      total,
      markdown,
      note: notes[page - 1] ?? "",
      ack,
      failed: failed.value,
    };
  }
  // Serialize keyboard and remote requests, checking revisions at execution time.
  function move(delta: number, request?: Move) {
    queue = queue.then(async () => {
      const { page, revision } = current.value;
      const target = page + delta;
      if (target < 1 || target > total || (request && request.revision !== revision)) return;
      try {
        const cached = delta === 1 ? await next : undefined;
        const canvas = cached ?? (await render(pdf, target));
        current.value = { page: target, revision: delta ? revision + 1 : revision, canvas };
        failed.value = false;
        next = preload(target + 1);
      } catch {
        failed.value = true;
      }
    });
    return queue;
  }
  return { current, failed, total, snapshot, move };
}
export type Player = ReturnType<typeof createPlayer>;
