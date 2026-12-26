// The house page in real WebKit (see webkit.mjs): a picture of the first screen and the whole page at each profile, and the page's rest cost (browser CPU-seconds per second over 4 s, nothing running).
//   LD_LIBRARY_PATH=/tmp/wkstub node tools/opera/house-webkit.mjs [outPrefix] [baseUrl=http://localhost:4321]
import { launch, PROFILES, tree } from "./webkit.mjs";
const [out = "/tmp/house-wk", base = "http://localhost:4321"] = process.argv.slice(2);
const browser = await launch();
for (const name of ["iphone", "ipad", "ipad-landscape"]) {
  const page = await (await browser.newContext(PROFILES[name])).newPage();
  const bad = []; page.on("pageerror", (e) => bad.push(e.message)); page.on("console", (m) => m.type() === "error" && bad.push(m.text()));
  await page.goto(`${base}/opera/`, { waitUntil: "load" }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}-${name}.png` });
  await page.screenshot({ path: `${out}-${name}-full.png`, fullPage: true });
  const t0 = tree().reduce((a, p) => a + p.ticks, 0); await page.waitForTimeout(4000); const t1 = tree().reduce((a, p) => a + p.ticks, 0);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(name, "rest CPU", ((t1 - t0) / 100 / 4).toFixed(3), "s/s; horizontal overflow", over, "px; errors", bad.length ? bad : "none");
  await page.close();
}
await browser.close();
