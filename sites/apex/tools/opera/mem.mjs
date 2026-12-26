// How much memory the play takes in real WebKit: loads the built play, presses Begin, plays it through by stepping the clock (held, so nothing runs on its own) and reports,
// second by second, the browser's processes' memory (from /proc: resident and proportional) and the decoded pictures (width x height x 4 of each distinct <img> in the DOM, and of those
// showing), with the largest boards. Needs a built site served and LD_LIBRARY_PATH=/tmp/wkstub.
//   LD_LIBRARY_PATH=/tmp/wkstub node tools/opera/mem.mjs [slug] [profile=ipad] [baseUrl=http://localhost:4321] [step=2]
import { launch, memMb, PROFILES } from "./webkit.mjs";

const [slug = "put-out-by-his-own-hand", profile = "ipad", base = "http://localhost:4321", step = "2"] = process.argv.slice(2);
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
const decoded = () => page.evaluate(() => {
  const imgs = [...document.images].filter((i) => i.naturalWidth && i.closest(".th")), by = new Map(), shown = new Map();
  for (const i of imgs) {
    const b = i.naturalWidth * i.naturalHeight * 4, k = i.currentSrc.split("/").pop().replace(/\.[A-Za-z0-9_-]{6,}\./, ".");
    by.set(k, b);
    let v = true;
    for (let e = i; e && e.classList && !e.classList.contains("th"); e = e.parentElement) if (getComputedStyle(e).visibility === "hidden" || getComputedStyle(e).display === "none") { v = false; break; }
    if (v) shown.set(k, b);
  }
  const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  return { all: sum(by), shown: sum(shown), n: imgs.length, boards: [...by].sort((a, b) => b[1] - a[1]).slice(0, 8) };
});
const rows = [];
let top = [];
for (let t = 0; t <= end; t += Number(step)) {
  await page.evaluate((s) => globalThis.__opera.go(s), t);
  await page.waitForTimeout(250);
  const d = await decoded(), [rss, pss] = memMb(process.pid);
  rows.push({ t, rss, pss, all: d.all * MB, shown: d.shown * MB, n: d.n });
  top = d.boards;
}
const max = (k) => Math.max(...rows.map((r) => r[k])), last = rows.at(-1);
console.log(`profile ${profile}; the page before Begin: rss ${idle[0].toFixed(0)} MB, pss ${idle[1].toFixed(0)} MB (the browser alone and the poster)`);
for (const r of rows.filter((_, i) => i % 5 === 0)) console.log(`t ${String(r.t).padStart(5)}  rss ${r.rss.toFixed(0).padStart(4)}  pss ${r.pss.toFixed(0).padStart(4)}  decoded(all imgs) ${r.all.toFixed(1).padStart(5)}  decoded(showing) ${r.shown.toFixed(1).padStart(5)}  imgs ${r.n}`);
console.log(`blank page: rss ${blank[0].toFixed(0)} MB; peak over blank: rss ${(max("rss") - blank[0]).toFixed(0)} MB, pss ${(max("pss") - blank[1]).toFixed(0)} MB`);
console.log(`peak: rss ${max("rss").toFixed(0)} MB, pss ${max("pss").toFixed(0)} MB, decoded (all distinct imgs) ${max("all").toFixed(1)} MB, showing ${max("shown").toFixed(1)} MB`);
console.log(`settled (at the end): rss ${last.rss.toFixed(0)} MB, pss ${last.pss.toFixed(0)} MB`);
console.log("largest boards (decoded MB):", top.map(([k, b]) => `${k} ${(b * MB).toFixed(1)}`).join(", "));
if (bad.length) console.log("console errors:", bad.slice(0, 5));
await browser.close();
