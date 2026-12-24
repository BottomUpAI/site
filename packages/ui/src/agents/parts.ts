/* eslint-disable @typescript-eslint/no-explicit-any */
// parts.mjs: the six parts of a page's body, each a pure function from a reading to markup.
//   log        what happened: time in the margin, one ruled line an entry, the agents' mark       (turns, incidents, dates)
//   almanac    days: weeks as rows, a tile a day with its figure printed in it                     (a count a day)
//   watchBill  who is on, when: a row of hours (or weeks), bars where on duty, "now" at the end    (a count an hour)
//   hoist      state: one pennant a state, its word and its time under it; the shape says the state
//   manifest   a queue: a ledger with dotted leaders to the figures and a total                    (counts that add up)
//   scale      one quantity against a ruled scale, with the range it has kept                      (a level, a dial)
// Rules every part keeps (test-parts.mjs draws hostile readings through all of them):
//   * Missing is taken from the PAYLOAD, never from a state flag alone: a reading that is absent, not a count where a
//     count is meant, negative, non-finite or over range is "not reported": a hatched frame, no digit, no zero.
//     The flag "missing" can only make a reading more missing, never less.
//   * A true zero is printed: 0.   * No style attribute, no script, no motion.   * Every string goes through esc().
//   * No part carries a source-and-time stamp: a page says that once, with asOf().   * `now` (ms) is an option, never read from a constant.
import { esc, fmtDay, fmtTime, ago, unitWord } from './text';
const ET = 'America/New_York';
const isNum = (v: any) => typeof v === 'number' && Number.isFinite(v);
const isCount = (v: any) => Number.isInteger(v) && v >= 0 && v <= 100000;
const isAt = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) && Number.isFinite(Date.parse(s));
// a real calendar day: Date.parse rolls '2026-02-31' over to March 3, so the day must come back as written
const isDay = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
const text = (s: any, max = 400) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
/** A safe copy of whatever arrived: plain objects and arrays only, a getter that throws is a missing field, depth and length are bounded, `__proto__` is just a key. */
function snap(v: any, depth = 0): any {
  if (v === null || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? undefined : v;
  if (depth > 5) return undefined;
  try {
    if (Array.isArray(v)) { const out: any[] = []; for (let i = 0; i < Math.min(v.length, 1001); i++) { try { out.push(snap(v[i], depth + 1)); } catch { out.push(undefined); } } return out; }
    const out: any = Object.create(null);
    for (const k of Object.keys(v)) { try { out[k] = snap(v[k], depth + 1); } catch { /* a getter that throws is a missing field */ } }
    return out;
  } catch { return Object.create(null); }
}
/** an object to read fields from: anything that is not a plain object (an array, a string, a number) is empty */
const q = (r: any): any => { const c = snap(r); return c && typeof c === 'object' && !Array.isArray(c) ? c : Object.create(null); };
/** a string option or field as text: a real string, a finite number, or the fallback (never "[object Object]") */
const wd = (v: any, d = ''): string => (typeof v === 'string' && v.trim() ? v : isNum(v) ? String(v) : d);
const plural = (n: any, many: any, one?: any) => `${n} ${unitWord(n, wd(many), wd(one))}`;
const dayOf = (d: any) => fmtDay(`${d}T17:00:00Z`);
const etDate = (iso: any) => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(new Date(iso));
const etHour = (iso: any) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: ET, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
const hh = (h: any) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}h`;
const stateOf = (r: any, bad: any) => (bad || r.state === 'missing' ? 'missing' : r.state === 'stale' ? 'stale' : 'ok');

// ---- the shell every part shares: an eyebrow (its form), a title, a stale flag, the body ------------------------------
// A part carries no source or time line: a page says that once (asOf). A stale part wears one small flag; a missing one says
// "not reported" once, in its hatched frame.
function shell({ kind, title, eyebrow, state, sub = '', body }: any) {
  const flag = state === 'stale' ? '<span class="flag stale">stale</span>' : '';
  return `<section class="part p-${kind}" data-state="${state}" data-part="${kind}"><header class="ph"><p class="eyebrow">${esc(eyebrow)}</p>${flag ? `<span class="flags">${flag}</span>` : ''}<div class="ttl"><h2>${esc(title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div></header>${body}</section>`;
}
const nowOf = (o: any): number => (isNum(o.now) ? o.now : Date.now());
/** how long an incident lasted or has lasted: '5 h 30 min', '1 d 6 h', '30 min' (ms between its two ends) */
export function spanText(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  return d ? `${d} d${h ? ` ${h} h` : ''}` : h ? `${h} h${mi ? ` ${mi} min` : ''}` : `${mi} min`;
}
let hz = 0;
const hatchDef = () => { const id = `pgh${++hz}`; return { id, def: `<defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="pg-hatch" x1="0" y1="0" x2="0" y2="5" stroke-width="1.4"/></pattern></defs>` }; };
const safeCls = (c: any) => String(c ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '');
const gap = (words: any) => `<div class="gapframe"><p class="none">${esc(words)}</p></div>`;

// ---- log ---------------------------------------------------------------------------------------------------------
// Rows are turns {at, text}, incidents {id, opened, closed, postmortem} or dated lines {on, text}. Any row that is none of
// these makes the whole reading missing (a log with a row we cannot read is not a log we can vouch for).
const dayPart = (iso: any) => { const h = etHour(iso); return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; };
export function log(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'Log'), unit = wd(o.unit, 'entries'), one = wd(o.one);
  const rows = Array.isArray(r.rows) && r.rows.length <= 200 ? r.rows : null;
  const kindOf = (x: any) => {
    if (!x || typeof x !== 'object') return null;
    if (isAt(x.at) && text(x.text)) return 'turn';
    if (isDay(x.on) && text(x.text) && (x.figure == null || text(x.figure, 30))) return 'dated';
    if (text(x.id, 120) && isAt(x.opened) && (x.closed == null || (isAt(x.closed) && Date.parse(x.closed) >= Date.parse(x.opened)))) return 'incident';
    return null;
  };
  const kinds = rows ? rows.map(kindOf) : [];
  const bad = r.state === 'missing' || !rows || kinds.includes(null);
  const state = stateOf(r, bad);
  const eyebrow = wd(o.eyebrow, 'log');
  if (bad) return shell({ kind: 'log', title, eyebrow, state, body: gap('not reported') });
  let list = rows.map((x: any, i: any) => ({ ...x, k: kinds[i] }));
  const same = new Set(kinds).size <= 1;
  if (same && kinds[0] === 'turn') list.sort((a: any, b: any) => Date.parse(a.at) - Date.parse(b.at));
  if (same && kinds[0] === 'incident') list.sort((a: any, b: any) => Date.parse(b.opened) - Date.parse(a.opened));
  if (same && kinds[0] === 'dated') list.sort((a: any, b: any) => (a.on < b.on ? -1 : 1));
  const nowMs = nowOf(o);
  let prev = '', items = '';
  for (const x of list) {
    if (x.k === 'turn') {
      const dp = `${etDate(x.at)} ${dayPart(x.at)}`;
      if (dp !== prev) items += `<li class="dp"><span>${dayPart(x.at)}</span></li>`;
      prev = dp;
      items += `<li class="entry"><time class="when" datetime="${esc(x.at)}">${fmtTime(x.at)}</time><p class="line"><span class="agent-mark" aria-hidden="true">◆</span>${esc(x.text)}</p></li>`;
    } else if (x.k === 'dated') {
      items += x.figure != null
        ? `<li class="entry fig"><time class="when" datetime="${esc(x.on)}">${dayOf(x.on)}</time><p class="line"><b class="bigfig">${esc(x.figure)}</b></p><p class="small">${esc(x.text)}</p></li>`
        : `<li class="entry"><time class="when" datetime="${esc(x.on)}">${dayOf(x.on)}</time><p class="line"><span class="agent-mark" aria-hidden="true">◆</span>${esc(x.text)}</p></li>`;
    } else {
      const open = x.closed == null, t0 = Date.parse(x.opened);
      const how = open ? (nowMs >= t0 ? `open ${spanText(nowMs - t0)}` : 'open') : `closed after ${spanText(Date.parse(x.closed) - t0)}`;
      items += `<li class="entry inc ${open ? 'open' : 'closed'}"><time class="when" datetime="${esc(x.opened)}">${fmtDay(x.opened)}</time><p class="line"><span class="lampdot ${open ? 'on' : 'off'}" aria-hidden="true"></span><span class="vh">${open ? 'open' : 'closed'}: </span>${esc(String(x.id))}</p><p class="small"><span class="s">${fmtTime(x.opened)} ET · ${how}</span>${text(x.office, 80) || x.postmortem ? `<span class="s">${[text(x.office, 80) ? esc(x.office) : '', x.postmortem ? 'postmortem filed' : ''].filter(Boolean).join(' · ')}</span>` : ''}</p></li>`;
    }
  }
  const n = list.length, nOpen = list.filter((x: any) => x.k === 'incident' && x.closed == null).length;
  const sub = list.length === 1 && list[0].figure != null ? '' : `${plural(n, unit, one)}${nOpen ? `, ${nOpen} open` : list.some((x: any) => x.k === 'incident') ? ', none open' : ''}`;
  const body = n ? `<ol class="logbook">${items}</ol>` : `<p class="empty">${esc(wd(o.empty, 'Nothing to report. The watch was quiet.'))}</p>`;
  return shell({ kind: 'log', title, eyebrow, state, sub, body });
}

// ---- almanac -----------------------------------------------------------------------------------------------------
export function almanac(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'Days'), unit = wd(o.unit), eyebrow = wd(o.eyebrow, 'almanac');
  const days = Array.isArray(r.days) && r.days.length && r.days.length <= 400 ? r.days : null;
  let bad = r.state === 'missing' || !days || days.some((d: any) => !d || typeof d !== 'object' || !isDay(d.date));
  if (!bad) for (let i = 1; i < days.length; i++) if (days[i].date <= days[i - 1].date) bad = true;
  const t = (d: any) => Date.parse(`${d}T12:00:00Z`);
  // the page draws the last 70 days: a reading with no figure in them is not reported, whatever came before
  const startMs = bad ? 0 : Math.max(t(days[0].date), t(days.at(-1).date) - 69 * 86400000);
  if (!bad && !days.some((d: any) => t(d.date) >= startMs && isCount(d.v))) bad = true;
  const state = stateOf(r, bad);
  if (bad) {
    const wk = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    return shell({ kind: 'almanac', title, eyebrow, state, body: gap('not reported') }).replace('<div class="gapframe">', `<div class="gapframe wide" data-w="${wk.length}">`);
  }
  const by = new Map<string, any>(days.map((d: any) => [d.date, d]));
  const last = days.at(-1).date, endMs = t(last);
  const vals = days.filter((d: any) => t(d.date) >= startMs && isCount(d.v)).map((d: any) => d.v);
  const max = Math.max(...vals, 1);
  // Every day read is a true zero: no wall of 0 boxes, one plain sentence (the days with no reading stay hatched, and are counted)
  const allZero = vals.length > 0 && vals.every((v: any) => v === 0);
  const today = isAt(r.at) && etDate(r.at) === last ? last : null;
  const iso = (ms: any) => new Date(ms).toISOString().slice(0, 10);
  const dow = (ms: any) => (new Date(ms).getUTCDay() + 6) % 7;
  let ms = startMs - dow(startMs) * 86400000, head = '', rowsHtml = '';
  let nGap = 0, nPart = 0, nRead = 0, total = 0;
  while (ms <= endMs) {
    let row = `<th scope="row"><span class="vh">week of </span>${dayOf(iso(ms))}</th>`;
    for (let c = 0; c < 7; c++, ms += 86400000) {
      if (ms < startMs || ms > endMs) { row += '<td class="blank"></td>'; continue; }
      const d = by.get(iso(ms)), v = d && isCount(d.v) ? d.v : null, isToday = iso(ms) === today;
      if (v == null) { nGap++; row += `<td class="day gap${isToday ? ' today' : ''}"><span class="vh">not reported${isToday ? ', today' : ''}</span></td>`; continue; }
      const part = d.partial === true;
      nRead++; total += v; if (part) nPart++;
      const lv = v === 0 ? 'z' : v / max <= 0.25 ? 'l1' : v / max <= 0.5 ? 'l2' : v / max <= 0.75 ? 'l3' : 'l4';
      row += `<td class="day ${lv}${part ? ' partial' : ''}${isToday ? ' today' : ''}${v >= 10000 ? ' w5' : v >= 1000 ? ' w4' : ''}">${allZero ? '<span class="vh">0</span>' : `<span class="n">${v}</span>`}${part ? '<span class="vh"> partial day</span>' : ''}${isToday ? '<span class="vh"> today</span>' : ''}</td>`;
    }
    rowsHtml += `<tr>${row}</tr>`;
  }
  head = `<tr><th scope="col"><span class="vh">week of</span></th>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((n: any) => `<th scope="col"><abbr title="${n}">${n.slice(0, 2)}</abbr></th>`).join('')}</tr>`;
  // the key lists only the states the page has; a lone partial day that is today is said once, as today
  const onlyToday = nPart === 1 && today && by.get(today)?.partial === true;
  const key = [nGap ? '<span><i class="sw gap" aria-hidden="true"></i>not reported</span>' : '', nPart && !onlyToday ? '<span><i class="sw partial" aria-hidden="true"></i>partial day</span>' : '', today ? `<span><i class="sw today" aria-hidden="true"></i>${onlyToday ? 'today, so far' : 'today'}</span>` : ''].filter(Boolean).join('');
  const read = days.filter((d: any) => t(d.date) >= startMs && isCount(d.v));
  const hi: any = read.reduce((a: any, d: any) => (d.v > a.v ? d : a)), lo = read.reduce((a: any, d: any) => (d.v < a.v ? d : a));
  const u = esc(unit || 'in all');
  const spanDays = Math.round((endMs - startMs) / 86400000) + 1;
  // a tie is said as a tie: "most 19, on 4 days", never one date out of four
  const ext = (word: any, pick: any) => { const same = read.filter((d: any) => d.v === pick.v); return `${word} <b>${pick.v}</b>, ${same.length > 1 ? `on ${same.length} days` : `on ${dayOf(pick.date)}`}`; };
  const covered = nRead === spanDays ? plural(spanDays, 'days', 'day') : `${nRead} of ${spanDays} days`;
  if (allZero && !nGap) return shell({ kind: 'almanac', title, eyebrow, state, body: `<p class="alm-none">${esc(wd(o.none, `No ${unit || 'activity'}`))} on ${spanDays === 1 ? 'this' : 'these'} ${plural(spanDays, 'days', 'day')}.</p>` });
  const side = allZero
    ? `<div class="alm-side"><p class="alm-none">${esc(wd(o.none, `No ${unit || 'activity'}`))} on the ${plural(nRead, 'days', 'day')} it reported.</p>${key ? `<p class="legend">${key}</p>` : ''}</div>`
    : `<div class="alm-side"><p class="alm-total"><b>${total}</b> ${u} in ${covered}</p><p class="alm-ext">${ext('Most', hi)} · ${ext('fewest', lo)}</p>${key ? `<p class="legend">${key}</p>` : ''}</div>`;
  const body = `<div class="alm"><table class="almanac"><caption class="vh">${esc(title)}: one figure a day${unit ? `, ${esc(unit)}` : ''}</caption><thead>${head}</thead><tbody>${rowsHtml}</tbody></table>${side}</div>`;
  return shell({ kind: 'almanac', title, eyebrow, state, body });
}

// ---- watch bill ----------------------------------------------------------------------------------------------------
// samples: a count for each hour (or week, or build), oldest first, null where not reported. reading.now, if given,
// is the count on duty now ({value, state, at}); a stale count is drawn hollow, because an asleep machine is not an empty house.
export function watchBill(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'On watch'), slot = wd(o.slot, 'hour'), unit = wd(o.unit, 'on watch');
  const s = Array.isArray(r.samples) && r.samples.length >= 2 && r.samples.length <= 60 ? r.samples : null;
  const okS = (v: any) => isCount(v);
  const bad = r.state === 'missing' || !s || s.some((v: any) => v != null && !okS(v)) || !s.some(okS);
  const state = stateOf(r, bad);
  const eyebrow = wd(o.eyebrow, 'watch bill');
  if (bad) return shell({ kind: 'bill', title, eyebrow, state, body: gap('not reported') });
  const nowV = q(r.now), nowGood = isCount(nowV.value) && nowV.state !== 'missing', nowStale = nowV.state === 'stale' && nowGood;
  const n = s.length, max = Math.max(...s.filter(okS), 1), H = 64, base = 60, W = n * 10, Hz = hatchDef();
  let bars = '', ticks = '', rows = '';
  const hourly = slot === 'hour' && isAt(r.at);
  const h0 = hourly ? etHour(r.at) - (n - 1) : 0;
  // the axis is marked AT bar indexes: bar i is the i-th slot; on an hourly bill bar 0 is 16:00 yesterday, bar 23 the current hour ('now')
  const marks = Array.isArray(o.axis) && o.axis.length > 1 ? o.axis.map((a: any) => wd(a)).map((a: any, k: any) => [Math.round((k * (n - 1)) / (o.axis.length - 1)), a]).filter(([, a]: any) => a)
    : hourly && n === 24 ? [[0, hh(h0)], [6, hh(h0 + 6)], [12, hh(h0 + 12)], [18, hh(h0 + 18)], [23, 'now']] : [[0, 'earliest'], [n - 1, 'latest']];
  for (const [i] of marks) ticks += `<line class="tk" x1="${i * 10 + 5}" x2="${i * 10 + 5}" y1="${base + 1}" y2="${base + (i === 0 || i === n - 1 ? 6 : 4)}"/>`;
  s.forEach((v: any, i: any) => {
    const x = i * 10 + 2, isLast = i === n - 1;
    const label = hourly ? hh(h0 + i) : wd(Array.isArray(o.names) ? o.names[i] : null, `${slot} ${i + 1}`);
    if (v == null) { bars += `<rect class="hz" fill="url(#${Hz.id})" x="${x}" y="${base - 8}" width="6" height="8"/>`; rows += `<tr><th scope="row">${esc(label)}</th><td>not reported</td></tr>`; return; }
    const h = v === 0 ? 2 : Math.max(4, (v / max) * (base - 6));
    bars += `<rect class="bar${v === 0 ? ' zero' : ''}${isLast ? ' latest' : ''}${isLast && nowStale ? ' hollow' : ''}" x="${x}" y="${(base - h).toFixed(1)}" width="6" height="${h.toFixed(1)}" rx="1.5"/>`;
    rows += `<tr><th scope="row">${esc(label)}</th><td>${v}</td></tr>`;
  });
  const hasNow = r.now !== undefined;
  const mark = `<line class="nowtick${nowStale ? ' hollow' : ''}" x1="${W - 4}" x2="${W - 4}" y1="2" y2="${base}"/>`;
  const svg = `<svg class="billsvg" viewBox="0 0 ${W} ${H + 8}" preserveAspectRatio="none" role="img" aria-label="${esc(`${title}: ${n} ${slot}s, oldest first. Most ${max} ${unit}.${s.some((v: any) => v == null) ? ` ${s.filter((v: any) => v == null).length} not reported.` : ''}`)}">${Hz.def}<line class="floor" x1="0" x2="${W}" y1="${base + 0.5}" y2="${base + 0.5}"/>${ticks}${bars}${nowGood || !hasNow ? mark : ''}</svg>`;
  const placed = [24, 12, 9].includes(n); // the stylesheet has a column rule for these counts; any other count falls back to an even spread
  const ax = `<div class="axis${placed ? ` pos n${n}` : ''}" aria-hidden="true">${marks.map(([i, a]: any) => `<span class="at${i}">${esc(a)}</span>`).join('')}</div>`;
  const nowLine = !hasNow ? '' : nowGood
    ? `<p class="nowline${nowStale ? ' stale' : ''}"><span class="lampdot ${nowStale ? 'off' : 'on'}" aria-hidden="true"></span>now: <b>${nowV.value}</b> ${esc(unit)}${nowStale && isAt(nowV.at) ? `, <em>stale, read ${esc(ago(nowV.at, nowOf(o)))}</em>` : ''}</p>`
    : '<p class="nowline missing"><span class="lampdot hatch" aria-hidden="true"></span>now: not reported</p>';
  const miss = s.filter((v: any) => v == null).length;
  const sub = o.noPeak ? '' : `${wd(o.peakWord, 'most')} ${max} ${unit}`;
  const keyItems = Array.isArray(o.legend) ? o.legend.filter((k: any) => Array.isArray(k)).map((k: any) => [safeCls(k[0]), wd(k[1])]).filter((k: any) => k[1]) : (miss ? [['gap', 'not reported']] : []);
  const legend = keyItems.length ? `<p class="legend">${keyItems.map(([c, w]: any) => `<span><i class="sw ${c}" aria-hidden="true"></i>${esc(w)}</span>`).join('')}</p>` : '';
  const body = `<div class="bill">${svg}${ax}</div>${legend}${nowLine}<div class="vh"><table><caption>${esc(title)} by ${esc(slot)}</caption><tbody>${rows}</tbody></table></div>`;
  return shell({ kind: 'bill', title, eyebrow, state, sub, body });
}

// ---- hoist ------------------------------------------------------------------------------------------------------
// flags: [{label, word, s: ok|warn|bad|none, at, state}]. One pennant a state; the SHAPE says the state (colour is a second cue):
// ok a pennant, warn a swallow-tail, bad a square flag with a bar, none a hollow ribbon (a time, no verdict), missing a furled roll.
const FLAG: Record<string, string> = {
  ok: '<path class="fl ok" d="M7 5L69 19L7 33Z"/>',
  warn: '<path class="fl warn" d="M7 5H69L55 19L69 33H7Z"/>',
  bad: '<path class="fl bad" d="M7 5H61V33H7Z"/><path class="bar-on-bad" d="M7 33L61 5"/>',
  none: '<path class="fl none" d="M7 13H69V25H7Z"/>',
  missing: '<path class="fl furled" fill="url(#HATCH)" d="M7 5H19V33H7Z"/>',
};
const WORD: Record<string, string> = { ok: 'ok', warn: 'warn', bad: 'bad', none: 'time only', missing: 'not reported' };
export function hoist(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'Signals'), eyebrow = wd(o.eyebrow, 'signals');
  const fl = Array.isArray(r.flags) && r.flags.length && r.flags.length <= 12 ? r.flags : null;
  const bad = r.state === 'missing' || !fl || fl.some((f: any) => !f || typeof f !== 'object');
  const state = stateOf(r, bad);
  if (bad) return shell({ kind: 'hoist', title, eyebrow, state, body: gap('not reported') });
  const items = fl.map((f: any) => {
    const named = text(f.label, 60), ok = f.state !== 'missing' && text(f.word, 60) && ['ok', 'warn', 'bad', 'none'].includes(f.s);
    const s = ok ? f.s : 'missing', stale = ok && f.state === 'stale', at = isAt(f.at) ? f.at : null;
    const hz1 = s === 'missing' ? hatchDef() : { id: '', def: '' };
    const svg = `<svg class="pen" viewBox="0 0 76 40" aria-hidden="true" focusable="false">${hz1.def}<path class="staff" d="M4 2V39"/>${FLAG[s]!.replace('HATCH', hz1.id)}</svg>`;
    const when = s === 'missing' ? '' : at ? `<time datetime="${esc(at)}">${fmtTime(at)} ET</time>${stale ? ' · stale' : ''}` : 'time not reported';
    return `<li class="flagitem ${s}${stale ? ' stale' : ''}">${svg}<span class="nm">${named ? esc(f.label) : 'signal'}</span><span class="wd">${s === 'missing' ? 'not reported' : esc(f.word)}</span><span class="tm">${when}</span><span class="vh"> (${WORD[s]} signal)</span></li>`;
  }).join('');
  if (o.compact) return `<section class="part p-hoist compact" data-state="${state}" data-part="hoist"><ul class="hoist">${items}</ul></section>`;
  return shell({ kind: 'hoist', title, eyebrow, state, body: `<ul class="hoist">${items}</ul>` });
}

// ---- manifest ---------------------------------------------------------------------------------------------------
export function manifest(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'Queue'), eyebrow = wd(o.eyebrow, 'manifest');
  let parts = Array.isArray(r.parts) ? r.parts : (r.open !== undefined || r.held !== undefined || r.finished !== undefined) ? [{ label: 'open', n: r.open, cls: 'open' }, { label: 'held', n: r.held, cls: 'held' }, { label: 'finished', n: r.finished, cls: 'finished' }] : null;
  if (parts && (parts.length < 1 || parts.length > 8)) parts = null;
  const bad = r.state === 'missing' || !parts || parts.some((p: any) => !p || typeof p !== 'object' || !text(p.label, 60) || !isCount(p.n));
  const state = stateOf(r, bad);
  const labels = parts && parts.every((p: any) => p && text(p.label, 60)) ? parts : [{ label: 'open', cls: 'open' }, { label: 'held', cls: 'held' }, { label: 'finished', cls: 'finished' }];
  const cls = (p: any) => (['open', 'held', 'finished'].includes(p.cls) ? p.cls : 'open');
  const total = bad ? null : parts.reduce((a: any, p: any) => a + p.n, 0);
  const line = (p: any, fig: any, extra = '') => `<div class="line${extra}"><dt>${extra ? '' : `<i class="mk ${cls(p)}" aria-hidden="true"></i>`}${esc(p.label)}</dt><dd${bad ? ' class="none"' : ''}>${fig}</dd></div>`;
  const cell = '<span class="hatchcell" role="img" aria-label="not reported"></span>'; // a hatched cell, not a dash: a dash reads as a minus
  const dl = labels.map((p: any) => line(p, bad ? cell : p.n)).join('') + line({ label: 'total' }, bad ? cell : total, ' total');
  const held = !bad && parts.find((p: any) => p.cls === 'held');
  const sub = bad ? '' : total === 0 ? 'nothing in the queue' : (held ? `${held.n} of ${total} ${held.label}` : `${total} in all`) + (text(o.caption, 80) ? `, ${o.caption}` : '');
  if (o.line) { // the whole queue as one line, for a page that only needs to say it
    const one = bad ? gap('not reported') : `<p class="qline"><span class="ql">${esc(wd(o.lead, 'Queue'))}</span>${parts.map((p: any) => `<span><b>${p.n}</b> ${esc(p.label)}</span>`).join('')}</p>`;
    return shell({ kind: 'manifest', title, eyebrow, state, body: one });
  }
  const body = `<dl class="ledger${bad ? ' hatch' : ''}">${dl}</dl>${bad ? '<p class="none">not reported</p>' : ''}`;
  return shell({ kind: 'manifest', title, eyebrow, state, sub, body });
}

// ---- scale ------------------------------------------------------------------------------------------------------
// One quantity on a ruled scale: ticks for each unit, the range it has kept as a band, the figure now as a lamp-light pointer.
const niceTop = (v: any) => { if (v <= 10) return Math.max(1, Math.ceil(v)); const p = 10 ** Math.floor(Math.log10(v)); for (const k of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p; return v; };
export function scale(reading: any, opts?: any): string {
  const o = q(opts), r = q(reading), title = wd(o.title, 'Level'), unit = wd(o.unit), eyebrow = wd(o.eyebrow, 'scale');
  const ofGiven = r.of !== undefined && r.of !== null;
  const ofOk = !ofGiven || (Number.isInteger(r.of) && r.of >= 1 && r.of <= 1000);
  const scaleGiven = r.scale !== undefined && r.scale !== null;
  const scaleOk = !scaleGiven || (isNum(r.scale) && r.scale > 0 && r.scale <= 1e6);
  const valOk = isNum(r.value) && r.value >= 0 && r.value <= 1e6 && (o.count === false || Number.isInteger(r.value));
  const top = ofGiven ? r.of : scaleGiven ? r.scale : null;
  const bad = r.state === 'missing' || !valOk || !ofOk || !scaleOk || (top != null && r.value > top);
  const state = stateOf(r, bad);
  if (bad) return shell({ kind: 'scale', title, eyebrow, state, body: `<div class="scalewrap"><div class="gapframe slim"><p class="none">not reported</p></div></div>` });
  const rangeOk = isNum(r.lo) && isNum(r.hi) && r.lo >= 0 && r.hi >= r.lo && r.hi <= 1e6 && (top == null || r.hi <= top);
  const S = top != null ? top : niceTop(Math.max(rangeOk ? r.hi : 0, r.value, 1) * 1.1);
  const X0 = 8, X1 = 292, x = (v: any) => X0 + (Math.min(v, S) / S) * (X1 - X0);
  const units = S >= 2 && S <= 12 && Number.isInteger(S) ? S : 10;
  let ticks = '';
  for (let j = 0; j <= units; j++) { const xx = x((j * S) / units); ticks += `<line class="tk${j === 0 || j === units ? ' end' : ''}" x1="${xx.toFixed(1)}" x2="${xx.toFixed(1)}" y1="24" y2="${j === 0 || j === units ? 34 : 30}"/>`; }
  const band = rangeOk ? `<rect class="usual" x="${x(r.lo).toFixed(1)}" y="26" width="${Math.max(2, x(r.hi) - x(r.lo)).toFixed(1)}" height="4" rx="2"/>` : '';
  const px = x(r.value);
  const ptr = `<path class="ptr" d="M${(px - 7).toFixed(1)} 3L${(px + 7).toFixed(1)} 3L${px.toFixed(1)} 20Z"/>`;
  const fmt = (v: any) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));
  const svg = `<svg class="scalesvg" viewBox="0 0 300 38" role="img" aria-label="${esc(`${title}: ${fmt(r.value)}${top != null ? ` of ${fmt(top)}` : ''} ${unit}`.trim())}"><line class="rl" x1="${X0}" x2="${X1}" y1="24" y2="24"/>${band}${ticks}${ptr}</svg>`;
  const ends = `<div class="axis" aria-hidden="true"><span>0</span><span>${fmt(S)}</span></div>`;
  const win = wd(o.window, '31 days');
  const fig = `<div class="fig"><b class="figure">${fmt(r.value)}</b>${top != null && ofGiven ? `<span class="of">of ${fmt(top)}</span>` : ''}${unit ? `<span class="unit">${esc(unit)}</span>` : ''}</div>`;
  const said = text(o.word, 80) && !title.toLowerCase().includes(String(o.word).toLowerCase());
  const words = [said ? esc(o.word) : '', rangeOk ? `highest ${fmt(r.hi)}, lowest ${fmt(r.lo)} in ${esc(win)}` : ''].filter(Boolean).join(' · ');
  return shell({ kind: 'scale', title, eyebrow, state, body: `<div class="scalewrap">${fig}<div class="rulerbox">${svg}${ends}</div></div>${words ? `<p class="small">${words}</p>` : ''}` });
}


// ---- asOf: the one line a page puts once, under its sheet ------------------------------------------------------------
/** "As of 15:20 ET · source: council, systems". `at` is one instant or a list (the latest valid one is said); `sources` are the feeds the
 *  page read. Anything missing is said plainly ("time not reported", "source not reported"); when nothing at all is known the line says
 *  there is no reading yet. With `now` and `stale: true` the age is added ("· 3 h ago"). */
export function asOf(opts?: any): string {
  const o = q(opts);
  const ats: number[] = (Array.isArray(o.at) ? o.at : [o.at]).filter((a: any) => isAt(a)).map((a: any) => Date.parse(a));
  const at = ats.length ? new Date(Math.max(...ats)).toISOString() : null;
  const src: string[] = (Array.isArray(o.sources) ? o.sources : []).map((x: any) => wd(x)).filter(Boolean).slice(0, 8);
  if (!at && !src.length) return '<p class="asof">No reading yet.</p>';
  const when = at ? `As of ${fmtTime(at)} ET` : 'Time not reported';
  const age = at && o.stale === true ? ` · ${esc(ago(at, nowOf(o)))}` : '';
  const from = src.length ? `source: ${src.map(esc).join(', ')}` : 'source not reported';
  return `<p class="asof">${when}${age} · ${from}</p>`;
}

export const PARTS = { log, almanac, watchBill, hoist, manifest, scale };
