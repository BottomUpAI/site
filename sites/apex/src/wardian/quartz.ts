// Quartz, drawn. The model is quartz-model.ts (faces, history, what each layer took up) and quartz-colour.ts (what the colour centres absorb). This file is the ray tracer and the drawer.
// For each pixel: the ray enters the body at a face (its normal tilted by the ridges laid there, and blurred by how rough that face is), is refracted, and travels inside; along each straight
// stretch it is sampled `isamp` times, and at each sample the shader asks which face laid that point down and when (the face whose arrival time is latest: one table fetch a face that has ever
// been alive), reads what that layer took up (Fe, Al, fluid, dust) and turns it into absorption (centres made by dose and heat), scattering (bubbles, dust, healed cracks) and
// so colour. At each exit face a share leaves by refraction (three indices, so the edge shows a fringe) and the rest goes on inside as a reflection: up to five stretches.
import { program, pass, type GL, type Target } from "./gl.ts";
import { QuartzSim, polygons, ZMAX, HMAX, NBIN, NROW } from "./quartz-model.ts";
import { kappa, heatFactors } from "./quartz-colour.ts";
import type { V } from "./quartz-geom.ts";

export { QuartzSim, candidates, polygons, areaOf } from "./quartz-model.ts";
const NP = 44;   // candidate faces (see candidates())
const DRAW = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const int NP = ${NP};
uniform vec4 pl[NP]; uniform vec4 rf[NP]; uniform vec4 mr[6]; uniform vec4 ev[NP]; uniform vec4 ck[2], ck2[2];
uniform int iact, inm, inev, isamp, incr;
uniform sampler2D tabA, tabB, tilt;
uniform vec2 px; uniform vec3 cam, fw, rt, up, gdir, kA, kC, kG, kS; uniform vec4 heat; uniform float dose, gamt;
out vec4 o;
const vec3 IOR = vec3(1.5420, 1.5462, 1.5535);   // quartz's ordinary index at about 656, 546 and 436 nm (from memory of Cauchy-fit tables, not checked)
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float band(float x, float a, float b) { return smoothstep(a, b, x); }
vec3 env(vec3 d, float ro) {   // a lightbox: a big soft lamp upper left, a window on the right, a cold strip behind, tall panels round the room, dark below; ro widens every edge (a rough face)
  float w = ro * 1.6;
  vec3 e = mix(vec3(0.10, 0.125, 0.19), vec3(0.62, 0.74, 0.92), smoothstep(-0.3, 0.9, d.z));
  e += vec3(1.0, 0.95, 0.88) * 2.6 * band(dot(d, normalize(vec3(-0.6, 0.5, 0.7))), 0.55 - w * 0.5, 0.9 + w * 0.1) / (1.0 + 3.0 * ro);
  e += vec3(0.7, 0.85, 1.0) * 1.7 * band(dot(d, normalize(vec3(0.8, -0.3, 0.25))), 0.8 - w * 0.6, 0.93) / (1.0 + 3.0 * ro);
  e += vec3(1.0, 0.9, 0.8) * 1.1 * band(dot(d, normalize(vec3(0.1, 0.9, 0.3))), 0.97 - w * 0.5, 0.995) / (1.0 + 3.0 * ro);
  float az = atan(d.y, d.x), low = smoothstep(-0.75, -0.05, d.z);
  vec3 pan = vec3(1.0, 0.95, 0.86) * 0.9 * pow(0.5 + 0.5 * sin(az * 3.0 + d.z * 1.3), 4.0 / (1.0 + 4.0 * ro)) + vec3(0.45, 0.62, 0.95) * 0.7 * pow(0.5 + 0.5 * sin(az * 5.0 + 1.0 - d.z * 2.0), 3.0 / (1.0 + 4.0 * ro));
  return (d.z < 0.0 ? mix(e, vec3(0.13, 0.16, 0.24), smoothstep(0.0, -0.3, d.z)) : e) + pan * low * (1.0 - smoothstep(0.2, 0.7, d.z));
}
vec3 matrix(vec3 q) {   // the dark rock the crystal stands in
  float n = vnoise(q.xy * 2.2) * 0.6 + vnoise(q.xy * 9.0) * 0.3 + vnoise(q.xy * 31.0) * 0.25;
  float near = 0.0; for (int i = 0; i < 6; i++) if (i < inm) near = max(near, dot(pl[i].xyz, q) - pl[i].w);
  return mix(vec3(0.035, 0.03, 0.035), vec3(0.11, 0.095, 0.1), n) * (0.35 + 0.65 * smoothstep(0.0, 1.2, near));
}
bool body(vec3 ro, vec3 rd, out float t0, out float t1, out int i0, out int i1) {
  t0 = 1e-4; t1 = 1e9; i0 = -1; i1 = -1;
  for (int i = 0; i <= NP; i++) {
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

// what is at x: absorption a unit of path (kap), scattering (sc, of colour scol)
void mat(vec3 x, out vec3 kap, out float sc, out vec3 scol) {
  float bt = -1e9, hh = 0.0; vec4 w = vec4(0.0); int bj = 0;
  for (int j = 0; j < NP; j++) {   // the layer was laid down by the face the crystal's surface reached x by last
    if (j >= inev) break;
    float h = dot(ev[j].xyz, x); vec4 a = texture(tabA, vec2(h / ${HMAX.toFixed(1)}, (ev[j].w + 0.5) / ${NROW.toFixed(1)}));
    if (a.x > bt) { bt = a.x; w = a; bj = j; hh = h; }
  }
  float dust = texture(tabB, vec2(hh / ${HMAX.toFixed(1)}, (ev[bj].w + 0.5) / ${NROW.toFixed(1)})).x;
  float D = max(0.0, dose * (1.0 + gamt * dot(gdir, x) / 4.0)), rad = 1.0 - exp(-D);
  kap = 1.5 * w.y * rad * heat.x * kA + 2.0 * w.y * (0.3 + 0.7 * rad) * heat.y * kC + 0.9 * w.y * rad * heat.z * kG + 0.6 * w.z * (1.0 - exp(-1.3 * D)) * heat.w * kS + dust * vec3(9.0, 3.0, 10.0);
  sc = 3.5 * w.w + 6.0 * dust; scol = mix(vec3(0.9, 0.94, 1.0), vec3(0.5, 0.62, 0.42), min(1.0, dust * 2.0));
  for (int c = 0; c < 2; c++) {   // a crack, healed: its film broke into drops, spaced by how thick the film was
    if (c >= incr) break;
    vec3 n = ck[c].xyz; float d = dot(n, x) - ck[c].w;
    if (bt < ck2[c].x && abs(d) < ck2[c].y * 3.0) {
      vec3 u = normalize(cross(n, abs(n.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(n, u);
      vec2 q = vec2(dot(u, x), dot(v, x)) / (ck2[c].y * 4.0), cell = floor(q), f = fract(q) - 0.5; float hj = hash(cell);
      float dr = smoothstep(0.3 * (0.5 + hj), 0.1, length(f - 0.3 * (vec2(hj, hash(cell + 7.0)) - 0.5)));
      sc += ck2[c].z * 40.0 * dr * exp(-d * d / (ck2[c].y * ck2[c].y));
    }
  }
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 path(vec3 p, vec3 d, float jit) {   // inside the glass: absorbed, scattered, out by refraction (a share) or round again by reflection
  vec3 L = vec3(0.0), T = vec3(1.0); float k = 1.0;
  for (int b = 0; b < 5; b++) {
    float t0, t1; int i0, i1;
    if (!body(p, d, t0, t1, i0, i1) || i1 < 0) return L + T * k * env(d, 0.0);
    float ds = t1 / float(isamp);
    for (int s = 0; s < 32; s++) {
      if (s >= isamp) break;
      vec3 kap, scol; float sc; mat(p + d * ((float(s) + jit) * ds), kap, sc, scol);
      L += T * k * sc * scol * (0.3 + 0.35 * env(d, 0.9)) * ds;
      T *= exp(-(kap + sc) * ds);
    }
    p += d * t1; vec3 n = normalOf(i1);
    if (i1 == iact) { float w = max(pl[0].w, 0.01), q = length(p.xy) / w; return L + T * k * mix(vec3(1.35, 1.2, 0.98), vec3(0.34, 0.42, 0.6), smoothstep(0.1, 1.0, q)); }   // the base: a lamp under the specimen, as in a collector's cabinet
    float c = clamp(dot(d, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - c, 5.0), ro = rf[i1].x;
    vec3 r = refract(d, -n, IOR.g);
    if (dot(r, r) > 0.0) {
      vec3 e = vec3(env(refract(d, -n, IOR.r), ro).r, env(r, ro).g, env(refract(d, -n, IOR.b), ro).b);
      L += T * k * (1.0 - F) * e; k *= F;
      if (k < 0.01) return L;
    }
    d = reflect(d, n); p += d * 1e-3;
  }
  return L + T * k * env(d, 0.0) * 0.5;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y;
  vec3 rd = normalize(fw + rt * uv.x * 0.75 + up * uv.y * 0.75), ro = cam;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  float t0, t1; int i0, i1; vec3 col = bg;
  float tf = rd.z < -1e-4 ? -ro.z / rd.z : 1e9;
  bool hb = body(ro, rd, t0, t1, i0, i1) && i0 >= 0 && i0 < iact;
  if (hb && t0 < tf) {
    vec3 p0 = ro + rd * t0, n = pl[i0].xyz;
    if (i0 < inm) { float t = texture(tilt, vec2(p0.z / ${ZMAX.toFixed(1)}, (mr[i0].x + 0.5) / 6.0)).r; n = normalize(n + vec3(0.0, 0.0, t)); }   // the ridges laid there
    float ro2 = rf[i0].x, c = clamp(-dot(rd, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - c, 5.0);
    vec3 refl = env(reflect(rd, n), ro2);
    vec3 tr = path(p0, refract(rd, n, 1.0 / IOR.g), ign(gl_FragCoord.xy));
    col = tr * (1.0 - F) + refl * F;
  } else if (tf < 1e8) {
    vec3 q = ro + rd * tf; col = mix(matrix(q), bg, smoothstep(14.0, 40.0, tf));
  }
  o = vec4(pow(col / (1.0 + 0.25 * col), vec3(1.0)), 1.0);
}`;

export class Quartz {
  g: GL; sim = new QuartzSim(1); drawP: WebGLProgram; tpf = 0.7; yaw = 0.7; spin = 0.004; elev = 0.17; samples = 7;
  private body = this.sim.body(); private bt = -1; private size = 1; private cz = 0.3; private up = -1;
  private ta: Target; private tb: Target; private tt: Target; private kap = { a: kappa("amethyst"), c: kappa("citrine"), g: kappa("green"), s: kappa("smoky") };
  constructor(g: GL) {
    this.g = g; this.drawP = program(g, DRAW);
    const mk = (w: number, h: number, f: number): Target => {
      const { gl } = g, tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, f === 4 ? gl.RGBA16F : gl.R16F, w, h, 0, f === 4 ? gl.RGBA : gl.RED, gl.FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
      g.bytes += w * h * f * 2; return { tex, fbo: null as unknown as WebGLFramebuffer, w, h };
    };
    this.ta = mk(NBIN, NROW, 4); this.tb = mk(NBIN, NROW, 4); this.tt = mk(1024, 6, 1);
  }
  start(seed: number) { this.sim = new QuartzSim(seed); this.sim.setLever(1); this.bt = -1; this.up = -1; this.yaw = (seed % 628) / 100; this.look(); }
  setLever(v: number) { this.sim.setLever(v); }
  step(n: number) { this.sim.step(n); }
  private look() { if (this.sim.ticks - this.bt >= 8 || this.bt < 0) { this.body = this.sim.body(polygons); this.bt = this.sim.ticks; } }
  /** Growth is by size, seen on a log scale: the pebble's change of shape is early, the prism's lengthening is long. */
  progress() { this.look(); return Math.max(0, Math.min(1, Math.log(this.body.top / this.sim.r0) / Math.log(22))); }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.elev = Math.max(0.05, Math.min(1.2, this.elev + dy * 0.006)); }
  private put(t: Target, d: Float32Array, w: number, h: number, f: number) { const { gl } = this.g; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f === 4 ? gl.RGBA : gl.RED, gl.FLOAT, d); }
  draw(w: number, h: number, tick = true) {
    this.look(); const { sim, body } = this;
    if (tick) this.yaw += this.spin;
    const tz = body.top * 0.42, sz = Math.max(body.top * 0.62, body.wide * 1.5) + 0.3;
    this.size += (sz - this.size) * 0.3; this.cz += (tz - this.cz) * 0.3;
    const D = this.size * 3.2, ce = Math.cos(this.elev), se = Math.sin(this.elev), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cam: V = [D * ce * cy, D * ce * sy, this.cz + D * se], f: V = [-ce * cy, -ce * sy, -se], r: V = [-sy, cy, 0], u: V = [-se * cy, -se * sy, ce];
    if (this.up !== sim.ticks) { this.put(this.ta, sim.tab, NBIN, NROW, 4); this.put(this.tb, sim.tab2, NBIN, NROW, 4); this.put(this.tt, sim.tilt, 1024, 6, 1); this.up = sim.ticks; }   // what was laid down since the last draw (about 100 KB)
    const pl = new Float32Array(NP * 4), rf = new Float32Array(NP * 4), mr = new Float32Array(24), ev = new Float32Array(NP * 4), ck = new Float32Array(8), ck2 = new Float32Array(8);
    let n = 0, nm = 0, ne = 0;
    // the prism faces first (the ridges and the rock use them), each remembering which prism face it is
    const order = sim.p.map((_, i) => i).sort((a, b) => Number(sim.p[b]!.kind === "m") - Number(sim.p[a]!.kind === "m"));
    for (const i of order) { const q = sim.p[i]!; if (!body.alive[i]) continue; pl.set([q.n[0], q.n[1], q.n[2], sim.d[i]!], n * 4); rf[n * 4] = 0.012 + 0.08 * (1 - Math.exp(-sim.rate[i]! / 2.5)); if (q.kind === "m") { mr[nm * 4] = i; nm++; } n++; }
    sim.p.forEach((q, i) => { if (sim.ever[i]) ev.set([q.n[0], q.n[1], q.n[2], i], ne++ * 4); });
    sim.cracks.slice(0, 2).forEach((c, i) => { ck.set([...c.n, c.c], i * 4); ck2.set([c.tau, c.w, c.s, 0], i * 4); });
    const hf = heatFactors(sim.heat), k = this.kap;
    pass(this.g, this.drawP, null, { pl, rf, mr, ev, ck, ck2, iact: n, inm: nm, inev: ne, isamp: this.samples, incr: Math.min(2, sim.cracks.length), tabA: this.ta, tabB: this.tb, tilt: this.tt, px: [w, h], cam, fw: f, rt: r, up: u,
      gdir: sim.gdir, gamt: sim.gamt, dose: sim.dose, heat: [hf.amethyst, hf.citrine, hf.green, hf.smoky], kA: k.a, kC: k.c, kG: k.g, kS: k.s }, w, h);
  }
  dispose() { const { gl } = this.g; for (const t of [this.ta, this.tb, this.tt]) gl.deleteTexture(t.tex); this.g.bytes = 0; }
}
