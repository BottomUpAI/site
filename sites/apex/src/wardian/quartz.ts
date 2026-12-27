// Quartz, drawn. The model is quartz-model.ts (faces, history, what each layer took up) and quartz-colour.ts (what the colour centres absorb). This file is the ray tracer and the drawer.
// For each pixel: the ray enters the body at a face (its normal tilted by the ridges laid there, and blurred by how rough that face is), is refracted, and travels inside; along each straight
// stretch it is sampled `isamp` times, and at each sample the shader asks which face laid that point down and when (the face whose arrival time is latest: one table fetch a face that has ever
// been alive), reads what that layer took up (Fe, Al, fluid, dust) and turns it into absorption (centres made by dose and heat), scattering (bubbles, dust, healed cracks) and
// so colour. At each exit face a share leaves by refraction (three indices, so the edge shows a fringe) and the rest goes on inside as a reflection: up to five stretches.
import { program, pass, type GL, type Target } from "./gl.ts";
import { QuartzSim, polygons, ZMAX, HMAX, NBIN, NROW, NPLANE } from "./quartz-model.ts";
import { kappa, heatFactors } from "./quartz-colour.ts";
import type { V } from "./quartz-geom.ts";

export { QuartzSim, candidates, polygons, areaOf } from "./quartz-model.ts";
const NP = NPLANE;
const DRAW = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const int NP = ${NP};
uniform vec4 pl[NP]; uniform vec4 rf[NP]; uniform vec4 mr[6]; uniform vec4 ev[NP]; uniform vec4 evh[NP]; uniform vec4 ck[4], ck2[4], ck3[4];
uniform int iact, inm, inev, isamp, incr, imask;
uniform sampler2D tabA, tabB, tilt;
uniform vec2 px; uniform vec3 cam, fw, rt, up, gdir, kA, kC, kG, kS; uniform vec4 heat; uniform float dose, gamt;
out vec4 o;
const vec3 IOR = vec3(1.5420, 1.5462, 1.5535);   // quartz's ordinary index at about 656, 546 and 436 nm (from memory of Cauchy-fit tables, not checked)
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float band(float x, float a, float b) { return smoothstep(a, b, x); }
float strip(vec3 d, float az0, float hw, float z0, float z1, float soft) {   // a rectangular light seen from the middle of the room: azimuth az0 (degrees) +- hw, elevation z0 to z1 (as d.z), edges softened by soft
  float da = atan(sin(d.y * 0.0 + atan(d.y, d.x) - radians(az0)), cos(atan(d.y, d.x) - radians(az0)));
  return smoothstep(radians(hw) + soft, radians(hw) - soft * 0.5, abs(da)) * smoothstep(z0 - soft, z0 + soft * 0.5, d.z) * smoothstep(z1 + soft, z1 - soft * 0.5, d.z);
}
vec3 env(vec3 d, float ro) {   // a photographer's lightbox: a big soft lamp overhead, a tall strip each side (one warm, one cool), a narrow one behind, black cards between, a pale card low in front, dark table
  float s = 0.012 + ro * 0.7, e = 1.0 / (1.0 + 4.0 * ro);
  vec3 c = mix(vec3(0.05, 0.055, 0.07), vec3(0.2, 0.23, 0.3), smoothstep(-0.2, 0.9, d.z));   // the walls are lit a little, more behind the specimen's usual side
  c += vec3(1.0, 0.97, 0.92) * 10.0 * e * strip(d, 0.0, 60.0, 0.72, 1.2, s);
  c += vec3(1.0, 0.88, 0.74) * 9.0 * e * strip(d, 140.0, 7.0, -0.15, 0.8, s);
  c += vec3(0.75, 0.88, 1.0) * 7.0 * e * strip(d, -35.0, 11.0, -0.1, 0.75, s);
  c += vec3(0.8, 0.9, 1.0) * 8.0 * e * strip(d, -125.0, 4.0, 0.0, 0.85, s);
  for (int k = 0; k < 16; k++) { float h1 = hash(vec2(float(k), 3.0)), h2 = hash(vec2(float(k), 9.0)), h3 = hash(vec2(float(k), 5.0)); c += mix(vec3(1.0, 0.92, 0.82), vec3(0.8, 0.9, 1.0), h3) * (2.0 + 5.0 * h1) * e * strip(d, 22.5 * float(k) + 8.0 * h2, 2.0 + 7.0 * h2, -0.35 + 0.5 * h1, 0.2 + 0.7 * h3, s); }   // windows and lamps round the room, of every width and height, so each face shows some
  c += vec3(1.0, 0.96, 0.9) * 0.9 * e * strip(d, 70.0, 40.0, -0.5, 0.05, s);
  return d.z < 0.0 ? mix(c, vec3(0.02, 0.022, 0.03), smoothstep(0.0, -0.3, d.z)) : c;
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

float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec4 lay(vec3 x, out int bj, out float hh) {   // the layer was laid down by the face the crystal's surface reached x by last
  float bt = -1e9; vec4 w = vec4(-1e9); bj = 0; hh = 0.0;
  for (int j = 0; j < NP; j++) {
    if (j >= inev) break;
    float h = dot(ev[j].xyz, x); vec4 a = texture(tabA, vec2(h / ${HMAX.toFixed(1)}, (ev[j].w + 0.5) / ${NROW.toFixed(1)}));
    if (a.x > bt) { bt = a.x; w = a; bj = j; hh = h; }
  }
  return w;
}
// what is at x: absorption a unit of path (kap), scattering (sc, of colour scol)
void mat(vec3 x, out vec3 kap, out float sc, out vec3 scol) {
  int bj; float hh; vec4 w = lay(x, bj, hh);
  if (evh[bj].z > 0.0) {   // a face with a dislocation grows a hillock, and takes up more where its slope is steeper: iron in patches, roundish, centred on the outcrop
    vec3 nn = ev[bj].xyz, u = normalize(cross(nn, abs(nn.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(nn, u); vec2 qq = vec2(dot(u, x), dot(v, x)) - evh[bj].xy;
    w.y *= max(0.15, 1.0 + evh[bj].z * (2.2 * exp(-dot(qq, qq) / 2.4) - 0.7));
  }
  float dust = texture(tabB, vec2(hh / ${HMAX.toFixed(1)}, (ev[bj].w + 0.5) / ${NROW.toFixed(1)})).x * step(0.45, hash3(floor(x * 16.0)));   // dust is grains: a grain is there or not
  float D = max(0.0, dose * (1.0 + gamt * dot(gdir, x) / 4.0)), rad = 1.0 - exp(-D);
  kap = 1.8 * w.y * rad * heat.x * kA + 2.6 * w.y * (0.3 + 0.7 * rad) * heat.y * kC + 1.3 * w.y * rad * heat.z * kG + 0.9 * w.z * (1.0 - exp(-1.3 * D)) * heat.w * kS + dust * vec3(16.0, 7.0, 18.0);
  sc = 1.0 * w.w + 8.0 * dust; scol = mix(vec3(0.9, 0.94, 1.0), vec3(0.5, 0.62, 0.42), min(1.0, dust * 2.0));
}
// a crack is a disc. Healed, it is a sheet of drops (the film broke up, spaced by how thick it was); open, it is a gap of air that reflects (totally, past the critical angle; else as a thin
// film does, in colours that follow its thickness: the rainbows). A ray meets it once, so it is found by where the ray crosses the plane, not by sampling.
void cracks(vec3 p, vec3 d, float t1, inout vec3 L, inout vec3 T, float k) {
  for (int c = 0; c < 4; c++) {
    if (c >= incr) break;
    vec3 n = ck[c].xyz; float den = dot(n, d), tc = (ck[c].w - dot(n, p)) / den;
    if (abs(den) < 1e-4 || tc < 0.0 || tc > t1) continue;
    vec3 x = p + d * tc; float rr = length(x - ck3[c].xyz) / ck3[c].w;
    if (rr > 1.0) continue;
    if (ck2[c].w > 0.5) {
      float t0nm = ck2[c].z * sqrt(1.0 - rr * rr);
      float ca = abs(den), si = sqrt(max(0.0, 1.0 - ca * ca)), tir = step(1.0, si * 1.546);
      vec3 lam = vec3(640.0, 540.0, 460.0), ph = 12.566 * t0nm * ca / lam;   // 4 pi (the gap, normal to the sheet) / lambda, with the gap's path along the ray
      vec3 Rf = mix(0.3 * (0.5 - 0.5 * cos(ph)) + 0.03, vec3(1.0), tir); Rf = min(Rf, vec3(0.97)) * (0.25 + 0.75 * smoothstep(0.0, 0.25, 1.0 - rr));
      L += T * k * Rf * env(reflect(d, n), 0.15); T *= 1.0 - Rf;
    } else {
      int bj; float hh; vec4 w = lay(x, bj, hh);
      if (w.x > ck2[c].x) continue;   // what grew after the crack grew over it
      vec3 u = normalize(cross(n, abs(n.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(n, u);
      vec2 qv = vec2(dot(u, x), dot(v, x)) / (ck2[c].y * 5.0), cell = floor(qv), f = fract(qv) - 0.5; float hj = hash(cell);
      float dr = smoothstep(0.06 + 0.2 * hj, 0.02, length(f - 0.5 * (vec2(hj, hash(cell + 7.0)) - 0.5)));
      float tau = ck2[c].z * dr * 2.5 / max(abs(den), 0.2);
      L += T * k * vec3(0.9, 0.94, 1.0) * (1.0 - exp(-tau)) * (0.3 + 0.35 * env(d, 0.9)); T *= exp(-tau);
    }
  }
}
float ign(vec2 p) { return hash(p); }
vec3 path(vec3 p, vec3 d, float jit) {   // inside the glass: absorbed, scattered, out by refraction (a share) or round again by reflection
  vec3 L = vec3(0.0), T = vec3(1.0); float k = 1.0;
  for (int b = 0; b < 5; b++) {
    float t0, t1; int i0, i1;
    if (!body(p, d, t0, t1, i0, i1) || i1 < 0) return L + T * k * env(d, 0.0);
    float ds = t1 / float(min(isamp, 32));
    for (int s = 0; s < 32; s++) {
      if (s >= isamp) break;
      vec3 kap, scol; float sc; mat(p + d * ((float(s) + jit) * ds), kap, sc, scol);
      L += T * k * sc * scol * (0.3 + 0.35 * env(d, 0.9)) * ds;
      T *= exp(-(kap + sc) * ds);
    }
    cracks(p, d, t1, L, T, k);
    p += d * t1; vec3 n = normalOf(i1);
    if (i1 == iact) { float w = max(pl[0].w, 0.01), q = length(p.xy) / w; return L + T * k * mix(vec3(0.3, 0.27, 0.22), vec3(0.04, 0.05, 0.08), smoothstep(0.1, 1.0, q)); }   // the base: a lamp under the specimen, as in a collector's cabinet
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
  vec3 bg = pow(mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5))), vec3(2.2));
  float t0, t1; int i0, i1; vec3 col = bg;
  float tf = rd.z < -1e-4 ? -ro.z / rd.z : 1e9;
  bool hb = body(ro, rd, t0, t1, i0, i1) && i0 >= 0 && i0 < iact;
  if (hb && t0 < tf) {
    vec3 p0 = ro + rd * t0, n = pl[i0].xyz;
    if (i0 < inm) { float t = texture(tilt, vec2(p0.z / ${ZMAX.toFixed(1)}, (mr[i0].x + 0.5) / 6.0)).r; n = normalize(n + vec3(0.0, 0.0, t)); }   // the ridges laid there
    vec4 rr = rf[i0]; vec3 nn = pl[i0].xyz;
    if (rr.y != 0.0) {   // a hillock round where a dislocation comes out on this face; or, on a break, ripples round where it was struck
      vec3 u = normalize(cross(nn, abs(nn.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(nn, u); vec2 qq = vec2(dot(u, p0), dot(v, p0)) - rr.zw; float r = length(qq) + 1e-3; vec3 rad = (u * qq.x + v * qq.y) / r;
      n = normalize(n + (rr.y > 0.0 ? rr.y * smoothstep(0.0, 0.5, r) : 0.01 * sin(r * 30.0) * smoothstep(0.0, 0.3, r)) * rad);
    }
    float ro2 = rr.x, c = clamp(-dot(rd, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - c, 5.0);
    vec3 refl = env(reflect(rd, n), ro2);
    vec3 tr = path(p0, refract(rd, n, 1.0 / IOR.g), ign(gl_FragCoord.xy));
    col = tr * (1.0 - F) + refl * F;
  } else if (tf < 1e8) {
    vec3 q = ro + rd * tf; col = mix(pow(matrix(q), vec3(2.2)), bg, smoothstep(14.0, 40.0, tf));
  }
  if (imask > 0) col = vec3(hb && t0 < tf ? 1.0 : 0.0);   // for the tools: where the crystal is, for measuring it
  col *= 1.0; col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);   // a filmic curve, then the display's gamma
  o = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

export class Quartz {
  g: GL; sim = new QuartzSim(1); drawP: WebGLProgram; tpf = 0.7; yaw = 0.7; spin = 0.004; elev = 0.17; samples = 5; mask = 0;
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
  progress() { this.look(); const p = Math.max(0, Math.min(1, Math.log(this.body.top / this.sim.r0) / Math.log(22))); if (p >= 1 && !this.sim.done) { this.sim.finish(this.body.top); this.bt = -1; this.up = -1; this.look(); } return p; }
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
    const pl = new Float32Array(NP * 4), rf = new Float32Array(NP * 4), mr = new Float32Array(24), ev = new Float32Array(NP * 4), evh = new Float32Array(NP * 4), ck = new Float32Array(16), ck2 = new Float32Array(16), ck3 = new Float32Array(16);
    let n = 0, nm = 0, ne = 0;
    // the prism faces first (the ridges and the rock use them), each remembering which prism face it is
    const order = sim.p.map((_, i) => i).sort((a, b) => Number(sim.p[b]!.kind === "m") - Number(sim.p[a]!.kind === "m"));
    for (const i of order) { const q = sim.p[i]!; if (!body.alive[i]) continue; pl.set([q.n[0], q.n[1], q.n[2], sim.d[i]!], n * 4); const hl = q.hill ?? [0, 0]; rf.set(q.kind === "b" ? [0.3, -1, hl[0], hl[1]] : [0.003 + 0.03 * (1 - Math.exp(-sim.rate[i]! / 2.5)), q.spiral > 0 ? 0.03 * (q.spiral / (1 + q.spiral)) : 0, hl[0], hl[1]], n * 4); if (q.kind === "m") { mr[nm * 4] = i; nm++; } n++; }
    sim.p.forEach((q, i) => { if (sim.ever[i]) { evh.set(q.hill && q.spiral > 0 ? [q.hill[0], q.hill[1], Math.min(1, q.spiral), 0] : [0, 0, 0, 0], ne * 4); ev.set([q.n[0], q.n[1], q.n[2], i], ne++ * 4); } });
    sim.cracks.slice(0, 4).forEach((c, i) => { ck.set([...c.n, c.c], i * 4); ck2.set([c.tau, c.w, c.open ? c.t0 : c.s, c.open ? 1 : 0], i * 4); ck3.set([...c.p, c.R], i * 4); });
    const hf = heatFactors(sim.heat), k = this.kap;
    pass(this.g, this.drawP, null, { pl, rf, mr, ev, evh, ck, ck2, ck3, iact: n, inm: nm, inev: ne, isamp: this.samples, incr: Math.min(4, sim.cracks.length), imask: this.mask, tabA: this.ta, tabB: this.tb, tilt: this.tt, px: [w, h], cam, fw: f, rt: r, up: u,
      gdir: sim.gdir, gamt: sim.gamt, dose: sim.dose, heat: [hf.amethyst, hf.citrine, hf.green, hf.smoky], kA: k.a, kC: k.c, kG: k.g, kS: k.s }, w, h);
  }
  dispose() { const { gl } = this.g; for (const t of [this.ta, this.tb, this.tt]) gl.deleteTexture(t.tex); this.g.bytes = 0; }
}
