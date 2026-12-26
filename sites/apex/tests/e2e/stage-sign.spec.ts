import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";
import { SIGN } from "../../src/lib/stage.ts";

// The painted sign on home's stage (HomeStage.astro `.sign`, SIGN in lib/stage.ts): a picture of the site's name on a board hung by two wires from
// behind the valance. Held here: the words stay real (the h1), the picture is decoration and the words show without it, the letters are readable at every
// width and hour, nothing crosses them, the lead hangs free, the wires end in the painted rings, it sways and holds still when the stage is still.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(300_000);

const WIDTHS = [320, 390, 820, 1180, 1440, 2560];
const HOURS: [number, number][] = [[8, 0], [12, 0], [16, 20], [17, 0], [22, 0]];
const at = (hh: number, mm: number) => new Date(Date.UTC(2026, 11, 25, hh + 5, mm));

async function open(page: Page, width: number, o: { at?: Date; still?: boolean; wait?: boolean } = {}): Promise<void> {
  const now = o.at ?? FIXTURE_NOW;
  await page.clock.setFixedTime(now);
  if (o.still !== false) await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await serveLive(page, now);
  await page.route("**/live/v1/incidents.json", (r) => {
    const j = snapshots(now)["incidents"] as Record<string, unknown>;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...j, open: 0, at: new Date(+now - 300000).toISOString() }) });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/", { waitUntil: o.wait === false ? "load" : "networkidle" });
  await page.addStyleTag({ content: `#stage *,#stage{transition:none!important;animation:none!important}` });
}

