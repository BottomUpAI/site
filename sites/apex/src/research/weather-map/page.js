// @ts-nocheck
// Made by tools/weather-map/ingest.mjs from the weather-print page's own script, without its comments and without its ?live mode
// (the site never asks a weather service from the browser); do not edit here.
import DAY from "./day.json?url";
import GEO from "./geo.json?url";
import { FEED } from "./feed";
const ROOT = document.querySelector(".wm");
const liveWanted = () => false, storedLiveDay = () => null, fetchLiveDay = async () => null;



const D = Math.PI / 180;
const t = (phi) => Math.tan(Math.PI / 4 + phi / 2);

const LCC = { lat1: 33, lat2: 45, lon0: -96, lat0: 39 };
const CONUS = { south: 24.5, north: 49.5, west: -125, east: -66.5 };

function lcc({ lat1, lat2, lon0, lat0 } = LCC) {
  const p1 = lat1 * D, p2 = lat2 * D;
  const n = Math.log(Math.cos(p1) / Math.cos(p2)) / Math.log(t(p2) / t(p1));
  const F = (Math.cos(p1) * Math.pow(t(p1), n)) / n;
  const rho0 = F / Math.pow(t(lat0 * D), n);
  const forward = (lat, lon) => {
    const rho = F / Math.pow(t(lat * D), n), th = n * (lon - lon0) * D;
    return { x: rho * Math.sin(th), y: rho0 - rho * Math.cos(th) };
  };
  const inverse = (x, y) => {
    const dy = rho0 - y;
    const rho = Math.sign(n) * Math.hypot(x, dy);
    const th = Math.atan2(Math.sign(n) * x, Math.sign(n) * dy);
    return { lat: (2 * Math.atan(Math.pow(F / rho, 1 / n)) - Math.PI / 2) / D, lon: lon0 + th / n / D };
  };
  return { n, forward, inverse };
}


function makeProjection({ width = 1000, pad = 0, bounds = CONUS, params = LCC } = {}) {
  const { forward, inverse } = lcc(params);
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (let k = 0; k <= 50; k++) { 
    const lon = bounds.west + ((bounds.east - bounds.west) * k) / 50;
    const lat = bounds.south + ((bounds.north - bounds.south) * k) / 50;
    for (const p of [forward(bounds.south, lon), forward(bounds.north, lon), forward(lat, bounds.west), forward(lat, bounds.east)]) {
      xmin = Math.min(xmin, p.x); xmax = Math.max(xmax, p.x);
      ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y);
    }
  }
  const scale = (width - 2 * pad) / (xmax - xmin);
  const height = (ymax - ymin) * scale + 2 * pad;
  const project = (lat, lon) => {
    const p = forward(lat, lon);
    return { x: pad + (p.x - xmin) * scale, y: pad + (ymax - p.y) * scale };
  };
  const invert = (x, y) => inverse((x - pad) / scale + xmin, ymax - (y - pad) / scale);
  return { project, invert, width, height, scale };
}



const HPA_PER_INHG = 33.8639;
const hpaToInHg = (h) => h / HPA_PER_INHG;

const cToF = (c) => (c * 9) / 5 + 32;

function makeGrid({ width, height, dx }) {
  const nx = Math.floor(width / dx) + 1, ny = Math.floor(height / dx) + 1;
  return { nx, ny, x0: 0, y0: 0, dx, v: new Float64Array(nx * ny).fill(NaN) };
}
const gx = (g, i) => g.x0 + i * g.dx;
const gy = (g, j) => g.y0 + j * g.dx;


function barnesAt(pts, val, x, y, L2) {
  let sw = 0, s = 0;
  for (let k = 0; k < pts.length; k++) {
    const ddx = pts[k].x - x, ddy = pts[k].y - y;
    const w = Math.exp(-(ddx * ddx + ddy * ddy) / L2);
    sw += w; s += w * val[k];
  }
  return sw > 1e-12 ? s / sw : NaN;
}


function barnes(pts, grid, { radius, gamma = 0.3, maskRadius = 1.5 * radius, clamp = true } = {}) {
  pts = pts.filter((p) => Number.isFinite(p.value) && Number.isFinite(p.x) && Number.isFinite(p.y));
  const g = { ...grid, v: new Float64Array(grid.nx * grid.ny).fill(NaN) };
  if (!pts.length) return g;
  const L2 = radius * radius, L2b = gamma * L2;
  const obs = pts.map((p) => p.value);
  const first = pts.map((p) => barnesAt(pts, obs, p.x, p.y, L2));
  const resid = obs.map((o, k) => o - first[k]);
  const lo = Math.min(...obs), hi = Math.max(...obs), M2 = maskRadius * maskRadius;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const x = gx(g, i), y = gy(g, j);
    let near = Infinity;
    for (const p of pts) near = Math.min(near, (p.x - x) ** 2 + (p.y - y) ** 2);
    if (near > M2) continue;
    let v = barnesAt(pts, obs, x, y, L2) + barnesAt(pts, resid, x, y, L2b);
    if (clamp) v = Math.min(hi, Math.max(lo, v));
    g.v[j * g.nx + i] = v;
  }
  return g;
}


function smooth(grid, passes = 1) {
  let a = grid.v;
  const { nx, ny } = grid, k = [1, 2, 1];
  for (let p = 0; p < passes; p++) {
    const b = new Float64Array(a.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = a[j * nx + i];
      if (Number.isNaN(c)) { b[j * nx + i] = NaN; continue; }
      let s = 0, w = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const v = a[jj * nx + ii];
        if (Number.isNaN(v)) continue;
        const ww = k[di + 1] * k[dj + 1];
        s += ww * v; w += ww;
      }
      b[j * nx + i] = s / w;
    }
    a = b;
  }
  return { ...grid, v: a };
}









const ANALYSIS_DEFAULTS = { radius: 60, gamma: 0.2, smooth: 1, dx: 8, mask: 35 };





