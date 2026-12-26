import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";

// Six notes on the painted stage, each held by a test that fails on the page as it was:
//  1 open sea from the quay to the footlights: no row of stones, no sand, no bare base colour;
//  2 every hung board has the same ring and its wire ends in it;
//  3 the town's cut side is out of sight at every width;
//  5 a wire is at its own board's depth: wherever it crosses another board it is in front exactly when its own board is;
//  6 tab curtains: behind the valance, a foot on the boards, clear of the sign, the pause button and the town's side.
// (The sun's height and the light by the minute are unit tests: tests/unit/stage.test.ts.)
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(300_000);

const WIDTHS = [320, 390, 820, 1180, 1440, 2560];

/** Home at the given hour (New York, Dec 25 unless `at` says another), the stage held still (the remembered pause: one pose, the same every time). */
async function open(page: Page, width: number, o: { at?: Date; still?: boolean } = {}): Promise<void> {
  const now = o.at ?? FIXTURE_NOW;
  await page.clock.setFixedTime(now);
  if (o.still !== false) await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await serveLive(page, now);
  await page.route("**/live/v1/incidents.json", (r) => {
    const j = snapshots(now)["incidents"] as Record<string, unknown>;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...j, open: 0, at: new Date(+now - 300000).toISOString() }) });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].filter((i) => !i.hasAttribute("data-srcset") && i.src !== "").every((i) => i.complete));
  await page.addStyleTag({ content: `#stage *,#stage{transition:none!important;animation:none!important}` });
}

test("note 1: no row of stones, no sand, no calm strip in the markup or on the network", async ({ page }) => {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  await open(page, 1440);
  const html = await page.content();
  expect(html).not.toMatch(/surf-line|calm-strip|id="r-surf"|id="r-calm"/);
  expect(seen.filter((u) => /surf-line|calm-strip/.test(u))).toEqual([]);
});

// A bare base colour is the flat fill under a row's picture (or the stage's own backdrop) showing where no picture covers it. Painted magenta
// here, then looked for over the whole stage, at several poses of the sea's motion (the rows' cams), widths and hours.
for (const width of WIDTHS) {
  test(`note 1: no flat base colour shows anywhere on the sea at ${width}, over the rows' whole motion`, async ({ page }) => {
    await open(page, width, { still: false });
    await page.addStyleTag({ content: `.fill{background:#ff00ff!important}.stage{background:#00ff00!important}.scene{background:#00ffff!important}#stage .gel,#stage .warm,#stage::after{display:none!important}.sky{opacity:1!important}.row,.row *{filter:none!important}` });
    const stage = page.locator("#stage");
    let worst = 0;
    for (const t of [0, 9, 17, 26, 38, 51, 64, 77, 90]) {
      await page.evaluate((t) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 0, t } })), t);
      await page.waitForTimeout(60);
      const png = await stage.screenshot({ animations: "disabled" });
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      let bad = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
        if ((r > 230 && g < 40 && b > 230) || (r < 20 && g > 230 && b < 20) || (r < 20 && g > 230 && b > 230)) bad++;
      }
      worst = Math.max(worst, bad);
      if (bad > 6) await sharp(png).toFile(`test-results/bare-base-${width}-${t}.png`);
      void info;
    }
    expect(worst).toBeLessThanOrEqual(6); // a few antialiased pixels at a sawn edge, not a band
  });
}

test("note 2: every hung board hangs by the same ring, and its wire ends in it", async ({ page }) => {
  await open(page, 1440, { still: false });
  // the gull is out only for part of the clock: put the page's clock at its time
  await page.evaluate(() => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 0, t: 75 } })));
  await page.waitForTimeout(100);
  const rows = await page.evaluate(() => {
    const out: { id: string; ringW: number; ringH: number; su: number; wireDx: number; wireEndIn: boolean; ringOnBoard: boolean; ringSrc: string }[] = [];
    const su = document.getElementById("stage")!.clientWidth > 640 ? 6.4 : document.getElementById("stage")!.clientWidth / 100;
    for (const id of ["sun", "moon", "cloud0", "cloud1", "cloud2", "cloud3", "cloud4", "gull"]) {
      const b = document.getElementById(id)!;
      b.hidden = false;
      const ring = b.querySelector<HTMLImageElement>(".rig .ring")!;
      const wire = b.querySelector<HTMLElement>(".rig .wire")!;
      const rr = ring.getBoundingClientRect(), wr = wire.getBoundingClientRect(), br = b.getBoundingClientRect();
      out.push({
        id,
        ringW: rr.width,
        ringH: rr.height,
        su,
        wireDx: Math.abs(wr.left + wr.width / 2 - (rr.left + rr.width / 2)),
        wireEndIn: wr.bottom > rr.top + rr.height * 0.2 && wr.bottom < rr.bottom - rr.height * 0.2, // the wire's lower end is inside the loop, not above or below it
        ringOnBoard: rr.bottom > br.top && rr.top < br.top + br.height * 0.3 && rr.left >= br.left - 1 && rr.right <= br.right + 1, // the ring sits on the board's top edge, within it
        ringSrc: ring.currentSrc,
      });
    }
    return out;
  });
  expect(rows.length).toBe(8);
  for (const r of rows) {
    expect(r.ringW, `${r.id} ring width`).toBeCloseTo(rows[0]!.ringW, 0);
    expect(Math.abs(r.ringW / r.su - 1.9), `${r.id} ring is 1.9 u wide`).toBeLessThan(0.12);
    expect(r.wireDx, `${r.id} wire at the ring's middle`).toBeLessThan(1.5);
    expect(r.wireEndIn, `${r.id} wire ends in the ring`).toBe(true);
    expect(r.ringOnBoard, `${r.id} ring on the board's top edge`).toBe(true);
    expect(r.ringSrc).toMatch(/ring/);
  }
});

