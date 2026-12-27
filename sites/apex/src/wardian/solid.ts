// Bismuth: a real three-dimensional crystal on a cubic lattice, grown on the graphics chip and looked at from outside.
// The lattice is a stack of layers held in one flat texture (an atlas of tiles, one per layer). Each cell has a dissolved concentration
// c (spread by diffusion; held at the lever's value at the walls of the box) and a fill f. A cell touching crystal takes up solute: f
// rises at a rate that depends on how many of its six neighbours are crystal, and takes Q times that much solute out of the cell; at
// f = 1 the cell is crystal and remembers the tick it froze at (f = 1 + tick/1e5), which is its age. One neighbour (a flat face) needs
// a new layer to start, which takes exp(-B/c), steeply less where the solution is thin; two or three (a step, a kink) take it at once.
// Nothing else is in the model but the small cube it starts from: no steps, no hollow. A face is fed from its edges and its middle starves (Berg), so the layers
// start at the rim, spread inwards and fall behind: a hopper, whose terraces are rows of cells that froze at different times.
import { program, target, pass, read, upload, type GL, type Target } from "./gl.ts";

export interface Kind {
  n: number; tx: number; seedR: number; sigma: [number, number]; k1: number; k2: number; B: number; Q: number; noise: number; reach: number; tpf: number;
}
export const BISMUTH: Kind = { n: 80, tx: 9, seedR: 8, sigma: [0.7, 1], k1: 2, k2: 0.1, B: 4, Q: 6, noise: 0.25, reach: 24, tpf: 8 };

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform int iN, iTX, iTick; uniform float cinf;
ivec2 at(ivec3 v) { return ivec2(v.x + (v.z % iTX) * iN, v.y + (v.z / iTX) * iN); }
ivec3 cell(ivec2 p) { ivec2 t = p / iN; return ivec3(p.x % iN, p.y % iN, t.y * iTX + t.x); }
bool inside(ivec3 v) { return all(greaterThanEqual(v, ivec3(0))) && all(lessThan(v, ivec3(iN))); }
vec2 vox(ivec3 v) { return inside(v) ? texelFetch(S, at(v), 0).rg : vec2(cinf, 0.0); }`;

const SIM = `${HEAD}
uniform float k1, k2, B, Q, noise, D;
out vec4 o;
const ivec3 N6[6] = ivec3[6](ivec3(1,0,0), ivec3(-1,0,0), ivec3(0,1,0), ivec3(0,-1,0), ivec3(0,0,1), ivec3(0,0,-1));
float hash(ivec3 v) { return fract(sin(dot(vec3(v) + float(iTick) * 0.618, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); ivec3 v = cell(p);
  if (v.z >= iN) { o = vec4(0.0); return; }
  vec2 s = texelFetch(S, p, 0).rg;
  if (any(equal(v, ivec3(0))) || any(equal(v, ivec3(iN - 1)))) { o = vec4(cinf, 0.0, 0.0, 0.0); return; }   // the walls of the box: the solution, at the lever's richness
  if (s.y >= 1.0) { o = vec4(0.0, s.y, 0.0, 0.0); return; }
  float sum = 0.0; int ns = 0;
  for (int i = 0; i < 6; i++) { vec2 t = vox(v + N6[i]); if (t.y >= 1.0) { ns++; sum += s.x; } else sum += t.x; }   // crystal does not take solute in: reflecting
  float c = s.x + D * (sum - 6.0 * s.x), f = s.y;
  if (ns > 0) {
    float u = max(c, 0.0), r = ns == 1 ? k1 * exp(-B / max(u, 0.02)) : k2 * u;
    float df = min(r * (1.0 + noise * (hash(v) - 0.5) * 2.0), 1.0 - f);
    f += df; c -= Q * df;
  }
  o = f >= 1.0 ? vec4(0.0, 1.0 + float(iTick) * 1e-5, 0.0, 0.0) : vec4(max(c, 0.0), f, 0.0, 0.0);
}`;

// what the eye needs, in two bytes: the filled fraction (smoothly filtered by the chip) and the age of crystal cells, as a share of the run so far
const PACK = `${HEAD}
uniform float tnow;
out vec4 o;
void main() {
  vec2 s = texelFetch(S, ivec2(gl_FragCoord.xy), 0).rg;
  o = vec4(min(s.y, 1.0), s.y >= 1.0 ? clamp((tnow - (s.y - 1.0) * 1e5) / max(tnow, 1.0), 0.0, 1.0) : 0.0, 0.0, 0.0);
}`;

// bare metal under a film of oxide d nm thick: the Airy sum of the two reflections at normal incidence (film n 2.45, metal 2.2 + 5.5i);
// three wavelengths stand in for r, g, b (paint.ts, the first round's painter, sums six)
const FILM = `
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cd(vec2 a, vec2 b) { return cm(a, vec2(b.x, -b.y)) / dot(b, b); }
float refl(float d, float lam) {
  float n1 = 2.45; vec2 r1 = vec2((1.0 - n1) / (1.0 + n1), 0.0), r2 = cd(vec2(n1 - 2.2, -5.5), vec2(n1 + 2.2, 5.5));
  float ph = 12.566371 * n1 * d / lam; vec2 e = vec2(cos(ph), sin(ph));
  vec2 num = r1 + cm(r2, e), den = vec2(1.0, 0.0) + cm(cm(r1, r2), e);
  return dot(num, num) / dot(den, den);
}
vec3 film(float d) { return vec3(refl(d, 610.0), refl(d, 540.0), refl(d, 460.0)); }`;

const DRAW = `${HEAD}
uniform vec2 px; uniform mat3 rot; uniform float rb, film0, film1; uniform sampler2D D; uniform vec2 dsz;
out vec4 o;
${FILM}
vec3 lat(vec3 P) { return P + float(iN) * 0.5; }
float tap(int z, vec2 xy) { z = clamp(z, 0, iN - 1); vec2 o2 = vec2(float(z % iTX), float(z / iTX)) * float(iN); return texture(D, (o2 + clamp(xy, vec2(0.5), vec2(float(iN) - 0.5))) / dsz).r; }
float phi(vec3 P) { vec3 l = lat(P) - 0.5; int z = int(floor(l.z)); float w = l.z - float(z); vec2 xy = l.xy + 0.5; return mix(tap(z, xy), tap(z + 1, xy), w); }
float sharp(float x) { return smoothstep(0.15, 0.85, x); }   // the surface is where phi is a half; this only makes a step's edge crisper for the light
float ageAt(vec3 P) { ivec3 v = clamp(ivec3(floor(lat(P))), ivec3(0), ivec3(iN - 1)); return texelFetch(D, at(v), 0).g; }
vec3 grad(vec3 P) { float e = 0.8; return vec3(sharp(phi(P + vec3(e, 0, 0))) - sharp(phi(P - vec3(e, 0, 0))), sharp(phi(P + vec3(0, e, 0))) - sharp(phi(P - vec3(0, e, 0))), sharp(phi(P + vec3(0, 0, e))) - sharp(phi(P - vec3(0, 0, e)))); }
vec3 env(vec3 d) {   // a dim room: a soft lamp upper left, a cool fill, a dark floor
  vec3 L = normalize(vec3(-0.6, 0.5, 0.65));
  return mix(vec3(0.03, 0.035, 0.05), vec3(0.2, 0.23, 0.3), smoothstep(0.1, 0.9, d.z * 0.5 + 0.5)) + vec3(1.0, 0.93, 0.8) * 1.4 * pow(max(dot(d, L), 0.0), 18.0) + vec3(0.7, 0.8, 1.0) * 0.5 * pow(max(dot(d, normalize(vec3(0.7, -0.3, 0.3))), 0.0), 10.0);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  vec3 ro = rot * vec3(0.0, -rb * 3.2, 0.0), rd = rot * normalize(vec3(uv.x * 0.62, 1.0, uv.y * 0.62));   // z is up the page
  float b = dot(ro, rd), h = b * b - (dot(ro, ro) - rb * rb);
  if (h < 0.0) { o = vec4(bg, 1.0); return; }
  float t = -b - sqrt(h), te = -b + sqrt(h), st = 0.7; bool hit = false;
  for (int i = 0; i < 240; i++) { if (t > te) break; if (phi(ro + rd * t) > 0.5) { hit = true; break; } t += st; }
  vec3 col = bg;
  if (hit) {
    float a = t - st, e = t;                                         // the crossing, refined by bisection
    for (int i = 0; i < 6; i++) { float m = 0.5 * (a + e); if (phi(ro + rd * m) > 0.5) e = m; else a = m; }
    vec3 P = ro + rd * e, G = -grad(P) + 1e-5, A = abs(G);
    // the model is cells, so a tread faces straight up and a riser straight out: lean the light's normal towards the nearest face, keeping a little of the smooth one
    vec3 N = normalize(mix(normalize(G), sign(G) * step(max(A.x, max(A.y, A.z)) - 1e-4, A), 0.8)), L = normalize(vec3(-0.6, 0.5, 0.65)), Rf = reflect(rd, N);
    float dif = max(dot(N, L), 0.0), s = 0.0;
    for (int k = 1; k <= 4; k++) s += phi(P + N * float(k) * 1.8);
    float ao = 1.0 - 0.6 * s / 4.0;                                   // the hollow is darker, being walled in
    vec3 metal = film(mix(film0, film1, ageAt(P - N * 0.7))) * 1.3 + 0.05;
    col = metal * (0.16 + 0.85 * dif) * ao + env(Rf) * metal * 0.55 * ao + vec3(1.0, 0.95, 0.85) * pow(max(dot(Rf, L), 0.0), 70.0) * 0.5 * ao;
  }
  o = vec4(col, 1.0);
}`;

export class Solid {
  g: GL; k: Kind; a: Target; b: Target; disp: Target; sim: WebGLProgram; pack: WebGLProgram; drawP: WebGLProgram; w: number; h: number;
  ticks = 0; sigma = 0.8; gain = 1; tpf: number; yaw = 0.6; pitch = 0.5; spin = 0.012; rb = 20; reached = 0; moved = false;
  constructor(g: GL, k: Kind) {
    this.g = g; this.k = k; this.tpf = k.tpf;
    this.w = k.tx * k.n; this.h = Math.ceil(k.n / k.tx) * k.n;
    this.sim = program(g, SIM); this.pack = program(g, PACK); this.drawP = program(g, DRAW);
    this.a = target(g, this.w, this.h, 2); this.b = target(g, this.w, this.h, 2); this.disp = target(g, this.w, this.h, 2, true);
  }
  start(seed: number) {
    const { k, w, h } = this, m = k.n >> 1;
    this.ticks = 0; this.reached = 0; this.rb = k.seedR * 1.8 + 6; this.yaw = (seed % 628) / 100; this.pitch = 0.45; this.setLever(0);
    const d = new Float32Array(w * h * 2);
    for (let i = 0; i < w * h; i++) d[i * 2] = this.sigma;
    for (let z = m - k.seedR; z < m + k.seedR; z++) for (let y = m - k.seedR; y < m + k.seedR; y++) for (let x = m - k.seedR; x < m + k.seedR; x++) {
      const i = (x + (z % k.tx) * k.n + (y + Math.floor(z / k.tx) * k.n) * w) * 2; d[i] = 0; d[i + 1] = 1;
    }
    upload(this.g, this.a, d, 2);
  }
  /** Take a state grown elsewhere (see snow.ts). */
  load(d: Float32Array, ticks: number) { upload(this.g, this.a, d, 2); this.ticks = ticks; this.reached = this.reach(); this.rb = Math.min(this.k.n * 0.5 * 1.7, this.reached * 1.7 + 8); }
  /** The lever is how rich the solution is, and with it how fast the faces take solute up. */
  setLever(v: number) { const x = Math.max(0, Math.min(1, v)), s = this.k.sigma; this.sigma = s[0] + (s[1] - s[0]) * x; this.gain = 0.5 + 1.5 * x; }
  step(n: number) {
    const { g, k } = this;
    for (let i = 0; i < n; i++) {
      this.ticks++;
      pass(g, this.sim, this.b, { S: this.a, iN: k.n, iTX: k.tx, iTick: this.ticks, cinf: this.sigma, k1: k.k1 * this.gain, k2: k.k2 * this.gain, B: k.B, Q: k.Q, noise: k.noise, D: 0.16 });
      [this.a, this.b] = [this.b, this.a];
    }
  }
  /** How far the crystal reaches from the middle along the three axes through it, in cells (thin reads). */
  reach(): number {
    const { k, w } = this, m = k.n >> 1; let r = 0;
    const rows = Math.ceil(k.n / k.tx);
    for (let ty = 0; ty < rows; ty++) {
      const row = read(this.g, this.a, 0, ty * k.n + m, w, 1);
      for (let tx = 0; tx < k.tx; tx++) {
        const z = ty * k.tx + tx; if (z >= k.n) break;
        if (row[(tx * k.n + m) * 4 + 1]! >= 1) r = Math.max(r, Math.abs(z - m));
        if (z === m) for (let x = 0; x < k.n; x++) if (row[(tx * k.n + x) * 4 + 1]! >= 1) r = Math.max(r, Math.abs(x - m));
      }
    }
    return r;
  }
  progress() { this.reached = this.reach(); this.rb = Math.min(this.k.n * 0.5 * 1.7, this.reached * 1.7 + 8); return Math.min(1, Math.max(this.reached / this.k.reach, this.ticks / 24000)); }
  /** Turn the crystal by hand (pixels of a drag); until then it turns slowly by itself. */
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + dy * 0.008)); this.moved = true; }
  draw(w: number, h: number, tick = true) {
    const { g, k } = this;
    if (tick) this.yaw += this.spin;
    pass(g, this.pack, this.disp, { S: this.a, iN: k.n, iTX: k.tx, iTick: 0, cinf: 0, tnow: this.ticks });
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // the columns of rot: where the screen's right, forward and up go (yaw about the vertical, then pitch)
    const rot = [cy, sy, 0, -sy * cp, cy * cp, sp, sy * sp, -cy * sp, cp];
    pass(g, this.drawP, null, { S: this.a, D: this.disp, iN: k.n, iTX: k.tx, iTick: 0, cinf: 0, px: [w, h], rot, rb: this.rb, film0: 30, film1: 560, dsz: [this.w, this.h] }, w, h);
  }
  dispose() { const { gl } = this.g; for (const t of [this.a, this.b, this.disp]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } this.g.bytes = 0; }
  field(): Float32Array { return read(this.g, this.a, 0, 0, this.w, this.h); }
}
