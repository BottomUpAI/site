/* eslint-disable @typescript-eslint/no-explicit-any */
// council-parts.ts: the parts only the council page draws, in the same language and with the same rules as parts.ts.
//   bigFigure  the number of agents working now, large, with the words beside it
//   onWatch    one line of counts: who is on now (roles), or the incident counts
//   hall       the last hours as a row of windows, a lit level in each, the figure and the hour under it
//   lanes      the day's turns on a watch bill: a lane for each office, a diamond for each turn, now as a lamp-lit line
//   ledger     a ledger of offices, each with its open, held and finished counts and a bar; one total row
//   flow       filed and finished a day, filed up and finished down, a hatched column for a day with no reading
// Rules (the same as parts.ts, tested in tests/agents/council-parts.test.ts):
//   * Missing is taken from the payload: anything that is not a count where a count is meant makes the whole part "not reported"
//     (a hatched frame, no digit, never a zero); a null count in a list is a hatched cell. A true 0 is printed as 0.
//   * Pure: a part reads nothing but its reading and options. No style attribute, no script, no handler. Every string goes through esc().
//   * A part carries no source-and-time stamp: the page says that once (asOf in parts.ts).
//   * A mark the reader can point at carries `data-card` (what its hover card says), `data-name` (its accessible name, if it
//     differs) and `data-x` (0 to 1, its place along its row). The page's script turns those into a focusable mark and its card.
import { esc } from "./text";

const isNum = (v: any) => typeof v === "number" && Number.isFinite(v);
const isCount = (v: any) => Number.isInteger(v) && v >= 0 && v <= 100000;
const text = (s: any, max = 400) => typeof s === "string" && s.trim().length > 0 && s.length <= max;
function snap(v: any, depth = 0): any {
  if (v === null || typeof v !== "object") return typeof v === "function" || typeof v === "symbol" ? undefined : v;
  if (depth > 5) return undefined;
  try {
    if (Array.isArray(v)) {
      const out: any[] = [];
      for (let i = 0; i < Math.min(v.length, 1001); i++) {
        try {
          out.push(snap(v[i], depth + 1));
        } catch {
          out.push(undefined);
        }
      }
      return out;
    }
    const out: any = Object.create(null);
    for (const k of Object.keys(v)) {
      try {
        out[k] = snap(v[k], depth + 1);
      } catch {
        /* a getter that throws is a missing field */
      }
    }
    return out;
  } catch {
    return Object.create(null);
  }
}
const q = (r: any): any => {
  const c = snap(r);
  return c && typeof c === "object" && !Array.isArray(c) ? c : Object.create(null);
};
const num = (n: number) => (Math.round(n * 100) / 100).toString();
const pc = (n: number) => `${num(n * 100)}%`;
const safeId = (s: any): string => {
  try {
    return String(s ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "") || "house";
  } catch {
    return "house";
  }
};
const safeCls = (c: any) => String(c ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
const stateOf = (r: any, bad: boolean) => (bad || r.state === "missing" ? "missing" : r.state === "stale" ? "stale" : "ok");
const gap = (words: string) => `<div class="gapframe"><p class="none">${esc(words)}</p></div>`;
const wrap = (kind: string, state: string, body: string) => {
  const flag = state === "stale" ? '<p class="flags"><span class="flag stale">stale</span></p>' : "";
  return `<section class="part p-${kind}" data-state="${state}" data-part="${kind}">${flag}${body}</section>`;
};
/** the data attributes of a mark: its card, its name if it differs, and its place along its row */
const markAttrs = (card: any, name: any, x?: number): string =>
  ` data-card="${esc(card)}"${name && name !== card ? ` data-name="${esc(name)}"` : ""}${x === undefined ? "" : ` data-x="${Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000}"`}`;

// ---- bigFigure -------------------------------------------------------------------------------------------------------
/** reading: `n` (a count) with `unit` words ("agents working now"), or `words` alone ("none reported working"); `notes`: up to 4 short
 *  strings ("laptop not reporting"). A count that is not a count is not reported. */
export function bigFigure(reading: any): string {
  const r = q(reading);
  const hasN = r.n !== undefined && r.n !== null;
  const bad = r.state === "missing" || (hasN ? !isCount(r.n) || !text(r.unit, 60) : !text(r.words, 80));
  const state = stateOf(r, bad);
  if (bad) return wrap("bigfig", state, `<p class="bigfig none"><span class="n" aria-hidden="true">—</span><span class="u">${"not reported"}</span></p>`);
  const notes = (Array.isArray(r.notes) ? r.notes : []).filter((n: any) => text(n, 60)).slice(0, 4);
  const fig = hasN
    ? `<span class="n" aria-hidden="true">${r.n}</span><span class="vh">${r.n} </span><span class="u">${esc(r.unit)}</span>`
    : `<span class="u words">${esc(r.words)}</span>`;
  return wrap("bigfig", state, `<p class="bigfig">${fig}${notes.map((n: any) => `<span class="note">${esc(n)}</span>`).join("")}</p>`);
}

// ---- onWatch ---------------------------------------------------------------------------------------------------------
/** reading: `items: [{ label, n }]` (1 to 12), each a count; `total: { label, n }` shown last and set apart. Option `lead` ("on now"). */
export function onWatch(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts);
  const items = Array.isArray(r.items) && r.items.length <= 12 ? r.items : null;
  const tot = r.total === undefined ? null : q(r.total);
  const bad = r.state === "missing" || !items || items.some((i: any) => !i || typeof i !== "object" || !text(i.label, 60) || !isCount(i.n)) || (tot !== null && (!text(tot.label, 60) || !isCount(tot.n)));
  const state = stateOf(r, bad);
  if (bad) return wrap("onwatch", state, `<p class="onwatch none"><span class="ow-l">${esc(text(o.lead, 40) ? o.lead : "on now")}</span> <span class="ow">not reported</span></p>`);
  const one = (i: any, cls = "") => `<span class="ow${cls}">${esc(i.label)} <b>${i.n}</b></span>`;
  return wrap("onwatch", state, `<p class="onwatch"><span class="ow-l">${esc(text(o.lead, 40) ? o.lead : "on now")}</span> ${items.map((i: any) => one(i)).join("")}${tot ? one(tot, " ow-sum") : ""}</p>`);
}