test.describe("the words", () => {
  test("the h1 is the real name, in the accessibility tree and the section's label; the picture is decoration (alt empty: no role, no name), and the h1 is not painted on the page", async ({ page }) => {
    await open(page, 1440);
    await expect(page.getByRole("heading", { level: 1, name: "Bottom-Up Labs" })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Bottom-Up Labs" })).toHaveCount(1);
    await expect(page.locator("section#scene")).toHaveAttribute("aria-labelledby", "name");
    const r = await page.evaluate(() => {
      const h = document.getElementById("name")!;
      const b = h.getBoundingClientRect();
      const img = document.querySelector<HTMLImageElement>(".sign img")!;
      return { w: b.width, h: b.height, clip: getComputedStyle(h).clipPath, text: h.textContent, alt: img.getAttribute("alt"), hidden: img.getAttribute("aria-hidden"), nopic: document.querySelector(".sign")!.classList.contains("nopic"), src: img.currentSrc };
    });
    expect(r.text).toBe("Bottom-Up Labs");
    expect(r.w).toBeLessThanOrEqual(2); // visually hidden while the picture stands
    expect(r.h).toBeLessThanOrEqual(2);
    expect(r.alt).toBe("");
    expect(r.nopic).toBe(false);
    expect(r.src).toMatch(/sign-[a-z0-9_-]*\.webp$|sign[^/]*\.webp/);
  });

  test("with the picture blocked the words show in its place, large and in ink on the cream board; the picture's box and wires are gone", async ({ page }) => {
    await page.route(/sign[^/]*\.webp/, (r) => r.abort());
    await open(page, 390, { wait: false });
    const h1 = page.locator("h1#name");
    await expect(page.locator(".sign")).toHaveClass(/nopic/);
    await expect(h1).toBeVisible();
    const b = (await h1.boundingBox())!;
    expect(b.width).toBeGreaterThan(150);
    expect(b.height).toBeGreaterThan(24);
    await expect(page.locator(".sign > img")).toBeHidden();
    await expect(page.locator(".sign .wire").first()).toBeHidden();
    const stage = (await page.locator("#stage").boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(stage.x);
    expect(b.x + b.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
  });

  test("with the picture loaded the words are not shown a second time", async ({ page }) => {
    await open(page, 390);
    const box = await page.locator("h1#name").boundingBox();
    expect(box!.width).toBeLessThanOrEqual(2);
    const img = await page.locator(".sign > img").boundingBox();
    expect(img!.width).toBeGreaterThan(150);
  });

  test("without script the picture still stands (it is in the page's markup, not put there by script)", async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    const r = await page.evaluate(() => { const i = document.querySelector<HTMLImageElement>(".sign > img")!; return { ok: i.complete && i.naturalWidth > 0, w: i.getBoundingClientRect().width }; });
    expect(r.ok).toBe(true);
    expect(r.w).toBeGreaterThan(150);
    await ctx.close();
  });
});

test("the picture is the first thing the page asks for: not lazy, high priority, two tiers by srcset and sizes", async ({ page }) => {
  await open(page, 1440);
  const a = await page.evaluate(() => {
    const i = document.querySelector<HTMLImageElement>(".sign > img")!;
    return { loading: i.getAttribute("loading"), prio: i.getAttribute("fetchpriority"), srcset: i.getAttribute("srcset"), sizes: i.getAttribute("sizes"), decoding: i.decoding };
  });
  expect(a.loading).not.toBe("lazy");
  expect(a.prio).toBe("high");
  expect(a.srcset).toMatch(/sign-[^ ]*\.webp 760w, [^ ]*sign-[^ ]*\.webp 1516w/);
  expect(a.sizes).toMatch(/max-width: 600px/);
});

test("a phone is given the small tier, a wide screen at 2x the large one", async ({ browser }) => {
  for (const [w, dpr, want] of [[390, 3, "s"], [1440, 1, "s"], [1440, 2, "l"]] as const) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    await open(page, w);
    const got = await page.evaluate(() => { const i = document.querySelector<HTMLImageElement>(".sign > img")!; return i.currentSrc; });
    expect(got, `${w}@${dpr}x`).toMatch(new RegExp(`sign-${want}[^/]*\\.webp$|sign-${want}\\.`));
    await ctx.close();
  }
});

for (const width of WIDTHS) {
  test(`at ${width}: wires from behind the valance end in the painted rings, and the sign keeps clear of the curtains and under the frame`, async ({ page }) => {
    await open(page, width);
    const g = await page.evaluate(() => {
      const rc = (e: Element) => e.getBoundingClientRect().toJSON();
      const st = document.getElementById("stage")!;
      const wires = [...st.querySelectorAll(".sign .wire")].map(rc);
      return {
        stage: rc(st), img: rc(st.querySelector(".sign > img")!), wires, sign: rc(st.querySelector(".sign")!),
        valance: rc(st.querySelector(".tiles.v img")!), L: rc(st.querySelector(".tab.l")!), R: rc(st.querySelector(".tab.r")!),
        z: Number(getComputedStyle(st.querySelector(".sign")!).zIndex), frame: Number(getComputedStyle(st.querySelector(".frame")!).zIndex),
        glow: Number(getComputedStyle(st.querySelector(".glow")!).zIndex), rows: Math.max(...[...st.querySelectorAll(".row")].map((r) => Number(getComputedStyle(r).zIndex))),
        su: Math.min(st.getBoundingClientRect().width / 100, 6.4),
        wireBg: wires.length, signFirstWire: !!(st.querySelector(".sign")!.firstElementChild!.classList.contains("wire")),
      };
    });
    const su = g.su;
    expect(g.wires).toHaveLength(2);
    expect(g.z).toBeLessThan(g.frame); // under the valance and the curtains: the wires come out from behind the valance
    expect(g.z).toBeGreaterThan(Math.max(g.glow, g.rows)); // above the footlights' light and every row (the old gels are gone)
    expect(g.signFirstWire).toBe(true); // the wires are drawn before the picture: its rings are in front of them
    SIGN.ring.forEach((r, i) => {
      const w = g.wires[i]!;
      // the wire starts at the stage's top edge, under the valance, ...
      expect(w.top).toBeLessThanOrEqual(g.stage.top + 1);
      expect(w.top + 1).toBeGreaterThanOrEqual(g.stage.top - 1);
      expect(g.valance.bottom).toBeGreaterThan(g.stage.top + 6 * su); // ... and the valance covers its upper part: some of it is bare below the valance
      expect(w.bottom).toBeGreaterThan(g.valance.bottom + 2 * su);
      // ... and ends in the ring's hole
      expect(Math.abs(w.bottom - (g.img.top + r[1] * g.img.height))).toBeLessThan(1.5);
      expect(Math.abs(w.left + w.width / 2 - (g.img.left + r[0] * g.img.width))).toBeLessThan(1.5);
      // clear of the curtains' boxes
      expect(w.left).toBeGreaterThan(g.L.right);
      expect(w.right).toBeLessThan(g.R.left);
    });
    // the board and its rings stay in the clear opening between the cloth (measured from the curtain's own alpha in tests/unit/stage-sign.test.ts)
    expect(g.img.left - g.L.right).toBeGreaterThanOrEqual(1.5 * su);
    expect(g.R.left - g.img.right).toBeGreaterThanOrEqual(1.5 * su);
    expect(g.img.top).toBeGreaterThan(g.valance.bottom - su);
  });
}

// every letter, every light: nothing is over the letters, and what is drawn there is the painted colour (the gels, the warm light and the lamps never tint the sign)
async function letterPoints(): Promise<{ x: number; y: number; rgb: number[] }[]> {
  const { data, info } = await sharp(new URL("../../src/stage/art/sign-l.webp", import.meta.url).pathname).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const gold = (x: number, y: number) => { const i = (y * info.width + x) * 4; return data[i + 3]! >= 250 && data[i]! > 190 && data[i + 1]! > 130 && data[i + 2]! < 130; };
  const out: { x: number; y: number; rgb: number[] }[] = [];
  for (let y = 60; y < 330; y += 9)
    for (let x = 20; x < info.width - 20; x += 11) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy += 2) for (let dx = -4; dx <= 4 && ok; dx += 2) ok = gold(x + dx, y + dy);
      if (ok) { const i = (y * info.width + x) * 4; out.push({ x: x / info.width, y: y / info.height, rgb: [data[i]!, data[i + 1]!, data[i + 2]!] }); }
    }
  return out;
}

