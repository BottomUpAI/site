// No green and no red on anything an agent draws (ported from the mock's contrast.mjs and colors.mjs): the stylesheets the parts and
// the instruments use, and the markup they generate, may not carry a colour in the reserved green band (hue 100 to 180, saturation
// 15 percent or more) or in the miss colour's neighbourhood (hue under 29 or over 345, saturation 35 percent or more), written any
// way CSS or SVG can write one, and may not reach for the site's ok or bad tokens or his own voice.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import * as D from "../../src/agents/draw";
import { COUNCIL_PARTS } from "../../src/agents/council-parts";
import { PARTS, asOf } from "../../src/agents/parts";
import { KIT, NOW } from "./fixtures";

type Rgb = [number, number, number];
const NAMED: Record<string, string> = {
  green: "008000", lime: "00ff00", limegreen: "32cd32", darkgreen: "006400", forestgreen: "228b22", seagreen: "2e8b57", springgreen: "00ff7f", lawngreen: "7cfc00", chartreuse: "7fff00", palegreen: "98fb98", lightgreen: "90ee90", mediumseagreen: "3cb371", darkseagreen: "8fbc8f", olivedrab: "6b8e23", yellowgreen: "9acd32", greenyellow: "adff2f", teal: "008080", aquamarine: "7fffd4", mediumspringgreen: "00fa9a", darkolivegreen: "556b2f",
  red: "ff0000", darkred: "8b0000", crimson: "dc143c", firebrick: "b22222", tomato: "ff6347", indianred: "cd5c5c", maroon: "800000", orangered: "ff4500", salmon: "fa8072", lightcoral: "f08080", darksalmon: "e9967a", brown: "a52a2a", deeppink: "ff1493", hotpink: "ff69b4", pink: "ffc0cb", magenta: "ff00ff",
  black: "000000", white: "ffffff", gray: "808080", grey: "808080", navy: "000080", steelblue: "4682b4", slategray: "708090",
};
const hexRgb = (h: string): Rgb | null => {
  h = h.replace("#", "").toLowerCase();
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
const hslToRgb = (h: number, s: number, l: number): Rgb => {
  h = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
};
const num = (t: string) => (t.trim().endsWith("%") ? parseFloat(t) / 100 : parseFloat(t));
export function toRgb(tok: string): Rgb | null {
  const t = tok.trim().toLowerCase();
  if (t.startsWith("#")) return hexRgb(t);
  if (NAMED[t]) return hexRgb(NAMED[t]!);
  const f = /^(rgba?|hsla?)\((.*)\)$/.exec(t);
  if (!f) return null;
  const parts = f[2]!.replace(/\//g, " ").split(/[\s,]+/).filter(Boolean);
  if (parts.length < 3 || parts.slice(0, 3).some((p) => p === "none" || p.startsWith("var("))) return null;
  if (f[1]!.startsWith("rgb")) { const v = parts.slice(0, 3).map((p) => (p.endsWith("%") ? num(p) * 255 : parseFloat(p))); return v.every(Number.isFinite) ? (v.map((x) => Math.min(255, Math.max(0, x))) as Rgb) : null; }
  const h = parseFloat(parts[0]!) * (/turn$/.test(parts[0]!) ? 360 : 1);
  const s = num(parts[1]!);
  const l = num(parts[2]!);
  return [h, s, l].every(Number.isFinite) ? hslToRgb(h, Math.min(1, Math.max(0, s > 1 ? s / 100 : s)), Math.min(1, Math.max(0, l > 1 ? l / 100 : l))) : null;
}
export function band(rgb: Rgb): string | null {
  const [r, g, b] = rgb.map((v) => Math.round(v) / 255) as Rgb;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (!d) return null;
  const s = d / (1 - Math.abs(2 * l - 1));
  const H = (((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) + 360) % 360;
  if (H >= 100 && H <= 180 && s >= 0.15) return "green band";
  if ((H < 29 || H > 345) && s >= 0.35) return "miss neighbourhood";
  return null;
}
const splitTop = (s: string) => { const out: string[] = []; let d = 0, cur = ""; for (const c of s) { if (c === "(") d++; if (c === ")") d--; if (c === "," && d === 0) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
function mixes(text: string) {
  const out: { whole: string; ops: { colour: string; pct: number | null }[] }[] = [];
  const re = /color-mix\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let d = 1, i = m.index + m[0].length;
    const start = i;
    for (; i < text.length && d > 0; i++) { if (text[i] === "(") d++; else if (text[i] === ")") d--; }
    const args = splitTop(text.slice(start, i - 1)).map((a) => a.trim());
    const ops = args.slice(1).map((a) => { const pm = /\s+(\d+(?:\.\d+)?)%\s*$/.exec(a); return { colour: (pm ? a.slice(0, pm.index) : a).trim(), pct: pm ? parseFloat(pm[1]!) : null }; });
    if (ops.length === 2) out.push({ whole: text.slice(m.index, i), ops });
  }
  return out;
}
const mix = (a: Rgb, b: Rgb, pa: number | null, pb: number | null): Rgb => {
  if (pa == null && pb == null) { pa = 50; pb = 50; } else if (pa == null) pa = 100 - pb!; else if (pb == null) pb = 100 - pa;
  const t = pa + pb! || 1;
  return a.map((v, i) => (v * pa! + b[i]! * pb!) / t) as Rgb;
};
const PROP = "(?:color|background(?:-color|-image)?|fill|stroke|stop-color|flood-color|lighting-color|border(?:-[a-z-]+)?|outline(?:-color)?|box-shadow|text-shadow|accent-color|caret-color)";
/** every colour in a text that a rule forbids: [{ colour, why }] */
export function badColours(text: string): { colour: string; why: string }[] {
  const found: { colour: string; why: string }[] = [];
  const check = (c: string, rgb: Rgb | null) => { const why = rgb && band(rgb); if (why) found.push({ colour: c, why }); };
  const lit = (v: string, names: boolean) => {
    const toks = new Set<string>([...(v.match(/(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g) ?? []), ...(v.match(/\b(?:rgba?|hsla?)\([^()]*\)/g) ?? [])]);
    if (names) for (const w of v.toLowerCase().match(/[a-z]+/g) ?? []) if (NAMED[w]) toks.add(w);
    return [...toks];
  };
  for (const t of lit(text, false)) check(t, toRgb(t));
  for (const re of [`(?<![\\w-])${PROP}\\s*:\\s*([^;{}"\`]*)`, `(?<![\\w-])${PROP}\\s*=\\s*"([^"]*)"`]) for (const m of text.matchAll(new RegExp(re, "g"))) for (const t of lit(m[1]!, true)) check(t, toRgb(t));
  for (const mx of mixes(text)) { const rgb = mx.ops.map((o) => toRgb(o.colour)); if (rgb.every(Boolean)) check(mx.whole, mix(rgb[0]!, rgb[1]!, mx.ops[0]!.pct, mx.ops[1]!.pct)); }
  return found;
}

const css = (n: string) => readFileSync(fileURLToPath(new URL(`../../src/styles/${n}`, import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const SHEETS = ["agents.css", "agents-tokens.css", "agents-instruments.css", "agents-parts.css", "agents-council.css", "home-agents.css"];

describe("the colour gate sees every way a colour is written", () => {
  test("it flags green and the miss colour in every spelling", () => {
    for (const bad of ["a{fill:#33cc6680}", "a{color:rgba(40,200,60,.4)}", "a{color:hsl(140 40% 40%)}", "a{border:1px solid green}", "a{background:color-mix(in srgb, #2c2 40%, #fff)}", "a{stroke:hsla(2,70%,50%,.5)}", "a{fill:tomato}", '<rect fill="#c33a"/>', '<rect fill="crimson"/>', "a{color:hsl(0.5turn 60% 40%)}"]) expect(badColours(bad).length, bad).toBeGreaterThan(0);
  });
  test("it leaves plain colours alone", () => {
    for (const fine of ["a{color:#334}", "a{fill:rgba(0,0,0,.5)}", "a{color:hsl(210 30% 40%)}", ".green{margin:0}", "a{color:color-mix(in srgb, #123 50%, #ddd)}", "a{fill:#fff}", "a{color:var(--color-fg)}"]) expect(badColours(fine), fine).toEqual([]);
  });
});

describe("the stylesheets", () => {
  for (const f of SHEETS) {
    test(`${f}: no colour in the green or miss bands, no ok or bad token, none of his green`, () => {
      const t = css(f);
      expect(badColours(t)).toEqual([]);
      expect(t).not.toMatch(/--color-state-(ok|bad)|--color-voice-me/);
    });
  }
  test("no motion, no external url, no !important", () => {
    for (const f of SHEETS.slice(1)) {
      const t = css(f);
      expect(t, f).not.toMatch(/@keyframes|animation\s*:|transition\s*:|https?:|!important/);
    }
  });
  test("a lamp's ok is the instrument slate, warn the amber, and bad is plain ink", () => {
    const t = css("agents-instruments.css");
    expect(t).toMatch(/\.lens\.ok[^{]*\{ fill: var\(--color-instrument\)/);
    expect(t).toMatch(/\.lens\.warn[^{]*\{ fill: var\(--color-state-warn\)/);
    expect(t).toMatch(/\.lens\.bad[^{]*\{ fill: var\(--color-fg\)/);
    expect(css("agents-parts.css")).toMatch(/\.pen \.fl\.bad \{ fill: var\(--ink\)/);
  });
});

describe("the generated markup", () => {
  test("every draw kind, every part and the asOf line carry no colour in a forbidden band", () => {
    const outs: string[] = [D.defs("rook"), D.defs("postern"), D.defs("akmon"), asOf({ at: "2026-12-23T20:15:00Z", sources: ["x"] })];
    for (const agent of ["house", "rook", "postern", "akmon"]) for (const kind of ["dial", "level", "tide", "strip", "tally", "lamp", "log"] as const) {
      const r: any = { state: "ok", at: "2026-12-23T20:15:00Z", source: "s", value: 3, of: 9, hi: 5, lo: 1, scale: 8, days: [{ date: "2026-12-22", v: 3 }, { date: "2026-12-23", v: null }], samples: [1, null, 3], word: "up", s: "bad", open: 1, held: 2, finished: 3, rows: [] };
      for (const hero of [false, true]) { const d: any = D.KINDS[kind](r, { agent, hero, unit: "u", aria: "a", id: "t", word: "w", now: NOW }); outs.push(typeof d.body === "string" ? d.body : Object.values(d.body).join("")); }
    }
    for (const [name, list] of Object.entries(KIT)) for (const [, r, o] of list) outs.push((PARTS as any)[name](r, { ...o, now: NOW }));
    const all = outs.join("\n");
    expect(all.length).toBeGreaterThan(50000);
    expect(badColours(all)).toEqual([]);
    expect(all).not.toMatch(/color-state-(ok|bad)/);
  });
});

describe("the council page's parts", () => {
  const win = (v: number | null, i: number) => ({ v, label: `${i}h`, card: `${v} at once` });
  const three = { open: 4, held: 2, finished: 1 };
  const inc = { id: "2026-12-19-flux-stuck", by: "the Workshop", opened: "2026-12-19T22:10:00Z", x0: 0.4, x1: 0.5 };
  const READ: Record<string, any[]> = {
    bigFigure: [{ state: "ok", n: 6, unit: "agents working now", notes: ["laptop not reporting"] }, { state: "stale", words: "none reported working" }],
    onWatch: [{ state: "ok", items: [{ label: "session", n: 1 }], total: { label: "all together", n: 1 } }],
    hall: [{ state: "ok", lamp: true, windows: Array.from({ length: 24 }, (_, i) => win(i === 3 ? null : i % 5, i)) }, { state: "stale", windows: [win(1, 1), win(0, 2)] }],
    lanes: [{ state: "ok", nowX: 0.4, lanes: [{ label: "the Castellan", turns: [{ x: 0.1, card: "c" }, { x: 0.11, card: "d" }] }] }, { state: "stale", lanes: [{ label: "a", turns: [{ x: 0.5, card: "c" }] }] }],
    turnLog: [{ state: "ok", rows: ["passed", "held", "sent back, then passed", undefined].map((check, i) => ({ at: "2026-12-21T14:05:00Z", shown: `09:0${i}`, by: "the Workshop", text: "Built it.", ...(check ? { check } : {}) })) }, { state: "stale", rows: [] }],
    ledger: [{ state: "ok", rows: [{ label: "the Garden", ...three }], total: three }, { state: "stale", rows: [], total: three }],
    flow: [{ state: "ok", days: [{ label: "Nov 21", filed: 4, finished: 2 }, { label: "Nov 22", filed: null, finished: null }, { label: "Nov 23", filed: 0, finished: 0 }] }, { state: "stale", days: [{ label: "a", filed: 1, finished: 1 }, { label: "b", filed: 2, finished: 0 }] }],
    incidents: [{ state: "ok", at: "2026-12-21T14:05:00Z", to: "2026-12-30T00:00:00Z", from: "Nov 21", items: [{ ...inc, closed: null, x1: 1 }, { ...inc, id: "b", closed: "2026-12-19T23:00:00Z" }, { ...inc, id: "c", bad: "garbled" }, { ...inc, id: "d", early: true, x0: 0, x1: 0, closed: "2026-11-01T00:00:00Z", href: "https://x.example/p" }] }, { state: "stale", at: "2026-12-21T14:05:00Z", from: "x", items: [] }],
  };
  test("every council part, fresh and stale, carries no colour in a forbidden band, and no ok or bad token", () => {
    const outs: string[] = [];
    for (const [name, list] of Object.entries(READ)) for (const r of list) for (const agent of ["house", "rook"]) outs.push((COUNCIL_PARTS as any)[name](r, { agent, lead: "log", empty: "None." }));
    const all = outs.join("\n");
    expect(Object.keys(READ).sort()).toEqual(Object.keys(COUNCIL_PARTS).sort()); // a new part must be added here
    expect(all.length).toBeGreaterThan(20000);
    expect(badColours(all)).toEqual([]);
    expect(all).not.toMatch(/color-state-(ok|bad)|color-voice-me/);
  });
});
