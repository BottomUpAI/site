import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { FIXTURE_NOW, serveLive, snapshots } from "./live-fixtures";

// Everything on the stage stands IN water: the base of every object (the foot of the hull and her stick, the foot of the town, the
// bottom and the sawn ends of each arm, the head, the rings of churned water) must be behind a board in front of it. Proved with
// pixels: for each object, the pixels of its picture's edge that are cut ends (a probe) are drawn alone, the boards in front of it
// are drawn alone, and no probe pixel may lie where nothing is in front. Over the ship's whole roll and drag, every position of the
// puppet, and the four widths.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(900_000);

// Probes: the parts of a picture's edge that are cut ends (not just where a curve touches its box): the foot, and for the arms the
// sawn root end, for the rings of water their sawn sides.
const BOT = "inset(calc(100% - 4px) 0 0 0)";
const SIDES_LOW = "polygon(0 40%, 4px 40%, 4px calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 40%, 100% 40%, 100% 100%, 0 100%)";
const PROBES: Record<string, string> = {
  "b-ship": "inset(90% 0 0 0)", // the hull's foot and her stick
  coast: "inset(95% 0 0 0)",
  "far-ship": "inset(88% 0 0 0)",
  "b-wake": BOT,
  "b-bow": BOT,
  "b-curl-r": BOT,
  "b-grip-back": `polygon(calc(100% - 4px) 0, 100% 0, 100% 100%, calc(100% - 4px) 100%)`, // the root, which goes behind his head
  "b-grip-front": `polygon(calc(100% - 4px) 0, 100% 0, 100% 100%, calc(100% - 4px) 100%)`,
  "b-head": BOT,
  "b-coil-back": BOT,
  "b-sailor": "inset(92% 0 0 0)",
  "b-coil-front": BOT, // its two ends lie on the coil's own legs, as one arm
  "b-eyes": BOT,
  "b-churn-head": SIDES_LOW,
  "b-churn-grip": SIDES_LOW,
  "b-churn-curl": SIDES_LOW,
};

async function setUp(page: Page, width: number) {
  const now = FIXTURE_NOW;
  await page.clock.setFixedTime(now);
  await serveLive(page, now);
  await page.route("**/live/v1/incidents.json", (r) => {
    const j = snapshots(now)["incidents"] as Record<string, unknown>;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ...j, open: 1, at: new Date(+now - 300000).toISOString() }) });
  });
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/", { waitUntil: "networkidle" });
  // freeze: transitions, filters and blends are the look's, not the geometry's
  await page.addStyleTag({
    content: `#stage *{transition:none!important;animation:none!important;filter:none!important;mix-blend-mode:normal!important}
      #stage::after{display:none!important}
      html,body,.scene,.stage{background:transparent!important}
      #stage.iso *{visibility:hidden!important} #stage.iso .iso-show{visibility:visible!important}`,
  });
  await page.evaluate(() => {
    document.querySelectorAll("#stage .set > .far-ship").forEach((e) => e.setAttribute("data-tid", `far-ship`));
  });
}

type Reg = { id: string; z: number; shown: boolean; idx: number };
async function register(page: Page): Promise<Reg[]> {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLElement>("#stage .set > .p, #stage .set > .row, #stage .set > .coast, #stage .set > .far-ship")];
    els.forEach((e, i) => (e.dataset["ridx"] = String(i)));
    return els.map((e, i) => ({ id: e.id || e.dataset["tid"] || "?", z: Number(getComputedStyle(e).zIndex), shown: getComputedStyle(e).visibility !== "hidden", idx: i }));
  });
}
let DIMS = { w: 0, h: 0 };
const raw = async (buf: Buffer) => {
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  DIMS = { w: r.info.width, h: r.info.height };
  return r.data;
};

async function shot(page: Page, show: number[], probe?: { idx: number; clip: string }) {
  await page.evaluate(
    ({ show, probe }) => {
      const stage = document.getElementById("stage")!;
      stage.classList.add("iso");
      stage.querySelectorAll(".iso-show").forEach((e) => e.classList.remove("iso-show"));
      const all = [...document.querySelectorAll<HTMLElement>("#stage .set > [data-ridx]")];
      for (const e of all) {
        const i = Number(e.dataset["ridx"]);
        if (show.includes(i) || probe?.idx === i) e.querySelectorAll("img, .fill").forEach((n) => n.classList.add("iso-show"));
      }
      document.querySelectorAll<HTMLElement>("#stage img").forEach((n) => (n.style.clipPath = ""));
      if (probe) {
        const img = all[probe.idx]!.querySelector<HTMLElement>("img.pi, img.rw, img")!;
        // only the board's own picture, not its ports
        all[probe.idx]!.querySelectorAll("img, .fill").forEach((n) => n.classList.remove("iso-show"));
        img.classList.add("iso-show");
        img.style.clipPath = probe.clip;
      }
    },
    { show, probe },
  );
  const box = await page.locator("#stage").boundingBox();
  return page.screenshot({ clip: box!, omitBackground: true });
}

