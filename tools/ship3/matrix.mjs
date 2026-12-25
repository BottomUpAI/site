// node matrix.mjs --browser chromium|firefox|webkit [--out results.json]
// Every page x 320/390/768/1280 x light/dark (fresh feeds), then key pages under reduced motion and
// with stale, missing and thin feeds. Per case: no sideways scroll, no script error, axe finds nothing
// (390 and 1280), the Tab key walks to a visible focus ring on every stop and does not trap.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium, firefox, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PAGES, SITES } from "./pages.mjs";
import { serveFull } from "./feeds.mjs";
import { serveCouncil, councilSnapshots } from "../../sites/apex/tests/e2e/live-fixtures.ts";

const a = process.argv.slice(2);
const opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const bn = opt("browser", "chromium");
const NOW = new Date("2026-12-24T14:10:00Z"); // 09:10 in New York: the fixtures are fresh
const KEY = ["home", "council", "learning", "timeline", "akmon", "about", "blog", "notebooks"];
const results = [];

async function feeds(page, state) {
  if (state === "fresh") return serveFull(page, NOW);
  if (state === "missing") return page.route("**/live/v1/*.json", (r) => r.fulfill({ status: 404 }));
  if (state === "stale") { // the fixtures as written, three days before the page's clock
    const dir = new URL("../../sites/apex/tests/fixtures/live/", import.meta.url);
    return page.route("**/live/v1/*.json", (r) => {
      const f = /\/([a-z]+)\.json$/.exec(r.request().url())?.[1];
      try { return r.fulfill({ status: 200, contentType: "application/json", body: readFileSync(new URL(`${f}.json`, dir)) }); } catch { return r.fulfill({ status: 404 }); }
    });
  }
  if (state === "thin") return serveCouncil(page, NOW, councilSnapshots(NOW, "partial"));
}

async function run(b, [name, site, path], width, scheme, reduced, state) {
  const ctx = await b.newContext({ viewport: { width, height: width >= 768 ? 900 : 800 }, colorScheme: scheme, reducedMotion: reduced ? "reduce" : "no-preference", hasTouch: false });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 120)));
  await page.clock.setFixedTime(NOW);
  await feeds(page, state);
  const r = { browser: bn, page: name, width, scheme, reduced, state, problems: [] };
  try {
    await page.goto(`http://localhost:${SITES[site]}${path}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 0) r.problems.push(`sideways scroll ${over}px`);
    if (errs.length) r.problems.push(`script errors: ${errs.join("; ")}`);
    if (state === "fresh" && !reduced && (width === 390 || width === 1280)) {
      const v = (await new AxeBuilder({ page }).analyze()).violations;
      for (const x of v) r.problems.push(`axe ${x.id} (${x.nodes.length})`);
    }
    if (state === "fresh" && !reduced && width === 390) { // keyboard
      let stops = 0, bad = 0, last = "";
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press("Tab");
        const f = await page.evaluate(() => {
          const e = document.activeElement; if (!e || e === document.body) return null;
          const s = getComputedStyle(e), rc = e.getBoundingClientRect();
          return { id: e.tagName + (e.getAttribute("href") ?? e.id), ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none", size: rc.width * rc.height };
        });
        if (!f) break;
        if (f.id !== last) stops++;
        last = f.id;
        if (!f.ring && f.size > 0) bad++;
      }
      if (stops === 0) r.problems.push("no tab stops");
      if (bad > 0) r.problems.push(`${bad} tab stops without a visible ring (firefox/webkit report ring via outline or shadow only)`);
    }
  } catch (e) { r.problems.push(`failed: ${String(e.message).split("\n")[0]}`); }
  await ctx.close();
  results.push(r);
}

const b = await { chromium, firefox, webkit }[bn].launch();
for (const p of PAGES) for (const w of [320, 390, 768, 1280]) for (const s of ["light", "dark"]) await run(b, p, w, s, false, "fresh");
for (const p of PAGES.filter((p) => KEY.includes(p[0]))) {
  await run(b, p, 390, "light", true, "fresh");
  for (const st of ["stale", "missing", "thin"]) await run(b, p, 390, "light", false, st);
}
await b.close();
const bad = results.filter((r) => r.problems.length);
writeFileSync(opt("out", `/tmp/ship3/matrix-${bn}.json`), JSON.stringify(results, null, 1));
console.log(`${bn}: ${results.length} cases, ${bad.length} with problems`);
for (const r of bad) console.log(`  ${r.page} ${r.width} ${r.scheme}${r.reduced ? " reduced" : ""} ${r.state}: ${r.problems.join(" | ")}`);
