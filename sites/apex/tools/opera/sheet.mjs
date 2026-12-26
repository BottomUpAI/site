// Pictures of a play at chosen seconds, for looking: the play's own stage, held, at each window size, one PNG for each second.
//   node tools/opera/sheet.mjs <slug> <outDir> <seconds|a:b:step,...> [widths=390,820,1180,1440] [baseUrl=http://localhost:4321]
// Needs the site served (a built one, or `astro dev`) and Playwright's Chromium. The names are <outDir>/<width>/<seconds*100, 6 digits>.png
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [slug, outDir, spec, widths = "390,820,1180,1440", base = "http://localhost:4321"] = process.argv.slice(2);
if (!slug || !outDir || !spec) throw new Error("usage: sheet.mjs <slug> <outDir> <seconds|a:b:step,...> [widths] [baseUrl]");
const times = spec.split(",").flatMap((s) => { const [a, b, st] = s.split(":").map(Number); if (b === undefined) return [a]; const o = []; for (let t = a; t <= b + 1e-9; t += st) o.push(Math.round(t * 100) / 100); return o; });
const SIZE = { 390: [390, 844, 2], 820: [820, 1180, 1], 1180: [1180, 820, 1], 1440: [1440, 900, 1] };
const browser = await chromium.launch();
for (const w of widths.split(",").map(Number)) {
  const [vw, vh, dpr] = SIZE[w] ?? [w, Math.round(w * 0.6), 1];
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr === 2 ? 1 : dpr });
  const page = await ctx.newPage();
  await page.goto(`${base}/opera/${slug}/`, { waitUntil: "networkidle" });
  await page.click(".op-begin");
  await page.waitForFunction(() => globalThis.__opera);
  await page.evaluate(() => { const { S } = globalThis.__opera; S.held = true; S.playing = false; });
  mkdirSync(`${outDir}/${w}`, { recursive: true });
  for (const t of times) {
    await page.evaluate((s) => globalThis.__opera.go(s), t);
    await page.waitForTimeout(120);
    await page.locator(".op-set").screenshot({ path: `${outDir}/${w}/${String(Math.round(t * 100)).padStart(6, "0")}.png` });
  }
  await ctx.close();
}
await browser.close();
