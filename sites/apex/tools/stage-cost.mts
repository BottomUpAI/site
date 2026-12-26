// usage: node tools/stage-cost.mts <baseURL> [seconds=10] [hhmm=16:40] [extra css]
// Frame cost of the animating stage under a 4x CPU slowdown (CDP): in-page rAF deltas over `seconds`, and the browser's own busy-time counters.
// Headless without a GPU paints in software, so this is a rough proxy for a tablet, good for comparing two builds, not for absolute numbers.
import { chromium } from "@playwright/test";
import { serveLive } from "../tests/e2e/live-fixtures.ts";
const [base, secs = "10", hhmm = "16:40", extra = ""] = process.argv.slice(2); // extra: CSS to add (to find what costs)
const [hh, mm] = hhmm.split(":").map(Number) as [number, number];
const b = await chromium.launch();
for (const [w, h] of (process.env["ONLY390"] ? [[390, 844]] : [[1180, 820], [390, 844]]) as [number, number][]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const now = new Date(Date.UTC(2026, 11, 25, hh + 5, mm));
  await page.clock.setFixedTime(now);
  await serveLive(page, now);
  await page.goto(base + "/", { waitUntil: "networkidle" });
  if (extra.startsWith("vars:")) await page.evaluate((n) => { for (let i = 0; i < n; i++) document.getElementById("scene")!.style.setProperty(`--zz${i}`, `rgb(${i} 10 20 / 0.5)`); }, Number(extra.slice(5)));
  else if (extra) await page.addStyleTag({ content: extra });
  await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Performance.enable");
  await page.evaluate(() => document.getElementById("stage")!.scrollIntoView());
  const m0 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const dts = await page.evaluate((ms) => new Promise<number[]>((res) => {
    const d: number[] = [];
    let last = performance.now();
    const t0 = last;
    const f = (t: number) => { d.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(d); };
    requestAnimationFrame(f);
  }), Number(secs) * 1000);
  const m1 = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const s = [...dts].sort((x, y) => x - y);
  const pct = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
  const busy = (k: string) => (((m1[k] ?? 0) - (m0[k] ?? 0)) * 1000).toFixed(0);
  console.log(`${w}x${h}: ${dts.length} frames in ${secs}s, median ${pct(0.5).toFixed(1)} ms, p95 ${pct(0.95).toFixed(1)} ms, p99 ${pct(0.99).toFixed(1)} ms, over 20 ms: ${dts.filter((x) => x > 20).length} (${((100 * dts.filter((x) => x > 20).length) / dts.length).toFixed(0)}%); busy ms: task ${busy("TaskDuration")}, script ${busy("ScriptDuration")}, layout ${busy("LayoutDuration")}, style ${busy("RecalcStyleDuration")}`);
  await ctx.close();
}
await b.close();
