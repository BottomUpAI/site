import { expect, test } from "@playwright/test";
import { EDGES, HOURS, OBJECTS, measureEdges, measureObject, openAt } from "./depth-light-lib.ts";

// Light by depth (Nathan, Dec 25: "the boards at different depths ... blend together"). Between each pair of neighbouring depths, along the
// nearer row's crest, the colour just above and just below differ by at least a floor, in OKLab (dE), at the sunrise light, noon, golden hour,
// the sunset and after, and at night; and the town and the ship stand out from what is behind them. The floors are set from tools/depth-light.mts:
// on the stage before this light the far pairs (sky / far-a .. ship-swell / far-b) came to 0.4 to 3.6 and the town fell to 5.2 at night; now
// they hold the floors below. A still stage (the remembered pause), the frame, the title and the hung boards taken off: only the sea, the town and the ship are measured.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(300_000);

const FAR = new Set(["sky / far-a", "far-a / swell", "swell / chop-c", "chop-c / ship-swell", "ship-swell / far-b"]);
const FLOOR = { far: 1.8, near: 3.0, town: 8, ship: 8 } as const;

for (const width of [390, 1440]) {
  test(`every depth stands apart from its neighbours at ${width} px, at every hour of the day`, async ({ browser }) => {
    const low: string[] = [];
    for (const hour of HOURS) {
      const page = await (await browser.newContext()).newPage();
      await openAt(page, "", width, hour);
      const e = await measureEdges(page);
      for (const [name] of EDGES) {
        const floor = FAR.has(name) ? FLOOR.far : FLOOR.near;
        if (!(e[name]!.dE * 100 >= floor)) low.push(`${hour} ${name}: ${(e[name]!.dE * 100).toFixed(1)} < ${floor}`);
      }
      for (const [name, sel] of OBJECTS) {
        const d = await measureObject(page, sel);
        const floor = name === "town" ? FLOOR.town : FLOOR.ship;
        if (!(d.dE * 100 >= floor)) low.push(`${hour} ${name} vs behind: ${(d.dE * 100).toFixed(1)} < ${floor}`);
      }
      await page.context().close();
    }
    expect(low).toEqual([]);
  });
}

test("the beast stands out from the sea behind him, with an incident open", async ({ browser }) => {
  const low: string[] = [];
  for (const hour of ["12:00", "16:40", "22:00"]) {
    const page = await (await browser.newContext()).newPage();
    await openAt(page, "", 1440, hour, true);
    const d = await measureObject(page, "#b-head,#b-grip-front,#b-grip-back,#b-curl-r,#b-coil-front,#b-coil-back,#b-sailor");
    if (!(d.dE * 100 >= 12)) low.push(`${hour} beast vs behind: ${(d.dE * 100).toFixed(1)} < 12`);
    await page.context().close();
  }
  expect(low).toEqual([]);
});

test("no filter on the sea, and nothing blended over the whole stage", async ({ page }) => {
  await openAt(page, "", 1180, "16:40");
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>("#stage *")) {
      const c = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      const big = r.width * r.height > 300 * 300;
      if (e.closest(".row") && c.filter !== "none") out.push(`filter on a row: ${e.className}`);
      if (big && c.mixBlendMode !== "normal") out.push(`blend over a big layer: ${e.className}`);
      if (big && !e.closest(".frame") && !e.closest(".sky") && !e.closest(".hang") && c.filter !== "none" && e.id !== "coast") out.push(`filter on a big layer: ${e.id || e.className}`);
    }
    return out;
  });
  expect(bad).toEqual([]);
});
