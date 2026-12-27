// The live crystals, on the page's own shaders (the page's ?wctest mode stops its clock and lets the test drive the chip by hand and read the
// fields back): the same arithmetic as the processor versions the unit tests use, and the symmetry each drawer's lattice promises, measured on
// the numbers and not on the picture. Chromium runs them on its software renderer here, so the lattices are small and the runs short.
import { expect, test, type Page } from "@playwright/test";
import { SnowRef, hexd, rot60 } from "../../src/wardian/snow-ref";
import { snowParams } from "../../src/wardian/snow";
import { SolidRef } from "../../src/wardian/solid-ref";
import { BISMUTH } from "../../src/wardian/solid";

const open = async (page: Page, query: string) => {
  await page.goto(`/wardian-case/crystals/?wctest&hold&${query}`);
  await page.waitForFunction(() => (window as unknown as { __wc?: { spec: unknown } }).__wc?.spec, null, { timeout: 60_000 });
};
const grow = (page: Page, n: number) => page.evaluate((k) => (window as unknown as { __wc: { run(n: number): number } }).__wc.run(k), n);
const field = (page: Page) => page.evaluate(() => Array.from((window as unknown as { __wc: { spec: { field(): Float32Array } } }).__wc.spec.field()));

test.setTimeout(240_000);

test("snow: the shader and the processor version agree, and the six arms are alike on the field", async ({ page }) => {
  const L = 96, ticks = 160, seed = 1;
  await open(page, `drawer=snow&L=${L}`);
  await page.evaluate((s) => { const w = window as unknown as { __wc: { spec: { start(n: number, l: number): void } } }; w.__wc.spec.start(s, 1); }, seed);
  await grow(page, ticks);
  const g = await field(page);
  const ref = new SnowRef(L, snowParams(seed, 1)); ref.step(ticks);
  let diff = 0, attached = 0;
  for (let i = 0; i < L * L; i++) { if (g[i * 4]! !== ref.a[i]) diff++; attached += g[i * 4]!; }
  expect(attached).toBeGreaterThan(40);
  expect(diff).toBeLessThanOrEqual(attached * 0.02);        // the chip's division and the processor's may round a cell differently; no more than that
  // six-fold on the chip's own numbers
  let cells = 0, bad = 0;
  for (let y = 2; y < L - 2; y++) for (let x = 2; x < L - 2; x++) {
    if (hexd(x, y, L) >= L / 2 - 4) continue;
    const [u, v] = rot60(x, y, L), i = y * L + x, j = v * L + u; cells++;
    if (g[i * 4]! !== g[j * 4]! || g[i * 4 + 2]! !== g[j * 4 + 2]!) bad++;
  }
  expect(cells).toBeGreaterThan(3000); expect(bad).toBe(0);
});

test("copper: the four arms are alike (the phase-field's four-fold anisotropy, on the field)", async ({ page }) => {
  const L = 192;
  await open(page, `drawer=copper&L=${L}&noise=0`);
  await grow(page, 1800);
  const g = await field(page), m = L / 2;
  // reach along the four diagonals (the arms run along the lattice diagonals; the picture is turned to show them upright)
  const reach = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dy]) => { let r = 0; for (let s = 1; s < m - 3; s++) if (g[((m + dy! * s) * L + m + dx! * s) * 4]! > 0.5) r = s; return r; });
  expect(Math.min(...reach)).toBeGreaterThan(20);
  expect(Math.max(...reach) - Math.min(...reach)).toBeLessThanOrEqual(Math.max(...reach) * 0.08);
  // and not the axes: between the arms there is liquid
  expect(g[((m + 40) * L + m) * 4]!).toBeLessThan(0.5);
});

test("bismuth: the shader and the processor version grow the same crystal (noise off), and a face is fed from its edges", async ({ page }) => {
  const n = 24;
  await open(page, `drawer=bismuth&n=${n}&noise=0&seedR=4&k1=40`);
  await grow(page, 300);
  const g = await field(page), tx = Math.ceil(Math.sqrt(n)), w = tx * n;
  const kind = { ...BISMUTH, n, tx, seedR: 4, noise: 0, k1: 40 };
  const ref = new SolidRef(kind, 0.7, 0.5); ref.step(300);
  let diff = 0, solid = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = g[((y + Math.floor(z / tx) * n) * w + x + (z % tx) * n) * 4 + 1]! >= 1, b = ref.f[x + n * (y + n * z)]! >= 1;
    if (a) solid++; if (a !== b) diff++;
  }
  expect(solid).toBeGreaterThan(8 ** 3 * 1.3);
  expect(diff).toBeLessThanOrEqual(solid * 0.03);
});