// ---- hall ------------------------------------------------------------------------------------------------------------
// windows: [{ v: count | null, label: "16h", card, name? }], oldest first, 1 to 24. v null: a hatched window, "not reported". The
// last window is the lamp when `reading.lamp` is true (it is this hour so far, the same figure as the big one). One reading,
// two drawings: one row on a wide screen, two rows on a phone; the page's css shows one. Each window has a cell over it that
// carries the card, so a window can be pointed at or reached by keyboard like any other mark.
const GEO = {
  wide: { W: 760, w: 22, h: 84, pad: 14, y0: 14, rx: 12, tf: 19, th: 36, blk: 46, fs: 14, hs: 12 },
  phone: { W: 360, w: 24, h: 46, pad: 6, y0: 8, rx: 10, tf: 17, th: 33, blk: 44, fs: 13, hs: 12 },
} as const;
export function hall(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts), A = safeId(o.agent);
  const ws = Array.isArray(r.windows) && r.windows.length >= 1 && r.windows.length <= 24 ? r.windows : null;
  const bad = r.state === "missing" || !ws || ws.some((w: any) => !w || typeof w !== "object" || !(w.v === null || w.v === undefined || isCount(w.v)) || !text(w.label, 12) || !text(w.card, 240) || (w.name !== undefined && !text(w.name, 240))) || !ws.some((w: any) => isCount(w.v));
  const state = stateOf(r, bad);
  if (bad) return wrap("hall", state, gap("not reported"));
  const n = ws.length, max = Math.max(...ws.map((w: any) => (isCount(w.v) ? w.v : 0)), 1);
  const lamp = r.lamp === true ? n - 1 : -1;
  const view = (kind: "wide" | "phone") => {
    const G = GEO[kind], cols = kind === "phone" && n > 12 ? Math.ceil(n / 2) : n, nr = Math.ceil(n / cols);
    const col = (G.W - 2 * G.pad) / cols, w = Math.min(G.w, col * 0.78), slab = G.y0 + G.h + 14, rowH = slab + G.blk;
    const uid = `${A}${kind}`;
    let rows = "";
    for (let row = 0; row < nr; row++) {
      let svg = `<rect width="${G.W}" height="${slab}" rx="${G.rx}" fill="url(#stone-${A})"/><rect width="${G.W}" height="${slab}" rx="${G.rx}" fill="url(#wall-${A})" opacity=".5"/><rect width="${G.W}" height="${slab}" rx="${G.rx}" fill="url(#shade-${A})"/><rect width="${G.W}" height="${slab}" rx="${G.rx}" class="grain" filter="url(#grain-${A})"/>`;
      let cells = "";
      for (let c = 0; c < cols; c++) {
        const i = row * cols + c;
        if (i >= n) break;
        const x = ws[i], rr = w / 2, px = G.pad + c * col + (col - w) / 2, py = G.y0, last = i === lamp;
        const arch = `M${num(px)} ${py + G.h}V${num(py + rr)}A${num(rr)} ${num(rr)} 0 0 1 ${num(px + w)} ${num(py + rr)}V${py + G.h}Z`;
        const cid = `${uid}w${i}`;
        const v = isCount(x.v) ? x.v : null;
        svg += `<clipPath id="${cid}"><path d="${arch}"/></clipPath>`;
        if (v === null) svg += `<path d="${arch}" fill="url(#hatch-${A})" class="hatched win-gap" stroke-width="2"/>`;
        else {
          const fh = v === 0 ? 3 : Math.max(8, (v / max) * (G.h - 6));
          svg += `<path d="${arch}" fill="url(#sky-${A})" class="win-glass"/><g clip-path="url(#${cid})">${v > 0 ? `<circle cx="${num(px + rr)}" cy="${num(py + G.h - fh / 2)}" r="${num(w * 1.1)}" fill="url(#halo-${A})" class="halo"/>` : ""}<rect x="${num(px)}" y="${num(py + G.h - fh)}" width="${num(w)}" height="${num(fh)}" fill="url(#lit-${A})" class="${v === 0 ? "win-floor" : "win-light"}"/></g><path d="${arch}" class="win-frame${last ? " win-now" : ""}" fill="none" stroke-width="${last ? 3.5 : 2.5}"/><path d="M${num(px + rr)} ${num(py + 4)}V${py + G.h}" class="mullion" stroke-width="1"/>`;
        }
        const cx = num(G.pad + c * col + col / 2);
        if (v !== null) svg += `<text x="${cx}" y="${slab + G.tf}" text-anchor="middle" class="fig fig-${kind}">${v}</text>`;
        svg += `<text x="${cx}" y="${slab + G.th}" text-anchor="middle" class="hr hr-${kind}${last ? " nowtext" : ""}">${esc(x.label)}</text>`;
        if (last) svg += `<rect x="${num(Number(cx) - 10)}" y="${slab + G.th + 6}" width="20" height="4" rx="2" class="nowbar"/>`;
        cells += `<span class="hc"${markAttrs(x.card, x.name, n > 1 ? i / (n - 1) : 0)}></span>`;
      }
      svg += `<path d="M${G.pad - 6} ${G.y0 + G.h + 7}H${G.W - G.pad + 6}" class="sill" stroke-width="${kind === "wide" ? 4 : 3}" stroke-linecap="round"/>`;
      rows += `<div class="hrow"><svg class="hallsvg ${kind}" viewBox="0 0 ${G.W} ${rowH}" aria-hidden="true" focusable="false">${svg}</svg><span class="hcells ${kind}">${cells}</span></div>`;
    }
    return `<div class="hv ${kind}">${rows}</div>`;
  };
  const aria = `Most agents at once, hour by hour, oldest first: ${ws.map((w: any) => `${w.label} ${isCount(w.v) ? w.v : "not reported"}`).join(", ")}.${lamp >= 0 ? " The last window is now." : ""}`;
  const miss = ws.filter((w: any) => !isCount(w.v)).length;
  const legend = miss ? `<p class="legend"><span><i class="sw gap" aria-hidden="true"></i>not reported</span></p>` : "";
  const cap = text(o.caption, 200) ? `<p class="small">${esc(o.caption)}</p>` : "";
  return wrap("hall", state, `<div class="hall" role="group" aria-label="${esc(aria)}" data-row data-flat>${view("wide")}${view("phone")}</div>${cap}${legend}`);
}