function levels(grid, step, base = 0) {
  let lo = Infinity, hi = -Infinity;
  for (const v of grid.v) if (!Number.isNaN(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = [];
  if (lo > hi) return out;
  
  for (let k = Math.ceil((lo - base) / step - 1e-9); base + k * step <= hi + 1e-9; k++) out.push(+(base + k * step).toFixed(10));
  return out;
}


function isolines(grid, level) {
  const { nx, ny, v } = grid;
  const val = (i, j) => v[j * nx + i];
  const up = (a) => a >= level;
  const H = (i, j) => 2 * (j * nx + i), V = (i, j) => 2 * (j * nx + i) + 1; 
  const pt = new Map(), segs = [], at = new Map();
  const cross = (key, i0, j0, i1, j1) => {
    if (!pt.has(key)) {
      const a = val(i0, j0), b = val(i1, j1), t = (level - a) / (b - a);
      pt.set(key, [grid.x0 + (i0 + t * (i1 - i0)) * grid.dx, grid.y0 + (j0 + t * (j1 - j0)) * grid.dx]);
    }
    return key;
  };
  const seg = (e1, e2) => {
    const s = segs.push([e1, e2]) - 1;
    for (const e of [e1, e2]) (at.get(e) || at.set(e, []).get(e)).push(s);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
    if (Number.isNaN(a + b + c + d)) continue;
    const A = up(a), B = up(b), C = up(c), Dd = up(d);
    const top = A !== B && cross(H(i, j), i, j, i + 1, j);
    const right = B !== C && cross(V(i + 1, j), i + 1, j, i + 1, j + 1);
    const bottom = Dd !== C && cross(H(i, j + 1), i, j + 1, i + 1, j + 1);
    const left = A !== Dd && cross(V(i, j), i, j, i, j + 1);
    const es = [top, right, bottom, left].filter((e) => e !== false);
    if (es.length === 2) seg(es[0], es[1]);
    else if (es.length === 4) { 
      if (up((a + b + c + d) / 4) === A) { seg(top, right); seg(bottom, left); }
      else { seg(left, top); seg(right, bottom); }
    }
  }
  const used = new Uint8Array(segs.length), chains = [];
  const walk = (s0, eStart) => {
    const keys = [eStart];
    let s = s0, e = eStart;
    while (s !== undefined && !used[s]) {
      used[s] = 1;
      e = segs[s][0] === e ? segs[s][1] : segs[s][0];
      keys.push(e);
      s = at.get(e).find((t) => !used[t]);
    }
    const closed = keys.length > 2 && keys[0] === keys[keys.length - 1];
    if (closed) keys.pop();
    chains.push({ points: keys.map((k) => pt.get(k)), closed, level });
  };
  for (const [e, ss] of at) if (ss.length === 1 && !used[ss[0]]) walk(ss[0], e); 
  for (let s = 0; s < segs.length; s++) if (!used[s]) walk(s, segs[s][0]); 
  return chains;
}

const contours = (grid, lvls) => lvls.flatMap((l) => isolines(grid, l));


function chaikin(chain, iterations = 2) {
  let p = chain.points;
  for (let it = 0; it < iterations && p.length > 2; it++) {
    const q = [], n = p.length, m = chain.closed ? n : n - 1;
    if (!chain.closed) q.push(p[0]);
    for (let k = 0; k < m; k++) {
      const a = p[k], b = p[(k + 1) % n];
      q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    if (!chain.closed) q.push(p[n - 1]);
    p = q;
  }
  return { ...chain, points: p };
}


function arc(chain) {
  const p = chain.closed ? [...chain.points, chain.points[0]] : chain.points, s = [0];
  for (let k = 1; k < p.length; k++) s.push(s[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
  return { p, s, L: s[s.length - 1] };
}
function pointAt({ p, s, L }, d, closed) {
  d = closed ? ((d % L) + L) % L : Math.max(0, Math.min(L, d));
  let k = 1;
  while (k < s.length - 1 && s[k] < d) k++;
  const t = (d - s[k - 1]) / (s[k] - s[k - 1] || 1);
  return [p[k - 1][0] + t * (p[k][0] - p[k - 1][0]), p[k - 1][1] + t * (p[k][1] - p[k - 1][1])];
}


function labelSpots(chain, minSpacing, { minLength = minSpacing / 3, window = 12 } = {}) {
  const A = arc(chain);
  if (A.L < minLength || A.L === 0) return [];
  const n = Math.max(1, Math.floor(A.L / minSpacing)), w = Math.min(window, A.L / 4);
  const out = [];
  for (let k = 0; k < n; k++) {
    const s = ((k + 0.5) * A.L) / n;
    const [x, y] = pointAt(A, s, chain.closed);
    const a = pointAt(A, s - w / 2, chain.closed), b = pointAt(A, s + w / 2, chain.closed);
    let angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle <= -90) angle += 180;
    if (angle >= 75) angle -= 180; 
    out.push({ x, y, angle, s });
  }
  return out;
}


function splitAt(chain, spots, gap) {
  const A = arc(chain);
  const cuts = spots.map((sp) => [sp.s - gap / 2, sp.s + gap / 2]).sort((u, v) => u[0] - v[0]);
  const runs = [];
  if (!cuts.length) return [A.p];
  const shifts = chain.closed ? [-A.L, 0, A.L] : [0];
  const span = (from, to) => {
    if (to - from <= 0) return;
    const inner = [];
    for (let k = 0; k < A.s.length; k++) for (const m of shifts) {
      const d = A.s[k] + m;
      if (d > from && d < to) inner.push([d, A.p[k]]);
    }
    inner.sort((u, v) => u[0] - v[0]);
    runs.push([pointAt(A, from, chain.closed), ...inner.map((e) => e[1]), pointAt(A, to, chain.closed)]);
  };
  if (chain.closed) {
    for (let k = 0; k < cuts.length; k++) {
      const next = k + 1 < cuts.length ? cuts[k + 1][0] : cuts[0][0] + A.L;
      span(cuts[k][1], next);
    }
  } else {
    let from = 0;
    for (const [a, b] of cuts) { span(from, a); from = b; }
    span(from, A.L);
  }
  return runs;
}


function extrema(grid, { prominence = 0.03, radius = 4 } = {}) {
  const { nx, ny, v } = grid, get = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? NaN : v[j * nx + i]);
  const found = [];
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = get(i, j);
    if (Number.isNaN(c)) continue;
    let isMax = true, isMin = true, ok = true, ring = 0, nr = 0;
    for (let dj = -radius; dj <= radius; dj++) for (let di = -radius; di <= radius; di++) {
      if (!di && !dj) continue;
      const q = get(i + di, j + dj);
      if (Number.isNaN(q)) { if (Math.abs(di) <= 1 && Math.abs(dj) <= 1) ok = false; continue; }
      if (q > c) isMax = false;
      if (q < c) isMin = false;
      if (Math.max(Math.abs(di), Math.abs(dj)) === radius) { ring += q; nr++; }
    }
    if (!ok || isMax === isMin || !nr) continue;
    const prom = isMax ? c - ring / nr : ring / nr - c;
    if (prom < prominence) continue;
    const fit = (l, r) => { const d = l - 2 * c + r; return d ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0; };
    const oi = fit(get(i - 1, j), get(i + 1, j)), oj = fit(get(i, j - 1), get(i, j + 1));
    found.push({ type: isMax ? 'H' : 'L', x: grid.x0 + (i + oi) * grid.dx, y: grid.y0 + (j + oj) * grid.dx, value: c, prom });
  }
  found.sort((a, b) => b.prom - a.prom);
  const kept = [], R = radius * grid.dx;
  for (const f of found) if (!kept.some((k) => k.type === f.type && Math.hypot(k.x - f.x, k.y - f.y) <= R)) kept.push(f);
  return kept.map(({ prom, ...rest }) => rest);
}


function makePaper(w, h, seed = 7) {
  let a = seed; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#faecc6'; g.fillRect(0, 0, w, h); 
  for (let k = 0; k < 26; k++) { 
    const x = rnd() * w, y = rnd() * h, r = 90 + rnd() * 330, gr = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() < 0.6; gr.addColorStop(0, dark ? 'rgba(150,120,60,.07)' : 'rgba(255,250,225,.09)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const im = g.getImageData(0, 0, w, h), d = im.data; 
  for (let k = 0; k < d.length; k += 4) { const n = (rnd() - 0.5) * 16; d[k] += n; d[k + 1] += n; d[k + 2] += n * 1.1; }
  g.putImageData(im, 0, 0);
  g.lineCap = 'round';
  for (let k = 0; k < Math.round(w * h / 1200); k++) { 
    const x = rnd() * w, y = rnd() * h, L = 4 + rnd() * 14, t = rnd() * 6.28;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(120,95,50,.13)' : 'rgba(255,255,240,.2)'; g.lineWidth = 0.5 + rnd() * 0.5;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * L / 2 + rnd() * 3, y + Math.sin(t) * L / 2 + rnd() * 3, x + Math.cos(t) * L, y + Math.sin(t) * L); g.stroke();
  }
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(110,80,40,${0.1 + rnd() * 0.25})`; const r = 0.5 + rnd() * 1.4; g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, 6.3); g.fill(); } 
  
  for (const [x1, y1, x2, y2] of [[w / 2, 0, w / 2, h], [0, h / 2, w, h / 2], [w / 4, 0, w / 4, h], [3 * w / 4, 0, 3 * w / 4, h]].slice(0, 2)) {
    let gr = g.createLinearGradient(x1 - 3, y1 - 3, x1 + (x2 === x1 ? 3 : 0), y1 + (y2 === y1 ? 3 : 0));
    gr = g.createLinearGradient(x1 === x2 ? x1 - 4 : 0, y1 === y2 ? y1 - 4 : 0, x1 === x2 ? x1 + 4 : 0, y1 === y2 ? y1 + 4 : 0);
    gr.addColorStop(0, 'rgba(255,255,240,0)'); gr.addColorStop(0.45, 'rgba(255,255,240,.16)'); gr.addColorStop(0.55, 'rgba(90,70,30,.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x1 === x2 ? x1 - 4 : 0, y1 === y2 ? y1 - 4 : 0, x1 === x2 ? 8 : w, y1 === y2 ? 8 : h);
  }
  const e = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.55); 
  e.addColorStop(0, 'rgba(120,90,40,0)'); e.addColorStop(1, 'rgba(120,90,40,.24)');
  g.fillStyle = e; g.fillRect(0, 0, w, h);
  return c;
}




function curlSvg(d, S, id = 'c') {
  const f = (n) => Math.round(n * 10) / 10, P = (x, y) => f(x) + ' ' + f(y);
  const A = P(S, S - d), C = P(S - d, S), T = P(S - d * 0.9, S - d * 0.9), M = [S - d / 2, S - d / 2];
  const flap = `M${A}Q${P(S - d * 0.5, S - d * 1.07)} ${T}Q${P(S - d * 1.07, S - d * 0.5)} ${C}Z`;
  const lin = (n, [x1, y1], [x2, y2], stops) => `<linearGradient id="${id}${n}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  
  
  const tri = `M${A}L${S} ${S}L${C}Z`, k = (n) => f(S - d + n * d);
  const print = `<g clip-path="url(#${id}t)" opacity=".75"><path d="M${k(-0.1)} ${k(0.95)}Q${k(0.55)} ${k(0.55)} ${k(1.05)} ${k(0.3)}" fill="none" stroke="#c9584a" stroke-width="1"/>`
    + `<path d="M${k(0.35)} ${k(1.1)}q${f(d * 0.12)} ${f(-d * 0.3)} ${f(d * 0.5)} ${f(-d * 0.45)}t${f(d * 0.4)} ${f(-d * 0.3)}" fill="none" stroke="#6c9e98" stroke-width=".6"/>`
    + `<circle cx="${k(0.82)}" cy="${k(0.72)}" r="4.4" fill="none" stroke="#c9584a" stroke-width="1.2"/></g>`;
  return `<defs><clipPath id="${id}t"><path d="${tri}"/></clipPath>${lin('u', M, [S, S], [[0, 'rgba(40,30,10,.55)'], [0.3, 'rgba(40,30,10,.18)'], [1, 'rgba(40,30,10,0)']])}`
    + `${lin('b', M, [S - d * 0.9, S - d * 0.9], [[0, '#b9ad88'], [0.25, '#d6cbaa'], [0.6, '#e2d8bb'], [1, '#d2c6a3']])}`
    + `<filter id="${id}s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${f(3 + d * 0.07)}"/></filter></defs>`
    + `<path d="${tri}" fill="#e3d4ac"/>${print}<path d="${tri}" fill="url(#${id}u)"/>` 
    + `<path d="${flap}" transform="translate(${f(-d * 0.06)} ${f(-d * 0.045)})" fill="#1a140a" opacity=".3" filter="url(#${id}s)"/>` 
    + `<path d="${flap}" fill="url(#${id}b)" stroke="#a89c76" stroke-width=".5"/>` 
    + `<path d="M${A}L${C}" stroke="#f6efd8" stroke-width=".8" opacity=".5"/>`; 
}








const CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,' -*\u2212+\u2014";
const TAB = {
  serif: [72, 67, 67, 72, 61, 56, 72, 72, 33, 39, 72, 61, 89, 72, 72, 56, 72, 67, 56, 61, 72, 72, 94, 72, 72, 61, 44, 50, 44, 50, 44, 33, 50, 50, 28, 28, 50, 28, 78, 50, 50, 50, 50, 33, 39, 28, 50, 50, 72, 50, 50, 44, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 25, 25, 18, 25, 33, 50, 56, 56, 100],
  narrowB: [59, 59, 59, 59, 55, 50, 64, 59, 23, 46, 59, 50, 68, 59, 64, 55, 64, 59, 55, 50, 59, 55, 77, 55, 55, 50, 46, 50, 46, 50, 46, 27, 50, 50, 23, 23, 46, 23, 73, 50, 50, 50, 50, 32, 46, 27, 50, 46, 64, 46, 46, 41, 46, 46, 46, 46, 46, 46, 46, 46, 46, 46, 23, 23, 19, 23, 27, 32, 48, 48, 82],
};
function textWidth(s, face, size) {
  const t = TAB[face]; let w = 0;
  for (const c of String(s)) { const k = CH.indexOf(c); w += k < 0 ? 55 : t[k]; }
  return (w * size) / 100;
}

const R = 7; 


function nameCands(w, h) {
  const c = [];
  const ring = (d, k) => {
    c.push([d, -h / 2, 0 + k], [d, -h / 2 - 5, 1 + k], [d, -h / 2 + 5, 1 + k], [-d - w, -h / 2, 2 + k], [-d - w, -h / 2 - 5, 3 + k], [-d - w, -h / 2 + 5, 3 + k],
      [3, -d - h + 2, 2 + k], [-w / 2, -d - h, 2.5 + k], [-w + 3, -d - h + 2, 3 + k], [3, d - 2, 2 + k], [-w / 2, d, 2.5 + k], [-w + 3, d - 2, 3 + k]);
  };
  ring(R, 0); ring(R + 9, 5); ring(R + 19, 9); ring(R + 31, 14);
  return c;
}


function figCands(w, h) {
  const c = [];
  const ring = (d, k) => {
    for (const [f, q] of [[0.5, 0], [0.8, 0.4], [0.2, 0.4], [1, 0.9], [0, 0.9]]) c.push([-w * f + (f === 1 ? 4 : f === 0 ? -4 : 0), d, q + k], [-w * f + (f === 1 ? 4 : f === 0 ? -4 : 0), -d - h, 1.2 + q + k]);
    for (const [dy, q] of [[-h / 2, 0], [2, 0.4], [-h - 2, 0.4], [5, 0.9], [-h - 5, 0.9]]) c.push([d, dy, 2 + q + k], [-d - w, dy, 2.2 + q + k]);
    
    for (const [dy, q] of [[-w / 2, 0], [-w + 4, 0.5], [-4, 0.5]]) c.push([d, dy, 3.5 + q + k, 1], [-d - h, dy, 3.5 + q + k, 1]);
    c.push([-h / 2, d, 4.5 + k, 1], [-h / 2, -d - w, 4.5 + k, 1]);
  };
  ring(R, 0); ring(R + 4, 1.5); ring(R + 8, 3); ring(R + 12, 5); ring(R + 16, 9); ring(R + 22, 14); 
  return c;
}

const pad = (b, d = 0.8) => [b[0] - d, b[1] - d, b[2] + d, b[3] + d]; 
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }


function placeLabels(labels, fixed, { anchors = [], bounds = [-Infinity, -Infinity, Infinity, Infinity], seed = 1, moves = 200 * labels.length } = {}) {
  const BIG = 1000, n = labels.length, G = 24;
  
  const grid = new Map(), cells = (b, f) => { for (let gx = Math.floor(b[0] / G); gx <= Math.floor(b[2] / G); gx++) for (let gy = Math.floor(b[1] / G); gy <= Math.floor(b[3] / G); gy++) f(gx * 4096 + gy); };
  fixed.forEach((b, k) => cells(b, (key) => { if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k); }));
  const fixedHit = (b) => {
    for (let gx = Math.floor(b[0] / G); gx <= Math.floor(b[2] / G); gx++) for (let gy = Math.floor(b[1] / G); gy <= Math.floor(b[3] / G); gy++) {
      const a = grid.get(gx * 4096 + gy); if (a) for (let m = 0; m < a.length; m++) if (hit(b, fixed[a[m]])) return true;
    }
    return false;
  };
  
  const C = labels.map((L) => { const others = anchors.filter(([ax, ay]) => Math.abs(ax - L.x) < 120 && Math.abs(ay - L.y) < 120 && (ax !== L.x || ay !== L.y)); return L.cands.map(([dx, dy, cost, up]) => {
    const w = up ? L.h : L.w, h = up ? L.w : L.h, box = [L.x + dx, L.y + dy, L.x + dx + w, L.y + dy + h];
    let c = cost;
    if (box[0] < bounds[0] || box[1] < bounds[1] || box[2] > bounds[2] || box[3] > bounds[3] || fixedHit(box)) c += BIG;
    
    const cx = Math.max(box[0], Math.min(L.x, box[2])), cy = Math.max(box[1], Math.min(L.y, box[3])), own = Math.hypot(cx - L.x, cy - L.y);
    if (c < BIG) for (const [ax, ay] of others) { const qx = Math.max(box[0], Math.min(ax, box[2])), qy = Math.max(box[1], Math.min(ay, box[3])); if (Math.hypot(qx - ax, qy - ay) + 2 < own) { c += 8; break; } }
    return { box, c, up: !!up };
  }); });
  
  for (let i = 0; i < n; i++) { const ok = C[i].filter((q) => q.c < BIG); C[i] = ok.length ? ok : [C[i].reduce((a, b) => (b.c < a.c ? b : a))]; }
  const env = C.map((cs) => cs.reduce((e, q) => [Math.min(e[0], q.box[0]), Math.min(e[1], q.box[1]), Math.max(e[2], q.box[2]), Math.max(e[3], q.box[3])], [Infinity, Infinity, -Infinity, -Infinity]));
  const conf = C.map((cs) => cs.map(() => []));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (hit(env[i], pad(env[j])))
    for (let a = 0; a < C[i].length; a++) { const A = C[i][a].box; if (hit(A, pad(env[j]))) for (let b = 0; b < C[j].length; b++) if (hit(A, pad(C[j][b].box))) { conf[i][a].push(j, b); conf[j][b].push(i, a); } }
  const st = new Int32Array(n).fill(-1);
  const costOf = (i, k) => { let c = C[i][k].c; const l = conf[i][k]; for (let m = 0; m < l.length; m += 2) if (st[l[m]] === l[m + 1]) c += BIG; return c; };
  
  const order = labels.map((_, i) => i).sort((a, b) => C[a].filter((q) => q.c < BIG).length - C[b].filter((q) => q.c < BIG).length || a - b);
  for (const i of order) { let bk = 0, bc = Infinity; for (let k = 0; k < C[i].length; k++) { const c = costOf(i, k); if (c < bc) { bc = c; bk = k; } } st[i] = bk; }
  const total = () => { let t = 0; for (let i = 0; i < n; i++) { t += C[i][st[i]].c; const l = conf[i][st[i]]; for (let m = 0; m < l.length; m += 2) if (st[l[m]] === l[m + 1]) t += BIG / 2; } return t; };
  
  const rnd = rng(seed); let cur = total(), best = cur, bestSt = st.slice();
  let hot = [];
  for (let m = 0; m < moves && n; m++) {
    if (m % 500 === 0) { hot = []; for (let q = 0; q < n; q++) if (costOf(q, st[q]) >= BIG) { hot.push(q); for (let r = 0; r < conf[q][st[q]].length; r += 2) hot.push(conf[q][st[q]][r]); } }
    
    const near = hot.length && rnd() < 0.5 ? hot[Math.floor(rnd() * hot.length)] : -1, i0 = near >= 0 ? near : Math.floor(rnd() * n);
    const nb = near >= 0 && rnd() < 0.5 ? env.map((e, j) => j).filter((j) => hit(env[j], env[i0])) : null, i = nb ? nb[Math.floor(rnd() * nb.length)] : i0;
    const T = 3 * Math.pow(0.002, m / moves), k = Math.floor(rnd() * C[i].length), was = st[i];
    if (k === was) continue;
    const d = costOf(i, k) - costOf(i, was);
    if (d <= 0 || rnd() < Math.exp(-d / T)) { st[i] = k; cur += d; if (cur < best - 1e-9) { best = cur; bestSt = st.slice(); } }
  }
  st.set(bestSt);
  for (let pass = 0; pass < 4; pass++) for (let i = 0; i < n; i++) { let bk = st[i], bc = costOf(i, bk); for (let k = 0; k < C[i].length; k++) { const c = costOf(i, k); if (c < bc - 1e-9) { bc = c; bk = k; } } st[i] = bk; }
  return labels.map((_, i) => ({ box: C[i][st[i]].box, upright: C[i][st[i]].up, ok: costOf(i, st[i]) < BIG }));
}





const DISTRICTS = [
  ['New England', 'New England'],
  ['Middle Atlantic States', 'the middle Atlantic states'],
  ['South Atlantic States', 'the south Atlantic states'],
  ['Florida Peninsula', 'the Florida peninsula'],
  ['Eastern Gulf States', 'the east Gulf states'],
  ['Western Gulf States', 'the west Gulf states'],
  ['Rio Grande Valley', 'the Rio Grande valley'],
  ['Ohio Valley and Tennessee', 'the Ohio valley and Tennessee'],
  ['Lower Lakes', 'the lower lake region'],
  ['Upper Lakes', 'the upper lake region'],
  ['Upper Mississippi Valley', 'the upper Mississippi valley'],
  ['Missouri Valley', 'the Missouri valley'],
  ['Extreme Northwest', 'the extreme northwest'],
  ['Northern Slope', 'on the northern slope'],
  ['Middle Slope', 'on the middle slope'],
  ['Southern Slope', 'on the southern slope'],
  ['Plateau Stations', 'on the plateau'],
  ['Pacific Coast Districts', 'on the Pacific coast'],
];
const DIDX = Object.fromEntries(DISTRICTS.map(([h], k) => [h, k]));


function districtOf(s) {
  const { state: st, lat, lon } = s;
  if (s.coast === 'lakes') return DIDX[['NY', 'PA', 'OH'].includes(st) || (st === 'MI' && lat < 42.6) ? 'Lower Lakes' : 'Upper Lakes'];
  if (['ME', 'NH', 'VT', 'MA', 'RI', 'CT'].includes(st)) return DIDX['New England'];
  if (st === 'PA' && lon < -78) return DIDX['Ohio Valley and Tennessee'];
  if (['NY', 'NJ', 'PA', 'DE', 'MD', 'DC', 'VA'].includes(st)) return DIDX['Middle Atlantic States'];
  if (['NC', 'SC'].includes(st)) return DIDX['South Atlantic States'];
  if (st === 'GA') return DIDX[s.name === 'Atlanta' ? 'Eastern Gulf States' : 'South Atlantic States'];
  if (st === 'FL') return DIDX[lon < -83 ? 'Eastern Gulf States' : lat < 29.4 ? 'Florida Peninsula' : 'South Atlantic States'];
  if (['AL', 'MS'].includes(st) || (st === 'LA' && lon > -91)) return DIDX['Eastern Gulf States'];
  if (['LA', 'AR'].includes(st)) return DIDX['Western Gulf States'];
  if (st === 'TX') return DIDX[lon < -100.5 ? (lat > 34.5 ? 'Middle Slope' : 'Southern Slope') : lat < 26.5 || (lat < 28 && lon < -98.5) ? 'Rio Grande Valley' : 'Western Gulf States'];
  if (['TN', 'KY', 'IN', 'OH', 'WV'].includes(st)) return DIDX['Ohio Valley and Tennessee'];
  if (st === 'MO') return DIDX[lon > -91 ? 'Upper Mississippi Valley' : 'Missouri Valley'];
  if (['IA', 'MN', 'WI', 'IL'].includes(st)) return DIDX['Upper Mississippi Valley'];
  if (['NE', 'SD'].includes(st)) return DIDX[lon < -100 ? 'Northern Slope' : 'Missouri Valley'];
  if (st === 'KS') return DIDX[lon < -99 ? 'Middle Slope' : 'Missouri Valley'];
  if (st === 'ND') return DIDX['Extreme Northwest'];
  if (st === 'OK') return DIDX['Middle Slope'];
  if (st === 'MT' || st === 'WY') return DIDX[lon < -112 || (st === 'WY' && lon < -108.5) ? 'Plateau Stations' : 'Northern Slope'];
  if (st === 'CO') return DIDX[lon < -106 ? 'Plateau Stations' : 'Middle Slope'];
  if (st === 'NM') return DIDX[lon > -105 ? 'Southern Slope' : 'Plateau Stations'];
  if (['AZ', 'UT', 'NV', 'ID'].includes(st)) return DIDX['Plateau Stations'];
  if (['WA', 'OR'].includes(st)) return DIDX[lon > -121 ? 'Plateau Stations' : 'Pacific Coast Districts'];
  if (st === 'CA') return DIDX['Pacific Coast Districts'];
  return -1;
}







const obAt = (day, s, k) => (k >= 0 ? day.obs[s.id]?.[day.hours[k]] || null : null);
const mphOf = (kt) => Math.round(kt * 1.15078);
const listOf = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

const inList = (names) => { const on = names.filter((n) => n.startsWith('on ')).map((n) => n.slice(3)), inn = names.filter((n) => !n.startsWith('on '));
  return [inn.length ? 'in ' + listOf(inn) : '', on.length ? 'on ' + listOf(on) : ''].filter(Boolean).join(', and '); };
const WDIRS = ['northerly', 'northeasterly', 'easterly', 'southeasterly', 'southerly', 'southwesterly', 'westerly', 'northwesterly'];


function writeSynopsis(day, i) {
  const span = Math.min(24, i), dup = new Set(day.stations.map((q) => q.name).filter((n, k, a) => a.indexOf(n) !== k));
  const nm = (s) => (dup.has(s.name) ? `${s.name}, ${s.state}` : s.name);
  const dn = (k) => DISTRICTS[k][1], dIn = (k) => inList([dn(k)]);
  const rows = day.stations.map((s) => ({ s, d: districtOf(s), o: obAt(day, s, i), o8: obAt(day, s, i - 8), oS: obAt(day, s, i - span) })).filter((r) => r.o && r.d >= 0);
  const withP = rows.filter((r) => r.o.slp != null);
  if (!withP.length) return { head: 'SYNOPSIS.', text: '' };
  const out = [];
  const inh = (h) => hpaToInHg(h).toFixed(2);
  const hi = withP.reduce((a, b) => (b.o.slp > a.o.slp ? b : a)), lo = withP.reduce((a, b) => (b.o.slp < a.o.slp ? b : a));
  out.push(`The barometer is highest ${dIn(hi.d)} (${nm(hi.s)}, ${inh(hi.o.slp)}) and lowest ${dIn(lo.d)} (${nm(lo.s)}, ${inh(lo.o.slp)}).`);
  const ch = withP.filter((r) => r.o8 && r.o8.slp != null).map((r) => ({ r, d: hpaToInHg(r.o.slp) - hpaToInHg(r.o8.slp) }));
  if (ch.length) {
    const fall = ch.reduce((a, b) => (b.d < a.d ? b : a)), rise = ch.reduce((a, b) => (b.d > a.d ? b : a)), p = [];
    if (fall.d < -0.004) p.push(`fallen most at ${nm(fall.r.s)} (${(-fall.d).toFixed(2).replace(/^0/, '')} in.)`);
    if (rise.d > 0.004) p.push(`risen most at ${nm(rise.r.s)} (${rise.d.toFixed(2).replace(/^0/, '')} in.)`);
    if (p.length) out.push(`In eight hours it has ${p.join(' and ')}.`);
  }
  
  if (span > 0) {
    const fell = { RA: new Set(), SN: new Set() };
    for (const s of day.stations) { const d = districtOf(s); if (d < 0) continue;
      for (let k = i - span + 1; k <= i; k++) { const w = obAt(day, s, k)?.wx; if (!w) continue;
        if (/SN|SG|PL/.test(w)) fell.SN.add(d); else if (/RA|DZ|TS|SH|GR|GS/.test(w)) fell.RA.add(d); } }
    const sn = [...fell.SN].sort((a, b) => a - b), ra = [...fell.RA].filter((d) => !fell.SN.has(d)).sort((a, b) => a - b);
    const none = DISTRICTS.map((_, d) => d).filter((d) => !fell.SN.has(d) && !fell.RA.has(d) && rows.some((r) => r.d === d));
    const hrs = span === 24 ? '' : ` in ${span} hours`;
    if (!none.length) out.push(`Rain or snow has fallen${hrs} in every district.`);
    else if (sn.length + ra.length > none.length + 2) out.push(`Rain or snow has fallen${hrs} everywhere but ${inList(none.map(dn))}.`);
    else if (sn.length || ra.length) out.push([sn.length ? `Snow has fallen${hrs} ${inList(sn.map(dn))}` : '', ra.length ? `${sn.length ? 'rain' : `Rain has fallen${hrs}`} ${inList(ra.map(dn))}` : ''].filter(Boolean).join('; ') + '; elsewhere the weather has been fair.');
    else out.push(`No rain or snow has been reported${hrs}.`);
  }
  
  const byDir = new Map();
  DISTRICTS.forEach((_, d) => {
    let u = 0, v = 0, n = 0, sp = 0;
    for (const r of rows) if (r.d === d && r.o.dir != null && r.o.spd != null) { const a = (r.o.dir * Math.PI) / 180; u += Math.sin(a) * r.o.spd; v += Math.cos(a) * r.o.spd; sp += r.o.spd; n++; }
    if (n < 2 || sp === 0) return;
    const k = Math.hypot(u, v) / sp > 0.6 && sp / n >= 4 ? WDIRS[Math.round(((Math.atan2(u, v) * 180) / Math.PI + 360) / 45) % 8] : 'variable';
    if (!byDir.has(k)) byDir.set(k, []); byDir.get(k).push(dn(d));
  });
  const wp = [...byDir].filter(([k]) => k !== 'variable').sort((a, b) => b[1].length - a[1].length).filter(([, ds]) => ds.length > 1).slice(0, 3).map(([k, ds]) => `${k} ${inList(ds)}`);
  if (wp.length) out.push(`The winds are generally ${wp.join('; ')}.`);
  
  if (span >= 8) {
    const up = new Map(), down = new Map();
    DISTRICTS.forEach((_, d) => {
      const ds = rows.filter((r) => r.d === d && r.o.t != null && r.oS && r.oS.t != null).map((r) => cToF(r.o.t) - cToF(r.oS.t));
      if (ds.length < 2) return;
      const m = Math.round(ds.reduce((a, b) => a + b, 0) / ds.length / 5) * 5;
      const map = m > 0 ? up : m < 0 ? down : null; if (!map) return;
      if (!map.has(Math.abs(m))) map.set(Math.abs(m), []); map.get(Math.abs(m)).push(dn(d));
    });
    const say = (map) => [...map].sort((a, b) => b[0] - a[0]).slice(0, 2).map(([m, ds]) => `about ${m}\u00b0 ${inList(ds)}`).join('; ');
    const hrs = span === 24 ? '' : ` in ${span} hours`, p = [];
    if (up.size) p.push(`risen${hrs} ${say(up)}`);
    if (down.size) p.push(`fallen${up.size ? '' : hrs} ${say(down)}`);
    out.push(p.length ? `The temperature has ${p.join(', and ')}.` : `The temperature has changed little${hrs}.`);
  }
  const tt = rows.filter((r) => r.o.t != null);
  if (tt.length) {
    const c = tt.reduce((a, b) => (b.o.t < a.o.t ? b : a)), w = tt.reduce((a, b) => (b.o.t > a.o.t ? b : a));
    out.push(`It is coldest at ${nm(c.s)} (${Math.round(cToF(c.o.t))}\u00b0) and warmest at ${nm(w.s)} (${Math.round(cToF(w.o.t))}\u00b0).`);
  }
  const wd = rows.filter((r) => r.o.spd != null).reduce((a, b) => (!a || b.o.spd > a.o.spd ? b : a), null);
  if (wd && wd.o.spd >= 15) out.push(`The strongest wind is at ${nm(wd.s)}, ${mphOf(wd.o.spd)} miles an hour${wd.o.gust ? ', in gusts to ' + mphOf(wd.o.gust) : ''}.`);
  return { head: span ? `SYNOPSIS FOR THE PAST ${span} HOURS.` : 'SYNOPSIS.', text: out.join(' ') };
}










const W = 1700, H = 1290, MAPW = 1480, TX = 1404; 

const RED = '#ee6262', GREEN = '#5ca8ad', GREENL = '#8fc4c8', INK = RED;
const GOTHIC = "'Franklin Gothic Medium','Arial Narrow','Liberation Sans Narrow',Arial,sans-serif", SLAB = "Rockwell,'Century Schoolbook','DejaVu Serif',Georgia,serif";
const ABBR = { ME: 'Me.', NH: 'N. H.', VT: 'Vt.', MA: 'Mass.', RI: 'R. I.', CT: 'Conn.', NY: 'N. Y.', NJ: 'N. J.', PA: 'Pa.', DE: 'Del.', MD: 'Md.', DC: 'D. C.', VA: 'Va.', WV: 'W. Va.', NC: 'N. C.', SC: 'S. C.', GA: 'Ga.', FL: 'Fla.', AL: 'Ala.', MS: 'Miss.', LA: 'La.', TX: 'Tex.', OK: 'Okla.', AR: 'Ark.', TN: 'Tenn.', KY: 'Ky.', OH: 'Ohio', IN: 'Ind.', IL: 'Ill.', MI: 'Mich.', WI: 'Wis.', MN: 'Minn.', IA: 'Iowa', MO: 'Mo.', ND: 'N. Dak.', SD: 'S. Dak.', NE: 'Nebr.', KS: 'Kans.', MT: 'Mont.', WY: 'Wyo.', CO: 'Colo.', NM: 'N. Mex.', AZ: 'Ariz.', UT: 'Utah', ID: 'Idaho', NV: 'Nev.', CA: 'Cal.', OR: 'Oreg.', WA: 'Wash.' };
const NAMEF = "'Times New Roman','Liberation Serif',Times,serif", FS = 7.6, NS = 6.9, NLS = 0.35; 
const BOUNDS = { west: -128.5, east: -62, south: 19.5, north: 54 };
const PROJ = makeProjection({ width: MAPW, bounds: BOUNDS });
const OX = 16, OY = 8; 
const P = (lat, lon) => { const p = PROJ.project(lat, lon); return [p.x + OX, p.y + OY]; };
const project = P;

const plen = (a) => a.reduce((t, p, k) => t + (k ? Math.hypot(p[0] - a[k - 1][0], p[1] - a[k - 1][1]) : 0), 0);
const f1 = (n) => Math.round(n * 10) / 10;
const pts = (a) => a.map(([x, y]) => f1(x) + ',' + f1(y)).join(' ');
const pathOf = (a, close) => 'M' + a.map(([x, y]) => f1(x) + ' ' + f1(y)).join('L') + (close ? 'Z' : '');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]); 
const hd = (iso) => new Date(iso).getTime();


