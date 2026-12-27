// Grows quartz specimens by seed in the page's own model and draws them with the page's own shader (on a machine with no graphics chip: the browser's software renderer, slowly),
// for the stills, the contact sheet, the growth sequence and the film. Nothing here draws anything the page does not.
//   node tools/wardian/quartz.mjs --seeds 1,2,3 --out dir [--size 900] [--samples 24] [--url http://localhost:4331] [--yaw 0.7] [--elev 0.17]
//   --seq N      one seed (the first) at N marks of progress, files seq-0000.png ... (for the film and the sequence)
//   --still      also write src/wardian/art/still-quartz.webp from the first seed
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4331"), out = opt("out", "/tmp/qf/out"), size = +opt("size", 900), samples = +opt("samples", 24), seeds = opt("seeds", "1").split(",").map(Number), seq = +opt("seq", 0);
const yaw = opt("yaw", ""), elev = opt("elev", ""), chunk = +opt("chunk", 20);
const art = fileURLToPath(new URL("../../sites/apex/src/wardian/art/", import.meta.url));
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await (await b.newContext({ viewport: { width: size, height: size + 200 }, deviceScaleFactor: 1 })).newPage();
p.on("pageerror", (e) => console.log("page error:", e.message)); p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 300)); });
await p.goto(`${url}/wardian-case/crystals/?drawer=quartz&wctest&hold`);
await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 120000 });
const shot = async (file, mask = 0) => {   // draw at the wanted size and read the canvas itself, not the page
  const d = await p.evaluate(([s, n, mk]) => { const w = window.__wc, sp = w.spec; sp.spin = 0; sp.samples = 1; for (let i = 0; i < 14; i++) sp.draw(16, 16, false); sp.samples = n; sp.mask = mk; const c = document.querySelector(".wc-canvas"); c.width = s; c.height = s; sp.draw(s, s, false); return c.toDataURL("image/png"); }, [size, samples, mask]);
  await sharp(Buffer.from(d.split(",")[1], "base64")).toFile(file);
};
for (const seed of seeds) {
  await p.evaluate(([s, y, e]) => { const sp = window.__wc.spec; sp.start(s); sp.spin = 0; if (y !== "") sp.yaw = +y; if (e !== "") sp.elev = +e; }, [seed, yaw, elev]);
  let pr = 0, mark = 0, f = 0, t0 = Date.now();
  while (pr < 1) {
    pr = await p.evaluate(([c]) => { const sp = window.__wc.spec, w = window.__wc; sp.step(c); const q = sp.progress(); sp.setLever(1 - q); return q; }, [chunk]);
    if (seq && seed === seeds[0] && pr >= mark) { mark += 1 / seq; await shot(`${out}/seq-${String(f++).padStart(4, "0")}.png`); }
  }
  const info = await p.evaluate(() => { const s = window.__wc.spec.sim; return { ticks: s.ticks, fe: s.fe, al: s.al, dose: s.dose, heat: s.heat, cracks: s.cracks.length, events: s.events.map((e) => e.kind).join(",") }; });
  await shot(`${out}/q${seed}.png`);
  if (args.includes("--masks")) await shot(`${out}/m${seed}.png`, 1);
  console.log(seed, JSON.stringify(info), `${Math.round((Date.now() - t0) / 1000)}s`);
}
if (args.includes("--still")) await sharp(`${out}/q${seeds[0]}.png`).resize(900).webp({ quality: 84 }).toFile(`${art}still-quartz.webp`);
await b.close();
