import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNotes } from "../src/notes.ts";
const parse = (text) => parseNotes(new TextEncoder().encode(text).buffer);
test("BOM, CRLF, blank and escaped separator", () => {
  assert.deepEqual(parse("\ufeff---\r\nA\r\n---\r\n---\r\n\\---\r\n---"), ["", "A", "", "---", ""]);
  assert.deepEqual(parse("a---\n ---\n--- "), ["a---\n ---\n--- "]);
});
test("UTF-8 byte limit per page", () => {
  assert.equal(parse("a".repeat(65536))[0].length, 65536);
  assert.throws(() => parse("a\n---\n" + "あ".repeat(22000)), RangeError);
  assert.throws(() => parseNotes(new Uint8Array([255]).buffer), TypeError);
});
