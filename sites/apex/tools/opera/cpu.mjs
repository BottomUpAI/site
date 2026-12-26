// The play in real WebKit at an iPhone's and an iPad's sizes: it loads, Begin starts it, Hold / Back / Sound / Credits work, nothing is written to the console as an error, and at rest
// (before Begin, held, finished, a hidden tab) the browser uses the CPU of a blank page. Needs a built site served and LD_LIBRARY_PATH=/tmp/wkstub.
//   LD_LIBRARY_PATH=/tmp/wkstub node tools/opera/cpu.mjs [slug] [baseUrl=http://localhost:4321] [shotsDir]
import { readdirSync } from "node:fs";
import { launch, cpuMs, PROFILES } from "./webkit.mjs";

const [named, base = "http://localhost:4321", shots] = process.argv.slice(2);
const slug = named || readdirSync("dist/opera", { withFileTypes: true }).find((d) => d.isDirectory())?.name; // the first play in the built site, unless one is named
const browser = await launch();
const SECONDS = 6;
const rest = async (page) => { await page.waitForTimeout(3500); const c0 = cpuMs(process.pid); await page.waitForTimeout(SECONDS * 1000); return Math.round((cpuMs(process.pid) - c0) / SECONDS); };
const hold = (page) => page.locator(".op-bar button").nth(1);
let failed = false;
const ok = (c, msg) => { if (!c) { failed = true; console.log("  FAIL", msg); } };
{
  const page = await (await browser.newContext(PROFILES.iphone)).newPage();
  await page.goto("about:blank");
  console.log("blank page, cpu ms per second at rest:", await rest(page));
  await page.close();
}
for (const name of ["iphone", "ipad", "ipad-landscape"]) {
  const ctx = await browser.newContext(PROFILES[name]), page = await ctx.newPage(), bad = [];
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("console", (m) => (m.type() === "error" || /Content.Security.Policy/i.test(m.text())) && bad.push(m.text()));
  const row = { profile: name };
  await page.goto(`${base}/opera/${slug}/`, { waitUntil: "load" });
  row.before = await rest(page);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Begin" }).tap();
  await page.waitForFunction(() => globalThis.__opera, null, { timeout: 120_000 });
  row.beginMs = Date.now() - t0;
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => globalThis.__opera.S.t) > 0.2, "the clock runs after Begin");
  if (shots) await page.screenshot({ path: `${shots}/${name}-playing.png` });
  await page.evaluate(() => globalThis.__opera.go(31));
  await page.waitForTimeout(500);
  await hold(page).tap();
  ok((await hold(page).textContent()) === "Go on", "Hold holds");
  row.held = await rest(page);
  const t = await page.evaluate(() => globalThis.__opera.S.t);
  await page.getByRole("button", { name: "Back" }).tap();
  ok((await page.evaluate(() => globalThis.__opera.S.t)) < t, "Back goes back");
  await page.getByRole("button", { name: "Sound" }).tap();
  ok((await page.getByRole("button", { name: "Sound" }).getAttribute("aria-pressed")) === "true", "Sound toggles");
  await page.getByRole("button", { name: "Sound" }).tap();
  await page.getByRole("button", { name: "Credits" }).tap();
  ok(await page.getByRole("dialog").isVisible(), "Credits open");
  if (shots) await page.screenshot({ path: `${shots}/${name}-credits.png` });
  await page.getByRole("button", { name: "Close" }).tap();
  ok(!(await page.getByRole("dialog").isVisible()), "Credits close");
  await hold(page).tap();
  const end = await page.evaluate(() => globalThis.__opera.END);
  await page.evaluate((e) => globalThis.__opera.go(e - 0.5), end);
  await page.waitForFunction(() => document.querySelectorAll(".op-bar button")[1].textContent === "Again", null, { timeout: 30_000 });
  row.finished = await rest(page);
  // the hidden row tests the listener: the play is going (not finished, not held) when the tab is hidden
  await page.evaluate(() => { const o = globalThis.__opera; o.S.held = false; o.S.playing = true; o.go(40); });
  ok(await page.evaluate(() => globalThis.__opera.T.running), "playing before the tab is hidden");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  ok(!(await page.evaluate(() => globalThis.__opera.T.running)), "a hidden tab stops the frames");
  row.hidden = await rest(page);
  row.errors = bad.length;
  if (bad.length) console.log("  console:", bad.slice(0, 3));
  ok(bad.length === 0, "no console errors");
  console.log(JSON.stringify(row), "(cpu ms per second of the browser's processes; begin = ms to start)");
  await ctx.close();
}
await browser.close();
if (failed) process.exitCode = 1;