function eastern(iso) { 
  const d = new Date(hd(iso) - 5 * 3600e3), h = d.getUTCHours();
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const mon = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const hh = h === 0 ? '12 Midnight' : h === 12 ? '12 Noon' : h < 12 ? h + ' A.M.' : h - 12 + ' P.M.';
  return { line: `${days[d.getUTCDay()]}, ${mon[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}.\u2014${hh}`, hh };
}



function dateLine(iso) {
  const { line, hh } = eastern(iso);
  return line.replace(/\.\u2014.*$/, '\u2014' + hh.replace(/([AP])\.M\./, '$1. M.'));
}


const ob = (day, s, i) => (i >= 0 && day.obs[s.id]?.[day.hours[i]]) || null;
const mph = (kt) => Math.round(kt * 1.15078);


function analyse(day, i, kind) {
  const A = ANALYSIS_DEFAULTS, k = MAPW / 1000;
  const pp = [];
  for (const s of day.stations) {
    const o = ob(day, s, i);
    const v = kind === 'p' ? (o && o.slp != null ? hpaToInHg(o.slp) : null) : (o && o.t != null ? cToF(o.t) : null);
    if (v == null) continue;
    const [x, y] = P(s.lat, s.lon);
    pp.push({ x, y, value: v });
  }
  const g = makeGrid({ width: W, height: H, dx: A.dx * k });
  const out = barnes(pp, g, { radius: A.radius * k, gamma: A.gamma, maskRadius: A.mask * k });
  return smooth(out, A.smooth);
}

