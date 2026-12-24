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
import { spanText } from "./parts";
import { esc, fmtDay, fmtTime } from "./text";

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
  const li = (x: any) => {
    const ck = typeof x.check === "string" && Object.hasOwn(CHECKS_SHAPE, x.check) ? ` <span class="check-mark" data-check="${esc(x.check)}"${markAttrs(x.check, x.check)}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${CHECKS_SHAPE[x.check]}</svg></span>` : "";
    return `<li class="tentry" data-by="${esc(x.by)}"${state === "stale" ? " data-stale" : ""}><time class="when" datetime="${esc(x.at)}">${esc(x.shown)}</time><span class="tsaid"><span class="tby">${esc(x.by)}</span><span class="tline">${esc(x.text)}${ck}</span></span></li>`;
  };
  const ol = (list: any[], label: string) => `<ol class="logbook tlog" aria-label="${esc(label)}"${list.some((x: any) => typeof x.check === "string" && Object.hasOwn(CHECKS_SHAPE, x.check)) ? " data-row data-flat" : ""}>${list.map(li).join("")}</ol>`;
  if (rows.length <= 6) return wrap("turns", state, ol(rows, "Turns today, in order"));
  // Many turns: a wide screen lists them all; a phone folds the earlier ones away and shows the last three.
  const early = rows.slice(0, -3), late = rows.slice(-3);
  const fold = `<details class="earlier"><summary>${early.length} earlier turns, ${esc(early[0].shown)} to ${esc(early[early.length - 1].shown)}</summary>${ol(early, "Earlier turns today, in order")}</details>`;
  return wrap("turns", state, `<div class="tl-wide">${ol(rows, "Turns today, in order")}</div><div class="tl-phone">${fold}${ol(late, "The latest turns today, in order")}</div>`);
}

// ---- ledger ----------------------------------------------------------------------------------------------------------
// The queue by office: a name, its open, held and finished counts (each with its own mark: solid, hatched, hollow), the total, and a
// bar under the row on one shared scale; then a total row on its own scale. reading: `rows: [{ label, open, held, finished }]` (0 to 12),
// `total: { open, held, finished }` (optional). Any count that is not a count makes the whole ledger "not reported".
const MK: Record<string, string> = {
  open: '<rect x="1" y="1" width="10" height="10" class="mk-solid"/>',
  held: '<rect x="1" y="1" width="10" height="10" fill="url(#hatch-A)" class="mk-line"/>',
  finished: '<rect x="1.5" y="1.5" width="9" height="9" class="mk-hollow"/>',
};
const KINDS3 = ["open", "held", "finished"] as const;
export function ledger(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts), A = safeId(o.agent);
  const rows = Array.isArray(r.rows) && r.rows.length <= 12 ? r.rows : null;
  const three = (c: any) => c && typeof c === "object" && KINDS3.every((k) => isCount(c[k]));
  const tot = r.total === undefined || r.total === null ? null : q(r.total);
  const bad = r.state === "missing" || !rows || rows.some((x: any) => !three(x) || !text(x.label, 60)) || (tot !== null && !three(tot)) || (rows.length === 0 && tot === null);
  const state = stateOf(r, bad);
  if (bad) return wrap("ledger", state, gap("not reported"));
  const sum = (c: any) => c.open + c.held + c.finished;
  const mark = (k: string) => `<svg class="mk" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${MK[k]!.replace("A", A)}</svg>`;
  const bar = (c: any, scale: number) => {
    let x = 0, out = "";
    for (const k of KINDS3) {
      if (c[k] === 0) continue;
      const w = c[k] / scale;
      out += k === "open" ? `<rect x="${pc(x)}" y="0" width="${pc(w)}" height="6" class="mk-solid"/>` : k === "held" ? `<rect x="${pc(x)}" y="0.75" width="${pc(w)}" height="4.5" fill="url(#hatch-${A})" class="mk-line"/>` : `<rect x="${pc(x)}" y="0.75" width="${pc(w)}" height="4.5" class="mk-hollow"/>`;
      x += w;
    }
    return `<svg class="mbar" width="100%" height="6" aria-hidden="true" focusable="false">${out}</svg>`;
  };
  const fig = (k: string, n: number) => `<span class="f f-${k}">${mark(k)}<span class="vh">${k} </span><span class="n">${n}</span></span>`;
  const line = (label: string, c: any, scale: number, cls = "") => `<li class="mrow${cls}"><span class="mn">${esc(label)}</span><span class="ml" aria-hidden="true"></span>${KINDS3.map((k) => fig(k, c[k])).join("")}<span class="tt"><span class="vh">total </span>${sum(c)}</span>${bar(c, scale)}</li>`;
  const widest = Math.max(1, ...rows.map(sum));
  const key = `<p class="qkey" aria-hidden="true">${KINDS3.map((k) => `<span>${mark(k)} ${k}</span>`).join("")}</p>`;
  return wrap("ledger", state, `${key}<ol class="manifest" aria-label="Queue by office">${rows.map((x: any) => line(x.label, x, widest)).join("")}${tot ? line("total", tot, Math.max(1, sum(tot)), " total") : ""}</ol>`);
}