for (const width of [390, 820, 1180, 1440]) {
  test(`note 5: a wire stands at its own board's depth wherever it crosses another board (${width})`, async ({ page }) => {
    await open(page, width, { still: false });
    await page.addStyleTag({ content: `#stage .set,#stage .set *{pointer-events:auto!important}` });
    let crossings = 0;
    const seenPairs = new Set<string>();
    for (let t = 0; t < 290; t += 5) {
      await page.evaluate((t) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 0, t } })), t);
      await page.waitForTimeout(25);
      const found = await page.evaluate(() => {
        const ids = ["sun", "moon", "cloud0", "cloud1", "cloud2", "cloud3", "cloud4", "gull"];
        const out: { wire: string; board: string; wireFront: boolean }[] = [];
        for (const wid of ids) {
          const wb = document.getElementById(wid)!;
          if (wb.hidden) continue;
          const wire = wb.querySelector<HTMLElement>(".rig .wire")!;
          const wr = wire.getBoundingClientRect();
          const stageR = document.getElementById("stage")!.getBoundingClientRect();
          for (const bid of ids) {
            if (bid === wid) continue;
            const bb = document.getElementById(bid)!;
            if (bb.hidden) continue;
            const art = bb.querySelector<HTMLElement>(":scope > div")!;
            const ar = art.getBoundingClientRect();
            const x = wr.left + wr.width / 2;
            const top = Math.max(ar.top, wr.top, stageR.top + 1), bottom = Math.min(ar.bottom, wr.bottom, stageR.bottom - 1);
            if (x < ar.left || x > ar.right || bottom - top < 3) continue;
            const y = (top + bottom) / 2;
            const stack = document.elementsFromPoint(x, y);
            const iw = stack.indexOf(wire), ib = stack.findIndex((e) => art.contains(e));
            if (iw < 0 || ib < 0) continue;
            out.push({ wire: wid, board: bid, wireFront: iw < ib });
          }
        }
        return out;
      });
      for (const f of found) {
        crossings++;
        seenPairs.add(`${f.wire}/${f.board}`);
        const order = ["sun", "moon", "cloud0", "cloud1", "cloud2", "cloud3", "cloud4", "gull"];
        const expected = order.indexOf(f.wire) > order.indexOf(f.board); // a later plane is in front
        expect(f.wireFront, `${f.wire}'s wire over ${f.board} at t=${t}`).toBe(expected);
      }
    }
    // the sign's two wires are its own (children of the sign): the sign stands in front of every hung plane, so they do too
    const zs = await page.evaluate(() => ({ sign: Number(getComputedStyle(document.querySelector(".sign")!).zIndex), hung: ["sun", "moon", "cloud0", "cloud1", "cloud2", "cloud3", "cloud4", "gull"].map((id) => Number(getComputedStyle(document.getElementById(id)!).zIndex)), wire: getComputedStyle(document.querySelector(".sign .wire")!).position }));
    expect(zs.sign).toBeGreaterThan(Math.max(...zs.hung));
    expect(zs.wire).toBe("absolute");
    expect(crossings).toBeGreaterThan(20); // the test really saw wires cross boards
    expect(seenPairs.size).toBeGreaterThanOrEqual(4); // five before the middle cloud moved clear of the sign's lead (stage-sign): fewer of the wires meet other boards
  });
}