function analysisAt(day, i) { return { p: analyse(day, i, 'p'), t: analyse(day, i, 't') }; }

function skySymbol(x, y, o) {
  const r = 5, sky = o.sky; let wx = o.wx;
  let s = '';
  const ring = (w, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill || 'none'}" stroke="${INK}" stroke-width="${w}"/>`;
  if (wx === 'SG') wx = 'SN';
  if (wx === 'FZRA' || wx === 'FZDZ' || wx === 'PL' || wx === 'GR' || wx === 'GS') wx = wx === 'FZDZ' ? 'DZ' : 'RA';
  if (wx === 'SN') s = ring(1.3) + `<path d="M${x - r} ${y - 1.5}H${x + r}M${x - r} ${y + 1.5}H${x + r}M${x - r + 1} ${y - 3}H${x + r - 1}" stroke="${INK}" stroke-width=".9"/>`;
  else if (wx === 'DZ') s = ring(1.3) + `<path d="M${x} ${y - r}A${r} ${r} 0 0 0 ${x} ${y + r}Z" fill="${INK}"/>`; 
  else if (wx === 'RA' || wx === 'TS' || wx === 'SH') s = ring(1.3, INK);
  else if (sky === 'BKN' || sky === 'OVC' || sky === 'VV') s = `<circle cx="${x}" cy="${y}" r="3.55" fill="none" stroke="${INK}" stroke-width="3.5"/>`; 
  else if (sky === 'FEW' || sky === 'SCT') s = ring(1.3) + `<path d="M${x} ${y - r}V${y + r}" stroke="${INK}" stroke-width="2.2"/>`;
  else if (sky == null) s = `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="2 1.6"/>`;
  else s = ring(1.3);
  return s;
}

