// Tide predictor, NOAA 9418767 Humboldt Bay (North Spit). Height in metres above MSL, times in ms since Unix epoch (UTC).
// Model: h(t) = sum a_i * cos(speed_i * (t - REF) + ph_i). `a_i` = NOAA amplitude * nodal factor f, and `ph_i` = V0(REF) + u - phase_GMT
// (degrees), with V0 the astronomical equilibrium argument and f,u the nodal terms, all frozen at REF (2026-07-01 00:00 UTC).
// Only the 6 big constituents are kept, so ~9 cm RMS is the floor; the frozen nodal terms drift ~2 cm RMS by +-1 year (see TIDE.md).
const REF = Date.UTC(2026, 6, 1);
const C = [ // [amplitude m, speed deg/h, phase deg at REF]       M2, S2, N2, K1, O1, P1
  [0.677, 28.984104, 118.24], [0.175, 30, 123.4], [0.1431, 28.43973, 291.4],
  [0.4423, 15.041069, 319.19], [0.2904, 13.943035, 282.2], [0.126, 14.958931, 299.73],
];
const RAD = Math.PI / 180;

export function tideAt(dateMs) {
  const h = (dateMs - REF) / 36e5;
  return C.reduce((s, [a, sp, ph]) => s + a * Math.cos((sp * h + ph) * RAD), 0);
}

// Highs and lows in [fromMs, toMs]: 6-minute scan, then a parabola through the 3 points around each turning point.
// Returns [{t, h, type: 'high' | 'low'}] sorted by time.
export function extremes(fromMs, toMs) {
  const dt = 6 * 6e4, out = [];
  let y0 = tideAt(fromMs - dt), y1 = tideAt(fromMs);
  for (let t = fromMs; t <= toMs; t += dt) {
    const y2 = tideAt(t + dt);
    if ((y1 > y0 && y1 >= y2) || (y1 < y0 && y1 <= y2)) {
      const d = y0 - 2 * y1 + y2, off = d ? (0.5 * (y0 - y2)) / d : 0; // vertex offset in steps, |off| <= 0.5
      const te = t + off * dt;
      if (te >= fromMs && te <= toMs) out.push({ t: Math.round(te), h: tideAt(te), type: d < 0 ? 'high' : 'low' });
    }
    y0 = y1; y1 = y2;
  }
  return out;
}