for (const width of WIDTHS)
  test(`at ${width}, at every hour: the sign is over every board and every light, and its letters are drawn in their own colours`, async ({ page }) => {
    const pts = await letterPoints();
    expect(pts.length).toBeGreaterThan(60);
    for (const [hh, mm] of HOURS) {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await open(page, width, { at: at(hh, mm), still: true });
      await page.evaluate(() => { document.querySelector<HTMLElement>(".sign")!.style.pointerEvents = "auto"; });
      const box = (await page.locator(".sign > img").boundingBox())!;
      const tag = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} at ${width}`;
      // the top element at every letter is the sign's own picture (so no cloud, gull, sun, moon, wire, light or beast is over the letters)
      const bad = await page.evaluate(({ pts, box }) => pts.filter((p) => document.elementFromPoint(box.x + p.x * box.width, box.y + p.y * box.height) !== document.querySelector(".sign > img")).length, { pts, box });
      expect(bad, `${tag}: letters covered`).toBe(0);
      // and nothing in its ancestors changes its colours
      const style = await page.evaluate(() => {
        const out: string[] = [];
        for (let e: Element | null = document.querySelector(".sign > img"); e && e !== document.body; e = e.parentElement) {
          const c = getComputedStyle(e);
          if (c.filter !== "none" || c.mixBlendMode !== "normal" || Number(c.opacity) < 1 || c.backdropFilter !== "none") out.push(`${e.className}: ${c.filter} ${c.mixBlendMode} ${c.opacity}`);
        }
        return out;
      });
      expect(style, tag).toEqual([]);
      // the drawn colours at the letters are the art's (mean over the sampled faces within 20 of 255 per channel: the picture is scaled)
      const png = await page.screenshot({ clip: box, animations: "disabled" });
      const raw = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const mean = [0, 0, 0], art = [0, 0, 0];
      for (const p of pts) {
        const x = Math.min(raw.info.width - 1, Math.round(p.x * raw.info.width)), y = Math.min(raw.info.height - 1, Math.round(p.y * raw.info.height));
        for (let c = 0; c < 3; c++) { mean[c]! += raw.data[(y * raw.info.width + x) * 3 + c]! / pts.length; art[c]! += p.rgb[c]! / pts.length; }
      }
      for (let c = 0; c < 3; c++) expect(Math.abs(mean[c]! - art[c]!), `${tag}: channel ${c} drawn ${mean[c]!.toFixed(0)} painted ${art[c]!.toFixed(0)}`).toBeLessThan(22);
    }
  });

test("it sways on its wires by script (a few tenths of a degree, transform only) and is still when the stage is paused, and under reduced motion", async ({ page, browser }) => {
  await page.clock.install({ time: FIXTURE_NOW });
  await serveLive(page, FIXTURE_NOW);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/", { waitUntil: "load" });
  const sw = () => page.evaluate(() => document.getElementById("sign")!.style.transform);
  await page.clock.runFor(500);
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) { await page.clock.runFor(1500); seen.add(await sw()); }
  expect(seen.size).toBeGreaterThan(4);
  for (const s of seen) {
    const m = /^rotate\((-?[\d.]+)deg\)$/.exec(s);
    expect(m, s).not.toBeNull(); // a rotation and nothing else
    expect(Math.abs(Number(m![1]))).toBeLessThanOrEqual(0.6);
  }
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".sign")!).transitionDuration)).toBe("0s");
  await page.locator("#pause").click();
  await page.clock.runFor(300);
  const held = await sw();
  await page.clock.runFor(4000);
  expect(await sw()).toBe(held);
  expect(held).toBe("");
  // reduced motion
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  const p2 = await ctx.newPage();
  await p2.clock.install({ time: FIXTURE_NOW });
  await serveLive(p2, FIXTURE_NOW);
  await p2.goto("/", { waitUntil: "load" });
  await p2.clock.runFor(600);
  const a = await p2.evaluate(() => document.getElementById("sign")!.style.transform);
  await p2.clock.runFor(5000);
  expect(await p2.evaluate(() => document.getElementById("sign")!.style.transform)).toBe(a);
  expect(a).toBe("");
  await ctx.close();
});

// The lead (SIGN.bob) hangs free: over the whole range of the clouds' drawing out, the gull's flight, the ship and the beast's rising, nothing stands in it.
for (const width of [320, 820, 1440, 2560])
  test(`at ${width}: the lead under the sign hangs clear of the clouds across their sway, the gull, the town, the masts and the kraken`, async ({ page }) => {
    await open(page, width, { still: false });
    const pose = (d: { p: number; t: number }) => page.evaluate((d) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: d })), d);
    await pose({ p: 1, t: 0 }); // fetch the beast's pictures
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].every((i) => i.complete && i.naturalWidth > 0), undefined, { timeout: 15000 });
    type R = { l: number; t: number; r: number; b: number };
    const snap = () => page.evaluate((s) => {
      const rc = (e: Element): R => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      const img = rc(document.querySelector(".sign > img")!);
      const w = img.r - img.l, h = img.b - img.t;
      const bob = { l: img.l + s.x[0] * w, r: img.l + s.x[1] * w, t: img.t + s.y[0] * h, b: img.b };
      const vis = (e: Element) => { const c = getComputedStyle(e); return c.display !== "none" && c.visibility !== "hidden" && !(e as HTMLElement).hidden && !e.closest("[hidden]"); };
      const su = Math.min(document.getElementById("stage")!.getBoundingClientRect().width / 100, 6.4);
      const others: { name: string; box: R }[] = [];
      for (const e of document.querySelectorAll<HTMLElement>(".set .cloud, .set #gull, .set #sun, .set #moon")) if (vis(e)) others.push({ name: e.id, box: rc(e.querySelector(":scope > div img")!) });
      for (const e of document.querySelectorAll<HTMLElement>("#coast, #b-ship, #b-head, #b-eyes, #b-grip-back, #b-grip-front, #b-curl-r, #b-coil-back, #b-coil-front, #b-sailor")) if (vis(e)) others.push({ name: e.id, box: rc(e.querySelector("img")!) });
      return { bob, others, su };
    }, SIGN.bob);
    const check = async (tag: string) => {
      const { bob, others, su } = await snap();
      for (const o of others) {
        if (o.name === "sun" || o.name === "moon") continue; // behind the sign; a disc may rise behind its foot in midsummer (tests/unit/stage-sign.test.ts)
        const m = 0.2 * su;
        const hit = bob.l < o.box.r + m && o.box.l < bob.r + m && bob.t < o.box.b + m && o.box.t < bob.b + m;
        expect(hit, `${tag}: the lead and ${o.name}`).toBe(false);
      }
    };
    // the clouds draw out and back along their wires over 150 to 230 s (period), the gull crosses between 60 and 97 of each 97 s
    for (let t = 0; t < 470; t += 5) {
      await pose({ p: 0, t });
      await check(`P0 t${t}`);
    }
    for (const [p, t] of [[0.5, 3], [0.9, 10], [1, 30], [1, 77]] as const) {
      await pose({ p, t });
      await check(`P${p} t${t}`);
    }
  });
