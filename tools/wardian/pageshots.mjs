// The crystals page with the bismuth drawer open and a specimen grown, at several widths, light and dark.
//   node tools/wardian/pageshots.mjs <out dir> [--url http://localhost:4321] [--seed 14]
import { chromium } from "@playwright/test";
const [out, ...rest] = process.argv.slice(2), opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : rest[i + 1]; };
const url = opt("url", "http://localhost:4321"), seed = +opt("seed", 14);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const scheme of ["light", "dark"]) for (const w of [390, 820, 1440]) {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 1000 }, colorScheme: scheme, deviceScaleFactor: 1 }), p = await ctx.newPage();
  await p.goto(`${url}/wardian-case/crystals/?drawer=bismuth&wctest&hold`);
  await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 180000 });
  await p.evaluate((seed) => { const wc = window.__wc, s = wc.spec; s.start(seed); s.spin = 0; while (s.progress() < 1) { s.setLever(s.progress()); s.step(40); } const cv = document.querySelector(".wc-canvas"); wc.run(0); s.draw(cv.width, cv.height, false); }, seed);
  await p.screenshot({ path: `${out}/page-${w}-${scheme}.png`, fullPage: false, timeout: 240000 });
  console.log("shot", w, scheme); await ctx.close();
}
await b.close();
