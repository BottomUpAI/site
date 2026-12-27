export type V = [number, number, number];
export const R = (deg: number) => (deg * Math.PI) / 180;
/** A unit vector from an azimuth and an elevation, in degrees. */
export const dir = (az: number, el: number): V => [Math.cos(R(el)) * Math.cos(R(az)), Math.cos(R(el)) * Math.sin(R(az)), Math.sin(R(el))];
