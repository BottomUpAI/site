// Quartz: a crystal as a set of flat faces, each moving outward at its own speed (the kinetic Wulff construction: surface energy replaced by growth speed): the body at any
// moment is the intersection of the half-spaces  n . x <= d  of every candidate face, and a face that is fast grows itself out of existence while a slow one
// survives. What is put in: the list of candidate faces (the prism m, the rhombohedra r and z, the basal plane c, and a ring of high-index faces, placed with
// the crystal's six-fold symmetry about the axis, not at exact quartz angles) and the speed of each (a number each, ours; the lever makes it
// v = A exp(-B (1/sigma - 1)), steeper for the faces that need a new layer to start). What comes out is which faces survive and the shape: nothing else is
// drawn. A layer of thickness ell starts on a face at a moment that is only roughly regular (every ell/v, give or take 40 percent), so a face advances in small jumps. The picture is a ray tracer: clear glass.
import { program, pass, type GL } from "./gl.ts";

export type Plane = { n: [number, number, number]; kind: "m" | "r" | "z" | "c" | "h"; A: number; B: number };
const R = (deg: number) => (deg * Math.PI) / 180;
const dir = (az: number, el: number): [number, number, number] => [Math.cos(R(el)) * Math.cos(R(az)), Math.cos(R(el)) * Math.sin(R(az)), Math.sin(R(el))];
export const ALPHA = 38.2;   // a rhombohedral face's normal stands this far above the horizontal (about the angle of r to m in quartz, from memory and not looked up; the high-index faces are placed, not exact)

/** The candidate faces: speed A at sigma = 1 and B, the dependence on supersaturation (a face that must start a layer is steep in 1/sigma). */
export function candidates(): Plane[] {
  const f: Plane[] = [];
  for (let k = 0; k < 6; k++) f.push({ n: dir(60 * k, 0), kind: "m", A: 1, B: 1.5 });
  for (let k = 0; k < 3; k++) { f.push({ n: dir(120 * k, ALPHA), kind: "r", A: 3.1, B: 0.7 }); f.push({ n: dir(120 * k + 60, ALPHA), kind: "z", A: 3.5, B: 0.7 }); }
  f.push({ n: [0, 0, 1], kind: "c", A: 6, B: 0.3 });
  // a ring of high-index faces: four families, six azimuths each, quick and not steep
  for (const [az, el, A] of [[30, 20, 3.5], [30, 62, 4.0], [12, 10, 3.0], [48, 36, 3.8]] as const) for (let k = 0; k < 6; k++) f.push({ n: dir(60 * k + az, el), kind: "h", A, B: 0.2 });
  return f;
}

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The convex body (all faces plus the floor z >= 0) as a polygon for each face, clipped by all the others. */
export function polygons(p: Plane[], d: number[]): V[][] {
  const out: V[][] = [];
  for (let i = 0; i < p.length; i++) {
    const n = p[i]!.n, u: V = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const a0 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]] as V, al = Math.hypot(...a0), a = a0.map((x) => x / al) as V;
    const b: V = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], c = d[i]!, B = 1e3;
    let poly: V[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [n[0] * c + B * (s! * a[0] + t! * b[0]), n[1] * c + B * (s! * a[1] + t! * b[1]), n[2] * c + B * (s! * a[2] + t! * b[2])] as V);
    const clip = (m: V, e: number) => {   // keep m . x <= e
      const r: V[] = [];
      for (let k = 0; k < poly.length; k++) {
        const P = poly[k]!, Q = poly[(k + 1) % poly.length]!, sp = dot(m, P) - e, sq = dot(m, Q) - e;
        if (sp <= 0) r.push(P);
        if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) { const t = sp / (sp - sq); r.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1]), P[2] + t * (Q[2] - P[2])]); }
      }
      poly = r;
    };
    for (let j = 0; j < p.length && poly.length; j++) if (j !== i) clip(p[j]!.n, d[j]!);
    if (poly.length) clip([0, 0, -1], 0);
    out.push(poly);
  }
  return out;
}
export const areaOf = (poly: V[]) => { let s: V = [0, 0, 0]; for (let k = 1; k + 1 < poly.length; k++) { const a = poly[0]!, b = poly[k]!, c = poly[k + 1]!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; s = [s[0] + u[1]! * v[2]! - u[2]! * v[1]!, s[1] + u[2]! * v[0]! - u[0]! * v[2]!, s[2] + u[0]! * v[1]! - u[1]! * v[0]!]; } return Math.hypot(...s) / 2; };