// The town's cut side. Drawn with and without the outermost 3 % of the board on that side: the two pictures must be the same, pixel for pixel.
for (const width of WIDTHS) {
  test(`note 3: the town's cut side is out of sight at ${width}`, async ({ page }) => {
    await open(page, width);
    const stage = page.locator("#stage");
    const a = await stage.screenshot({ animations: "disabled" });
    const cutIsLeft = await page.evaluate(() => {
      const c = document.getElementById("coast")!;
      const mirrored = getComputedStyle(c).transform !== "none" && new DOMMatrix(getComputedStyle(c).transform).a < 0;
      // the art is cut on its own right; a mirrored board shows that side on the left. Clip 3 % off the cut side, in the board's own frame.
      c.style.clipPath = "inset(0 3% 0 0)";
      return mirrored;
    });
    await page.waitForTimeout(60);
    const b = await stage.screenshot({ animations: "disabled" });
    const [ra, rb] = await Promise.all([sharp(a).ensureAlpha().raw().toBuffer(), sharp(b).ensureAlpha().raw().toBuffer()]);
    let diff = 0;
    for (let i = 0; i < ra.length; i += 4) if (Math.abs(ra[i]! - rb[i]!) + Math.abs(ra[i + 1]! - rb[i + 1]!) + Math.abs(ra[i + 2]! - rb[i + 2]!) > 12) diff++;
    expect(diff).toBe(0);
    expect(cutIsLeft).toBe(true); // mirrored: the town runs off the left of the set
  });
}

test("note 3: the lit windows stand on the mirrored town's own houses (they are children of the flipped board)", async ({ page }) => {
  await open(page, 1440);
  const r = await page.evaluate(() => {
    const c = document.getElementById("coast")!;
    return { flipped: new DOMMatrix(getComputedStyle(c).transform).a < 0, windowsInside: !!c.querySelector(".windows") };
  });
  expect(r).toEqual({ flipped: true, windowsInside: true });
});

for (const width of WIDTHS) {
  test(`note 6: tab curtains at ${width}: behind the valance, a foot on the boards, at the opening's edges, clear of the sign and the pause button`, async ({ page }) => {
    await open(page, width);
    const g = await page.evaluate(() => {
      const rc = (e: Element) => e.getBoundingClientRect();
      const stage = document.getElementById("stage")!;
      const sr = rc(stage);
      const L = stage.querySelector(".tab.l")!, R = stage.querySelector(".tab.r")!;
      const val = stage.querySelector(".tiles.v")!, foot = stage.querySelector(".tiles.f")!;
      const title = rc(stage.querySelector(".sign > img")!), pause = rc(document.getElementById("pause")!);
      const set = rc(stage.querySelector(".set")!);
      const behind = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return {
        L: rc(L).toJSON(), R: rc(R).toJSON(), stage: sr.toJSON(), title: title.toJSON(), pause: pause.toJSON(), set: set.toJSON(),
        behindValance: behind(L, val) && behind(R, val), behindFoot: behind(L, foot) && behind(R, foot),
        zL: getComputedStyle(L).zIndex, mirroredR: new DOMMatrix(getComputedStyle(R).transform).a < 0,
        titleZ: getComputedStyle(stage.querySelector(".sign")!).zIndex, frameZ: getComputedStyle(stage.querySelector(".frame")!).zIndex, valBottom: rc(val.querySelector("img")!).bottom, footTop: rc(foot.querySelector("img")!).top,
        su: Math.min(sr.width / 100, 6.4),
      };
    });
    const su = g.su;
    expect(g.behindValance).toBe(true); // hung from behind the big valance
    expect(g.behindFoot).toBe(true); // its foot stands behind the lamps of the footlights, on the boards
    expect(g.mirroredR).toBe(true);
    // from under the valance to the floor
    for (const c of [g.L, g.R]) {
      expect(c.top).toBeLessThanOrEqual(g.stage.top + 3 * su);
      expect(c.bottom).toBeGreaterThanOrEqual(g.footTop + 2 * su);
      expect(c.bottom).toBeLessThanOrEqual(g.stage.bottom - 2 * su); // rests on the planks, not on the floor of the window
    }
    // beside the sign: the curtains' boxes stand clear of the picture's (the sign hangs under the frame, z below it, so it must not reach under the cloth); clear of the pause button
    expect(g.L.right).toBeLessThanOrEqual(g.title.left);
    expect(g.R.left).toBeGreaterThanOrEqual(g.title.right);
    expect(Number(g.titleZ)).toBeLessThan(Number(g.frameZ));
    expect(g.pause.left >= g.R.right - 0.5 || g.pause.right <= g.R.left + 0.5 || g.pause.bottom <= g.R.top).toBe(true);
    // they stand at the opening's edges, and the opening is the window's width up to 1600 px
    expect(Math.abs(g.L.left - (g.set.left - 0.5 * su))).toBeLessThan(1);
    expect(Math.abs(g.R.right - (g.set.right + 0.5 * su))).toBeLessThan(1);
    expect(Math.abs(g.set.width - Math.min(g.stage.width, 250 * su))).toBeLessThan(1);
    // drawn at the painting's own ratio (never squeezed): 269 x 1525
    expect(Math.abs(g.L.width / g.L.height - 269 / 1525)).toBeLessThan(0.004);
    expect(g.L.width / su).toBeGreaterThan(18);
  });
}
