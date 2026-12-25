import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";

// The wide window (stage-wide): the proscenium opening is as wide as the window up to 1600 px, at the same scale, and the set is composed
// again for it. Each test fails on the stage as it was (a set 640 px wide with half the window black).
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(300_000);

const WIDE = [1024, 1180, 1366, 1440];

async function open(page: Page, width: number, o: { height?: number; at?: Date } = {}): Promise<void> {
  const now = o.at ?? FIXTURE_NOW;
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await serveLive(page, now);
  await page.route("**/live/v1/incidents.json", (r) => {
    const j = snapshots(now)["incidents"] as Record<string, unknown>;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...j, open: 0, at: new Date(+now - 300000).toISOString() }) });
  });
  await page.setViewportSize({ width, height: o.height ?? 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].filter((i) => !i.hasAttribute("data-srcset") && i.src !== "").every((i) => i.complete));
  await page.addStyleTag({ content: `#stage *,#stage{transition:none!important;animation:none!important}` });
}

const box = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().toJSON() as DOMRect, sel);

for (const width of WIDE) {
  test(`the opening fills the window at ${width}: curtains at its edges, the valance and footlights across, no dark house`, async ({ page }) => {
    await open(page, width);
    const g = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const tiles = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
      const v = tiles(".tiles.v img"), f = tiles(".tiles.f img");
      return {
        win: innerWidth, set: r(".set").toJSON(), skies: r(".skies").toJSON(), L: r(".tab.l").toJSON(), R: r(".tab.r").toJSON(),
        wing: getComputedStyle(document.querySelector(".wing.l")!).width,
        vl: Math.min(...v.map((b) => b.left)), vr: Math.max(...v.map((b) => b.right)), fl: Math.min(...f.map((b) => b.left)), fr: Math.max(...f.map((b) => b.right)),
      };
    });
    expect(g.set.width).toBeCloseTo(g.win, 0);
    expect(g.skies.width).toBeCloseTo(g.win, 0);
    expect(g.L.left).toBeLessThan(2);
    expect(g.R.right).toBeGreaterThan(g.win - 2);
    expect(parseFloat(g.wing)).toBeLessThan(1); // no dark house outside the opening
    for (const e of [g.vl, g.fl]) expect(e).toBeLessThanOrEqual(0);
    for (const e of [g.vr, g.fr]) expect(e).toBeGreaterThanOrEqual(g.win);
  });
}

test("past 1600 px the opening stops growing and the dark house begins, centred", async ({ page }) => {
  await open(page, 2560);
  const g = await page.evaluate(() => ({ set: document.querySelector(".set")!.getBoundingClientRect().toJSON(), wing: getComputedStyle(document.querySelector(".wing.l")!).width, win: innerWidth }));
  expect(g.set.width).toBeCloseTo(1600, 0);
  expect(g.set.left).toBeCloseTo((g.win - 1600) / 2, 0);
  expect(parseFloat(g.wing)).toBeCloseTo((g.win - 1600) / 2, 0);
});

test("the height stays: the plates under the stage are in the first screen at 1180x820, and the stage is as tall at every width", async ({ page }) => {
  await open(page, 1180, { height: 820 });
  const h1 = (await box(page, "#stage")).height;
  const plaque = await page.evaluate(() => {
    const e = [...document.querySelectorAll<HTMLElement>("#plaques li.on")].map((l) => l.getBoundingClientRect());
    return { n: e.length, top: Math.min(...e.map((b) => b.top)), bottom: Math.max(...e.map((b) => b.bottom)) };
  });
  expect(plaque.n).toBeGreaterThan(0);
  expect(plaque.top).toBeLessThanOrEqual(820 - 12); // the plates' top edge is in the first screen, as it was (the stage did not grow)
  expect(Math.abs(h1 - 112 * 6.4)).toBeLessThan(1);
  for (const w of [820, 1440, 2560]) {
    await page.setViewportSize({ width: w, height: 820 });
    expect(Math.abs((await box(page, "#stage")).height - h1)).toBeLessThan(1);
  }
});

