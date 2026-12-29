import { expect, test, type Page } from "@playwright/test";
import { FIXTURE_NOW, serveLive } from "./live-fixtures";

// The curtains on home's stage (src/scripts/opening.ts, stage.css "the opening"): they stand closed, the sign hung before them as the title, while the set is put up, and they part
// when every board is in and in its place. Nathan, Dec 28: "sometimes individual sprites are loaded and rendered onscreen before snapping into position."
// The fault: when the page's own script came late (a slow phone) the lights came up before it had put the sun, the moon and the clouds where they hang, and they were seen to jump.
// What these hold: at no frame after the reveal does a board stand somewhere it then jumps from (so, on the old page, the test with a late script fails); and the curtains are closed until the set is up.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.use({ storageState: { cookies: [], origins: [] }, timezoneId: "Asia/Tokyo", viewport: { width: 390, height: 844 } });

/** Every frame, the place of every board: [x, y, seen, how far it still has to be lowered (undefined: it is not on its wires)]. Written by the page itself, so a jump between two frames cannot be missed by the test's own pace. */
const record = () => {
  const sel = ".p, .hang, #coast, .row, .far-ship";
  const frames: { t: number; up: boolean; ready: boolean; boards: Record<string, [number, number, boolean, number | undefined]> }[] = [];
  (window as unknown as { __frames: typeof frames }).__frames = frames;
  const tick = () => {
    const st = document.getElementById("stage");
    // a frame with a stylesheet still on its way is not painted (the sheets stand in the head: site-tools/sheets-in-head.mjs), so it is not looked at
    const bare = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some((l) => !l.sheet);
    if (bare && st?.classList.contains("up")) (window as unknown as { __early: boolean }).__early = true;
    if (st && !bare) {
      const box = st.getBoundingClientRect(), boards: Record<string, [number, number, boolean, number | undefined]> = {};
      let n = 0;
      for (const e of document.querySelectorAll<HTMLElement>(sel)) {
        const r = e.getBoundingClientRect();
        let o = 1;
        for (let n: HTMLElement | null = e; n && n !== st; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
        const seen = getComputedStyle(e).visibility === "visible" && o > 0.05 && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;
        // on its wires: a slow transition of its `translate` (a second at least) is under way, and this is what is left of it
        const lowered = e.classList.contains("hang") && e.getAnimations().some((a) => (a as CSSTransition).transitionProperty === "translate" && Number(a.effect?.getTiming().duration) >= 1000);
        boards[e.id || `${e.className}#${n++}`] = [r.x, r.y, seen, lowered ? Number.parseFloat(getComputedStyle(e).translate.split(" ")[1] ?? "0") || 0 : undefined];
      }
      frames.push({ t: performance.now(), up: st.classList.contains("up"), ready: st.classList.contains("ready"), boards });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
type Frames = ReturnType<typeof frames>;
const frames = () => (window as unknown as { __frames: { t: number; up: boolean; ready: boolean; boards: Record<string, [number, number, boolean, number | undefined]> }[] }).__frames;

/** The jumps after the reveal: a seen board that moved faster than 0.4 of the stage's width a second, measured over at least 80 ms (frames come in bunches on a busy machine, so one frame's dt says little). A board lowered on its wires peaks near a third of that; a snap is many times it.
 * A board on its wires is judged by the place it is lowered to, which may not move at all: how evenly the lowering is drawn is the browser's doing, not the page's. (A WebKit with no graphics chip, under load, draws
 * nothing for seconds, and its animations' clock runs up to 2.4 s behind and catches up in leaps: recorded on Dec 28.) A board put in place with no lowering, which was the fault, is judged by where it stands. */
function jumps(f: Frames, width: number): string[] {
  const at = f.findIndex((x) => x.up);
  const bad = new Set<string>();
  for (let i = Math.max(1, at); i < f.length; i++) {
    let j = i - 1;
    while (j > 0 && f[i]!.t - f[j]!.t < 80) j--;
    for (const [id, [x, nowY, seen, left]] of Object.entries(f[i]!.boards)) {
      const was = f[j]!.boards[id];
      const wires = was?.[3] !== undefined || left !== undefined;
      const y = wires ? nowY - (left ?? 0) : nowY;
      if (!was || id === "pass" || !(seen || was[2])) continue;
      const wasY = wires ? was[1] - (was[3] ?? 0) : was[1];
      const d = Math.hypot(x - was[0], y - wasY), dt = f[i]!.t - f[j]!.t;
      if (dt > 0 && d > 8 && d / dt > width * 0.004) bad.add(`${id} jumped ${Math.round(d)} px (from ${Math.round(wasY)} to ${Math.round(y)}${wires ? ", the place it is lowered to" : ""}) in ${Math.round(dt)} ms at frame ${i} (${f[i]!.ready ? "ready" : "not ready"})`);
    }
  }
  return [...bad];
}

/** `late`: how late the page's own script comes; "parted": only once the curtains have parted without it (its longest wait is over), whatever the machine's pace. */
async function slowScript(page: Page, late: number | "parted"): Promise<void> {
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  // the page's own script (the stage's mover) is late; the opening's own entry is not
  await page.route(/\/_astro\/.*\.js$/, async (route) => {
    if (!/HomeStage\.astro/.test(route.request().url())) {
      if (late === "parted") await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 60_000 }).catch(() => undefined);
      await new Promise((r) => setTimeout(r, late === "parted" ? 1_500 : late));
    }
    await route.continue().catch(() => undefined);
  });
  await page.addInitScript(() => sessionStorage.removeItem("stage-opened"));
  await page.addInitScript(record);
}

for (const late of [9_000, "parted"] as const) {
  test(`(touch) the page's script ${late === "parted" ? "later than the curtains wait" : `${late / 1000} s late`}: the curtains stay closed (or part and the set is lowered in), and no board jumps after the reveal`, async ({ page, viewport }) => {
    test.setTimeout(90_000);
    await slowScript(page, late);
    await page.goto("/", { waitUntil: "commit" });
    await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("draped") === true, undefined, { timeout: 30_000 });
    // closed cloth on the title card, before the set: the curtains stand across, the sign hangs in front of them
    const card = await page.evaluate(() => {
      const q = (s: string) => document.querySelector(s)!, st = getComputedStyle;
      return { up: q("#stage").classList.contains("up"), opacity: st(q(".drape.l")).opacity, frames: [...document.querySelectorAll(".drape.l > i")].map((i) => st(i).opacity), signAbove: Number(st(q(".sign")).zIndex) > Number(st(q(".drape.l")).zIndex) };
    });
    expect(card.up).toBe(false);
    await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector(".drape.l")!).opacity))).toBeGreaterThan(0.9); // (it fades in with the house)
    expect(card.frames, "the cloth is closed: of its painted frames the first shows").toEqual(["1", "0", "0", "0", "0"]);
    expect(card.signAbove).toBe(true);
    await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector(".tab.l")!).opacity)), "the tab curtains stand in front of the closed cloth").toBeGreaterThan(0.9);
    if (late !== "parted") {
      // the script is on its way: the curtains do not part before the stage has put every board in place
      await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 40_000 });
      expect(await page.evaluate(() => document.getElementById("stage")!.classList.contains("ready"))).toBe(true);
    }
    await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true && document.getElementById("stage")?.classList.contains("ready") === true, undefined, { timeout: 60_000 });
    await page.waitForTimeout(6_000); // the cloth is drawn up and the late boards are lowered
    const f = await page.evaluate(frames);
    expect(f.length, "frames were recorded").toBeGreaterThan(20);
    expect(jumps(f, viewport!.width)).toEqual([]);
    // drawn open: every frame of the cloth is gone, the tab curtains stand
    const end = () => page.evaluate(() => ({ cloth: [...document.querySelectorAll(".drape > i")].map((i) => getComputedStyle(i).opacity).join(""), tab: getComputedStyle(document.querySelector(".tab.l")!).opacity }));
    await expect.poll(end, { timeout: 15_000 }).toEqual({ cloth: "0".repeat(10), tab: "1" }); // (polled: when WebKit has drawn nothing for seconds it gives a finished fade's old value for a second more)
  });
}

