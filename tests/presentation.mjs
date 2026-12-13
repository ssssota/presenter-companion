import { chromium } from "playwright-core";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
const pdf = await PDFDocument.create();
for (const label of ["First", "Second", "Third"])
  pdf.addPage([800, 450]).drawText(label, { x: 80, y: 180, size: 60 });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const pc = await browser.newPage(),
    phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const tab of [pc, phone]) {
    tab.setDefaultTimeout(8000);
    tab.on("pageerror", (e) => console.error(e.message));
    tab.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text().slice(0, 160));
    });
  }
  await pc.goto(process.env.BASE_URL || "http://127.0.0.1:5173");
  const setupDocument = await pc.evaluateHandle(() => document);
  await pc.setInputFiles("#note", {
    name: "demo.md",
    mimeType: "text/plain",
    buffer: Buffer.from("**Hello**\r\n---\r\n---\r\nBye"),
  });
  await pc.setInputFiles("#pdf", {
    name: "demo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await pc.click("#begin");
  await pc.waitForSelector("#qr");
  await pc.addScriptTag({ path: "node_modules/jsqr/dist/jsQR.js" });
  const readQR = () =>
    pc
      .locator("#qr")
      .evaluate(
        (canvas) =>
          window.jsQR(
            canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          ).data,
      );
  const rejected = await readQR();
  await phone.goto(rejected);
  await pc.waitForSelector("#approve");
  await pc.click("#renew");
  await phone.waitForSelector(".message");
  await pc.waitForSelector("#qr");
  const url = await readQR();
  assert.notEqual(url, rejected);
  await phone.goto(url);
  await phone.waitForSelector("#remote");
  await pc.waitForSelector("#approve");
  const code = await pc.textContent("#code");
  assert.match(code, /^\d{6}$/);
  await phone.getByText(code, { exact: false }).waitFor();
  assert.equal(await phone.locator("#shot").isVisible(), false);
  await pc.click("#approve");
  await pc.waitForSelector("#screen canvas");
  await phone.waitForSelector("#notes strong");
  await phone.waitForSelector("#shot");
  assert.equal(await phone.isDisabled("#prev"), true);
  await phone.click("#next");
  await pc.getByText("2 / 3", { exact: true }).waitFor({ state: "attached" });
  await phone.getByText("ノートなし").waitFor();
  await pc.keyboard.press("ArrowRight");
  await phone.getByText("Bye").waitFor();
  assert.equal(await phone.isDisabled("#next"), true);
  await phone.reload();
  await phone.getByText("Bye").waitFor();
  await phone.context().setOffline(true);
  await pc.keyboard.press("ArrowLeft");
  await pc.keyboard.press("ArrowLeft");
  await pc.getByText("1 / 3", { exact: true }).waitFor({ state: "attached" });
  await phone.context().setOffline(false);
  await phone.reload();
  await phone.getByText("Hello").waitFor();
  const stranger = await browser.newPage();
  await stranger.goto(url);
  await stranger.waitForSelector(".message", { timeout: 5000 });
  await pc.mouse.move(100, 100);
  await pc.click("#end");
  await phone.waitForSelector(".message");
  await pc.waitForSelector("#pdf");
  assert.equal(await setupDocument.evaluate((original) => original === document), true);
  assert.equal(await pc.locator("#pdf").inputValue(), "");
  assert.equal(await pc.locator("#note").inputValue(), "");
  assert.equal(await pc.isDisabled("#begin"), true);
  await pc.setInputFiles("#pdf", {
    name: "solo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await pc.click("#solo");
  await pc.keyboard.press("PageDown");
  await pc.getByText("2 / 3", { exact: true }).waitFor({ state: "attached" });
  await pc.waitForSelector("#screen canvas");
  console.log("Presentation flow passed");
} finally {
  await browser.close();
}