function arrow(x, y, o, coast, phi = 0) {
  if (o.dir == null || o.spd == null || o.spd < 1) return '';
  const a = (o.dir * Math.PI) / 180 + phi, ux = -Math.sin(a), uy = Math.cos(a), L = 10.5;
  const x1 = x - ux * L, y1 = y - uy * L, x2 = x + ux * L, y2 = y + uy * L;
  const barb = (sg) => { const b = Math.atan2(uy, ux) + Math.PI + sg * 0.5; return `M${f1(x2)} ${f1(y2)}L${f1(x2 + Math.cos(b) * 4.6)} ${f1(y2 + Math.sin(b) * 4.6)}`; };
  let s = `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}${barb(1)}${barb(-1)}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (coast && o.spd >= 25) { 
    s += `<rect x="${f1(x1 - 2.2 - ux * 1.5)}" y="${f1(y1 - 2.2 - uy * 1.5)}" width="4.4" height="4.4" fill="${INK}"/>`;
  }
  return s;
}


function riversSvg(geo) {
  if (!geo.rivers) return '';
  return `<path d="${geo.rivers.map((r) => pathOf(r.map(([lo, la]) => P(la, lo)))).join('')}" fill="none" stroke="${GREEN}" stroke-width=".42" stroke-linejoin="round" stroke-linecap="round"/>`;
}



function mapName(s) {
  if (s.state === 'DC') return 'WASHINGTON';
  return s.name.replace(/^Fort /, 'Ft ').replace(/^Mount /, 'Mt ').replace(/^Cape Hatteras$/, 'Hatteras');
}
function tableName(s) {
  if (s.state === 'DC') return 'Washington City';
  if (s.name === 'New York' && s.state === 'NY') return 'New York City';
  if (s.name === 'Key West') return 'Key West';
  const n = s.name.replace(/^St\. /, 'Saint ').replace(/^Cape Hatteras$/, 'Hatteras');
  return ABBR[s.state] ? `${n}, ${ABBR[s.state]}` : n;
}


function panelBoxes(tb) {
  const b = [[tb.x, tb.y, tb.x + tb.w, tb.y + tb.h]], { cx, cy, rx, ry } = CART;
  for (let k = -5; k < 5; k++) { const y0 = cy + (k * ry) / 5, y1 = cy + ((k + 1) * ry) / 5, yy = Math.min(Math.abs(y0 - cy), Math.abs(y1 - cy)), hw = rx * Math.sqrt(Math.max(0, 1 - (yy / ry) ** 2)); b.push([cx - hw, y0, cx + hw, y1]); }
  return b;
}



function stationLabels(stns, fixed) {
  const lh = FS * 1.24, base = FS * 0.95, labels = []; 
  for (const [k, r] of stns.entries()) {
    
    const o = r.o, tF = o.t != null ? Math.round(cToF(o.t)) : '\u2014', p = o.slp != null ? hpaToInHg(o.slp).toFixed(2) : '\u2014';
    const wind = o.spd == null ? '\u2014' : o.spd * 1.15 < 4 ? 'Lt' : String(mph(o.spd));
    const fig = o.t == null && o.slp == null && o.spd == null ? '' : [tF, p, wind].join('   '), nm = mapName(r.s);
    const wn = textWidth(nm, 'serif', NS) + NLS * (nm.length - 1), wf = textWidth(fig, 'narrowB', FS), nh = NS * 1.24;
    labels.push({ x: r.x, y: r.y, w: wn, h: nh, cands: nameCands(wn, nh), owner: k, text: nm, kind: 'name' });
    if (fig) labels.push({ x: r.x, y: r.y, w: wf, h: lh, cands: figCands(wf, lh), owner: k, text: fig, kind: 'fig' });
  }
  
  let got = null;
  for (let seed = 1; seed <= 8 && !(got && got.every((g) => g.ok)); seed++) {
    const t = placeLabels(labels, fixed, { anchors: stns.map((r) => [r.x, r.y]), bounds: [24, 24, TX - 10, H - 24], seed });
    if (!got || t.filter((g) => !g.ok).length < got.filter((g) => !g.ok).length) got = t;
  }
  let names = '', figs = '';
  got.forEach((g, j) => {
    const L = labels[j], id = stns[L.owner].s.id, [x0, y0, x1, y1] = g.box;
    const bl = L.kind === 'name' ? NS * 0.95 : base;
    const at = g.upright ? `transform="translate(${f1(x0 + bl)} ${f1(y1)}) rotate(-90)"` : `x="${f1(x0)}" y="${f1(y0 + bl)}"`;
    const t = `<text data-s="${esc(id)}" data-k="${esc(L.kind)}" ${at} textLength="${f1(L.w)}" lengthAdjust="spacingAndGlyphs"${L.kind === 'fig' ? ' xml:space="preserve"' : ''}>${esc(L.text)}</text>`;
    if (L.kind === 'name') names += t; else figs += t;
  });
  return { names, figs, boxes: got.map((g) => g.box), placed: got.map((g, j) => ({ id: stns[labels[j].owner].s.id, kind: labels[j].kind, text: labels[j].text, box: g.box, ok: g.ok })) };
}

function sheetParts(day, i, tb = textLayout(day, i)) {
  const t = eastern(day.hours[i]);
  const parts = [];
  const an = analysisAt(day, i);

  
  const landD = day.geo.land.map((r) => pathOf(r.map(([lo, la]) => P(la, lo)), true)).join('');
  const lakeD = day.geo.lakes.map((r) => pathOf(r.map(([lo, la]) => P(la, lo)), true)).join('');
  parts.push(`<clipPath id="fr"><rect x="22" y="22" width="${W - 44}" height="${H - 44}"/></clipPath>`);
  parts.push(`<pattern id="ruling" width="8" height="1.7" patternUnits="userSpaceOnUse"><rect width="8" height=".42" fill="${GREEN}" opacity=".6"/></pattern>`);
  
  parts.push(`<filter id="shb" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="5"/></filter><mask id="shore"><rect width="${W}" height="${H}" fill="#fff"/><path d="${landD}${lakeD}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="16" filter="url(#shb)"/></mask>`);
  
  parts.push(`<mask id="pn"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${TX - 6}" y="26" width="${W - TX - 16}" height="${H - 52}"/><rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}"/><ellipse cx="${CART.cx}" cy="${CART.cy}" rx="${CART.rx}" ry="${CART.ry}"/></mask>`);
  parts.push(`<g clip-path="url(#fr)" mask="url(#pn)">`);
  parts.push(`<path d="M0 0H${W}V${H}H0Z${landD}${lakeD}" fill="url(#ruling)" fill-rule="evenodd" mask="url(#shore)"/>`);
  parts.push(`<path d="${landD}${lakeD}" fill="none" stroke="${GREEN}" stroke-width=".6" stroke-linejoin="round"/>`);
  
  parts.push(`<g fill="none" stroke="${GREEN}" stroke-width=".5" stroke-dasharray="7 2.2 1.2 2.2">${day.geo.borders.map((b) => `<path d="${pathOf(b.map(([lo, la]) => P(la, lo)))}"/>`).join('')}</g>`);
  parts.push(riversSvg(day.geo));
  
  let grat = '';
  for (let la = 20; la <= 54; la += 5) { const a = []; for (let lo = BOUNDS.west; lo <= BOUNDS.east; lo += 2) a.push(P(la, lo)); grat += `<path d="${pathOf(a)}"/>`; }
  for (let lo = -125; lo <= -60; lo += 5) { const a = []; for (let la = 19.5; la <= 54; la += 2) a.push(P(la, lo)); grat += `<path d="${pathOf(a)}"/>`; }
  parts.push(`<g fill="none" stroke="${GREEN}" stroke-width=".35" opacity=".6">${grat}</g>`);

  
  const fixed = panelBoxes(tb), stns = [];
  let stn = '';
  for (const s of day.stations) {
    const [x, y] = P(s.lat, s.lon), o = ob(day, s, i);
    if (!o) { fixed.push([x - 6, y - 6, x + 6, y + 6]); continue; } 
    const nN = P(s.lat + 0.2, s.lon), phi = Math.atan2(nN[0] - x, y - nN[1]);
    stn += `<g data-s="${esc(s.id)}">${arrow(x, y, o, !!s.coast, phi)}${skySymbol(x, y, o)}</g>`;
    fixed.push([x - 5.6, y - 5.6, x + 5.6, y + 5.6]);
    if (o.dir != null && o.spd >= 1) { const a2 = (o.dir * Math.PI) / 180 + phi; for (let q = -12; q <= 12; q += 2) fixed.push([x - Math.sin(a2) * q - 1.6, y + Math.cos(a2) * q - 1.6, x - Math.sin(a2) * q + 1.6, y + Math.cos(a2) * q + 1.6]); }
    stns.push({ s, x, y, o });
  }
  const free = (b) => !fixed.some((f) => b[0] < f[2] && b[2] > f[0] && b[1] < f[3] && b[3] > f[1]);
  
  const along = (x, y, deg, w, h) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a), out = [];
    const r = h / 2 + 0.5, n = Math.max(1, Math.ceil((w - h / 1.5) / (h / 3)));
    for (let k = 0; k <= n; k++) { const u = -w / 2 + h / 3 + (k * (w - h / 1.5)) / n; out.push([x + c * u - r, y + sn * u - r, x + c * u + r, y + sn * u + r]); }
    return out; };
  
  const spotsFor = (ch, gap, minLength, w, h) => {
    const dense = labelSpots(ch, 9, { minLength }), want = labelSpots(ch, gap, { minLength }), got = [];
    for (const sp of want) {
      const c = dense.filter((d) => Math.abs(d.s - sp.s) < gap / 2.5).sort((a, b) => Math.abs(a.s - sp.s) - Math.abs(b.s - sp.s)).find((d) => along(d.x, d.y, d.angle, w, h).every(free));
      if (c) { got.push(c); fixed.push(...along(c.x, c.y, c.angle, w + 2, h)); }
    }
    return got;
  };

  
  let hl = '';
  const ex = extrema(an.p, { prominence: 0.035, radius: 5 }).filter((e) => e.x > 60 && e.x < TX - 20 && e.y > 70 && e.y < 1050);
  const exs = ex.filter((e, k) => !ex.slice(0, k).some((o) => o.type === e.type && Math.hypot(o.x - e.x, o.y - e.y) < 150));
  const withP = stns.filter((r) => r.o.slp != null);
  if (withP.length) { 
    const top = withP.reduce((a, b) => (b.o.slp > a.o.slp ? b : a));
    if (top.x < TX - 20 && !exs.some((e) => e.type === 'H' && Math.hypot(e.x - top.x, e.y - top.y) < 140)) exs.push({ type: 'H', x: top.x, y: top.y + 30, value: hpaToInHg(top.o.slp) });
  }
  
  for (const e of exs) if (e.type === 'L') fixed.push([e.x - 12, e.y - 17, e.x + 12, e.y + 18]);
  for (const e of exs) { 
    
    const w = e.type === 'H' ? 52 : 42, bx = (dx, dy) => [e.x + dx - w / 2, e.y + dy - 14, e.x + dx + w / 2, e.y + dy + 4];
    const offs = [[0, 0]]; for (let r = 12; r <= 96; r += 12) for (let k = 0; k < 12; k++) offs.push([Math.round(r * 1.6 * Math.sin((k * Math.PI) / 6)), Math.round(r * Math.cos((k * Math.PI) / 6))]);
    const off = offs.find(([dx, dy]) => free(bx(dx, dy))) || [0, 0];
    const lx = e.x + off[0], ly = e.y + off[1];
    hl += `<text x="${f1(lx)}" y="${f1(ly)}" text-anchor="middle" font-size="14" letter-spacing="1.5" fill="${INK}">${e.type === 'H' ? 'HIGH.' : 'LOW.'}</text>`;
    fixed.push(bx(off[0], off[1]));
  }

  
  const fixedBefore = fixed.slice(), { names, figs, boxes, placed } = stationLabels(stns, fixed);
  fixed.push(...boxes);
  
  const tl = levels(an.t, 10, 0);
  const tch = contours(an.t, tl).map((c) => chaikin(c, 2)).filter((c) => plen(c.points) >= (c.closed ? 140 : 90));
  let iso = '';
  for (const c of tch) iso += `<path d="${pathOf(c.points, c.closed)}" fill="none" stroke="${INK}" stroke-width="1.25" stroke-dasharray="0 4" stroke-linecap="round"/>`;
  parts.push(iso);
  let bar = '', lab = '';
  for (const c of contours(an.p, levels(an.p, 0.1, 0))) {
    const ch = chaikin(c, 2);
    if (plen(ch.points) < 170) continue; 
    const spots = spotsFor(ch, 330, 70, 25, 13);
    const runs = splitAt(ch, spots, 27).filter((r) => plen(r) > 40);
    bar += runs.map((r) => `<path d="${pathOf(r)}"/>`).join('');
    for (const s of spots) lab += `<text transform="translate(${f1(s.x)} ${f1(s.y)}) rotate(${f1(s.angle)})" text-anchor="middle" dy="3">${c.level.toFixed(1)}</text>`;
  }
  parts.push(`<g fill="none" stroke="${INK}" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round">${bar}</g>`);
  parts.push(`<g fill="${INK}" font-family="Georgia,'Times New Roman',serif" font-style="italic" font-size="10.5">${lab}</g>`);
  let tlab = ''; 
  for (const c of tch) for (const s of spotsFor(c, 520, 120, 7 + 5.5 * String(Math.round(c.level)).length, 11)) tlab += `<text transform="translate(${f1(s.x)} ${f1(s.y)}) rotate(${f1(s.angle)})" text-anchor="middle" dy="3">${Math.round(c.level)}\u00b0</text>`;
  parts.push(`<g fill="${INK}" font-family="Georgia,serif" font-style="italic" font-size="9.5">${tlab}</g>`);
  parts.push(`<g font-family="Georgia,serif" font-style="italic">${hl}</g>`);

  parts.push(`<g font-family="${NAMEF}" font-size="${NS}" letter-spacing="${NLS}" fill="${GREENL}">${names}</g>`);
  parts.push(stn + `<g font-size="${FS}" font-weight="bold" fill="${INK}" font-family="${GOTHIC}">${figs}</g>`);
  parts.push(`</g>`);
  return { parts, t, an, exs, labels: { placed, fixed: fixedBefore } };
}




