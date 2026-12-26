import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { HOURS, openAt } from "./stage-light-lib.ts";

// Boards are painted wood: opaque, always (Nathan, Dec 25; stage-light-2). For each board (every wave row, the town, the near and far ships, the
// clouds) at every hour, the board is drawn alone: once "bare" (the light taken off it: no opacity, filter or blend, only its own picture) on magenta, to find
// where its body is; then as it is, on magenta and on green. Inside its body (less a 3 px rim) the last two must be one picture: no colour behind may show
// through. A board turned half clear, or a veil that lets the next board show, fails here. The light is part of a board (in its subtree, or a filter on it);
// the ship's lit ports (lamps with a glow) and layers over the whole stage are taken off, as they never reveal what stands behind a board.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(600_000);

const BOARDS = ["#r-far-a", "#r-swell", "#r-chop-c", "#r-ship-swell", "#r-far-b", "#r-chop-b", "#r-breaker-a", "#r-breaker-b", "#r-foam", "#coast", ".far-ship.f0", ".far-ship.f1", "#b-ship", "#b-wake", "#b-bow", "#cloud0", "#cloud1", "#cloud2", "#cloud3", "#cloud4"];
const RIM = 3;
const OVER = "#stage .port,#stage .skies,#stage .flash,#stage .glow,#stage .frame,#stage .sign,#stage .pause,#stage .warm,#stage .gel";
type Img = { data: Buffer; w: number; h: number };

async function alone(page: Page, sel: string, bg: string, bare = false): Promise<Img> {
  const bareCss = bare ? `#stage .set *{opacity:1!important;filter:none!important;mix-blend-mode:normal!important;-webkit-mask-image:none!important;mask-image:none!important}` : "";
  const h = await page.addStyleTag({ content: `${OVER}{visibility:hidden!important}#stage .set>*:not(${sel}){visibility:hidden!important}#stage{background:${bg}!important}#stage::after{display:none!important}${bareCss}` });
  const png = await page.locator("#stage").screenshot({ animations: "disabled" });
  await h.evaluate((e) => (e as Element).remove());
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** The pixels well inside a board's body (found from its bare picture) at which the colour behind shows through. */
function probe(bare: Img, a: Img, b: Img): { seen: number; count: number } {
  const n = a.w * a.h;
  const body = new Uint8Array(n);
  for (let i = 0; i < n; i++) body[i] = Math.abs(bare.data[i * 3]! - 255) + bare.data[i * 3 + 1]! + Math.abs(bare.data[i * 3 + 2]! - 255) > 200 ? 1 : 0;
  let count = 0, seen = 0;
  for (let y = RIM; y < a.h - RIM; y++) for (let x = RIM; x < a.w - RIM; x++) {
    let ok = 1;
    for (let dy = -RIM; dy <= RIM && ok; dy++) for (let dx = -RIM; dx <= RIM; dx++) if (!body[(y + dy) * a.w + x + dx]) { ok = 0; break; }
    if (!ok) continue;
    seen++;
    const o = (y * a.w + x) * 3;
    if (Math.abs(a.data[o]! - b.data[o]!) + Math.abs(a.data[o + 1]! - b.data[o + 1]!) + Math.abs(a.data[o + 2]! - b.data[o + 2]!) > 30) count++;
  }
  return { seen, count };
}

for (const [width, hours] of [[390, HOURS], [1440, ["08:00", "16:20", "22:00"]]] as const) {
  test(`every board is opaque inside its edges at ${width} px (${hours.length} hours)`, async ({ browser }) => {
    const bad: string[] = [];
    for (const hour of hours) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await openAt(page, "", width, hour, false, "#stage .pause");
      for (const sel of BOARDS) {
        if (!(await page.locator(sel).first().evaluate((e) => getComputedStyle(e).display !== "none"))) continue;
        const bare = await alone(page, sel, "#ff00ff", true);
        const a = await alone(page, sel, "#ff00ff");
        const b = await alone(page, sel, "#00ff00");
        const { seen, count } = probe(bare, a, b);
        if (seen < 20) bad.push(`${hour} ${sel}: no body found (${seen} px)`); // a board that is drawn must have a body to test
        else if (count > 0.01 * seen) bad.push(`${hour} ${sel}: ${count} of ${seen} inner pixels show what is behind`); // a hair of painted rim (under 1 %) is let go
      }
      await ctx.close();
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });
}

// the kraken's boards, with an open incident (they are drawn only then)
test("every board of the kraken is opaque inside its edges, with an incident open", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await openAt(page, "", 390, "16:20", true, "#stage .pause");
  const ids = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#stage .set > .p")].filter((e) => e.dataset["depth"] === "3").map((e) => "#" + e.id));
  expect(ids.length).toBeGreaterThan(4);
  const bad: string[] = [];
  let found = 0;
  for (const sel of ids) {
    const bare = await alone(page, sel, "#ff00ff", true), a = await alone(page, sel, "#ff00ff"), b = await alone(page, sel, "#00ff00");
    const r = probe(bare, a, b);
    found += r.seen;
    if (r.seen >= 20 && r.count > 0.01 * r.seen) bad.push(`${sel}: ${r.count} of ${r.seen} inner pixels show what is behind`);
  }
  expect(found, "the kraken's boards were found").toBeGreaterThan(500);
  expect(bad, bad.join("\n")).toEqual([]);
  await ctx.close();
});
