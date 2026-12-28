// The live crystals that run on the chip, on the page's own shaders (the page's ?wctest mode stops its clock and lets the test drive the chip by hand and read the
// fields back): the same arithmetic as the processor versions the unit tests use, and the symmetry each drawer's lattice promises, measured on
// the numbers and not on the picture. Chromium runs them on its software renderer here, so the lattices are small and the runs short.
import { expect, test, type Page } from "@playwright/test";
import { SnowRef, hexd, rot60 } from "../../src/wardian/snow-ref";
import { snowParams } from "../../src/wardian/snow";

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

// copper, with the lever held by hand at one end or the other (the slider, then the page's `manual`)
async function copper(page: Page, L: number, ticks: number, lever: number, noise = 0) {
  await open(page, `drawer=copper&L=${L}&noise=${noise}`);
  await page.evaluate((v) => { (document.querySelector("[data-lever]") as HTMLInputElement).value = String(v * 1000); const w = (window as unknown as { __wc: { manual(): void; spec: { start(n: number): void } } }).__wc; w.spec.start(1); w.manual(); }, lever);   // a fixed seed: the noise differs from one crystal to the next
  await grow(page, ticks);
  return field(page);
}
const reachAlong = (g: number[], L: number, dx: number, dy: number) => { const m = L / 2; let r = 0; for (let s = 1; s < m - 3; s++) if (g[((m + dy * s) * L + m + dx * s) * 4]! > 0.5) r = s; return r; };

test("copper: four arms stand on the axes, whole, from the centre to near the tip", async ({ page }) => {
  const L = 192, g = await copper(page, L, 1500, 1), m = L / 2;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const r = reachAlong(g, L, dx, dy);
    expect(r).toBeGreaterThan(30);
    let gap = 0; for (let s = 1; s < r - 4; s++) if (g[((m + dy * s) * L + m + dx * s) * 4]! <= 0.5) gap++;
    expect(gap).toBe(0);                                      // solid down the arm's middle line: no channel (the old sign split the arms)
  }
  const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => reachAlong(g, L, dx!, dy!));
  expect(Math.max(...arms) - Math.min(...arms)).toBeLessThanOrEqual(Math.max(...arms) * 0.08);
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dy]) => reachAlong(g, L, dx!, dy!));
  expect(Math.max(...diag)).toBeLessThan(Math.min(...arms) * 0.5);   // and not the diagonals
});

test("copper: the lever is a cause: a rich bath and a lean one grow different trees", async ({ page }) => {
  const L = 192, ticks = 1500, tree = async (lever: number) => {
    const g = await copper(page, L, ticks, lever, 0.15); let solid = 0, edge = 0;
    for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) { const a = g[(y * L + x) * 4]! > 0.5; if (a) { solid++; if (g[(y * L + x + 1) * 4]! <= 0.5 || g[(y * L + x - 1) * 4]! <= 0.5 || g[((y + 1) * L + x) * 4]! <= 0.5 || g[((y - 1) * L + x) * 4]! <= 0.5) edge++; } }
    const reach = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => reachAlong(g, L, dx!, dy!)));
    return { reach, rough: edge / Math.max(reach, 1) };       // tip distance, and boundary cells per cell of arm: side branches
  };
  const lean = await tree(0), rich = await tree(1);
  expect(rich.reach).toBeGreaterThan(lean.reach * 1.5);       // tip speed
  expect(rich.rough).toBeGreaterThan(lean.rough * 1.3);       // more boundary for the length: side branches
});

for (const drawer of ["bismuth", "quartz"]) {
  test(`${drawer}: the model runs on the processor and the chip draws it (the picture changes as it grows)`, async ({ page }) => {
    await open(page, `drawer=${drawer}`);
    await page.evaluate(() => { (window as unknown as { __wc: { spec: { spin: number } } }).__wc.spec.spin = 0; });   // the picture must change because the crystal grew, not because it turns
    await grow(page, 1);
    const a = await page.locator("canvas.wc-canvas").screenshot();
    const p = await grow(page, drawer === "bismuth" ? 2500 : 600);
    expect(p).toBeGreaterThan(0.2);
    expect((await page.locator("canvas.wc-canvas").screenshot()).equals(a)).toBe(false);
  });
}
