import * as v from "valibot";
const key = v.pipe(v.string(), v.regex(/^[a-f0-9]{32}$/));
const n = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
const state = v.object({
  type: v.literal("state"),
  revision: n,
  page: n,
  total: n,
  note: v.pipe(v.string(), v.maxLength(65536)),
  markdown: v.boolean(),
  ack: v.optional(key),
  failed: v.optional(v.boolean()),
});
const preview = v.object({
  type: v.literal("preview"),
  revision: n,
  url: v.pipe(
    v.string(),
    v.maxLength(360000),
    v.regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]*$/),
  ),
});
const move = v.object({
  type: v.literal("move"),
  id: key,
  revision: n,
  delta: v.picklist([-1, 1]),
});
const simple = <T extends string>(type: T) => v.object({ type: v.literal(type) });
const sync = simple("sync");
export const client = v.variant("type", [
  v.object({ type: v.literal("host"), token: key }),
  v.object({ type: v.literal("invite"), token: key }),
  v.object({ type: v.literal("join"), token: key, resume: key }),
  v.object({ type: v.literal("resume"), token: key }),
  v.object({ type: v.literal("approve"), ticket: key }),
  simple("end"),
  simple("ping"),
  state,
  preview,
  move,
  sync,
]);
export const server = v.variant("type", [
  simple("ready"),
  simple("invited"),
  simple("paired"),
  simple("left"),
  simple("ended"),
  simple("pong"),
  simple("expired"),
  v.object({ type: v.literal("pending"), ticket: key, code: v.string() }),
  state,
  preview,
  move,
  sync,
]);
export type Client = v.InferOutput<typeof client>;
export type Server = v.InferOutput<typeof server>;
export function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