const TB = { x: 30, w: 420 }; 
function table(day, i) {
  const x0 = TX - 6, x1 = W - 22, y0 = 26, y1 = H - 26, hy = 58;
  const cw = [29, 27, 25, 28, 25], cx = []; let e = x1; for (let k = cw.length - 1; k >= 0; k--) { cx[k] = e; e -= cw[k]; } 
  const nameR = e; 
  let s = `<g fill="none" stroke="${INK}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" stroke-width="1"/><path d="M${x0} ${hy}H${x1}M${x0} ${hy + 2}H${x1}" stroke-width=".5"/>`;
  for (const k of [-1, 0, 1, 2, 3]) s += `<path d="M${f1(k < 0 ? nameR : cx[k])} ${y0}V${y1}" stroke-width=".5"/>`;
  s += `</g>`;
  const heads = [['Barom-', 'eter.'], ['Change', 'in 8', 'hrs.'], ['Ther-', "mom'r."], ['Change', 'in 24', 'hrs.'], ['Dew', 'point.']];
  s += `<g font-family="${NAMEF}" font-size="6" fill="${INK}" text-anchor="middle">`;
  heads.forEach((h, k) => h.forEach((ln, m) => { s += `<text x="${f1(cx[k] - cw[k] / 2)}" y="${f1(hy - 4 - (h.length - 1 - m) * 6.6)}">${ln}</text>`; }));
  s += `<text x="${f1((x0 + nameR) / 2)}" y="${hy - 11}" font-size="6.8" font-weight="bold" letter-spacing=".4">D<tspan font-size="5.4">ISTRICTS AND </tspan>S<tspan font-size="5.4">TATIONS.</tspan></text></g>`;
  const byD = DISTRICTS.map(() => []);
  for (const st of day.stations) { const d = districtOf(st); if (d >= 0) byD[d].push(st); }
  const rows = byD.reduce((n, l) => n + (l.length ? l.length + 1 : 0), 0), rowH = Math.min(8.2, (y1 - hy - 10) / rows);
  const fs = Math.min(7, rowH * 0.9), dot = textWidth('.', 'serif', fs) + 0.35, bw = 1.06; 
  let y = hy + 2 + rowH;
  const sg = (v, dg) => { const a = Math.abs(v).toFixed(dg).replace(/^0\./, '.'); return +a === 0 ? a : (v > 0 ? '+' : '\u2014') + (dg === 0 && Math.abs(v) < 9.5 ? '\u2009' : '') + a; };
  s += `<g font-family="${NAMEF}" font-size="${f1(fs * 10) / 10}" font-weight="bold" fill="${INK}">`;
  byD.forEach((list, d) => {
    if (!list.length) return;
    s += `<text x="${f1((x0 + nameR) / 2)}" y="${f1(y)}" font-style="italic" font-weight="normal" text-anchor="middle">${DISTRICTS[d][0]}.</text>`;
    y += rowH;
    list.sort((a, b) => b.lat - a.lat);
    for (const st of list) {
      const o = ob(day, st, i), o8 = ob(day, st, i - 8), o24 = ob(day, st, i - 24);
      const nm = tableName(st), lx = x0 + (o ? 4 : 1.4), nw = textWidth((o ? '' : '*') + nm, 'serif', fs) * bw;
      const dots = '.'.repeat(Math.max(0, Math.floor((nameR - 3 - lx - nw - 2) / dot)));
      s += `<text x="${f1(lx)}" y="${f1(y)}">${o ? '' : '*'}${esc(nm)}<tspan dx="2" letter-spacing=".35">${dots}</tspan></text>`;
      const p = o && o.slp != null ? hpaToInHg(o.slp) : null;
      const cells = !o ? ['.\u2014', '\u2014', '\u2014', '\u2014', '\u2014'] : [
        p != null ? p.toFixed(2) : '\u2014',
        p != null && o8 && o8.slp != null ? sg(p - hpaToInHg(o8.slp), 2) : '\u2014',
        o.t != null ? String(Math.round(cToF(o.t))) : '\u2014',
        o.t != null && o24 && o24.t != null ? sg(Math.round(cToF(o.t) - cToF(o24.t)), 0) : '\u2014',
        o.td != null ? sg(Math.round(cToF(o.td)), 0).replace(/^\+\u2009?/, '') : '\u2014'];
      cells.forEach((v, k) => { s += `<text x="${f1(cx[k] - 4)}" y="${f1(y)}" text-anchor="end">${v}</text>`; });
      y += rowH;
    }
  });
  return s + `</g>`;
}


function setPara(words, x, w, size, indent) {
  const lines = []; let cur = [], cw = 0; const sp = textWidth(' ', 'serif', size);
  for (const wd of words) {
    const ww = textWidth(wd.t, 'serif', size) * (wd.i ? 0.95 : 1), lim = w - (lines.length ? 0 : indent);
    if (cur.length && cw + sp + ww > lim) { lines.push(cur); cur = []; cw = 0; }
    cw += (cur.length ? sp : 0) + ww; cur.push(wd);
  }
  if (cur.length) lines.push(cur);
  return lines.map((ln, k) => ({ x: x + (k ? 0 : indent), len: k < lines.length - 1 ? w - (k ? 0 : indent) : null, words: ln }));
}


function textLayout(day, i) {
  const x = TB.x, w = TB.w, px = x + 12, pw = w - 24, top = 640, bottom = H - 30;
  const syn = writeSynopsis(day, i), paras = [[syn.head, [syn.text.split(' ').map((t) => ({ t }))]]];
  const lastH = day.hours.length - 1;
  if (i === lastH && day.forecast && Object.keys(day.forecast).length) 
    paras.push(['INDICATIONS.', Object.values(day.forecast).map((f) => [{ t: 'For' }, ...`${f.city}:`.split(' ').map((t) => ({ t, i: 1 })), ...`${f.name}. ${f.text}`.split(/\s+/).map((t) => ({ t }))])]);
  let size = 7.4, set, y;
  for (; size >= 5.8; size -= 0.2) { 
    y = 60; set = []; 
    for (const [head, bodies] of paras) {
      set.push({ head, y }); y += size * 1.7;
      for (const b of bodies) for (const ln of setPara(b, px, pw, size, 9)) { set.push({ ln, y }); y += size * 1.3; }
      y += size * 0.9;
    }
    if (y + 6 < bottom - top) break;
  }
  const h = Math.max(220, Math.ceil(y + 4));
  return { x, y: bottom - h, w, h, size, set };
}

function textbox(day, i, L) {
  const { x, y: y0, w, h, size, set } = L;
  let s = `<rect x="${x}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="${GREEN}" stroke-width=".6"/>`;
  s += `<text x="${x + w / 2}" y="${y0 + 26}" text-anchor="middle" font-family="${GOTHIC}" font-style="italic" font-size="17.5" fill="${INK}">${esc(dateLine(day.hours[i]))}</text>`;
  s += `<path d="M${x + w / 2 - 70} ${y0 + 33}H${x + w / 2 + 70}" stroke="${INK}" stroke-width=".9"/>`;
  
  s += `<text class="fresh" x="${x + w / 2}" y="${y0 + 45}" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="6.6" fill="${GREEN}" data-w="${w - 16}"></text>`;
  for (const it of set) {
    const yy = f1(y0 + it.y);
    if (it.head) { s += `<text x="${x + w / 2}" y="${yy}" text-anchor="middle" font-family="${NAMEF}" font-size="${f1(size + 0.2)}" font-weight="bold" letter-spacing="1.2" fill="${INK}">${it.head}</text>`; continue; }
    const { ln } = it, body = ln.words.map((wd) => (wd.i ? `<tspan font-style="italic">${esc(wd.t)}</tspan>` : esc(wd.t))).join(' ');
    s += `<text x="${f1(ln.x)}" y="${yy}" font-family="${NAMEF}" font-size="${f1(size)}" fill="${INK}"${ln.len ? ` textLength="${f1(ln.len)}" lengthAdjust="spacing"` : ''}>${body}</text>`;
  }
  return s;
}

const CART = { cx: 880, cy: 1135, rx: 215, ry: 120 };
function cartouche(day, i) {
  const { cx, cy, rx, ry } = CART;
  let s = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${GREEN}" stroke-width="3"/><ellipse cx="${cx}" cy="${cy}" rx="${rx - 6}" ry="${ry - 6}" fill="none" stroke="${GREEN}" stroke-width=".8"/>`;
  s += `<path id="arc" d="M${cx - rx + 34} ${cy - 30}A${rx - 34} ${ry - 62} 0 0 1 ${cx + rx - 34} ${cy - 30}" fill="none"/>`;
  s += `<text font-family="Georgia,serif" font-weight="bold" font-size="23" letter-spacing="3" fill="${GREEN}"><textPath href="#arc" startOffset="50%" text-anchor="middle">WEATHER MAP</textPath></text>`;
  s += `<text x="${cx}" y="${cy - 52}" text-anchor="middle" font-family="Georgia,serif" font-size="7.6" font-weight="bold" letter-spacing="1" fill="${GREEN}">FROM THE OBSERVATIONS OF THE NATIONAL WEATHER SERVICE</text>`;
  
  const cnt = (q) => day.hours.filter((_, k) => ob(day, q, k)?.slp != null).length;
  const st = day.stations.find((q) => q.id === 'KSTL' && cnt(q) > 24) || day.stations.slice().sort((a, b) => cnt(b) - cnt(a))[0];
  if (!st || !cnt(st)) return s;
  const series = day.hours.map((h, k) => { const o = ob(day, st, k); return o && o.slp != null ? [k, hpaToInHg(o.slp)] : null; });
  const have = series.filter(Boolean), lo = Math.min(...have.map((a) => a[1])), hi = Math.max(...have.map((a) => a[1]));
  const bx = cx - 150, bw = 300, by = cy - 38, bh = 62, sx = (k) => bx + (k / (day.hours.length - 1)) * bw, sy = (v) => by + bh - ((v - lo) / Math.max(0.05, hi - lo)) * (bh - 8) - 4;
  s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="none" stroke="${GREEN}" stroke-width=".8"/>`;
  for (let k = 0; k <= 8; k++) s += `<path d="M${f1(bx + (k * bw) / 8)} ${by}V${by + bh}" stroke="${GREEN}" stroke-width=".4"/>`;
  for (let k = 1; k < 5; k++) s += `<path d="M${bx} ${f1(by + (k * bh) / 5)}H${bx + bw}" stroke="${GREEN}" stroke-width=".3"/>`;
  let d = '', pen = false;
  for (const a of series) { if (!a) { pen = false; continue; } d += (pen ? 'L' : 'M') + f1(sx(a[0])) + ' ' + f1(sy(a[1])); pen = true; }
  s += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
  s += `<path d="M${f1(sx(i))} ${by - 5}V${by + bh + 5}" stroke="${INK}" stroke-width="1.1"/><path d="M${f1(sx(i))} ${by - 5}l-3 -5h6z" fill="${INK}"/>`;
  s += `<text x="${bx}" y="${by + bh + 15}" font-family="Georgia,serif" font-style="italic" font-size="6.8" fill="${GREEN}">${esc(st.name)}, ${hi.toFixed(2)} to ${lo.toFixed(2)} inches</text>`;
  
  const ly = cy + 66; let lx = cx - 150;
  const o = (sky, wx) => ({ sky, wx });
  const items = [['Clear', o('CLR')], ['Fair', o('SCT')], ['Cloudy', o('OVC')], ['Rain', o('OVC', 'RA')], ['Snow', o('OVC', 'SN')]];
  for (const [n, ob_] of items) {
    s += skySymbol(lx, ly, ob_) + `<text x="${lx + 8}" y="${ly + 2.5}" font-family="Georgia,serif" font-size="6.6" font-style="italic" fill="${INK}">${n}</text>`;
    lx += 62;
  }
  return s;
}

function frame() {
  let s = `<rect x="12" y="12" width="${W - 24}" height="${H - 24}" fill="none" stroke="${GREEN}" stroke-width="1.2"/><rect x="15" y="15" width="${W - 30}" height="${H - 30}" fill="none" stroke="${GREEN}" stroke-width="4" opacity=".55"/><rect x="21" y="21" width="${W - 42}" height="${H - 42}" fill="none" stroke="${GREEN}" stroke-width="1"/>`;
  let nums = '';
  
  const cross = (pts, k, v) => { for (let j = 1; j < pts.length; j++) { const a = pts[j - 1], b = pts[j]; if ((a[k] - v) * (b[k] - v) <= 0 && a[k] !== b[k]) { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; } } return null; };
  for (let lo = -125; lo <= -60; lo += 5) {
    const m = []; for (let la = 10; la <= 60; la += 0.5) m.push(P(la, lo));
    const top = cross(m, 1, 21), bot = cross(m, 1, H - 21);
    if (top && top[0] > 40 && top[0] < TX - 20) nums += `<text x="${f1(top[0])}" y="19.5" text-anchor="middle">${-lo}</text>`;
    if (bot && bot[0] > 40 && bot[0] < TX - 20) nums += `<text x="${f1(bot[0])}" y="${H - 14.5}" text-anchor="middle">${-lo}</text>`;
  }
  for (let la = 20; la <= 50; la += 5) { const m = []; for (let lo = -140; lo <= -100; lo += 0.5) m.push(P(la, lo)); const c = cross(m, 0, 21); if (c && c[1] > 40 && c[1] < H - 40) nums += `<text transform="translate(18.6 ${f1(c[1])}) rotate(-90)" text-anchor="middle">${la}</text>`; }
  s += `<g font-family="Georgia,serif" font-size="5.6" fill="${GREEN}">${nums}</g>`;
  return s;
}



function sheet(day, i) {
  const tb = textLayout(day, i), { parts, t, an, exs, labels } = sheetParts(day, i, tb);
  return { exs, labels, p: an.p, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Weather map, ${esc(t.line)}"><defs></defs>${parts.join('')}${table(day, i)}${textbox(day, i, tb)}${cartouche(day, i)}${frame()}</svg>` };
}















const TRACK = { clear: 30, maxStep: 165 };


function clearRadius(g, x, y) {
  let r = Math.min(x - g.x0, y - g.y0, g.x0 + (g.nx - 1) * g.dx - x, g.y0 + (g.ny - 1) * g.dx - y);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    if (Number.isNaN(g.v[j * g.nx + i])) r = Math.min(r, Math.hypot(g.x0 + i * g.dx - x, g.y0 + j * g.dx - y));
  }
  return r;
}