// ---- lanes -----------------------------------------------------------------------------------------------------------
// The day's watch bill: a lane for each office that has a turn, a diamond for each turn at its time of day, now as a lamp-lit line.
// reading: `lanes: [{ label, turns: [{ x: 0..1 (the share of the day), card, name? }] }]` (1 to 12 lanes, 1 to 100 turns each), `nowX`
// (0..1, optional). Marks closer than a share of the track share a sub-row (they would sit on each other); the mark is an element
// over the drawing, so it can be pointed at and reached by keyboard. A lane is one row of marks; the lanes are one grid (Up and Down).
const LANE_SEP = 0.08;
const packRows = (xs: number[]): number[] => {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const last: number[] = [];
  const rows = new Array<number>(xs.length).fill(0);
  for (const [x, i] of order) {
    let r = last.findIndex((end) => x - end >= LANE_SEP);
    if (r < 0) r = last.length;
    last[r] = x;
    rows[i] = r;
  }
  return rows;
};
export function lanes(reading: any): string {
  const r = q(reading);
  const ls = Array.isArray(r.lanes) && r.lanes.length >= 1 && r.lanes.length <= 12 ? r.lanes : null;
  const goodTurn = (t: any) => t && typeof t === "object" && isNum(t.x) && t.x >= 0 && t.x <= 1 && text(t.card, 400) && (t.name === undefined || text(t.name, 400));
  const bad = r.state === "missing" || !ls || ls.some((l: any) => !l || typeof l !== "object" || !text(l.label, 60) || !Array.isArray(l.turns) || l.turns.length < 1 || l.turns.length > 100 || !l.turns.every(goodTurn)) || (r.nowX !== undefined && r.nowX !== null && !(isNum(r.nowX) && r.nowX >= 0 && r.nowX <= 1));
  const state = stateOf(r, bad);
  if (bad) return wrap("lanes", state, gap("not reported"));
  const hasNow = isNum(r.nowX);
  const axis = (["0h", "6h", "12h", "18h", "24h"] as const).map((t, k) => `<text x="${pc(k / 4)}" y="12" text-anchor="${k === 0 ? "start" : k === 4 ? "end" : "middle"}" class="hr">${t}</text>`).join("");
  let rows = `<div class="brow baxis"><span class="bn" aria-hidden="true"></span><svg class="laneaxis" width="100%" height="16" aria-hidden="true" focusable="false">${axis}</svg></div>`;
  for (const l of ls) {
    const packed = packRows(l.turns.map((t: any) => t.x)), nrow = Math.max(...packed) + 1, H = 26 + (nrow - 1) * 16;
    let g = "";
    for (let k = 0; k <= 24; k++) g += `<line x1="${pc(k / 24)}" x2="${pc(k / 24)}" y1="${k % 6 === 0 ? 0 : H - 5}" y2="${H}" class="${k % 6 === 0 ? "gl" : "tk"}"/>`;
    if (hasNow) g += `<line x1="${pc(r.nowX)}" x2="${pc(r.nowX)}" y1="0" y2="${H}" class="nowl" stroke-width="2"/>`;
    const diamonds = l.turns.map((t: any, i: number) => `<svg x="${pc(t.x)}" y="${13 + packed[i]! * 16}" width="1" height="1" overflow="visible"><path d="M-6 0L0-7L6 0L0 7Z" class="lz" stroke-width="1.5"/></svg>`).join("");
    const marks = l.turns.map((t: any, i: number) => `<span class="tm"${markAttrs(t.card, t.name, t.x)} data-r="${packed[i]}"></span>`).join("");
    rows += `<div class="brow" data-row><span class="bn">${esc(l.label)}</span><span class="lanebox"><svg class="lane" width="100%" height="${H}" aria-hidden="true" focusable="false">${g}${diamonds}</svg>${marks}</span></div>`;
  }
  return wrap("lanes", state, `<div class="bill" data-grid>${rows}</div>`);
}

