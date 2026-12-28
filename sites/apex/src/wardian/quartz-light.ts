// The lightbox, as a museum photographer sets it for quartz: big soft sources to the sides and behind (the stone is lit through, and the edges glow), a few small hard glints, and black
// cards in front and between them that keep the faces dark and draw the edges. Angles are measured from the camera: azimuth 0 is straight at the camera, 180 behind the specimen; the rig
// turns with the camera (the stone is on a turntable). The rig is drawn once a specimen into a small equirectangular picture with its mip levels, so the shader's `env()` is one texture read
// (the roughness of a surface picks the mip level) where it was about twenty strips with an arctangent each, for every sample, in every stretch of every pixel.
import { rng } from "./quartz-model.ts";

export const EW = 512, EH = 256;
export interface Strip { az: number; hw: number; z0: number; z1: number; soft: number; rgb: [number, number, number]; power: number }
export interface Rig { lights: Strip[]; cards: Strip[]; ambient: number }

const warm: [number, number, number] = [1, 0.9, 0.78], cool: [number, number, number] = [0.8, 0.9, 1], white: [number, number, number] = [1, 0.97, 0.93];
/** The rig of a seed: always a big source behind, usually one or two at the sides, a few glints; never a big pale card in front. */
export function rigOf(seed: number): Rig {
  const { r } = rng((seed * 40503 + 17) >>> 0), u = (a: number, b: number) => a + (b - a) * r(), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const lights: Strip[] = [], cards: Strip[] = [];
  const side = r() < 0.5 ? 1 : -1;
  lights.push({ az: 180 + u(-25, 25), hw: u(28, 55), z0: u(-0.15, 0.05), z1: u(0.5, 0.85), soft: u(0.18, 0.3), rgb: pick([white, cool, warm]), power: u(4, 7) });   // behind: the stone glows from within
  lights.push({ az: side * u(85, 120), hw: u(8, 20), z0: u(-0.2, 0), z1: u(0.55, 0.95), soft: u(0.15, 0.3), rgb: warm, power: u(4, 8) });
  if (r() < 0.65) lights.push({ az: -side * u(85, 140), hw: u(5, 16), z0: u(-0.1, 0.1), z1: u(0.5, 0.9), soft: u(0.12, 0.25), rgb: cool, power: u(3, 7) });
  if (r() < 0.55) lights.push({ az: u(-40, 40) + 180, hw: u(60, 90), z0: u(0.78, 0.9), z1: 1.3, soft: 0.3, rgb: white, power: u(1.2, 2.5) });   // a soft sky over and behind
  for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) lights.push({ az: u(-180, 180), hw: u(0.8, 2.2), z0: u(-0.2, 0.4), z1: u(0.3, 0.9), soft: 0.012, rgb: pick([white, warm, cool]), power: u(18, 60) });   // glints: small and hard
  for (let k = 0; k < 2; k++) lights.push({ az: u(-180, 180), hw: u(3, 8), z0: u(-0.3, 0.1), z1: u(0.4, 0.8), soft: 0.02, rgb: white, power: u(6, 14) });
  cards.push({ az: u(-12, 12), hw: u(55, 75), z0: -1, z1: 1.2, soft: 0.12, rgb: [0, 0, 0], power: 0.4 });   // the dark card behind the camera: no pale rectangle in the front faces
  for (let k = 0; k < 3; k++) cards.push({ az: u(-180, 180), hw: u(4, 12), z0: -1, z1: 1.2, soft: 0.04, rgb: [0, 0, 0], power: u(0.2, 0.45) });   // flags that leave a dark gap beside a light, so an edge is drawn
  return { lights, cards, ambient: u(0.13, 0.2) };
}
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The rig as RGBA floats, EW x EH, equirectangular: u = azimuth (0 in the middle), v = elevation (the shader's d.z is sin of it). */
export function bake(rig: Rig): Float32Array {
  const out = new Float32Array(EW * EH * 4), zs = Array.from({ length: EH }, (_, j) => Math.sin(((j + 0.5) / EH - 0.5) * Math.PI));
  // a strip's weight is a product of one term in azimuth and one in height, so each is worked out once a column and once a row, not once a texel
  const cols = (s: Strip) => { const hw = (s.hw * Math.PI) / 180, az0 = (s.az * Math.PI) / 180; return Float32Array.from({ length: EW }, (_, i) => { const da = Math.atan2(Math.sin(((i + 0.5) / EW - 0.5) * 2 * Math.PI - az0), Math.cos(((i + 0.5) / EW - 0.5) * 2 * Math.PI - az0)); return sm(hw + s.soft, hw - s.soft * 0.5, Math.abs(da)); }); };
  const rows = (s: Strip) => Float32Array.from(zs, (z) => sm(s.z0 - s.soft, s.z0 + s.soft * 0.5, z) * sm(s.z1 + s.soft, s.z1 - s.soft * 0.5, z));
  const L = rig.lights.map((s) => ({ s, c: cols(s), r: rows(s) })), C = rig.cards.map((s) => ({ s, c: cols(s), r: rows(s) }));
  for (let j = 0; j < EH; j++) {
    const z = zs[j]!;
    for (let i = 0; i < EW; i++) {
      let R = rig.ambient * (0.6 + 0.8 * sm(-0.2, 0.9, z)), G = R * 1.02, B = R * 1.15;
      for (const { s, c, r } of L) { const a = c[i]! * r[j]! * s.power; if (a > 1e-4) { R += a * s.rgb[0]; G += a * s.rgb[1]; B += a * s.rgb[2]; } }
      let k = 1; for (const { s, c, r } of C) k *= 1 - c[i]! * r[j]! * (1 - s.power);
      if (z < 0) k *= 1 - 0.9 * sm(0, -0.3, z);
      const o = (j * EW + i) * 4; out[o] = R * k; out[o + 1] = G * k; out[o + 2] = B * k; out[o + 3] = 1;
    }
  }
  return out;
}
