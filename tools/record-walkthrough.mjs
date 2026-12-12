// Records the walkthrough video: an autopilot walks the live gallery (?record mode) in headless Chrome while the page
// records its own canvas, now-playing card and audio. Needs the local server on :8765 and, in this folder or /tmp:
//   npm i --registry=https://registry.npmjs.org playwright-core ffmpeg-static
// Usage: node tools/record-walkthrough.mjs [hour]   -> /tmp/galleryrec/raw.webm (then encode to MP4 with ffmpeg)
import { chromium } from "playwright-core";
import fs from "node:fs";
const HOUR = process.argv[2] || "15.9";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const out = fs.createWriteStream("/tmp/galleryrec/raw.webm");
await page.exposeFunction("__saveChunk", (b64) => new Promise((r) => out.write(Buffer.from(b64, "base64"), r)));
let done; const finished = new Promise((r) => (done = r));
await page.exposeFunction("__recDone", () => done());
page.on("console", (m) => { if (m.type() === "error" && !/Pointer|WrongDocument|UnknownError/.test(m.text())) console.log("page:", m.text()); });
await page.goto(`http://127.0.0.1:8765/?record&hour=${HOUR}&r=${Math.random()}`);
await page.waitForSelector("#enter:not([disabled])", { timeout: 60000 });
await page.waitForTimeout(2500);   // let the covers finish loading

const bayZ = (i) => -6 - i * 4.8 - 2.4, LX = -4.46, RX = 4.46;
const wait = (ms) => page.waitForTimeout(ms);
const face = (x, y, z, turn = 2) => page.evaluate(([x, y, z, t]) => __walker.face(x, y, z, t), [x, y, z, turn]);
async function go(x, z, speed = 1.5, pass = false) {
  await page.evaluate(([x, z, s, p]) => __walker.go(x, z, s, p), [x, z, speed, pass]);
  while (await page.evaluate(() => __walker.moving())) await wait(60);
}
const log = (s) => console.log(((Date.now() - T0) / 1000).toFixed(1) + "s", s);

// start at the hearth, looking into the fire
await page.evaluate(() => __walker.begin(0.4, -3.4, 0, 1.0, -0.5));
await wait(400);
const T0 = Date.now();
await page.evaluate(() => { __rec.start(); __rec.title("The Listening Gallery", "my top albums of 2026, and a favourite song from each", 4200); });
await wait(1300);
log("turn down the hall");
await face(-1.5, 1.6, -40, 1.5); await wait(700);
await go(-1.3, -8.6, 1.8, true);
log("Rosalía"); await face(LX, 1.5, bayZ(1) - 0.45, 1.8);
await go(-2.1, bayZ(1) - 0.3, 1.3); await wait(6500);
log("Basement Jaxx"); await face(RX, 1.5, bayZ(1) + 0.45, 1.6); await wait(700);
await go(2.1, bayZ(1) + 0.3, 1.2); await wait(6000);
log("Gwen"); await page.evaluate(() => __walker.keep(true)); await face(1.2, 1.6, -40, 1.6);
await go(1.3, -21.5, 1.8, true);
await page.evaluate(() => __walker.keep(false)); await face(RX, 1.5, bayZ(4) + 0.45, 1.8);
await go(2.1, bayZ(4) + 0.3, 1.4); await wait(6000);
log("M.I.A."); await page.evaluate(() => __walker.keep(true)); await face(-1.0, 1.6, -50, 1.6);
await go(1.2, -33.5, 1.8, true);
await go(-1.3, -38.6, 1.8, true);
await page.evaluate(() => __walker.keep(false)); await face(LX, 1.5, bayZ(7) - 0.45, 1.8);
await go(-2.1, bayZ(7) - 0.3, 1.4); await wait(6000);
log("conservatory"); await page.evaluate(() => __walker.keep(true));
await face(0, 2.0, -67.1, 1.3);
await go(-1.3, -52, 2.1, true);
await go(-1.5, -60.5, 2.0, true);
await go(-1.6, -63.4, 1.2);
await face(0.3, 3.0, -67.1, 0.9); await wait(2600);
log("end card");
await page.evaluate(() => __rec.title("The Listening Gallery", "bendgeist.github.io/listening-gallery", 4200));
await wait(3000);
await page.evaluate(() => __rec.fadeOut(1200)); await wait(1500);
await page.evaluate(() => __rec.stop());
await finished; out.end();
log("done");
await browser.close();