// ---- turnLog ---------------------------------------------------------------------------------------------------------
// The day's turns as a ruled log: the time in the margin, the office, the agent's own words, a check's shape after them.
// reading: `rows: [{ at (an instant), shown (the time as drawn, "09:05"), by (office), text, check? }]` in the order to draw, 0 to 200; `checks`
// (optional): the counts of each check value as a line above. A check is one of the three; anything else is no shape. With no rows the log is
// the `empty` words (a true zero).
const CHECKS_SHAPE: Record<string, string> = {
  passed: '<circle cx="6" cy="6" r="4.2" class="ck-fill"/>',
  "sent back, then passed": '<circle cx="6" cy="6" r="4.2" class="ck-line"/><path d="M6 1.8A4.2 4.2 0 0 0 6 10.2Z" class="ck-fill"/>',
  held: '<rect x="2.4" y="2" width="2.4" height="8" class="ck-fill"/><rect x="7.2" y="2" width="2.4" height="8" class="ck-fill"/>',
};
const isInstant = (s: any) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}T/.test(s) && Number.isFinite(Date.parse(s));
export function turnLog(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts);
  const rows = Array.isArray(r.rows) && r.rows.length <= 200 ? r.rows : null;
  const bad = r.state === "missing" || !rows || rows.some((x: any) => !x || typeof x !== "object" || !isInstant(x.at) || !text(x.shown, 20) || !text(x.by, 60) || !text(x.text, 400));
  const state = stateOf(r, bad);
  if (bad) return wrap("turns", state, gap("not reported"));
  if (rows.length === 0) return wrap("turns", state, `<p class="empty">${esc(text(o.empty, 120) ? o.empty : "No turns yet today.")}</p>`);
  const checked = rows.some((x: any) => typeof x.check === "string" && Object.hasOwn(CHECKS_SHAPE, x.check));
  const items = rows.map((x: any) => {
    const ck = typeof x.check === "string" && Object.hasOwn(CHECKS_SHAPE, x.check) ? ` <span class="check-mark" data-check="${esc(x.check)}"${markAttrs(x.check, x.check)}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${CHECKS_SHAPE[x.check]}</svg></span>` : "";
    return `<li class="entry" data-by="${esc(x.by)}"${state === "stale" ? " data-stale" : ""}><time class="when" datetime="${esc(x.at)}">${esc(x.shown)}</time><span class="tsaid"><span class="by">${esc(x.by)}</span><span class="line">${esc(x.text)}${ck}</span></span></li>`;
  }).join("");
  return wrap("turns", state, `<ol class="logbook turns"${checked ? " data-row data-flat" : ""}>${items}</ol>`);
}

export const COUNCIL_PARTS = { bigFigure, onWatch, hall, lanes, turnLog };
