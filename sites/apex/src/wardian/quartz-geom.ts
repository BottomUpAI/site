export type V = [number, number, number];
export const R = (deg: number) => (deg * Math.PI) / 180;
/** A unit vector from an azimuth and an elevation, in degrees. */
export const dir = (az: number, el: number): V => [Math.cos(R(el)) * Math.cos(R(az)), Math.cos(R(el)) * Math.sin(R(az)), Math.sin(R(el))];
/** A point's coordinates on a face's own plane (the same frame the shader uses): u across, v up the face's slope. */
export function localUV(n: V, p: V): [number, number] {
  const a: V = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], u0: V = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], l = Math.hypot(...u0), u = u0.map((x) => x / l) as V;
  const v: V = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [p[0] * u[0] + p[1] * u[1] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]];
}
