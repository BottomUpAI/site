// Grows the slime mould in a browser and takes its pictures: the still that scripts-off and reduced-motion visitors see, its crop for the Builds wall,
// and (--shots dir) the page at 390, 744, 820, 1180 and 1440 wide, dark and light, and one drawn by the painter (no graphics chip).
//   node tools/wardian/mould.mjs [--url http://localhost:4321] [--seed 7] [--steps 3200] [--stills] [--shots dir]
// A browser with no graphics chip draws the shader on its software renderer, slowly, but one frame is all this asks of it; the walkers are the
// page's own (the processor model, stepped by the page's ?wctest&hold hooks).
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4321"), seed = +opt("seed", 9), steps = +opt("steps", 3200), shots = opt("shots", ""), stills = args.includes("--stills");
const art = fileURLToPath(new URL("../../sites/apex/src/wardian/", import.meta.url));
if (shots) mkdirSync(shots, { recursive: true });

const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (w, h, scheme, extra = "", dsf = 1) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, colorScheme: scheme })).newPage();
  p.on("pageerror", (e) => console.log("page error:", e.message));
  await p.goto(`${url}/wardian-case/slime-mould/?wctest&hold${extra}`);
  await p.waitForFunction(() => window.__wm, null, { timeout: 120000 });
  await p.evaluate(([s, n]) => { window.__wm.seed(s); window.__wm.step(n); window.__wm.draw(); }, [seed, steps]);
  return p;
};
if (stills) {
  const p = await open(1180, 900, "dark", "", 3);
  const raw = await p.locator(".wc-canvas").screenshot({ timeout: 240000 }), md = await sharp(raw).metadata(), png = await sharp(raw).extract({ left: 6, top: 6, width: md.width - 12, height: md.height - 12 }).toBuffer();   // the frame's edge is in the box
  await sharp(png).resize(800, 800, { fit: "fill" }).webp({ quality: 82 }).toFile(`${art}art/still-mould.webp`);
  await sharp(png).resize(640, 640, { fit: "fill" }).webp({ quality: 80 }).toFile(`${art}wall-mould.webp`);
  console.log("stills written");
}
if (shots) {
  for (const w of [390, 744, 820, 1180, 1440]) for (const scheme of w === 1180 || w === 390 ? ["dark", "light"] : ["dark"]) {
    const p = await open(w, w < 800 ? 900 : 1000, scheme);
    await p.screenshot({ path: `${shots}/mould-${w}-${scheme}.png`, fullPage: true, timeout: 240000 }); await p.context().close();
  }
  const l = await open(1180, 900, "dark", "", 2);   // the lamp lit, and the mould left to draw back from it
  await l.evaluate(() => { window.__wm.lamp(1); window.__wm.step(900); window.__wm.draw(); });
  await l.locator(".wc-tray").screenshot({ path: `${shots}/mould-lamp-tray.png`, timeout: 240000 });
  const p = await open(1180, 900, "dark", "&painter");
  await p.screenshot({ path: `${shots}/mould-1180-dark-painter.png`, timeout: 240000 });
}
await b.close();
