export function parseNotes(bytes: ArrayBuffer) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
  const pages = [""];
  for (const line of text.split("\n")) {
    if (line === "---") pages.push("");
    else pages[pages.length - 1] += (line === "\\---" ? "---" : line) + "\n";
  }
  return pages.map((raw, i) => {
    const page = raw.slice(0, -1);
    if (new TextEncoder().encode(page).length > 65536) throw new RangeError(String(i + 1));
    return page;
  });
}