export class QuartzSim {
  p = candidates(); d: number[]; ticks = 0; sigma = 0.8; seed: number; ell = 0.12; r0 = 0.5; dt = 0.002;
  next: number[];   // when each face next starts a layer (the time between layers is ell/v, give or take 40 percent)
  rings: number[] = [];   // heights on the prism where a termination face last started a layer: the growth lines
  constructor(seed = 1) { this.seed = seed >>> 0; this.d = this.p.map(() => this.r0); this.next = this.p.map((_, i) => this.rand() * this.ell / this.speed(i)); }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  setLever(v: number) { this.sigma = 0.6 + 0.9 * Math.max(0, Math.min(1, v)); }
  speed(i: number) { const q = this.p[i]!; return q.A * Math.exp(-q.B * (1 / this.sigma - 1)); }
  step(m = 1) {
    for (let t = 0; t < m; t++) {
      this.ticks++;
      const now = this.ticks * this.dt;
      for (let i = 0; i < this.p.length; i++) if (now >= this.next[i]!) {
        this.next[i]! = now + ((0.6 + 0.8 * this.rand()) * this.ell) / this.speed(i);
        this.d[i]! += this.ell;
        if (i === 6 || i === 7) {   // one r and one z face (the first of each), on the prism face beside them
           const dm = this.d[i === 6 ? 0 : 1]!, z = (this.d[i]! - dm * Math.cos(R(ALPHA))) / Math.sin(R(ALPHA)); if (z > 0) { this.rings.push(z); if (this.rings.length > 48) this.rings.shift(); } }
      }
    }
  }
  /** Which faces are there (area > 0), and the highest point of the crystal. */
  body() { const poly = polygons(this.p, this.d), area = poly.map(areaOf); let top = 0, wide = 0; for (const q of poly) for (const v of q) { top = Math.max(top, v[2]); wide = Math.max(wide, Math.hypot(v[0], v[1])); } return { area, top, wide, alive: this.p.map((_, i) => area[i]! > 1e-3 * this.d[0]! ** 2) }; }
}

