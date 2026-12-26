// The newest sheet as a still, for readers with scripts off: Chromium opens the original single file with the whole sheet in
// view (a 1700 by 1290 window, the sheet's own size), waits until every sheet is analysed and the storm tracks are drawn, hides
// the zoom buttons, the corners and the ribbon, and photographs the top sheet. The same open page gives what the still view
// prints as text, all of it from the page's own functions and its own drawing: the date line, the synopsis, the service's
// indications, and the table of stations row by row as the sheet sets it. Called by ingest.mjs.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

export const STILL = { width: 1700, height: 1290, out: 1360, quality: 80 };

export async function still(file, dir) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: STILL.width, height: STILL.height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => document.documentElement.dataset.ready === "1" && document.documentElement.dataset.tracks != null, null, { timeout: 120_000 });
    await page.click("#whole");
    await page.addStyleTag({ content: "#zoom, .corner, #ribbon { display: none !important; }" });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const png = await page.locator("#stack .leaf").screenshot();
    const webp = await sharp(png).resize({ width: STILL.out }).webp({ quality: STILL.quality }).toBuffer();
    const name = "still.webp";
    writeFileSync(join(dir, name), webp);
    const { width, height } = await sharp(webp).metadata();
    const figures = await page.evaluate(() => {
      const i = leaves[0], hour = day.hours[i];
      const svg = document.querySelector("#stack .leaf svg");
      // the table of stations, as the sheet sets it: the texts right of the table's edge, line by line
      const lines = new Map();
      for (const t of svg.querySelectorAll("text")) {
        const x = Number(t.getAttribute("x")), y = Number(t.getAttribute("y"));
        if (!(x >= TX - 8) || !(y > 62) || t.classList.contains("fresh")) continue;
        if (!lines.has(y)) lines.set(y, []);
        lines.get(y).push(t);
      }
      const ids = new Map(day.stations.map((s) => [tableName(s), s.id]));
      const rows = [];
      for (const y of [...lines.keys()].sort((a, b) => a - b)) {
        const ts = lines.get(y);
        if (ts.length === 1 && ts[0].getAttribute("font-style") === "italic") rows.push({ district: ts[0].textContent.trim() });
        else if (ts.length === 6) {
          const name = ts[0].firstChild.textContent.trim();
          const station = name.replace(/^\*/, "");
          if (!ids.has(station)) throw new Error(`still: no station is named ${station}`);
          rows.push({ id: ids.get(station), station, missing: name.startsWith("*"), cells: ts.slice(1).map((t) => t.textContent.trim()) });
        } else throw new Error(`still: a table line at y=${y} with ${ts.length} texts`);
      }
      const reporting = day.stations.filter((s) => day.obs[s.id]?.[hour]);
      const syn = writeSynopsis(day, i);
      const fresh = svg.querySelector("text.fresh");
      return {
        hour,
        dateLine: dateLine(hour),
        label: svg.getAttribute("aria-label"),
        fresh: fresh ? fresh.textContent.trim() : null,
        sheets: leaves.length,
        stations: day.stations.length,
        reporting: reporting.length,
        tracks: Number(document.documentElement.dataset.tracks),
        synopsis: { head: syn.head, text: syn.text },
        indications: Object.values(day.forecast || {}).map((f) => ({ city: f.city, name: f.name, text: f.text })),
        rows,
      };
    });
    return { still: { src: name, width, height, bytes: webp.length }, ...figures };
  } finally {
    await browser.close();
  }
}
