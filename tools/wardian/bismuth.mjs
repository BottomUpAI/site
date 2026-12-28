// Grows bismuth specimens by seed in the page (the model runs in the page, tick by tick; the shader draws them, on the browser's software renderer if there is no chip) and takes their pictures.
//   node tools/wardian/bismuth.mjs --seeds 1,2,3 --out dir [--p 1] [--size 1000] [--url http://localhost:4321] [--yaw 0.6] [--pitch -0.5] [--ss 2] [--scheme dark] [--film n] [--zoom 1] [--sx 0 --sy 0] [--worker]
import { chromium } from "@playwright/test";
import sharp from "sharp";
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args[i + 1]; };
const url = opt("url", "http://localhost:4321"), seeds = opt("seeds", "1").split(",").map(Number), out = opt("out", "/tmp/bw/out"), P = +opt("p", 1), size = +opt("size", 1000), yaw = opt("yaw", ""), pitch = opt("pitch", "");
const dark = opt("scheme", "dark"), ss = +opt("ss", 2), zoom = +opt("zoom", 1), shift = [+opt("sx", 0), +opt("sy", 0)];
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 1180, height: 1300 }, colorScheme: dark, deviceScaleFactor: 1 });
const p = await ctx.newPage(); p.on("pageerror", (e) => console.log("page error:", e.message)); p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 300)); });
await p.goto(`${url}/wardian-case/crystals/?drawer=bismuth&wctest&hold`);
await p.waitForFunction(() => window.__wc?.spec, null, { timeout: 120000 });
const film = +opt("film", 0);   // --film n: one seed, n pictures at equal steps of its progress (and a slow turn), for the sequence and the short film
if (film) {
  const seed = seeds[0]; await p.evaluate((seed) => { const s = window.__wc.spec; s.start(seed); s.spin = 0; }, seed);
  for (let i = 0; i < film; i++) {
    const pr = (i + 1) / film;
    const u = await p.evaluate(([pr, S, ss, i, film, yaw]) => { const w = window.__wc, s = w.spec, cv = document.querySelector(".wc-canvas"); s.yaw = (yaw === "" ? 0.6 : +yaw) + 0.9 * i / film; while (s.progress() < pr) { s.setLever(s.progress()); s.step(20); } w.run(0); cv.width = cv.height = S * ss; s.draw(S * ss, S * ss, false); return cv.toDataURL("image/png"); }, [pr, size, ss, i, film, yaw]);
    await sharp(Buffer.from(u.split(",")[1], "base64")).resize(size).png().toFile(`${out}/f${String(i).padStart(4, "0")}.png`);
    if (i % 10 === 0) console.log("frame", i, "of", film);
  }
  await b.close(); process.exit(0);
}
for (const seed of seeds) {
  const t = Date.now();
  await p.evaluate(([seed, P, yaw, pitch, zoom, shift]) => { const w = window.__wc, s = w.spec; s.start(seed); s.spin = 0; s.zoom = zoom; s.shift = shift; if (yaw !== "") s.yaw = +yaw; if (pitch !== "") s.pitch = +pitch; while (s.progress() < P) { s.setLever(s.progress()); s.step(40); } }, [seed, P, yaw, pitch, zoom, shift]);
  const url2 = await p.evaluate(([S, ss]) => { const cv = document.querySelector(".wc-canvas"); window.__wc.run(0); cv.width = cv.height = S * ss; window.__wc.spec.draw(S * ss, S * ss, false); return cv.toDataURL("image/png"); }, [size, ss]);   // drawn bigger and scaled down: the anti-aliasing the live page does without
  await sharp(Buffer.from(url2.split(",")[1], "base64")).resize(size).png().toFile(`${out}/b${seed}${P < 1 ? "-p" + Math.round(P * 100) : ""}.png`);
  console.log("seed", seed, "done in", Math.round((Date.now() - t) / 1000), "s", JSON.stringify(await p.evaluate(() => ({ n: window.__wc.spec.sim.active().length, ticks: window.__wc.spec.sim.ticks }))));
}
await b.close();