const NP = candidates().length;
// pl holds only the faces that are alive, the prism's first; iact of them, and the floor after
const DRAW = `#version 300 es
precision highp float; precision highp int;
uniform vec4 pl[${NP}]; uniform int iact, inm; uniform vec4 rg[12]; uniform vec2 px; uniform vec3 cam, fw, rt, up;
out vec4 o;
const vec3 IOR = vec3(1.536, 1.553, 1.575);   // quartz is about 1.54 to 1.55 (ordinary and extraordinary); a spread across the colours is made up, and wide, so that a rim shows
vec3 env(vec3 d) {   // a studio: a big soft lamp upper left, a window on the right, a cold strip behind, dark below
  vec3 e = mix(vec3(0.12, 0.15, 0.22), vec3(0.8, 0.92, 1.1), smoothstep(-0.3, 0.9, d.z));
  e += vec3(1.0, 0.95, 0.88) * 2.4 * smoothstep(0.55, 0.9, dot(d, normalize(vec3(-0.6, 0.5, 0.7))));
  e += vec3(0.7, 0.85, 1.0) * 1.6 * smoothstep(0.8, 0.93, dot(d, normalize(vec3(0.8, -0.3, 0.25))));
  e += vec3(1.0, 0.9, 0.8) * 1.0 * smoothstep(0.97, 0.995, dot(d, normalize(vec3(0.1, 0.9, 0.3))));
  float az = atan(d.y, d.x), low = smoothstep(-0.75, -0.05, d.z);   // tall soft panels round the room, down to the table: what shows through the prism as it turns
  vec3 pan = vec3(1.0, 0.95, 0.86) * 0.9 * pow(0.5 + 0.5 * sin(az * 3.0 + d.z * 1.3), 4.0) + vec3(0.45, 0.62, 0.95) * 0.7 * pow(0.5 + 0.5 * sin(az * 5.0 + 1.0 - d.z * 2.0), 3.0);
  return (d.z < 0.0 ? mix(e, vec3(0.13, 0.16, 0.24), smoothstep(0.0, -0.3, d.z)) : e) + pan * low * (1.0 - smoothstep(0.2, 0.7, d.z));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 matrix(vec3 q) {   // the dark rock the crystal stands in
  float n = vnoise(q.xy * 2.2) * 0.6 + vnoise(q.xy * 9.0) * 0.3 + vnoise(q.xy * 31.0) * 0.25;
  float near = 0.0; for (int i = 0; i < 6; i++) if (i < inm) near = max(near, dot(pl[i].xyz, q) - pl[i].w);   // how far outside the prism's footprint
  vec3 c = mix(vec3(0.035, 0.03, 0.035), vec3(0.11, 0.095, 0.1), n) * (0.35 + 0.65 * smoothstep(0.0, 1.2, near));
  return c;
}
// the ray against the body (all faces and the floor): where it enters and leaves, and by which planes (index NP is the floor)
bool body(vec3 ro, vec3 rd, out float t0, out float t1, out int i0, out int i1) {
  t0 = 1e-4; t1 = 1e9; i0 = -1; i1 = -1;
  for (int i = 0; i <= ${NP}; i++) {
    if (i > iact) break;
    vec4 p = i == iact ? vec4(0.0, 0.0, -1.0, 0.0) : pl[i];
    float a = dot(p.xyz, rd), s = dot(p.xyz, ro) - p.w;
    if (abs(a) < 1e-7) { if (s > 0.0) return false; continue; }
    float t = -s / a;
    if (a < 0.0) { if (t > t0) { t0 = t; i0 = i; } } else if (t < t1) { t1 = t; i1 = i; }
  }
  return t0 < t1;
}
vec3 normalOf(int i) { return i == iact ? vec3(0.0, 0.0, -1.0) : pl[i].xyz; }
vec3 path(vec3 p, vec3 d, float ior) {   // inside the glass: out by refraction, or bounce on total internal reflection
  float k = 1.0;
  for (int b = 0; b < 5; b++) {
    float t0, t1; int i0, i1;
    if (!body(p, d, t0, t1, i0, i1) || i1 < 0) return env(d) * k;
    p += d * t1; vec3 n = normalOf(i1);
    if (i1 == iact) { float w = max(pl[0].w, 0.01), q = length(p.xy) / w; return mix(vec3(1.35, 1.2, 0.98), vec3(0.34, 0.42, 0.6), smoothstep(0.1, 1.0, q)) * k; }   // the base: a lamp under the specimen, as in a collector's cabinet, warm in the middle
    vec3 r = refract(d, -n, ior);
    if (dot(r, r) > 0.0) { float c = clamp(-dot(d, -n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - c, 5.0); return env(r) * k * (1.0 - F); }
    d = reflect(d, n); p += d * 1e-3; k *= 0.97;   // total internal reflection
  }
  return env(d) * k * 0.5;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y;
  vec3 rd = normalize(fw + rt * uv.x * 0.75 + up * uv.y * 0.75), ro = cam;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  float t0, t1; int i0, i1;
  vec3 col = bg;
  float tf = rd.z < -1e-4 ? -ro.z / rd.z : 1e9;
  bool hb = body(ro, rd, t0, t1, i0, i1) && i0 >= 0 && i0 < iact;
  if (hb && t0 < tf) {
    vec3 p0 = ro + rd * t0, n = pl[i0].xyz;
    vec3 refl = env(reflect(rd, n)); float c = clamp(-dot(rd, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - c, 5.0);
    vec3 tr = vec3(path(p0, refract(rd, n, 1.0 / IOR.r), IOR.r).r, path(p0, refract(rd, n, 1.0 / IOR.g), IOR.g).g, path(p0, refract(rd, n, 1.0 / IOR.b), IOR.b).b);
    // faint growth lines on the prism faces: the heights at which a termination face last started a layer
    float s = 0.0; if (i0 < inm) for (int k = 0; k < 12; k++) for (int j = 0; j < 4; j++) s += exp(-pow((p0.z - rg[k][j]) / 0.035, 2.0)) * step(0.0, rg[k][j]);
    col = tr * (1.0 - F) * (1.0 - 0.22 * min(s, 1.0)) + refl * F * (1.0 + 0.6 * min(s, 1.0));
    col += vec3(0.02, 0.03, 0.05);   // a faint body colour: smoky
  } else if (tf < 1e8) {
    vec3 q = ro + rd * tf; col = mix(matrix(q), bg, smoothstep(14.0, 40.0, tf));
  }
  o = vec4(col / (1.0 + 0.25 * col), 1.0);
}`;

