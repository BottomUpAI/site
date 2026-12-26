import { expect, test } from "@playwright/test";
import { EDGES, HOURS, measureEdges, openAt } from "./stage-light-lib.ts";

// Neighbouring rows of the sea stay distinct (stage-light-2): across each crest the colour just above (the row behind) and just below (the row in front)
// differ by a floor in OKLab (dE x 100), at seven hours, on a phone and a wide window. The floors are set from tools/edges.mts: on the stage with the earlier
// lighting (Part A) the weakest crests came to 0.4 (ship-swell / far-b at 17:00), 0.5, 0.6; every crest now holds the floor below. A still stage, the frame, the sign and the hung boards taken off.
test.skip(process.env["LOOK"] !== "chart", "the stage is the chart look's");
test.setTimeout(300_000);

const FLOOR = 1.0; // the sky's own edge (sky / far-a) depends on the painted backdrop and is judged by eye
for (const width of [390, 1440]) {
  test(`every crest keeps a step of colour from the row behind at ${width} px, at seven hours`, async ({ browser }) => {
    const low: string[] = [];
    for (const hour of HOURS) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await openAt(page, "", width, hour);
      const e = await measureEdges(page);
      for (const [name] of EDGES.slice(1)) if (!(e[name]!.dE * 100 >= FLOOR)) low.push(`${hour} ${name}: ${(e[name]!.dE * 100).toFixed(1)} < ${FLOOR}`);
      await ctx.close();
    }
    expect(low, low.join("\n")).toEqual([]);
  });
}
