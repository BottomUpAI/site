// Makes the stills a play page shows before Begin (poster-narrow|mid|wide.webp in the piece's folder): the play's own stage, drawn by the player at second T, held, once for each cut.
// Needs a built site served (`PORT=4321 node ../../packages/site-tools/serve.mjs` from sites/apex) and Playwright's Chromium.
//   node tools/opera/poster.mjs <slug> [seconds=0.5] [baseUrl=http://localhost:4321]
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const [slug, t = "0.5", base = "http://localhost:4321"] = process.argv.slice(2);
if (!slug) throw new Error("usage: poster.mjs <slug> [seconds] [baseUrl]");
const dir = new URL(`../../src/opera/pieces/${slug}/`, import.meta.url).pathname;
// a window for each cut (the page is cut for the stage's shape; see the piece's scene.js) and how dense a picture it keeps
const SHOTS = { narrow: { w: 390, h: 844, dpr: 1.5, }, mid: { w: 820, h: 1180, dpr: 1, }, wide: { w: 1440, h: 900, dpr: 1, } };
const browser = await chromium.launch();
for (const [cut, o] of Object.entries(SHOTS)) {
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.dpr, storageState: undefined });
  const page = await ctx.newPage();
  await page.goto(`${base}/opera/${slug}/`, { waitUntil: "networkidle" });
  await page.click(".op-begin");
  await page.waitForFunction(() => globalThis.__opera);
  await page.evaluate((s) => { const { S, go } = globalThis.__opera; S.held = true; S.playing = false; go(s); }, Number(t));
  await page.waitForTimeout(900);
  const png = await page.locator(".op-set").screenshot();
  const out = await ctx.newPage();
  const b64 = await out.evaluate(async (data) => {
    const img = new Image(); img.src = "data:image/png;base64," + data; await img.decode();
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/webp", 0.6));
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  }, png.toString("base64"));
  const file = join(dir, `poster-${cut}.webp`);
  writeFileSync(file, Buffer.from(b64, "base64"));
  console.log(cut, `${o.w}x${o.h}@${o.dpr}`, Buffer.from(b64, "base64").length, "bytes");
  await ctx.close();
}
await browser.close();
