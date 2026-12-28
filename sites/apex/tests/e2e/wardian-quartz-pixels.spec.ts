// Quartz, on rendered pixels: no specimen may show a colour the light cannot have. The first round's dispersion drew pure blue slivers at edges (three colours looking at different parts of a bright
// strip, so one saw light and two saw dark); on seeds 201 to 220 that was 0.07 percent of the crystal's pixels, in a dozen to a hundred at a time on four of the twenty. A pure blue here is a pixel
// of at least 90 (of 255) in blue with red under 0.4 of it and green under 0.55 of it: no light in the lightbox is that, and no centre in the stone makes it.
// The drawing is done by the browser's own software renderer (no graphics chip is needed), at 256 pixels, 8 samples a stretch.
import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } });

test("no pure-blue slivers at the edges of the crystals, over twelve seeds", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/wardian-case/crystals/?drawer=quartz&wctest&hold");
  await page.waitForFunction(() => (window as unknown as { __wc?: { spec?: unknown } }).__wc?.spec, null, { timeout: 120_000 });
  const rows = await page.evaluate(() => {
    type Sp = { start(s: number): void; spin: number; samples: number; mask: number; step(n: number): void; progress(): number; draw(w: number, h: number, t: boolean): void };
    const sp = (window as unknown as { __wc: { spec: Sp } }).__wc.spec, c = document.querySelector<HTMLCanvasElement>(".wc-canvas")!, S = 256, out: { seed: number; crystal: number; blue: number }[] = [];
    const grab = () => { sp.draw(S, S, false); const k = document.createElement("canvas"); k.width = S; k.height = S; const x = k.getContext("2d")!; x.drawImage(c, 0, 0); return x.getImageData(0, 0, S, S).data; };
    for (const seed of [201, 202, 204, 205, 208, 210, 211, 213, 214, 216, 218, 220]) {
      sp.start(seed); sp.spin = 0; while (sp.progress() < 1) sp.step(20);
      c.width = S; c.height = S; sp.samples = 8; sp.mask = 0; const col = grab(); sp.mask = 1; const msk = grab(); sp.mask = 0;
      let n = 0, b = 0;
      for (let i = 0; i < S * S; i++) { if (msk[i * 4]! < 128) continue; n++; const r = col[i * 4]!, g = col[i * 4 + 1]!, bl = col[i * 4 + 2]!; if (bl > 90 && r < 0.4 * bl && g < 0.55 * bl) b++; }
      out.push({ seed, crystal: n, blue: b });
    }
    return out;
  });
  const n = rows.reduce((a, r) => a + r.crystal, 0), b = rows.reduce((a, r) => a + r.blue, 0);
  expect(n).toBeGreaterThan(20_000);                       // the crystals were drawn
  expect(b / n).toBeLessThan(0.0001);                      // under 0.01 percent of all crystal pixels
  for (const r of rows) expect(r.blue, `seed ${r.seed}`).toBeLessThan(0.0003 * r.crystal + 3);
});

test("on the page, the same seed is the same crystal whatever the frame rate: steps of 3 and of 23 ticks end with the same faces and the same table", async ({ page }) => {
  await page.goto("/wardian-case/crystals/?drawer=quartz&wctest&hold");
  await page.waitForFunction(() => (window as unknown as { __wc?: { spec?: unknown } }).__wc?.spec, null, { timeout: 120_000 });
  const [a, b] = await page.evaluate(() => {
    type Sp = { start(s: number): void; step(n: number): void; progress(): number; sim: { d: number[]; tab: Float32Array; cracks: unknown[] } };
    const sp = (window as unknown as { __wc: { spec: Sp } }).__wc.spec, run = (chunk: number) => { sp.start(207); const sim = sp.sim as unknown as { ticks: number }; while (sim.ticks < 1900) sp.step(Math.min(chunk, 1900 - sim.ticks)); return JSON.stringify([sp.sim.d, Array.from(sp.sim.tab).filter((_, i) => i % 97 === 0), sp.sim.cracks.length]); };
    return [run(3), run(23)];
  });
  expect(a).toBe(b);
});