// ---- flow ------------------------------------------------------------------------------------------------------------
// Filed up and finished down, a column a day, oldest first. reading: `days: [{ label: "Nov 22", filed, finished }]` (2 to 62), a day with no
// reading has `filed: null`: a short hatched cell on the axis, never a full-height bar, and the key says how many are not reported.
// Each day has a cell over it that carries its card. One scale for both directions.
export function flow(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts), A = safeId(o.agent);
  const days = Array.isArray(r.days) && r.days.length >= 2 && r.days.length <= 62 ? r.days : null;
  const gapDay = (d: any) => d && typeof d === "object" && (d.filed === null || d.filed === undefined) && (d.finished === null || d.finished === undefined);
  const goodDay = (d: any) => d && typeof d === "object" && text(d.label, 20) && (gapDay(d) || (isCount(d.filed) && isCount(d.finished)));
  const bad = r.state === "missing" || !days || !days.every(goodDay) || days.every(gapDay);
  const state = stateOf(r, bad);
  if (bad) return wrap("flow", state, gap("not reported"));
  const n = days.length, bw = 10, mid = 48, top = Math.max(1, ...days.flatMap((d: any) => (gapDay(d) ? [] : [d.filed, d.finished]))), k = 40 / top;
  let g = "", cells = "";
  const miss = days.filter(gapDay).length;
  days.forEach((d: any, i: number) => {
    const x = i * bw + 1.2, w = bw - 2.4;
    if (gapDay(d)) {
      g += `<rect x="${num(x)}" y="${mid - 7}" width="${num(w)}" height="14" fill="url(#hatch-${A})" class="mk-line"/>`;
      cells += `<span class="fc"${markAttrs(`${d.label}: not reported`, undefined, n > 1 ? i / (n - 1) : 0)}></span>`;
      return;
    }
    g += `<rect x="${num(x)}" y="${num(mid - d.filed * k)}" width="${num(w)}" height="${num(d.filed * k)}" class="mk-solid"/>`;
    g += d.finished > 0 ? `<rect x="${num(x + 0.6)}" y="${mid + 3.6}" width="${num(w - 1.2)}" height="${num(Math.max(0, d.finished * k - 0.6))}" class="mk-hollow"/>` : `<path d="M${num(x)} ${mid + 3}h${num(w)}" class="mk-zero"/>`;
    const said = `${d.label}: filed ${d.filed}, finished ${d.finished}`;
    cells += `<span class="fc"${markAttrs(said, undefined, n > 1 ? i / (n - 1) : 0)}></span>`;
  });
  const key = `<p class="qkey" aria-hidden="true"><span><svg class="mk" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${MK.open}</svg> filed, up</span><span><svg class="mk" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${MK.finished}</svg> finished, down</span>${miss ? `<span><i class="sw gap" aria-hidden="true"></i> ${miss} not reported</span>` : ""}</p>`;
  const svg = `<svg class="flowsvg" viewBox="0 0 ${n * bw + 2} 96" aria-hidden="true" focusable="false">${g}<path d="M0 ${mid}H${n * bw + 2}" class="mk-axis"/></svg>`;
  const aria = `Filed and finished each day, ${days[0].label} to ${days[n - 1].label}.`;
  return wrap("flow", state, `${key}<div class="flowbox" role="group" aria-label="${esc(aria)}" data-row data-flat>${svg}<span class="fcells">${cells}</span></div><p class="dates" aria-hidden="true"><span>${esc(days[0].label)}</span><span>${esc(days[n - 1].label)}</span></p>`);
}

