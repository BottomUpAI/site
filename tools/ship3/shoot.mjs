// node shoot.mjs --out DIR [--browser chromium|firefox|webkit] [--width 390] [--scheme light|dark]
//   [--reduced] [--only a,b] [--time ISO] [--viewport-only]
// Photographs every page in pages.mjs (full length) against the four servers from serve-all.sh,
// with the live feeds answered from the pictures' fixtures as of the day in --time.
import { mkdirSync } from "node:fs";
import { chromium, firefox, webkit } from "@playwright/test";
import { PAGES, SITES } from "./pages.mjs";
import { serveFull } from "./feeds.mjs";

const a = process.argv.slice(2);
const opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const out = opt("out"), browserName = opt("browser", "chromium"), width = +opt("width", 390);
const scheme = opt("scheme", "light"), only = opt("only", "")?.split(",").filter(Boolean);
const homeTime = new Date(opt("time", "2026-12-24T17:30:00-05:00"));
const freshTime = new Date("2026-12-24T14:10:00Z"); // 09:10 in New York: the fixtures are five minutes old
const reduced = a.includes("--reduced"), viewportOnly = a.includes("--viewport-only");
mkdirSync(out, { recursive: true });
const b = await { chromium, firefox, webkit }[browserName].launch();
const ctx = await b.newContext({ viewport: { width, height: width >= 768 ? 900 : 800 }, colorScheme: scheme, reducedMotion: reduced ? "reduce" : "no-preference", deviceScaleFactor: 1, hasTouch: width < 768 });
for (const [name, site, path] of PAGES) {
  if (only?.length && !only.includes(name)) continue;
  const p = await ctx.newPage();
  const time = name === "home" ? homeTime : freshTime;
  await p.clock.setFixedTime(time);
  await serveFull(p, time);
  await p.goto(`http://localhost:${SITES[site]}${path}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: !viewportOnly });
  await p.close();
}
await b.close();
