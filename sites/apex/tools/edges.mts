// usage: node tools/edges.mts <baseURL> [widths=390,1440] : the colour step (OKLab dE x100) across each shared edge of the sea, at the seven hours; prints the table and the weakest pair
import { chromium } from "@playwright/test";
import { EDGES, HOURS, measureEdges, openAt } from "../tests/e2e/stage-light-lib.ts";
const base = process.argv[2] ?? "";
const ws = process.argv[3] ?? "390,1440";
const b = await chromium.launch();
for (const w of ws.split(",").map(Number)) {
  console.log(`\n${w} px   ` + HOURS.join("  "));
  const worst: Record<string, number> = {};
  const rows: Record<string, string[]> = Object.fromEntries(EDGES.map(([n]) => [n, []]));
  for (const h of HOURS) {
    const page = await (await b.newContext()).newPage();
    await openAt(page, base, w, h);
    const e = await measureEdges(page);
    for (const [n] of EDGES) { const v = e[n]!.dE * 100; rows[n]!.push(v.toFixed(1).padStart(5)); worst[n] = Math.min(worst[n] ?? 99, v); }
    await page.context().close();
  }
  for (const [n] of EDGES) console.log(n.padEnd(24) + rows[n]!.join(" ") + `   min ${worst[n]!.toFixed(1)}`);
}
await b.close();
