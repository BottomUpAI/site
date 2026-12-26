// Shared by the stage's light tests (stage-opaque.spec.ts, stage-light.spec.ts): home opened at an hour of Dec 25 in New York, and the
// difference in lightness and colour (OKLab) between neighbouring boards of the sea along their shared edge, from a screenshot of the stage.
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { serveLive, snapshots } from "./live-fixtures.ts";

export type Lab = [number, number, number];
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function oklab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export type Diff = { dL: number; dE: number; dC: number };
export const diffLab = (a: Lab, b: Lab): Diff => ({ dL: Math.abs(a[0] - b[0]), dE: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), dC: Math.abs(Math.hypot(a[1], a[2]) - Math.hypot(b[1], b[2])) });

/** The pairs of neighbours, as the nearer row of each (its crest line is the shared edge): [name, row id, top in u above the floor]. */
export const EDGES: [string, string, number][] = [
  ["sky / far-a", "far-a", 52],
  ["far-a / swell", "swell", 48],
  ["swell / chop-c", "chop-c", 39],
  ["chop-c / ship-swell", "ship-swell", 34.5],
  ["ship-swell / far-b", "far-b", 33],
  ["far-b / chop-b", "chop-b", 27],
  ["chop-b / breaker-a", "breaker-a", 22],
  ["breaker-a / breaker-b", "breaker-b", 17],
  ["breaker-b / foam", "foam", 10.5],
];
export const HOURS = ["08:00", "12:00", "15:31", "16:20", "16:40", "17:00", "22:00"];

/** Home at `hhmm` New York time on Dec 25, 2026, the stage held still, hung boards and the frame taken off so only the sea, the town and the ship are measured. */
export async function openAt(page: Page, base: string, width: number, hhmm: string, incident = false, hide = ".frame,.sign,.pause,.hang,.windows"): Promise<void> {
  const [hh, mm] = hhmm.split(":").map(Number) as [number, number];
  const now = new Date(Date.UTC(2026, 11, 25, hh + 5, mm));
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await serveLive(page, now);
  const snap = { ...(snapshots(now)["incidents"] as Record<string, unknown>), open: incident ? 1 : 0, at: new Date(+now - 300000).toISOString() };
  await page.route("**/live/v1/incidents.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(snap) }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].filter((i) => !i.hasAttribute("data-srcset") && i.src !== "").every((i) => i.complete));
  await page.waitForTimeout(incident ? 400 : 100);
  await page.addStyleTag({ content: `#stage *,#stage{transition:none!important;animation:none!important}${hide}{visibility:hidden!important}` });
  await page.waitForTimeout(100);
}

type Img = { data: Buffer; w: number; h: number };
async function grab(page: Page): Promise<Img> {
  const png = await page.locator("#stage").screenshot({ animations: "disabled" });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
async function geometry(page: Page) {
  return page.evaluate(() => {
    const st = document.getElementById("stage")!;
    const set = st.querySelector<HTMLElement>(".set")!.getBoundingClientRect();
    const s = st.getBoundingClientRect();
    const su = parseFloat(getComputedStyle(st).getPropertyValue("--su")) || set.width / 250;
    return { x0: Math.round(set.left - s.left), x1: Math.round(set.right - s.left), H: s.height, su: s.height / 112 };
  });
}
function meanLab(im: Img, x0: number, x1: number, y0: number, y1: number): Lab {
  let L = 0, A = 0, B = 0, n = 0;
  for (let y = Math.max(0, Math.round(y0)); y < Math.min(im.h, Math.round(y1)); y++)
    for (let x = x0; x < x1; x++) {
      const o = (y * im.w + x) * 3;
      const c = oklab(im.data[o]!, im.data[o + 1]!, im.data[o + 2]!);
      L += c[0]; A += c[1]; B += c[2]; n++;
    }
  return [L / n, A / n, B / n];
}
/** The edge at a row's crest: the mean colour a few u above it against a few u below it (mean over the whole opening). */
export async function measureEdges(page: Page): Promise<Record<string, Diff>> {
  const g = await geometry(page);
  const im = await grab(page);
  const out: Record<string, Diff> = {};
  const px = (top: number) => (112 - top) * g.su;
  for (const [name, , top] of EDGES) {
    const up = meanLab(im, g.x0, g.x1, px(top) - 3.5 * g.su, px(top) - 1.2 * g.su);
    const dn = meanLab(im, g.x0, g.x1, px(top) + 2.5 * g.su, px(top) + 5 * g.su);
    out[name] = diffLab(up, dn);
  }
  return out;
}
/** An object against what stands behind it: its pixels (found by hiding it) within 2 u of its outline, each compared with the same pixel without it; the mean difference. */
export async function measureObject(page: Page, sel: string): Promise<Diff> {
  const g = await geometry(page);
  const a = await grab(page);
  await page.addStyleTag({ content: `${sel}{visibility:hidden!important}` });
  const b = await grab(page);
  const n = a.w * a.h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (Math.abs(a.data[i * 3]! - b.data[i * 3]!) + Math.abs(a.data[i * 3 + 1]! - b.data[i * 3 + 1]!) + Math.abs(a.data[i * 3 + 2]! - b.data[i * 3 + 2]!) > 24) mask[i] = 1;
  const r = Math.max(2, Math.round(2 * g.su));
  // erode by r (separable): what is left is the inside; the rim is the mask less the inside
  const er = (src: Uint8Array, horiz: boolean) => {
    const o = new Uint8Array(n);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      let ok = 1;
      for (let k = -r; k <= r && ok; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= a.w || yy >= a.h || !src[yy * a.w + xx]) ok = 0;
      }
      o[y * a.w + x] = ok;
    }
    return o;
  };
  const inner = er(er(mask, true), false);
  let sum = { dL: 0, dE: 0, dC: 0 }, cnt = 0;
  for (let i = 0; i < n; i++) {
    if (!mask[i] || inner[i]) continue;
    const d = diffLab(oklab(a.data[i * 3]!, a.data[i * 3 + 1]!, a.data[i * 3 + 2]!), oklab(b.data[i * 3]!, b.data[i * 3 + 1]!, b.data[i * 3 + 2]!));
    sum = { dL: sum.dL + d.dL, dE: sum.dE + d.dE, dC: sum.dC + d.dC };
    cnt++;
  }
  return cnt < 50 ? { dL: NaN, dE: NaN, dC: NaN } : { dL: sum.dL / cnt, dE: sum.dE / cnt, dC: sum.dC / cnt };
}
export const OBJECTS: [string, string][] = [["town", "#coast"], ["ship", "#b-ship > .pi"]];
