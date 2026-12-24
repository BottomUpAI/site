// node shoot.mjs --out DIR [--browser chromium|firefox|webkit] [--width 390] [--scheme light|dark]
//   [--reduced] [--only a,b] [--time ISO] [--viewport-only]
// Photographs every page in pages.mjs (full length) against the four servers from serve-all.sh,
// with the live feeds answered from the pictures' fixtures as of the day in --time.
import { mkdirSync } from "node:fs";
import { chromium, firefox, webkit } from "@playwright/test";
import { PAGES, SITES } from "./pages.mjs";
import { serveLive } from "../../sites/apex/tests/e2e/live-fixtures.ts";

const a = process.argv.slice(2);
const opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const out = opt("out"), browserName = opt("browser", "chromium"), width = +opt("width", 390);
const scheme = opt("scheme", "light"), only = opt("only", "")?.split(",").filter(Boolean);
const time = new Date(opt("time", "2026-12-24T17:30:00-05:00"));
const reduced = a.includes("--reduced"), viewportOnly = a.includes("--viewport-only");
mkdirSync(out, { recursive: true });
const b = await { chromium, firefox, webkit }[browserName].launch();
const ctx = await b.newContext({ viewport: { width, height: width >= 768 ? 900 : 800 }, colorScheme: scheme, reducedMotion: reduced ? "reduce" : "no-preference", deviceScaleFactor: 1, hasTouch: width < 768 });
for (const [name, site, path] of PAGES) {
  if (only?.length && !only.includes(name)) continue;
  const p = await ctx.newPage();
  await p.clock.setFixedTime(time);
  await serveLive(p, time, "pictures");
  await p.goto(`http://localhost:${SITES[site]}${path}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: !viewportOnly });
  await p.close();
}
await b.close();
