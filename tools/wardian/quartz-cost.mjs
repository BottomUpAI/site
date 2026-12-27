// What a live frame costs, as time on the browser's software renderer (a stand-in: it ranks changes, it does not predict a phone). Grows each seed to the end, then draws `frames`
// frames at `size` pixels with 5 samples a stretch (the page's live setting) and reports milliseconds a frame (median), with a read-back after each so the work is really done.
//   node tools/wardian/quartz-cost.mjs --url http://localhost:4342 --seeds 201,202 [--size 400] [--frames 6] [--samples 5]
import { chromium } from "@playwright/test";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4331"), size = +opt("size", 400), frames = +opt("frames", 6), samples = +opt("samples", 5), seeds = opt("seeds", "201").split(",").map(Number);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: size, height: size + 200 } })).newPage();
await p.goto(`${url}/wardian-case/crystals/?drawer=quartz&wctest&hold`);
await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 120000 });
const rows = [];
for (const seed of seeds) {
  const r = await p.evaluate(([s, S, n, sm]) => {
    const sp = window.__wc.spec; sp.start(s); sp.spin = 0; sp.yaw = 0.7; sp.elev = 0.17; sp.roll = 0; let g = 0; while (sp.progress() < 1 && g++ < 400) { sp.step(20); }
    const c = document.querySelector(".wc-canvas"); c.width = S; c.height = S; sp.samples = sm; const gl = c.getContext("webgl2"), px = new Uint8Array(4), t = [];
    for (let i = 0; i < n + 1; i++) { const a = performance.now(); sp.draw(S, S, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); }
    t.shift(); t.sort((x, y) => x - y);
    sp.mask = 1; sp.draw(S, S, false); const k = document.createElement("canvas"); k.width = S; k.height = S; const x2 = k.getContext("2d"); x2.drawImage(c, 0, 0); const m = x2.getImageData(0, 0, S, S).data; let nc = 0; for (let i = 0; i < S * S; i++) if (m[i * 4] > 128) nc++; sp.mask = 0;
    const ms = t[t.length >> 1]; return { ms: Math.round(ms), group: sp.grp ? sp.grp.length : 1, crystalShare: +(nc / (S * S)).toFixed(3), usPerCrystalPx: +((1000 * ms) / Math.max(1, nc)).toFixed(2) };
  }, [seed, size, frames, samples]);
  rows.push({ seed, ...r }); console.log(seed, JSON.stringify(r));
}
await b.close();
