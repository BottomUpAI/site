// usage: node tools/depth-light.mts <out.md> <widths,csv> [baseURL=http://localhost:4321] [hours,csv] [incident]
// Prints (and saves as markdown) the light-by-depth table: for each pair of neighbouring depths along the nearer row's crest, the difference
// in OKLab between the colour just above and just below (dL lightness, dE total), and for the town, the ship (and the beast with `incident`)
// against what stands behind them, at each hour (New York, Dec 25 2026).
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { EDGES, HOURS, OBJECTS, measureEdges, measureObject, openAt, type Diff } from "../tests/e2e/depth-light-lib.ts";
const [out, widths, base = "http://localhost:4321", hours, inc] = process.argv.slice(2);
const hs = hours ? hours.split(",") : HOURS;
const b = await chromium.launch();
let md = "";
const objs = inc ? [...OBJECTS, ["beast", "#b-head,#b-grip-front,#b-grip-back,#b-curl-r,#b-coil-front,#b-coil-back,#b-sailor"] as [string, string]] : OBJECTS;
for (const w of widths.split(",").map(Number)) {
  const rows: Record<string, Diff[]> = {};
  for (const h of hs) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    await openAt(page, base, w, h, !!inc);
    const e = await measureEdges(page);
    for (const [n] of EDGES) (rows[n] ??= []).push(e[n]!);
    for (const [n, sel] of objs) (rows[`${n} vs behind`] ??= []).push(await measureObject(page, sel));
    await ctx.close();
  }
  md += `\n### ${w} px wide${inc ? ", incident open" : ""}: dE_ok (dL) at ${hs.join(" | ")}\n\n| pair | ${hs.join(" | ")} |\n|---|${hs.map(() => "---").join("|")}|\n`;
  for (const [n, ds] of Object.entries(rows)) md += `| ${n} | ${ds.map((d) => `${(d.dE * 100).toFixed(1)} (${(d.dL * 100).toFixed(1)})`).join(" | ")} |\n`;
}
console.log(md);
writeFileSync(out, md);
await b.close();