async function check(page: Page, label: string, onBad?: (id: string, w: number, h: number, mask: Buffer) => Promise<void>): Promise<string[]> {
  const reg = await register(page);
  const bad: string[] = [];
  for (const r of reg) {
    const clip = PROBES[r.id];
    if (!clip || !r.shown) continue;
    const front = reg.filter((o) => o.z > r.z && o.shown).map((o) => o.idx);
    const probe = await raw(await shot(page, [], { idx: r.idx, clip }));
    const cover = await raw(await shot(page, front));
    let n = 0, lost = 0;
    const mark = Buffer.alloc(probe.length);
    for (let i = 3; i < probe.length; i += 4) {
      if (probe[i]! > 128) {
        n++;
        if (cover[i]! < 128) {
          lost++;
          mark[i - 3] = 255;
          mark[i] = 255;
        }
      }
    }
    if (lost > Math.max(8, n * 0.004) && onBad) await onBad(`${r.id}-${label.replace(/\W+/g, "_")}`, DIMS.w, DIMS.h, mark);
    if (n > 0 && lost > Math.max(8, n * 0.004)) bad.push(`${label}: ${r.id} has ${lost} of ${n} edge pixels with nothing in front`);
  }
  await page.evaluate(() => document.getElementById("stage")!.classList.remove("iso"));
  return bad;
}

const STATES = (wide: boolean) => {
  const ps = wide ? [0.55, 1] : [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
  const ts = wide ? [1.75, 5.25] : [0, 1.75, 5.25]; // the ship's roll: level, one way, the other
  return [...ps.flatMap((p) => ts.map((t) => ({ p, t, eyes: 0 }))), { p: 0, t: 1.75, eyes: 1 }, { p: 0, t: 4, eyes: 0.5 }];
};

for (const width of [320, 390, 820, 1180, 1440]) {
  test(`every base stands behind a board in front of it, at ${width}`, async ({ page }) => {
    await setUp(page, width);
    // wait for the beast's pictures
    await page.evaluate(() => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 1, t: 0 } })));
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].every((i) => i.complete && i.naturalWidth > 0), undefined, { timeout: 15000 });
    const bad: string[] = [];
    for (const s of STATES(width > 500)) {
      await page.evaluate((d) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: d })), s);
      await page.waitForTimeout(60);
      bad.push(...(await check(page, `P ${s.p} t ${s.t} eyes ${s.eyes}`, async (name, w, h, mark) => {
        if (!process.env["STAGE_DEBUG"]) return;
        await sharp(mark, { raw: { width: w, height: h, channels: 4 } }).png().toFile(`/tmp/stage-debug/${name}.png`);
      })));
    }
    expect(bad).toEqual([]);
  });
}

// No straight edge along his base. Where the head meets the water the line it ends in must be wavy. The head is drawn with and without
// itself; along the lowest of what shows of it, in every stretch of 5.3 u (32 px on the full-size stage) the line must rise or fall by
// at least 0.65 u (4 px): a calm band across him is flat to within two or three. Fully up, over the roll and drag of every row.
const TS = [0, 1.3, 2.9, 4.4, 6.1, 8.2, 11, 15.5, 23, 31, 44, 63];
/** For each column, the lowest row where the picture with the head differs from the one without (-1: none). */
const bottoms = (a: Buffer, b: Buffer, w: number, h: number): number[] => {
  const differs = (x: number, y: number) => [0, 1, 2].reduce((n, c) => n + Math.abs(a[(y * w + x) * 4 + c]! - b[(y * w + x) * 4 + c]!), 0) >= 40;
  return Array.from({ length: w }, (_, x) => {
    let y = h - 1;
    while (y >= 0 && !differs(x, y)) y--;
    return y;
  });
};
/** Where a stretch of `win` columns of the line rises or falls by less than `min`. */
const straightAt = (line: number[], win: number, min: number): number | undefined => {
  for (let x = 0; x + win <= line.length; x++) {
    const part = line.slice(x, x + win);
    if (part.includes(-1)) continue;
    if (Math.max(...part) - Math.min(...part) < min) return x;
  }
  return undefined;
};

for (const width of [320, 390, 820, 1180, 1440]) {
  test(`his base is a wavy line, never a straight one, at ${width}`, async ({ page }) => {
    await setUp(page, width);
    await page.evaluate(() => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: { p: 1, t: 0 } })));
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].every((i) => i.complete && i.naturalWidth > 0), undefined, { timeout: 15000 });
    const su = Math.min(width / 100, 6);
    const bad: string[] = [];
    for (const p of [0.7, 0.85, 1]) {
      for (const t of TS) {
        await page.evaluate((d) => document.getElementById("stage")!.dispatchEvent(new CustomEvent("stage:pose", { detail: d })), { p, t });
        await page.waitForTimeout(40);
        const box = (await page.locator("#b-head img").first().boundingBox())!;
        const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.width, width - box.x), height: box.height };
        const seen = await raw(await page.screenshot({ clip }));
        const { w, h } = DIMS;
        await page.evaluate(() => (document.getElementById("b-head")!.style.visibility = "hidden"));
        const without = await raw(await page.screenshot({ clip }));
        await page.evaluate(() => (document.getElementById("b-head")!.style.visibility = "visible"));
        const line = bottoms(seen, without, w, h);
        // a line that is not there proves nothing: some of his head must show (hidden or fully covered, the check would pass on nothing)
        if (line.filter((y) => y >= 0).length < w * 0.25) bad.push(`P ${p} t ${t}: too little of his head shows to judge its base`);
        const at = straightAt(line, Math.round(5.3 * su), Math.max(2, Math.floor(0.65 * su + 0.2)));
        if (at !== undefined) bad.push(`P ${p} t ${t}: his base runs straight for ${Math.round(5.3 * su)} px from column ${at}`);
      }
    }
    expect(bad).toEqual([]);
  });
}