test("(touch) when a picture never comes the curtains part anyway, and what is late is lowered on its wires", async ({ page, viewport }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  await page.addInitScript(() => sessionStorage.removeItem("stage-opened"));
  await page.addInitScript(record);
  await page.route(/\/_astro\/(sun|cloud\d)-[sl]\.[\w-]+\.webp$/, () => undefined); // never answered
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 45_000 });
  await page.waitForTimeout(6_000);
  expect(jumps(await page.evaluate(frames), viewport!.width)).toEqual([]);
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".drape > i")].map((i) => getComputedStyle(i).opacity).join(""))).toBe("0".repeat(10));
});

test("(touch) a turned window while the set loads: the curtains part on a set standing in its place", async ({ page, viewport }) => {
  test.setTimeout(90_000);
  await slowScript(page, 3_000);
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("draped") === true, undefined, { timeout: 30_000 });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 40_000 });
  await page.waitForTimeout(5_000);
  expect(jumps(await page.evaluate(frames), 844)).toEqual([]);
  void viewport;
});

test("(touch) a second visit in the tab: the short opening still closes and parts the curtains, with no board jumping", async ({ page, viewport }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  await page.addInitScript(record);
  await page.goto("/", { waitUntil: "load" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 45_000 });
  await page.goto("/about/", { waitUntil: "load" });
  await page.goto("/", { waitUntil: "load" });
  expect(await page.evaluate(() => document.getElementById("stage")!.classList.contains("quick"))).toBe(true);
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 45_000 });
  await page.waitForTimeout(4_000);
  expect(jumps(await page.evaluate(frames), viewport!.width)).toEqual([]);
});

test("(touch) a stylesheet that comes late: no curtain parts before it, and no board jumps after it", async ({ page, viewport }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(FIXTURE_NOW);
  await serveLive(page, FIXTURE_NOW);
  await page.route(/\/_astro\/stage\.[^/]*\.css$/, async (route) => { await new Promise((r) => setTimeout(r, 3_000)); await route.continue().catch(() => undefined); });
  await page.addInitScript(() => sessionStorage.setItem("stage-opened", "1"));
  await page.addInitScript(record);
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("stage")?.classList.contains("up") === true, undefined, { timeout: 45_000 });
  await page.waitForTimeout(3_000);
  expect(await page.evaluate(() => (window as unknown as { __early?: boolean }).__early ?? false)).toBe(false);
  expect(await page.locator('body link[rel="stylesheet"]').count()).toBe(0);
  expect(jumps(await page.evaluate(frames), viewport!.width)).toEqual([]);
});