// ---- incidents -------------------------------------------------------------------------------------------------------
// The incident log, newest first: a lamp (lit while open), the word open or closed, the id and the office, when it opened and how long it ran,
// the postmortem as a link when there is one, and a thin bar from opened to closed on the axis the page chose. reading: `at` (the snapshot's
// instant: an open incident has been open until then), `from` (the axis's first day, "Nov 21"), `items`: [{ id, by, opened, closed (an instant, or
// null while open), bad? ("garbled" or "backwards": its times cannot be read, so it has no bar), x0, x1 (0..1 on the axis), early? (it began
// before the axis), href? (https only) }] (0 to 100; none is a true zero).
export function incidents(reading: any, opts?: any): string {
  const r = q(reading), o = q(opts);
  const items = Array.isArray(r.items) && r.items.length <= 100 ? r.items : null;
  const unit = (v: any) => isNum(v) && v >= 0 && v <= 1;
  const goodItem = (i: any) => i && typeof i === "object" && text(i.id, 120) && text(i.by, 60) && isInstant(i.opened) && (i.closed === null || i.closed === undefined || isInstant(i.closed)) && (i.bad === undefined || i.bad === "garbled" || i.bad === "backwards") && unit(i.x0) && unit(i.x1) && i.x1 >= i.x0 && (i.href === undefined || (typeof i.href === "string" && /^https:\/\/[^\s"'<>]+$/.test(i.href)));
  const bad = r.state === "missing" || !items || !items.every(goodItem) || !isInstant(r.at) || !text(r.from, 20);
  const state = stateOf(r, bad);
  if (bad) return wrap("incidents", state, gap("not reported"));
  if (items.length === 0) return wrap("incidents", state, `<p class="empty">${esc(text(o.empty, 120) ? o.empty : "No incidents on record.")}</p>`);
  const atMs = Date.parse(r.at);
  const lamp = (on: boolean) => (on ? '<svg class="lampsvg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="11" class="lamp-halo"/><circle cx="12" cy="12" r="6" class="lamp-on"/></svg>' : '<svg class="lampsvg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="6" class="lamp-off"/></svg>');
  const at = (iso: string) => `${fmtDay(iso)} ${fmtTime(iso)}`;
  const list = [...items].sort((a: any, b: any) => Date.parse(b.opened) - Date.parse(a.opened));
  const lis = list.map((i: any) => {
    const open = i.closed === null || i.closed === undefined, t0 = Date.parse(i.opened);
    const st = i.bad ? "unreadable" : open ? "open" : "closed";
    const when = i.bad ? `opened ${at(i.opened)} · times unreadable (${i.bad === "garbled" ? "closing time garbled" : "closed before opened"})` : open ? `opened ${at(i.opened)} · ${atMs >= t0 ? `open for ${spanText(atMs - t0)}` : "open"}` : `${at(i.opened)} to ${at(i.closed)} · closed after ${spanText(Date.parse(i.closed) - t0)}`;
    const w = Math.max(i.x1 - i.x0, 0.007);
    const x0 = Math.min(i.x0, 1 - w);
    const barBody = i.bad ? "" : open ? `<rect x="${pc(x0)}" y="2" width="${pc(w)}" height="10" fill="url(#hatch-${safeId(o.agent)})" class="mk-line"/><svg x="${pc(x0 + w)}" y="0" width="1" height="14" overflow="visible"><path d="M0 1L7 7L0 13" class="arrowtip"/></svg>` : `<rect x="${pc(x0)}" y="2" width="${pc(w)}" height="10" class="mk-solid"/>`;
    const link = i.href ? `<p class="pm"><a href="${esc(i.href)}">postmortem</a></p>` : "";
    const early = i.early ? `<span class="early"> · before ${esc(r.from)}, off this axis</span>` : "";
    return `<li class="inc is-${st}" data-state="${st}">${lamp(st === "open")}<div class="ib"><p class="it"><span class="st">${st}</span> <span class="nm">${esc(i.id)}</span> <span class="ibyo">${esc(i.by)}</span></p><p class="iw">${esc(when)}${early}</p>${link}<svg class="ibar" width="100%" height="14" aria-hidden="true" focusable="false"><line x1="0" x2="100%" y1="7" y2="7" class="mk-axis"/>${barBody}</svg></div></li>`;
  }).join("");
  return wrap("incidents", state, `<ol class="incs" aria-label="Incidents, newest first">${lis}</ol><p class="dates" aria-hidden="true"><span>${esc(r.from)}</span><span>${esc(fmtDay(r.at))}</span></p>`);
}

export const COUNCIL_PARTS = { bigFigure, onWatch, hall, lanes, turnLog, ledger, flow, incidents };
