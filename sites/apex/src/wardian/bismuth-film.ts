// The colour of bismuth under a film of its oxide, from the physics and nothing else: the Airy sum for a transparent film on an absorbing metal, both polarisations,
// at 31 wavelengths (400 to 700 nm in steps of 10), weighed by the eye's colour-matching functions and a 6500 K lamp, into linear sRGB. The page draws from the table this makes (thickness across,
// angle of view down), one row of it a texture lookup; no colour in it is picked by hand.
//  - Bismuth's n and k: the rows of Hagemann, Gudat and Kunz (J. Opt. Soc. Am. 65, 742, 1975) that bracket the visible, joined by straight lines (all that was found).
//  - The oxide: Bi2O3, n about 2.4 to 2.5 and clear above 450 nm (sputtered films, Rasheed and Barille, arXiv:1710.04815, and others); the slope of n is ours.
//  - Colour-matching functions: Wyman, Sloan and Shirley, JCGT 2(2), 2013, multi-lobe fit.
export const FILM_D = 160, FILM_A = 16, FILM_MAX = 320;   // thickness samples across (to 320 nm), angle samples down (cosine of the angle from 0 to 1)
type C = [number, number];
const cm = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], ca = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], cs = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const cd = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const csqrt = (a: C): C => { const m = Math.hypot(a[0], a[1]), r = Math.sqrt((m + a[0]) / 2), i = Math.sign(a[1] || 1) * Math.sqrt(Math.max(0, (m - a[0]) / 2)); return [r, i]; };
const HAG: [number, number, number][] = [[354, 1.541, 1.85], [413, 1.556, 2.27], [496, 1.865, 2.67], [620, 2.244, 3.10], [827, 2.861, 3.89]];
export function biNK(l: number): C {
  let i = 0; while (i < HAG.length - 2 && l > HAG[i + 1]![0]) i++;
  const a = HAG[i]!, b = HAG[i + 1]!, t = (l - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export const oxideN = (l: number) => 2.35 + 25000 / (l * l);
const lobe = (l: number, a: number, b: number, g: number, d: number) => a * Math.exp(-0.5 * ((l - b) * (l < b ? g : d)) ** 2);
const cmf = (l: number): [number, number, number] => [lobe(l, 0.362, 442, 0.0624, 0.0374) + lobe(l, 1.056, 599.8, 0.0264, 0.0323) + lobe(l, -0.065, 501.1, 0.049, 0.0382), lobe(l, 0.821, 568.8, 0.0213, 0.0247) + lobe(l, 0.286, 530.9, 0.0613, 0.0322), lobe(l, 1.217, 437, 0.0845, 0.0278) + lobe(l, 0.681, 459, 0.0385, 0.0725)];
const lamp = (l: number) => 1 / ((l * 1e-9) ** 5 * (Math.exp(14388000 / (l * 6500)) - 1));   // Planck, 6500 K (relative)

/** Reflectance of bare metal under d nm of oxide at wavelength l (nm), the light arriving at angle with cosine cs0 from the normal; s and p averaged. */
export function reflectance(d: number, l: number, cos0: number): number {
  const n0: C = [1, 0], n1: C = [oxideN(l), 0], n2 = biNK(l), s0 = Math.sqrt(Math.max(0, 1 - cos0 * cos0)), c0: C = [cos0, 0];
  const cosOf = (ni: C, nj: C): C => csqrt(cs([1, 0], cm(cd(cm(ni, [s0, 0]), nj), cd(cm(ni, [s0, 0]), nj))));
  const c1 = cosOf(n0, n1), c2 = cosOf(n0, n2), ph = 2 * Math.PI * n1[0] * d * c1[0] / l, e: C = [Math.cos(2 * ph), Math.sin(2 * ph)];   // the round trip is twice the one-way phase
  const fres = (ni: C, nj: C, ci: C, cj: C, p: boolean): C => p ? cd(cs(cm(nj, ci), cm(ni, cj)), ca(cm(nj, ci), cm(ni, cj))) : cd(cs(cm(ni, ci), cm(nj, cj)), ca(cm(ni, ci), cm(nj, cj)));
  let R = 0;
  for (const p of [false, true]) {
    const r01 = fres(n0, n1, c0, c1, p), r12 = fres(n1, n2, c1, c2, p), r = cd(ca(r01, cm(r12, e)), ca([1, 0], cm(cm(r01, r12), e)));
    R += (r[0] * r[0] + r[1] * r[1]) / 2;
  }
  return R;
}

/** The table: RGBA8, FILM_D across by FILM_A down, each channel the square root of the linear reflectance (so that eight bits are enough where it is dark). */
export function filmTable(): Uint8Array {
  const out = new Uint8Array(FILM_D * FILM_A * 4), L: number[] = []; for (let l = 400; l <= 700; l += 10) L.push(l);
  const M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
  let wy = 0, white = [0, 0, 0]; for (const l of L) { const c = cmf(l), w = lamp(l); wy += c[1] * w; white = white.map((v, k) => v + c[k]! * w); }
  const toRgb = (xyz: number[]) => M.map((m) => m[0]! * xyz[0]! + m[1]! * xyz[1]! + m[2]! * xyz[2]!), wr = toRgb(white.map((v) => v / wy));
  for (let a = 0; a < FILM_A; a++) for (let di = 0; di < FILM_D; di++) {
    const d = di / (FILM_D - 1) * FILM_MAX, cos0 = Math.max(0.03, (a + 0.5) / FILM_A); let xyz = [0, 0, 0];
    for (const l of L) { const c = cmf(l), w = lamp(l) * reflectance(d, l, cos0) / wy; xyz = xyz.map((v, k) => v + c[k]! * w); }
    const rgb = toRgb(xyz); for (let k = 0; k < 3; k++) out[(a * FILM_D + di) * 4 + k] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, rgb[k]! / wr[k]!))));
    out[(a * FILM_D + di) * 4 + 3] = 255;
  }
  return out;
}
