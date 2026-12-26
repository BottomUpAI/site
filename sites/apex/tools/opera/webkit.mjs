// Real WebKit with no root: Playwright's cached WPE build, with two stand-in libraries (see the notes in the small-council repo, cabinet prototype's tools/webkit-stubs.sh)
// in /tmp/wkstub. Run with LD_LIBRARY_PATH=/tmp/wkstub. Shared by mem.mjs and cpu.mjs.
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { devices, webkit } from "@playwright/test";

process.env["PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS"] = "1";
export const PROFILES = {
  iphone: { ...devices["iPhone 14"], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
  ipad: { ...devices["iPad (gen 7)"], viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  "ipad-landscape": { ...devices["iPad (gen 7)"], viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 },
};
export const launch = () => webkit.launch({ executablePath: process.env["WKX"] ?? `${homedir()}/.cache/ms-playwright/webkit-2413/minibrowser-wpe/MiniBrowser` });

/** The browser's processes: everything below this one in /proc. */
export function tree(root = process.pid) {
  const kids = new Map();
  for (const d of readdirSync("/proc")) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const st = readFileSync(`/proc/${d}/stat`, "utf8");
      const r = st.slice(st.lastIndexOf(")") + 2).split(" ");
      const pp = Number(r[1]);
      if (!kids.has(pp)) kids.set(pp, []);
      kids.get(pp).push({ pid: Number(d), ticks: Number(r[11]) + Number(r[12]) });
    } catch { /* gone */ }
  }
  const out = [];
  const walk = (p) => { for (const k of kids.get(p) ?? []) { out.push(k); walk(k.pid); } };
  walk(root);
  return out;
}
/** CPU the browser's processes have used, in ms. */
export const cpuMs = (root) => tree(root).reduce((a, k) => a + k.ticks, 0) * 10;
/** Resident memory of the browser's processes, MB: [rss, pss]. */
export function memMb(root) {
  let rss = 0, pss = 0;
  for (const { pid } of tree(root)) {
    try { rss += Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0); } catch { /* gone */ }
    try { pss += Number(/Pss:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/smaps_rollup`, "utf8"))?.[1] ?? 0); } catch { /* not readable */ }
  }
  return [rss / 1024, pss / 1024];
}
