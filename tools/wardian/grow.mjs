// Grows a drawer's crystal and takes pictures of it, for the stills, the PR's shots and the film. A browser with no graphics chip draws on its
// software renderer, slowly, so snow and bismuth are grown here on the processor by the same rules the shaders use (src/wardian/snow-ref.ts,
// solid-ref.ts; tests/e2e/wardian-physics.spec.ts checks the shaders against them) and handed to the page to draw; copper, which has no
// processor version, is grown by the page's own shader, tick by tick (the page's ?wctest&hold mode).
//   node tools/wardian/grow.mjs <drawer> [--url http://localhost:4321] [--seed 7] [--stills] [--shots dir] [--frames dir --every 60] [--chunk 100]
// --stills  src/wardian/art/still-<drawer>.webp: the finished crystal, which scripts-off and reduced-motion visitors see
// --shots   early, middle and late pictures of the whole page at 1180, 820 and 390 wide (dark), and one late picture in the light scheme
// --frames  a numbered picture of the tray every `every` ticks, for the film
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SnowRef } from "../../sites/apex/src/wardian/snow-ref.ts";
import { snowParams } from "../../sites/apex/src/wardian/snow.ts";
import { SolidRef } from "../../sites/apex/src/wardian/solid-ref.ts";
import { BISMUTH } from "../../sites/apex/src/wardian/solid.ts";

const args = process.argv.slice(2), drawer = args[0];
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4321"), seed = +opt("seed", 7), chunk = +opt("chunk", 100), every = +opt("every", 60), shots = opt("shots", ""), frames = opt("frames", ""), stills = args.includes("--stills");
const art = fileURLToPath(new URL("../../sites/apex/src/wardian/art/", import.meta.url));
for (const d of [shots, frames]) if (d) mkdirSync(d, { recursive: true });

// ---- the processor versions, with what the page does between ticks: the lever follows the crystal's progress
const SNOW_L = 576, k = BISMUTH;
const model = {
  snow: () => {
    const f = new SnowRef(SNOW_L, snowParams(seed, 0)), tgt = f.R * 0.55;
    const sv = opt("save", "");   // --save file: keep the field at each mark, and pick up from it if the run is stopped (a crash on a loaded machine costs half an hour)
    if (sv && existsSync(sv)) { const d = new Float32Array(readFileSync(sv).buffer.slice(0)); for (let i = 0; i < SNOW_L * SNOW_L; i++) { f.a[i] = d[i * 4]; f.b[i] = d[i * 4 + 1]; f.c[i] = d[i * 4 + 2]; f.d[i] = d[i * 4 + 3]; } f.ticks = +readFileSync(sv + ".t", "utf8"); console.log("resumed at", f.ticks); }
    return { ticks: () => f.ticks, progress: () => Math.min(1, f.reach() / tgt), lever: (p) => { f.p = snowParams(seed, Math.sqrt(p)); }, step: (n) => f.step(n),
      pack: () => { const d = new Float32Array(SNOW_L * SNOW_L * 4); for (let i = 0; i < SNOW_L * SNOW_L; i++) { d[i * 4] = f.a[i]; d[i * 4 + 1] = f.b[i]; d[i * 4 + 2] = f.c[i]; d[i * 4 + 3] = f.d[i]; } return d; } };
  },
  bismuth: () => {
    const f = new SolidRef(k, 0.7, 0.5, seed), n = k.n, m = n >> 1, w = k.tx * n, h = Math.ceil(n / k.tx) * n;
    const reach = () => { let r = 0; for (let z = 0; z < n; z++) if (f.f[m + n * (m + n * z)] >= 1) r = Math.max(r, Math.abs(z - m)); for (let x = 0; x < n; x++) if (f.f[x + n * (m + n * m)] >= 1) r = Math.max(r, Math.abs(x - m)); return r; };
    return { ticks: () => f.ticks, progress: () => Math.min(1, reach() / k.reach), lever: (p) => { f.sigma = k.sigma[0] + (k.sigma[1] - k.sigma[0]) * p; f.gain = 0.5 + 1.5 * p; }, step: (c) => f.step(c),
      pack: () => { const d = new Float32Array(w * h * 2); for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = ((y + Math.floor(z / k.tx) * n) * w + x + (z % k.tx) * n) * 2, j = x + n * (y + n * z); d[i] = f.c[j]; d[i + 1] = f.f[j]; } return d; } };
  },
}[drawer]?.();

const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 1180, height: 900 }, colorScheme: "dark" });
const p = await ctx.newPage();
p.on("crash", () => console.log("PAGE CRASHED")); p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
p.on("pageerror", (e) => console.log("page error:", e.message));
await p.goto(`${url}/wardian-case/crystals/?drawer=${drawer}&wctest&hold`);
await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 120000 });

const show = async (st) => {   // put the processor's state on the chip and draw it
  if (!model) return p.evaluate(() => window.__wc.run(0));
  const d = model.pack(), b64 = Buffer.from(d.buffer).toString("base64");
  await p.evaluate(([s, t, pr]) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); window.__wc.load(new Float32Array(u.buffer), t, pr); }, [b64, model.ticks(), st]);
};
const sizes = [[1180, 900], [820, 1000], [390, 760]];
const take = async (tag, pr) => {
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => window.__wc.run(0)); if (model) await show(pr);
    await p.screenshot({ path: `${shots}/${drawer}-${w}-dark-${tag}.png` });
  }
  await p.setViewportSize({ width: 1180, height: 900 }); if (model) await show(pr);
};
const marks = [[0.12, "1-early"], [0.5, "2-middle"], [1, "3-late"]];
let pr = 0, t = 0, nextFrame = 0, f = 0;
while (pr < 1 && t < 60000) {
  if (model) { model.lever(pr); model.step(chunk); pr = model.progress(); t = model.ticks(); }
  else { pr = await p.evaluate((c) => window.__wc.run(c), chunk); t += chunk; }
  if (frames && t >= nextFrame) { nextFrame += every; if (model) await show(pr); await p.locator(".wc-canvas").screenshot({ path: `${frames}/${drawer}-${String(f++).padStart(4, "0")}.png` }); }
  while (shots && marks.length && pr >= marks[0][0]) { if (model) { if (opt("save", "") && drawer === "snow") { writeFileSync(opt("save", ""), Buffer.from(model.pack().buffer)); writeFileSync(opt("save", "") + ".t", String(t)); } await show(pr); } await take(marks.shift()[1], pr); }
  if (t % (chunk * 20) === 0) console.log(drawer, "ticks", t, "progress", pr.toFixed(2));
}
if (model) await show(pr);
if (shots) { await p.emulateMedia({ colorScheme: "light" }); await p.screenshot({ path: `${shots}/${drawer}-1180-light-3-late.png` }); }
if (stills) { const png = await p.locator(".wc-canvas").screenshot(); await sharp(png).resize(900).webp({ quality: 84 }).toFile(`${art}still-${drawer}.webp`); }
console.log(drawer, "done at", t, "ticks", JSON.stringify(await p.evaluate(() => { const s = window.__wc.spec; return { reached: s.reached, view: s.view, L: s.L }; })));
await b.close();
