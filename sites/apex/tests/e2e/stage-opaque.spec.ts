import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { HOURS, openAt } from "./stage-light-lib.ts";

// Boards are painted wood: opaque, always (Nathan, Dec 25; stage-light-2). For each board (every wave row, the town, the near and far ships, the
// clouds) at every hour: the board is drawn alone on a loud magenta, then alone on a loud green; inside its own edges (its pixels, less a 3 px rim)
// the two must be the same picture. Any pixel where the colour behind shows through is a fault. The light itself belongs to a board (it is inside
// the board's subtree or clipped to its shape), so it is part of the picture; layers over the whole stage are taken off as they never reveal what is behind a board.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(600_000);

const BOARDS = ["#r-far-a", "#r-swell", "#r-chop-c", "#r-ship-swell", "#r-far-b", "#r-chop-b", "#r-breaker-a", "#r-breaker-b", "#r-foam", "#coast", ".far-ship.f0", ".far-ship.f1", "#b-ship", "#cloud0", "#cloud1", "#cloud2", "#cloud3", "#cloud4"];
const RIM = 3;
const ALL = "#stage .skies,#stage .flash,#stage .glow,#stage .frame,#stage .sign,#stage .pause,#stage .warm,#stage .gel,#stage .bt,#stage .windows";

async function alone(page: import("@playwright/test").Page, sel: string, bg: string) {
  const h = await page.addStyleTag({ content: `${ALL}{visibility:hidden!important}#stage .set>*:not(${sel}){visibility:hidden!important}#stage{background:${bg}!important}#stage::after{display:none!important}` });
  const png = await page.locator("#stage").screenshot({ animations: "disabled" });
  await h.evaluate((e) => e.remove());
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

for (const width of [390, 1440]) {
  test(`every board is opaque inside its edges at ${width} px, at seven hours`, async ({ browser }) => {
    const bad: string[] = [];
    for (const hour of width === 390 ? HOURS : ["08:00", "16:20", "22:00"]) {
      const page = await (await browser.newContext()).newPage();
      await openAt(page, "", width, hour, false, "#stage .pause");
      for (const sel of BOARDS) {
        if (!(await page.locator(sel).first().evaluate((e) => getComputedStyle(e).display !== "none"))) continue;
        const a = await alone(page, sel, "#ff00ff");
        const b = await alone(page, sel, "#00ff00");
        const n = a.w * a.h;
        const inside = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          // how much of the colour behind shows at this pixel: the two pictures differ by 765 (255 x 3) where the board is not there at all, by 0 where it is solid
          const see = Math.abs(a.data[i * 3]! - b.data[i * 3]!) + Math.abs(a.data[i * 3 + 1]! - b.data[i * 3 + 1]!) + Math.abs(a.data[i * 3 + 2]! - b.data[i * 3 + 2]!);
          inside[i] = see < 200 ? 1 : 0; // the board's own pixels (its soft rim is let go by the 3 px erosion below)
        }
        // erode by RIM px (a square), what is left is well inside the board
        let count = 0, seen = 0;
        for (let y = RIM; y < a.h - RIM; y++) for (let x = RIM; x < a.w - RIM; x++) {
          let ok = 1;
          for (let dy = -RIM; dy <= RIM && ok; dy++) for (let dx = -RIM; dx <= RIM; dx++) if (!inside[(y + dy) * a.w + x + dx]) { ok = 0; break; }
          if (!ok) continue;
          seen++;
          const o = (y * a.w + x) * 3;
          if (Math.abs(a.data[o]! - b.data[o]!) + Math.abs(a.data[o + 1]! - b.data[o + 1]!) + Math.abs(a.data[o + 2]! - b.data[o + 2]!) > 30) count++;
        }
        if (seen < 20 && !sel.startsWith("#cloud") && !sel.startsWith(".far")) bad.push(`${hour} ${sel}: nothing of it found (${seen})`);
        if (count > 0.01 * seen) bad.push(`${hour} ${sel}: ${count} of ${seen} inner pixels show what is behind`);
      }
      await page.close();
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });
}