const inside = (pts, x, y) => { 
  let c = false;
  for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
    const [xa, ya] = pts[a], [xb, yb] = pts[b];
    if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
  }
  return c;
};


function closedReach(p, e) {
  let r = 0;
  for (const c of contours(p, levels(p, 0.1).filter((l) => (e.type === 'L' ? l > e.value : l < e.value)))) {
    if (!c.closed || c.points.length < 4 || !inside(c.points, e.x, e.y)) continue;
    for (const [x, y] of c.points) r = Math.max(r, Math.hypot(x - e.x, y - e.y));
  }
  return r;
}


function centresOf(exs, p, { type = 'L', clear = TRACK.clear } = {}) {
  const out = [];
  for (const e of exs) if (e.type === type) {
    if (clearRadius(p, e.x, e.y) >= clear) out.push({ x: e.x, y: e.y, value: e.value });
    else if (closedReach(p, e) > 0) out.push({ x: e.x, y: e.y, value: e.value, edge: true });
  }
  return out;
}


function linkTracks(frames, { maxStep = TRACK.maxStep } = {}) {
  const tracks = [];
  let open = []; 
  frames.forEach((fr, f) => {
    const pairs = [];
    open.forEach((t, a) => fr.centres.forEach((c, b) => { 
      const p = t.points[t.points.length - 1], d = Math.hypot(c.x - p.x, c.y - p.y); if (d <= maxStep && !(p.edge && c.edge)) pairs.push([d, a, b]); }));
    pairs.sort((u, v) => u[0] - v[0]);
    const ta = new Set(), cb = new Set(), next = [];
    for (const [, a, b] of pairs) if (!ta.has(a) && !cb.has(b)) { ta.add(a); cb.add(b); open[a].points.push({ ...fr.centres[b], hour: fr.hour, f }); next.push(open[a]); }
    fr.centres.forEach((c, b) => { if (!cb.has(b)) { const t = { points: [{ ...c, hour: fr.hour, f }] }; tracks.push(t); next.push(t); } });
    open = next;
  });
  return tracks.filter((t) => t.points.length > 1);
}


function tracksUpTo(tracks, f) {
  return tracks.map((t) => t.points.filter((p) => p.f <= f)).filter((pts) => pts.length > 1 && pts[pts.length - 1].f === f);
}

const r1 = (n) => Math.round(n * 10) / 10;

function trackSvg(paths, label, ink) {
  let s = '', tx = '';
  for (const pts of paths) {
    for (let k = 1; k < pts.length; k++) { 
      const a = pts[k - 1], b = pts[k], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.floor((L - 16) / 13);
      let c = '';
      for (let q = 1; q <= n; q++) {
        const t = (8 + ((L - 16) * q) / (n + 1)) / L, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        c += `<path d="M${r1(x - 3)} ${r1(y)}h6M${r1(x)} ${r1(y - 3)}v6"/>`;
      }
      s += a.edge || b.edge ? `<g opacity=".5">${c}</g>` : c; 
    }
    for (const p of pts) {
      const { day, hh } = label(p.hour);
      s += `<circle cx="${r1(p.x)}" cy="${r1(p.y)}" r="5.5"${p.edge ? ' stroke-dasharray="2 1.6"' : ''}/><path d="M${r1(p.x - 5.5)} ${r1(p.y)}h11M${r1(p.x)} ${r1(p.y - 5.5)}v11"/>`;
      tx += `<text x="${r1(p.x)}" y="${r1(p.y - 8.5)}">${day}</text><text x="${r1(p.x)}" y="${r1(p.y + 14.5)}">${hh}</text>`;
    }
  }
  if (!s) return '';
  return `<g class="tracks"><g fill="none" stroke="${ink}" stroke-width="1.25" stroke-linecap="round">${s}</g>`
    + `<g fill="${ink}" font-family="Georgia,serif" font-style="italic" font-size="6.8" text-anchor="middle">${tx}</g></g>`;
}






function pickSystem(exs, p, stations, { ring = 8, margin = 26 } = {}) {
  const ok = exs.filter((e) => clearRadius(p, e.x, e.y) >= TRACK.clear);
  const lows = ok.filter((e) => e.type === 'L').sort((a, b) => a.value - b.value);
  const highs = ok.filter((e) => e.type === 'H').sort((a, b) => b.value - a.value);
  const e = lows[0] || highs[0];
  if (!e) return null;
  const d = stations.map((s) => Math.hypot(s.x - e.x, s.y - e.y)).sort((a, b) => a - b);
  const ringR = d.length ? d[Math.min(ring, d.length) - 1] : 0;
  return { x: e.x, y: e.y, type: e.type, value: e.value, reach: Math.max(ringR, closedReach(p, e)) + margin };
}


function fitView(cx, cy, reach, vw, vh, { min = 1, max = 2.4 } = {}) {
  const s = Math.max(min, Math.min(max, Math.min(vw, vh) / (2 * reach)));
  return { s, x: vw / 2 - cx * s, y: vh / 2 - cy * s };
}






















const NWS_ID = /^[A-Z0-9]{3,5}$/;
const nwsStations = (list) => (Array.isArray(list) ? list : []).filter((s) => s && typeof s.id === 'string' && NWS_ID.test(s.id) && Number.isFinite(s.lat) && Number.isFinite(s.lon));
































const FRESH_STALE_H = 10; 

