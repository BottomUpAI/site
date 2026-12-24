// ISOBATH (the Workshop): a survey sheet. One contour for each run; the outer contours, in amber, are the runs held today.
import { type HeroSpec, type Kit, type Reading, plural, units } from "./common";

const P = (x: number, y: number) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;

function draw(K: Kit, r: Reading) {
  const { n } = units(r, 9, 12);
  const held = r.missing || !r.value ? 0 : Math.min(n, r.value >= (r.of ?? 0) ? n : Math.max(1, Math.round((r.value / (r.of ?? 1)) * n)));
  const cx = 300, cy = 300, A = 176, B = 150, sx0 = 66, sx1 = 534, sy0 = 62, sy1 = 538;
  const edge = (k: number, th: number): [number, number] => {
    const t = k / n, sc = 1 - t * 0.9;
    const rad = 1 + 0.13 * Math.cos(2 * th + 0.6) + 0.09 * Math.cos(3 * th + 1.9) + 0.05 * Math.cos(5 * th + 0.3) + 0.04 * Math.sin(3 * th + k * 0.8) + 0.03 * Math.cos(4 * th - k * 0.5);
    const ox = 32 * t * Math.cos(0.9), oy = 22 * t * Math.sin(0.9);
    return [cx + ox + Math.cos(th) * A * sc * rad, cy + oy + Math.sin(th) * B * sc * rad];
  };
  const memo = new Map<number, string>();
  const loop = (k: number) => {
    const have = memo.get(k);
    if (have) return have;
    const pts = Array.from({ length: 28 }, (_, i) => edge(k, (i / 28) * Math.PI * 2));
    let s = `M${P(...pts[0]!)}`;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[(i + pts.length - 1) % pts.length]!, p1 = pts[i]!, p2 = pts[(i + 1) % pts.length]!, p3 = pts[(i + 2) % pts.length]!;
      s += `C${P(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${P(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${P(...p2)}`;
    }
    memo.set(k, s + "Z");
    return s + "Z";
  };
  let lines = "";
  for (let k = 0; k < n; k++) {
    lines += k < held
      ? `<path d="${loop(k)}" class="hf-e-mid hk-lit-edge" fill-opacity=".1" stroke-width="5.5" stroke-linejoin="round"/>`
      : `<path d="${loop(k)}" class="hf-e-mid hk-e-edge" fill-opacity=".16" stroke-width="3.2" stroke-opacity=".85"/>`;
  }
  const paper = K.lin([[0, "sky-top"], [1, "sky-bot"]], 'x1="0.1" y1="0" x2="0.5" y2="1"');
  const sheet = K.clip(`<rect x="${sx0}" y="${sy0}" width="${sx1 - sx0}" height="${sy1 - sy0}" rx="6"/>`);
  const body = `<rect x="${sx0}" y="${sy0}" width="${sx1 - sx0}" height="${sy1 - sy0}" rx="6" class="h-cast" filter="${K.blur(9)}" transform="translate(0 10)"/>
<rect x="${sx0}" y="${sy0}" width="${sx1 - sx0}" height="${sy1 - sy0}" rx="6" fill="${paper}" class="hk-o-lo" stroke-width="2"/>
<g clip-path="${sheet}"><path d="${loop(0)}" class="hf-e-hi" opacity=".9"/>${lines}</g>`;
  const missArt = `<path d="${loop(0)}" class="h-miss"/><path d="${loop(Math.floor(n / 2))}" class="h-miss"/><path d="${loop(n - 1)}" class="h-miss"/>`;
  const word = r.value === 0 ? "none held today" : r.value === r.of ? "all held today" : `${r.value} ${plural(r.value ?? 0, "run", "runs")} held today`;
  return { body, missArt, word };
}

export const isobath: HeroSpec = {
  handle: "isobath", name: "Isobath", office: "the Workshop", caption: "Runs held", label: "RUNS HELD",
  means: "Each contour on the sheet is one run. The amber contours, counted from the outside in, are the runs held today.",
  cap: 12, dflt: 9, draw,
};