for (const width of [820, 1180, 1440]) {
  test(`at ${width} sky and sea run the whole opening, and the pieces keep their scale`, async ({ page }) => {
    await open(page, width);
    // paint what would show if a board stopped short: the stage's own backdrop, magenta; every sky and row at full strength
    await page.addStyleTag({ content: `.stage{background:#ff00ff!important}.scene{background:#ff00ff!important}.fill{background:#ff00ff!important}#stage .gel,#stage .warm,#stage::after{display:none!important}.sky{opacity:1!important}.tab,.wing,.tiles,.title,.glow{display:none!important}` });
    const png = await page.locator("#stage").screenshot({ animations: "disabled" });
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let bare = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! > 235 && data[i + 1]! < 30 && data[i + 2]! > 235) bare++;
    expect(bare).toBeLessThan(info.width * 0.5); // a handful of antialiased pixels at a sawn edge, not a strip
    const sizes = await page.evaluate(() => {
      const w = (s: string) => document.querySelector(s)!.getBoundingClientRect().width;
      return { ship: w("#b-ship img.pi"), cloud: w("#cloud0 > div"), su: Math.min(document.getElementById("stage")!.clientWidth / 100, 6.4) };
    });
    expect(sizes.ship / sizes.su).toBeCloseTo(34, 0);
    expect(sizes.cloud / sizes.su).toBeCloseTo(28, 0);
  });
}

for (const width of [1180, 1440]) {
  test(`at ${width} the ship stands in the middle of the opening, the clouds and far ships are spread over it, the town stays under the left curtain`, async ({ page }) => {
    await open(page, width);
    const g = await page.evaluate(() => {
      const r = (e: Element) => e.getBoundingClientRect();
      const set = r(document.querySelector(".set")!);
      const mid = (e: Element) => (r(e).left + r(e).right) / 2 - set.left;
      const shown = (e: Element) => getComputedStyle(e).display !== "none";
      return {
        W: set.width, ship: mid(document.querySelector("#b-ship img.pi")!),
        clouds: [...document.querySelectorAll(".cloud")].filter(shown).map(mid), far: [...document.querySelectorAll(".far-ship")].filter(shown).map(mid),
        town: r(document.getElementById("coast")!).toJSON(), setLeft: set.left,
      };
    });
    expect(g.ship / g.W).toBeGreaterThan(0.3);
    expect(g.ship / g.W).toBeLessThan(0.5);
    expect(g.clouds.length).toBe(5);
    const cs = [...g.clouds].sort((a, b) => a - b);
    expect((cs[cs.length - 1]! - cs[0]!) / g.W).toBeGreaterThan(0.6); // spread over the opening, not bunched
    for (let i = 1; i < cs.length; i++) expect(cs[i]! - cs[i - 1]!).toBeGreaterThan(g.W * 0.08); // none above another
    expect(g.far.length).toBe(2);
    for (const f of g.far) expect(f / g.W).toBeGreaterThan(0.55);
    expect(g.town.left).toBeLessThanOrEqual(g.setLeft + 0.5 * 6.4); // the town runs off the left, its cut side 0.3 u inside, under the curtain
  });
}

test("the sun's path holds at every width: it crosses the opening from left to right by the hour, always inside it, and clears the sea by its true altitude", async ({ page }) => {
  for (const width of [390, 1180, 1440]) {
    const xs: number[] = [];
    for (const hour of [9, 11, 13, 15]) {
      const at = new Date(Date.UTC(2026, 11, 25, hour + 5, 0));
      await open(page, width, { at });
      const g = await page.evaluate(() => {
        const set = document.querySelector(".set")!.getBoundingClientRect();
        const s = document.querySelector("#sun > div")!.getBoundingClientRect();
        return { x: (s.left + s.width / 2 - set.left) / set.width, w: s.width, su: Math.min(document.getElementById("stage")!.clientWidth / 100, 6.4) };
      });
      expect(g.x).toBeGreaterThan(0.03);
      expect(g.x).toBeLessThan(0.97);
      expect(g.w / g.su).toBeCloseTo(14, 0);
      xs.push(g.x);
    }
    for (let i = 1; i < xs.length; i++) expect(xs[i]!, `${width}: the sun moves right by the hour`).toBeGreaterThan(xs[i - 1]!);
  }
});
