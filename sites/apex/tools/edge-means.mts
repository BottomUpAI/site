// usage: node tools/edge-means.mts <baseURL> > means.json : the raw mean colour (sRGB 0-255) just above and just below each crest of the sea, light taken off, at 390 and 1440
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { EDGES, openAt } from "../tests/e2e/stage-light-lib.ts";
const [base] = process.argv.slice(2);
const b = await chromium.launch();
const out: Record<string, { up: number[]; dn: number[] }[]> = {};
for (const w of [390, 1440]) {
  const page = await (await b.newContext()).newPage();
  await openAt(page, base, w, "12:00");
  await page.addStyleTag({ content: "#stage *,#stage{filter:none!important}" });
  await page.waitForTimeout(200);
  const png = await page.locator("#stage").screenshot({ animations: "disabled" });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const g = await page.evaluate(() => { const st = document.getElementById("stage")!; const set = st.querySelector(".set")!.getBoundingClientRect(); const s = st.getBoundingClientRect(); return { x0: Math.round(set.left - s.left), x1: Math.round(set.right - s.left), su: s.height / 112 }; });
  const mean = (y0: number, y1: number) => { const m = [0, 0, 0]; let n = 0; for (let y = Math.round(y0); y < Math.round(y1); y++) for (let x = g.x0; x < g.x1; x++) { const o = (y * info.width + x) * 3; for (let c = 0; c < 3; c++) m[c]! += data[o + c]!; n++; } return m.map((v) => +(v / n).toFixed(2)); };
  for (const [name, , top] of EDGES) { const px = (112 - top) * g.su; (out[name] ??= []).push({ up: mean(px - 3.5 * g.su, px - 1.2 * g.su), dn: mean(px + 2.5 * g.su, px + 5 * g.su) }); }
}
console.log(JSON.stringify(out));
await b.close();