const FRESH_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function freshHour(ms, nowMs) {
  const d = new Date(ms - 5 * 3600000), h = d.getUTCHours(), m = d.getUTCMinutes(); 
  const mm = m ? ':' + String(m).padStart(2, '0') : '';
  const hh = h === 0 && !m ? 'midnight' : h === 12 && !m ? 'noon' : `${h % 12 || 12}${mm} ${h < 12 ? 'a.m.' : 'p.m.'}`;
  const yr = new Date(nowMs - 5 * 3600000).getUTCFullYear() !== d.getUTCFullYear() ? ' ' + d.getUTCFullYear() : '';
  return `${hh} 75th meridian time, ${d.getUTCDate()} ${FRESH_MON[d.getUTCMonth()]}${yr}`;
}
function freshAge(ms) {
  const h = Math.floor(ms / 3600000);
  return ms < 3600000 ? 'under an hour' : h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`;
}

function freshness(meta, nowMs) {
  const t = Date.parse(meta && meta.newestObs);
  if (!meta || !Number.isFinite(t)) return { line: 'The time of these observations is not known.', stale: true };
  const parts = [`Observations to ${freshHour(t, nowMs)}`];
  const good = Date.parse(meta.lastGoodAt), tried = Date.parse(meta.fetchedAt);
  const failedRun = !!meta.reason && !(good >= tried);
  if (meta.saved) parts.push('a saved day, not today\u2019s feed');
  else if (Number.isFinite(good)) parts.push(`last read ${freshAge(Math.max(0, nowMs - good))} ago`);
  if (failedRun) parts.push('the last reading failed, this sheet is the previous one');
  else if (!meta.saved && meta.failed && meta.failed.length) {
    const n = meta.failed.length, list = n <= 5 ? ` (${meta.failed.join(', ')})` : '';
    parts.push(`${n === 1 ? 'one station' : n + ' stations'} did not answer${list} and ${n === 1 ? 'is' : 'are'} starred`);
  }
  if (meta.newer && !meta.saved) parts.push('a newer sheet has been read since; reload the page'); 
  else if (!failedRun && !meta.saved && Number.isFinite(good) && nowMs - good >= 48 * 3600000) parts.push('the feed has stopped, and this sheet is old'); 
  return { line: parts.join('; ') + '.', stale: failedRun || nowMs - t > FRESH_STALE_H * 3600000 };
}


function freshnessMeta(day, status) {
  const f = (day && day.feed) || null;
  const meta = {
    newestObs: f ? f.newestObs : day && day.hours && day.hours[day.hours.length - 1],
    lastGoodAt: f ? f.lastGoodAt : day && day.fetchedAt, fetchedAt: f ? f.lastGoodAt : day && day.fetchedAt,
    failed: f ? f.failed || [] : [], reason: null, saved: !f,
  };
  if (f && status && status.ok && Date.parse(status.lastGoodAt) > Date.parse(f.lastGoodAt)) meta.newer = true;
  if (f && status && Date.parse(status.checkedAt) > Date.parse(f.lastGoodAt) && !status.ok && !status.unchanged) { meta.fetchedAt = status.checkedAt; meta.reason = status.reason || 'no reply'; }
  return meta;
}









const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const desk = $('#desk'), pan = $('#pan'), stack = $('#stack'), back = $('#back'), fwd = $('#fwd'), ribbon = $('#ribbon');
let day, leaves = [], cur = 0, tracks = null, status = null;
const cache = new Map();

const framed = window.top !== window, embed = true || framed;
if (true) ROOT.classList.add('embed');
const scrollPage = (dy) => { try { (framed ? parent : window).scrollBy(0, dy); } catch {  } };
const phone = () => desk.clientWidth < 600;
const readable = () => (phone() ? 1.7 : 1.5); 

async function load() {
  const emb = document.getElementById('day');
  let saved = emb ? JSON.parse(emb.textContent) : await loadDay();
  const geo = document.getElementById('geo');
  const g = geo ? JSON.parse(geo.textContent) : await (await fetch(GEO)).json();
  saved.geo = g;
  const live = liveWanted();
  const stored = live && storedLiveDay(saved); if (stored) stored.live = true;
  
  const tryDay = (d) => { setDay(d, g); cache.clear(); try { get(0); return true; } catch (e) { console.warn('day not drawn:', e); cache.clear(); return false; } };
  if (!(stored && tryDay(stored)) && !tryDay(saved)) {
    if (!saved.feed) throw new Error('the saved day does not draw');
    saved = await (await fetch(DAY)).json(); saved.geo = g;
    if (!tryDay(saved)) throw new Error('the saved day does not draw');
  }
  const recheck = () => loadStatus().then((s) => { status = s; fresh(); ROOT.dataset.status = s ? (s.ok ? 'ok' : 'failed') : 'none'; });
  if (day.feed) { recheck(); setInterval(() => day.feed && recheck(), 30 * 60000); } 
  setInterval(fresh, 60000);
  const p = makePaper(W / 2, H / 2); 
  pan.style.setProperty('--paper', `url(${p.toDataURL('image/jpeg', 0.82)})`);
  show(0, 0);
  firstView();
  ROOT.dataset.ready = '1';
  setTimeout(warm, 1500);
  if (live) fetchLiveDay(saved).then((d) => {
    if (!d || Date.parse(d.hours[d.hours.length - 1]) < Date.parse(day.hours[day.hours.length - 1])) return;
    d.live = true; setDay(d, saved.geo); cache.clear(); tracks = null; show(0, 0); 
    ROOT.dataset.live = d.hours[d.hours.length - 1];
  }, () => {});
}



function fresh(root = stack) {
  const meta = day.feed ? freshnessMeta(day, status) : day.live
    ? { newestObs: day.hours[day.hours.length - 1], lastGoodAt: day.fetchedAt, fetchedAt: day.fetchedAt, failed: [], reason: null, saved: false }
    : freshnessMeta(day, null);
  const f = freshness(meta, Date.now());
  ROOT.dataset.stale = f.stale ? '1' : '0';
  const cap = $('#cap'); 
  if (cap && leaves.length) { cap.innerHTML = `<b>${esc(dateLine(day.hours[leaves[cur]]))}, 75th meridian time</b>${esc((f.stale ? '\u261e ' : '') + f.line)}`; cap.dataset.stale = f.stale ? '1' : '0'; }
  root.querySelectorAll('text.fresh').forEach((t) => {
    t.textContent = (f.stale ? '\u261e ' : '') + f.line;
    t.setAttribute('fill', f.stale ? INK : GREEN); t.dataset.stale = f.stale ? '1' : '0';
    t.removeAttribute('textLength');
    try { const w = +t.dataset.w; if (t.getComputedTextLength() > w) { t.setAttribute('textLength', w); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); } } catch {  }
  });
}

async function fetchJson(url, ms = 8000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { cache: 'no-cache', signal: ac.signal }); return r.ok ? await r.json() : null; } finally { clearTimeout(t); }
}
async function loadStatus() {
  try { const s = await fetchJson(FEED + "feed-status.json"); if (s && typeof s === 'object' && typeof s.checkedAt === 'string') return s; } catch {}
  return null; 
}

const HOUR_RE = /^\d{4}-\d\d-\d\dT\d\d:00:00Z$/;
function dayOk(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.hours) || d.hours.length !== 48) return false;
  if (!d.hours.every((h, k) => typeof h === 'string' && HOUR_RE.test(h) && (!k || Date.parse(h) - Date.parse(d.hours[k - 1]) === 3600000))) return false;
  if (!Array.isArray(d.stations) || nwsStations(d.stations).length < 20) return false;
  if (!d.obs || typeof d.obs !== 'object' || Array.isArray(d.obs)) return false;
  const plain = (x) => x == null || typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x));
  for (const by of Object.values(d.obs)) {
    if (!by || typeof by !== 'object' || Array.isArray(by)) return false;
    for (const o of Object.values(by)) if (!o || typeof o !== 'object' || Array.isArray(o) || !Object.values(o).every(plain)) return false;
  }
  return (d.forecast == null || (typeof d.forecast === 'object' && Object.values(d.forecast).every((f) => f && typeof f.text === 'string'))) && (d.feed == null || typeof d.feed === 'object');
}

async function loadDay() {
  try { const d = await fetchJson(FEED + "today.json"); if (dayOk(d)) return d; } catch {}
  return (await fetch(DAY)).json();
}
function setDay(d, geo) {
  day = d; day.geo = geo; leaves = [];
  day.stations = nwsStations(day.stations); 
  const last = day.hours.length - 1;
  for (let i = last; i >= 7; i -= 8) leaves.push(i); 
}




function firstView() {
  const w = desk.clientWidth, h = desk.clientHeight, i = leaves[0], sh = get(0);
  const st = day.stations.filter((q) => day.obs[q.id]?.[day.hours[i]]).map((q) => { const [x, y] = project(q.lat, q.lon); return { x, y }; });
  const sys = sh.p ? pickSystem(sh.exs, sh.p, st) : null;
  const [cx, cy] = sys ? [sys.x, sys.y] : project(39, -96); 
  const min = w < 600 ? 1.35 : w < 1000 ? 1.25 : Math.max(1.1, w / 1500);
  Object.assign(view, fitView(cx, cy, sys ? sys.reach : 1e4, w, h, { min, max: w < 600 ? 1.85 : w < 1000 ? 1.6 : min * 1.3 }));
  clamp(); apply();
  ROOT.dataset.system = sys ? `${sys.type} ${Math.round(sys.x)} ${Math.round(sys.y)}` : 'none';
}



function trackOf(k) {
  if (!tracks) {
    if (leaves.length < 2 || leaves.some((_, j) => !cache.has(j))) return '';
    const frames = leaves.map((i, j) => ({ hour: i, centres: cache.get(j).p ? centresOf(cache.get(j).exs, cache.get(j).p) : [] })).reverse();
    tracks = linkTracks(frames);
  }
  const n = leaves.length;
  const label = (i) => { const d = new Date(Date.parse(day.hours[i]) - 5 * 3600e3); return { day: d.getUTCDate(), hh: eastern(day.hours[i]).hh.replace('12 ', '') }; };
  return trackSvg(tracksUpTo(tracks, n - 1 - k), label, INK);
}
function drawTracks(d, k) {
  const g = d.querySelector('svg > g[clip-path]'), t = trackOf(k);
  if (g && t && !d.querySelector('.tracks')) g.insertAdjacentHTML('beforeend', t);
}

function get(k) {
  if (k >= leaves.length) return {};
  if (!cache.has(k)) cache.set(k, sheet(day, leaves[k]));
  return cache.get(k);
}


let lastInput = 0;
const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 5000 }) : setTimeout(f, 300));
const working = () => ptrs.size > 0 || busy || Date.now() - lastInput < 1000;
function warm() {
  const todo = [cur + 1, cur - 1, ...leaves.keys()].filter((k) => k >= 0 && k < leaves.length && !cache.has(k));
  if (todo.length) return void idle(() => { if (working()) return void setTimeout(warm, 500); get(todo[0]); setTimeout(warm, 50); });
  stack.querySelectorAll('.leaf').forEach((d) => drawTracks(d, +d.dataset.k));
  ROOT.dataset.tracks = String(tracks ? tracks.length : 0);
}

function layer(k) {
  const d = document.createElement('div'); d.className = 'leaf'; d.dataset.k = k; d.innerHTML = get(k).svg; drawTracks(d, k); return d;
}
function edges() {
  const n = leaves.length - 1 - cur; 
  stack.style.setProperty('--n', n);
  stack.querySelectorAll('.edge').forEach((e) => e.remove());
  for (let k = Math.min(n, 5); k >= 1; k--) { const e = document.createElement('div'); e.className = 'edge'; e.style.transform = `translate(${k * 3}px,${k * 3}px)`; stack.appendChild(e); }
}
function show(k, dir) {
  const old = stack.querySelector('.leaf'), t0 = performance.now();
  const next = layer(k);
  window.__wp && (window.__wp.showMs = Math.round(performance.now() - t0)); 
  cur = k;
  edges();
  back.hidden = k >= leaves.length - 1; fwd.hidden = k <= 0; ribbon.hidden = k !== 0;
  const mount = () => { stack.querySelectorAll('.leaf').forEach((e) => e.remove()); stack.appendChild(next); fresh(next); };
  if (!old || still || !dir) return mount();
  
  const hold = old; hold.style.zIndex = dir > 0 ? 3 : 1;
  next.style.zIndex = dir > 0 ? 1 : 3;
  stack.appendChild(next); fresh(next);
  const lift = [{ transform: 'none', boxShadow: '0 2px 6px #0004' }, { transform: 'translate(-30px,-26px) rotate(-1.2deg)', boxShadow: '14px 22px 30px #0006', offset: 0.35 }, { transform: 'translate(-135%,-6%) rotate(-5deg)', boxShadow: '30px 30px 40px #0000' }];
  if (dir > 0) { hold.animate(lift, { duration: 900, easing: 'cubic-bezier(.5,0,.4,1)', fill: 'forwards' }).onfinish = () => hold.remove(); stack.querySelectorAll('.leaf').forEach((e) => e !== hold && e !== next && e.remove()); }
  else { next.animate(lift.slice().reverse().map((f, i) => ({ ...f, offset: [0, 0.65, 1][i] })), { duration: 900, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => hold.remove(); }
}
const turn = (d) => {
  const k = cur + d; if (k < 0 || k >= leaves.length || busy) return;
  busy = true; setTimeout(() => (busy = false), still ? 0 : 950);
  ROOT.classList.add('turned'); show(k, d > 0 ? 1 : -1);
};
let busy = false;
desk.addEventListener('keydown', (e) => {
  lastInput = Date.now();
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return; 
  if (e.key === 'ArrowLeft' || e.key === 'PageDown') turn(+1); if (e.key === 'ArrowRight' || e.key === 'PageUp') turn(-1);
});


const CURL = 260, IDLE = 62;
function corner(btn, d, sign) { 
  const svg = btn.querySelector('svg'), draw = (n) => { svg.innerHTML = curlSvg(n, CURL, btn.id); };
  let from = null, pulled = 0, dragged = false;
  draw(IDLE);
  btn.addEventListener('pointerenter', () => { if (!from) draw(IDLE + 10); });
  btn.addEventListener('pointerleave', () => { if (!from) draw(IDLE); });
  btn.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; pulled = 0; dragged = false; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', (e) => {
    if (!from) return;
    pulled = Math.max(0, (sign * (from[0] - e.clientX) + (from[1] - e.clientY)) / Math.SQRT2);
    if (pulled > 8) dragged = true;
    draw(Math.min(IDLE + pulled, CURL * 0.92));
  });
  const end = () => {
    if (!from) return; from = null; draw(IDLE);
    if (dragged && pulled > 50) turn(d); 
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', () => { dragged = true; pulled = 0; end(); });
  btn.addEventListener('click', () => { if (dragged) { dragged = false; return; } turn(d); });
}
corner(back, +1, +1); corner(fwd, -1, -1);


const view = { x: 0, y: 0, s: 1 };
function apply() {
  pan.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`;
  
  const vw = desk.clientWidth, vh = desk.clientHeight, up = Math.min(0, view.y + H * view.s - vh);
  back.style.transform = `translate(${Math.min(0, view.x + W * view.s - vw)}px,${up}px)`;
  fwd.style.transform = `translate(${Math.max(0, view.x)}px,${up}px)`;
}
function minScale() { return Math.min(desk.clientWidth / W, desk.clientHeight / H); }
function clamp() {
  view.s = Math.max(minScale() * 0.98, Math.min(4, view.s));
  const vw = desk.clientWidth, vh = desk.clientHeight, sw = W * view.s, sh = H * view.s;
  
  view.x = sw <= vw + 0.5 ? (vw - sw) / 2 : Math.min(40, Math.max(vw - sw - 40, view.x));
  view.y = sh <= vh + 0.5 ? (vh - sh) / 2 : Math.min(40, Math.max(vh - sh - 40, view.y));
}
function centre(x, y) { view.x = desk.clientWidth / 2 - x * view.s; view.y = desk.clientHeight / 2 - y * view.s; }
function zoomAt(cx, cy, s2) {
  const f = Math.max(minScale() * 0.98, Math.min(4, s2)) / view.s;
  view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.s *= f; clamp(); apply();
}

const flip = (x, y) => zoomAt(x, y, view.s > minScale() * 1.3 ? minScale() : readable()); 
$('#zin').onclick = () => zoomAt(desk.clientWidth / 2, desk.clientHeight / 2, view.s * 1.5);
$('#zout').onclick = () => zoomAt(desk.clientWidth / 2, desk.clientHeight / 2, view.s / 1.5);
$('#whole').onclick = () => zoomAt(desk.clientWidth / 2, desk.clientHeight / 2, minScale());
const ptrs = new Map(); let last = null, tap = 0, tapAt = null, lastType = '', multi = false, travel = 0;
desk.addEventListener('pointerdown', (e) => {
  lastInput = Date.now(); lastType = e.pointerType;
  if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return; 
  desk.setPointerCapture(e.pointerId); if (ptrs.size) multi = true; ptrs.set(e.pointerId, [e.clientX, e.clientY]); last = null; if (ptrs.size === 1) travel = 0;
});
desk.addEventListener('pointermove', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  const prev = ptrs.get(e.pointerId); travel += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) {
    const dy = e.clientY - prev[1], y0 = view.y;
    view.x += e.clientX - prev[0]; view.y += dy; clamp(); apply();
    
    if (embed && e.pointerType !== 'mouse') { const rest = dy - (view.y - y0); if (Math.abs(rest) > 0.5) scrollPage(-rest); }
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = desk.getBoundingClientRect();
    if (last) zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, view.s * d / last);
    last = d;
  }
});
const up = (e) => { ptrs.delete(e.pointerId); last = null; if (!ptrs.size) multi = false; };
desk.addEventListener('pointerup', (e) => {
  if (!ptrs.has(e.pointerId)) return;
  const wasTap = !multi && travel < 10; up(e);
  const t = Date.now();
  if (!wasTap || e.pointerType !== 'touch') { tap = 0; return; } 
  if (t - tap < 320 && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 30) { flip(...local(e)); tap = 0; } else { tap = t; tapAt = [e.clientX, e.clientY]; }
});
desk.addEventListener('pointercancel', up);
desk.addEventListener('lostpointercapture', up);
const reset = () => { ptrs.clear(); last = null; multi = false; tap = 0; };
addEventListener('blur', reset); document.addEventListener('visibilitychange', reset);
desk.addEventListener('dblclick', (e) => { e.preventDefault(); if (lastType === 'mouse' && !e.target.closest('button')) flip(...local(e)); }); 

document.addEventListener('gesturestart', (e) => { if (desk.contains(e.target)) e.preventDefault(); });

desk.addEventListener('wheel', (e) => { lastInput = Date.now(); if (embed && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(...local(e), view.s * Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
addEventListener('resize', () => { clamp(); apply(); });
window.__wp = { dayOk, turn, view, apply, clamp, centre, get leaves() { return leaves; }, get cur() { return cur; }, get tracks() { return tracks; }, get cached() { return cache.size; }, zoomAt, firstView };
load().catch((err) => { ROOT.dataset.error = String(err); throw err; });
