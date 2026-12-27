// The crystals page with a quartz grown to the end, at 390, 820 and 1440 wide, in the light and the dark scheme: the shots for the PR.
//   node tools/wardian/quartz-page.mjs --out dir [--seed 7] [--url http://localhost:4331] [--samples 16]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4331"), out = opt("out", "/tmp/qf/page"), seed = +opt("seed", 7), samples = +opt("samples", 16);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const scheme of (opt("schemes","dark,light")).split(",")) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: scheme }), p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("page error:", e.message));
  await p.goto(`${url}/wardian-case/crystals/?drawer=quartz&wctest&hold`);
  await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 120000 });
  await p.evaluate(([s, n]) => { const w = window.__wc, sp = w.spec; sp.start(s); sp.spin = 0; sp.samples = n; sp.yaw = 0.9; let q = 0; while (q < 1) q = w.run(20); w.run(0); w.run(0); w.run(0); }, [seed, samples]);
  for (const [w, h] of [[1440, 1000], [820, 1100], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => { const wc = window.__wc; for (let i = 0; i < 6; i++) wc.run(0); });
    await p.waitForTimeout(500); await p.screenshot({ path: `${out}/page-${w}-${scheme}.png`, timeout: 240000 });
  }
  await ctx.close();
}
await b.close();
