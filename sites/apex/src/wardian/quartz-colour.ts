// Colour from absorption. A colour centre is a few broad bands (energy in eV, full width at half height in eV, relative height); the absorption of a stone is the
// sum of its centres' bands, each in proportion to how many centres there are; the colour of light through a path is exp(-alpha(lambda) * length), turned into
// linear RGB. The shader needs three numbers a centre (per unit of path), found here by fitting a reference path: kappa_c = -ln(T_c(L0)) / L0.
// Positions and widths are from the papers named in the STUDY; the heights and the yellow and green bands are ours, chosen to look like what is photographed, and are said so there.
export type Band = [number, number, number];
export const CENTRES = {
  // Fe4+ on a silicon site, made from Fe3+ by irradiation: bands at 545, 360 (and 950, out of sight) nm (Sci. Rep. 10, 2020; GIA)
  amethyst: [[2.3, 0.4, 1], [3.44, 0.55, 1.5], [1.3, 0.8, 0.5]],
  // [AlO4]0, the hole on oxygen beside an aluminium: a very broad band at 2.9 eV, half-width 1.5 eV, and a weak one at 1.96 eV (Nuttall and Weil 1981 as cited in the Utrecht and arXiv 1509.02722 papers)
  smoky: [[2.9, 1.5, 1], [1.96, 0.5, 0.25]],
  // what heating makes of Fe: a yellow-brown shoulder into the blue (ours: position and width chosen, not from a measured spectrum)
  citrine: [[3.1, 1.0, 1], [2.5, 0.9, 0.35]],
  // iron as Fe2+ and Fe3+ together: red and violet taken out, green let through (prasiolite; ours)
  green: [[1.45, 0.9, 1], [3.2, 0.9, 0.9]],
} as const satisfies Record<string, readonly Band[]>;
export type Centre = keyof typeof CENTRES;

// CIE 1931 colour matching functions, the multi-lobe fit of Wyman, Sloan and Shirley 2013 (JCGT 2(2)), and XYZ to linear sRGB
const g = (x: number, m: number, a: number, b: number) => { const t = (x - m) / (x < m ? a : b); return Math.exp(-0.5 * t * t); };
const xb = (l: number) => 1.056 * g(l, 599.8, 37.9, 31) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2);
const yb = (l: number) => 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1);
const zb = (l: number) => 1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8);
const M = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
export const alphaAt = (bands: readonly Band[], lam: number) => { const E = 1239.84 / lam; let a = 0; for (const [e, w, h] of bands) { const s = w / 2.3548; a += h * Math.exp(-0.5 * ((E - e) / s) ** 2); } return a; };

/** Linear RGB of equal-energy light after `len` of a stone whose absorption is `amount` times the band shape (alpha at the tallest band = amount a unit). */
export function transmit(bands: readonly Band[], amount: number, len: number): [number, number, number] {
  let X = 0, Y = 0, Z = 0, X0 = 0, Y0 = 0, Z0 = 0;
  for (let l = 380; l <= 740; l += 5) { const t = Math.exp(-amount * alphaAt(bands, l) * len); X += xb(l) * t; Y += yb(l) * t; Z += zb(l) * t; X0 += xb(l); Y0 += yb(l); Z0 += zb(l); }
  // white-balance on the clear case (equal energy is not D65), then to RGB
  const v = [X / X0, Y / Y0, Z / Z0], w = [1, 1, 1].map((_, i) => M[i]![0]! * X0 + M[i]![1]! * Y0 + M[i]![2]! * Z0), c = [0, 1, 2].map((i) => (M[i]![0]! * X + M[i]![1]! * Y + M[i]![2]! * Z) / w[i]!);
  void v; return [Math.max(1e-4, c[0]!), Math.max(1e-4, c[1]!), Math.max(1e-4, c[2]!)];
}
/** Per-unit absorption in R, G and B for a centre, fitted at path length L0 (the shader multiplies by amount and length: exact only where Beer's law is, which a spectrum is not). */
export function kappa(c: Centre, L0 = 1): [number, number, number] { const t = transmit(CENTRES[c], 1, L0); return [-Math.log(t[0]) / L0, -Math.log(t[1]) / L0, -Math.log(t[2]) / L0]; }
/** How well three numbers stand in for the spectrum: the largest difference, in each RGB channel, between the true transmittance and exp(-kappa len), over paths 0.25 to 4 times L0 (for the STUDY). */
export function fitError(c: Centre, amount: number, L0 = 1) {
  const k = kappa(c, L0); let worst = 0;
  for (const f of [0.25, 0.5, 2, 4]) { const t = transmit(CENTRES[c], amount, f * L0); for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(t[i]! - Math.exp(-k[i]! * amount * f * L0))); }
  return worst;
}
/** What heat leaves of each centre (amethyst's Fe4+, smoky's Al hole) and makes (citrine, green). Stages after the Scientific Reports study: green from about 420 to 440 C, yellow above about 440 and complete about 560; a smoky centre is bleached by about 300 to 400 C (from memory, not checked). */
export function heatFactors(T: number) {
  const s = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const gone = s(T, 400, 450), yel = s(T, 430, 560), grn = s(T, 400, 420) * (1 - s(T, 440, 470));
  return { amethyst: 1 - gone, citrine: yel * 0.9, green: grn * 0.9, smoky: 1 - s(T, 300, 420) };
}
