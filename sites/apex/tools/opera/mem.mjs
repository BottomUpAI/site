// How much memory the play takes in real WebKit: loads the built play, presses Begin, plays it through `passes` times by stepping the clock (held, so nothing runs on its own;
// each pass after the first starts again from 0, as Again does) and reports the browser's processes' memory (from /proc: resident and proportional), the peak of each pass,
// and the decoded pictures: width x height x 4 of each distinct picture the stage holds, <img>s and CSS backgrounds alike (plates, pano, valance, footlights, tabs, ropes), and of
// those showing, with the largest boards. Needs a built site served and LD_LIBRARY_PATH=/tmp/wkstub.
// Playwright's WPE WebKit draws in software with no graphics chip: what it reports is an upper bound, not what iPad Safari takes.
//   LD_LIBRARY_PATH=/tmp/wkstub node tools/opera/mem.mjs [slug] [profile=ipad] [baseUrl=http://localhost:4321] [step=2] [passes=3]
import { readdirSync } from "node:fs";
import { launch, memMb, PROFILES } from "./webkit.mjs";

// the first play in the built site, unless one is named
const first = () => readdirSync("dist/opera", { withFileTypes: true }).find((d) => d.isDirectory())?.name;
const [named, profile = "ipad", base = "http://localhost:4321", step = "2", passes = "3"] = process.argv.slice(2);
const slug = named || first();
const vp = PROFILES[profile].viewport;
console.log(`WPE WebKit (Playwright's build, software drawing${process.env["WEBKIT_SKIA_ENABLE_CPU_RENDERING"] ? ", WEBKIT_SKIA_ENABLE_CPU_RENDERING=1" : ""}), profile ${profile} ${vp.width}x${vp.height}: an UPPER BOUND; this is not iPad Safari`);
const MB = 1 / 1048576;
const browser = await launch();
const page = await (await browser.newContext(PROFILES[profile])).newPage();
const bad = [];
page.on("pageerror", (e) => bad.push(e.message));
page.on("console", (m) => m.type() === "error" && bad.push(m.text()));
await page.goto("about:blank");
await page.waitForTimeout(3000);
const blank = memMb(process.pid); // the measure: what the play takes over a blank page of the same browser
await page.goto(`${base}/opera/${slug}/`, { waitUntil: "load" });
const idle = memMb(process.pid);
await page.click(".op-begin");
await page.waitForFunction(() => globalThis.__opera, null, { timeout: 120_000 });
await page.evaluate(() => { const { S } = globalThis.__opera; S.held = true; S.playing = false; });
const end = await page.evaluate(() => globalThis.__opera.END);
const decoded = () => page.evaluate(async () => {
  const th = document.querySelector(".th"), by = new Map(), shown = new Map();
  const dims = (globalThis.__memDims ??= new Map()); // a CSS background's picture size, read once from the file
  const size = (src) => { if (!dims.has(src)) dims.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.onerror = () => ok([0, 0]); i.src = src; })); return dims.get(src); };
  const visible = (el) => { for (let e = el; e && e !== th.parentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none") return false; } return true; };
  const name = (src) => src.split("/").pop().replace(/\.[A-Za-z0-9_-]{6,}\./, ".");
  let n = 0;
  for (const i of th.querySelectorAll("img")) {
    if (!i.naturalWidth) continue; n++;
    const k = name(i.currentSrc), b = i.naturalWidth * i.naturalHeight * 4;
    by.set(k, b); if (visible(i)) shown.set(k, b);
  }
  for (const e of [th, ...th.querySelectorAll("*")]) {
    const bg = getComputedStyle(e).backgroundImage; if (!bg || bg === "none") continue;
    for (const [, src] of bg.matchAll(/url\("?([^")]+)"?\)/g)) {
      const [w, h] = await size(src); if (!w) continue; n++;
      const k = name(src) + " (css)", b = w * h * 4;
      by.set(k, b); if (visible(e)) shown.set(k, b);
    }
  }
  const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  return { all: sum(by), shown: sum(shown), n, boards: [...by].sort((a, b) => b[1] - a[1]).slice(0, 8) };
});
const rows = [];
let top = [];
for (let pass = 1; pass <= Number(passes); pass++) {
  for (let t = 0; t <= end; t += Number(step)) {
    await page.evaluate((s) => globalThis.__opera.go(s), t);
    await page.waitForTimeout(250);
    const d = await decoded(), [rss, pss] = memMb(process.pid);
    rows.push({ pass, t, rss, pss, all: d.all * MB, shown: d.shown * MB, n: d.n });
    top = d.boards;
  }
  const mine = rows.filter((r) => r.pass === pass), pk = (k) => Math.max(...mine.map((r) => r[k]));
  console.log(`pass ${pass}${pass > 1 ? " (Again)" : ""}: peak over blank rss ${(pk("rss") - blank[0]).toFixed(0)} MB, pss ${(pk("pss") - blank[1]).toFixed(0)} MB; at its end rss ${(mine.at(-1).rss - blank[0]).toFixed(0)} MB over blank`);
}
const max = (k) => Math.max(...rows.map((r) => r[k])), last = rows.at(-1);
console.log(`profile ${profile}; the page before Begin: rss ${idle[0].toFixed(0)} MB, pss ${idle[1].toFixed(0)} MB (the browser alone and the poster)`);
for (const r of rows.filter((x, i) => x.pass === 1 && i % 5 === 0)) console.log(`t ${String(r.t).padStart(5)}  rss ${r.rss.toFixed(0).padStart(4)}  pss ${r.pss.toFixed(0).padStart(4)}  decoded(all pictures) ${r.all.toFixed(1).padStart(5)}  decoded(showing) ${r.shown.toFixed(1).padStart(5)}  pictures ${r.n}`);
console.log(`blank page: rss ${blank[0].toFixed(0)} MB; peak over blank: rss ${(max("rss") - blank[0]).toFixed(0)} MB, pss ${(max("pss") - blank[1]).toFixed(0)} MB`);
console.log(`peak: rss ${max("rss").toFixed(0)} MB, pss ${max("pss").toFixed(0)} MB, decoded (every distinct picture, img and css) ${max("all").toFixed(1)} MB, showing ${max("shown").toFixed(1)} MB`);
console.log(`settled (at the end): rss ${last.rss.toFixed(0)} MB, pss ${last.pss.toFixed(0)} MB`);
console.log("largest boards (decoded MB):", top.map(([k, b]) => `${k} ${(b * MB).toFixed(1)}`).join(", "));
if (bad.length) console.log("console errors:", bad.slice(0, 5));
await browser.close();