export class Quartz {
  g: GL; sim = new QuartzSim(1); drawP: WebGLProgram; tpf = 0.7; yaw = 0.7; spin = 0.004; elev = 0.17;
  private body = this.sim.body(); private bt = -1; private size = 1; private cz = 0.3;
  constructor(g: GL) { this.g = g; this.drawP = program(g, DRAW); }
  start(seed: number) { this.sim = new QuartzSim(seed); this.sim.setLever(0); this.bt = -1; this.yaw = (seed % 628) / 100; this.look(); }
  setLever(v: number) { this.sim.setLever(v); }
  step(n: number) { this.sim.step(n); }
  private look() { if (this.sim.ticks - this.bt >= 8 || this.bt < 0) { this.body = this.sim.body(); this.bt = this.sim.ticks; } }
  /** Growth is by size, seen on a log scale: the pebble's change of shape is early, the prism's lengthening is long. */
  progress() { this.look(); return Math.max(0, Math.min(1, Math.log(this.body.top / this.sim.r0) / Math.log(22))); }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.elev = Math.max(0.05, Math.min(1.2, this.elev + dy * 0.006)) }
  draw(w: number, h: number, tick = true) {
    this.look(); const { sim, body } = this;
    if (tick) this.yaw += this.spin;
    const tz = body.top * 0.42, sz = Math.max(body.top * 0.62, body.wide * 1.5) + 0.3;
    this.size += (sz - this.size) * 0.3; this.cz += (tz - this.cz) * 0.3;
    const D = this.size * 3.2, ce = Math.cos(this.elev), se = Math.sin(this.elev), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cam: V = [D * ce * cy, D * ce * sy, this.cz + D * se], f: V = [-ce * cy, -ce * sy, -se], r: V = [-sy, cy, 0], u: V = [-se * cy * 1, -se * sy, ce];
    const pl = new Float32Array(NP * 4), rg = new Float32Array(48).fill(-1);
    let n = 0, nm = 0; sim.p.forEach((q, i) => { if (!body.alive[i]) return; pl.set([q.n[0], q.n[1], q.n[2], sim.d[i]!], n++ * 4); if (q.kind === "m") nm++; });
    sim.rings.forEach((z, i) => { rg[i] = z; });
    pass(this.g, this.drawP, null, { pl, rg, iact: n, inm: nm, px: [w, h], cam, fw: f, rt: r, up: u }, w, h);
  }
  dispose() { /* nothing is held on the chip */ this.g.bytes = 0; }
}
