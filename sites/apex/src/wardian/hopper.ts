// Bismuth: a hopper crystal as six faces, each a field of layer heights (solid-on-solid), on the processor; the picture is ray-marched on the graphics chip.
// Each face is N x N cells; a cell's height is the number of layers it has laid. What is put in:
//  - the dissolved stuff c on a face spreads sideways (D), is used up where layers are laid (Q a layer), and is held at the bath's richness sigma at the face's
//    edge (open to the bath) and slowly restored from the bath everywhere (kappa): so a face is fed from its rim and its middle falls behind (Berg, 1938);
//  - a cell beside a higher cell (a step) fills at k2 c; a cell on a flat terrace does not grow at all (a new layer there would need a nucleus, which is left out: it
//    would only add islands); the cells of the cube's edges and corners, where two faces meet, are fed from the bath and lay a layer every 1/(ke sigma) ticks, all alike.
// So what is put in is a clock at the rim and a step speed set by the supply; what comes out is whether the stairs bunch, how deep the hollow is and how it
// fills: new layers start at the rim and run inward at k2 c cells a tick, slower where c is low, so they bunch.
// The six faces share their rim (every edge cell is fed the same way and keeps in step); the crystal is the cube cut by all six height fields.
import { program, target, pass, upload, type GL, type Target } from "./gl.ts";

export const N = 64;
export const K = { k2: 0.018, ke: 0.004, Q: 0.07, D: 0.2, kap: 0.0003, tpf: 3.3, reach: 26 };
export const SIGMA: [number, number] = [0.6, 1];

/** The six faces' heights, on the processor (a face is 2k + (negative side), its lateral axes (k+1)%3 and (k+2)%3). */
export class HopperSim {
  h = new Int16Array(6 * N * N); f = new Float32Array(6 * N * N); c = new Float32Array(6 * N * N); layerT = new Float32Array(1024);   // the tick at which each layer first began (at the rim)
  private h2 = new Int16Array(6 * N * N); private f2 = new Float32Array(6 * N * N); private c2 = new Float32Array(6 * N * N);
  ticks = 0; sigma = SIGMA[0]; gain = 1;
  constructor() { this.c.fill(this.sigma); }
  /** The lever: how rich the bath is, and with it how fast things happen. */
  setLever(v: number) { const x = Math.max(0, Math.min(1, v)); this.sigma = SIGMA[0] + (SIGMA[1] - SIGMA[0]) * x; this.gain = 0.6 + 0.8 * x; }
  step(m = 1) {
    const { k2, ke, Q, D, kap } = K, g = this.gain, s = this.sigma;
    for (let t = 0; t < m; t++) {
      this.ticks++;
      const { h, f, c, h2, f2, c2 } = this;
      for (let face = 0; face < 6; face++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = face * N * N + j * N + i;
        if (i === 0 || j === 0 || i === N - 1 || j === N - 1) {   // the cube's edge: fed from the bath, alike on both faces that share it
          let ff = f[x]! + ke * s * g, hh = h[x]!; if (ff >= 1) { ff -= 1; hh++; this.layerT[hh] ||= this.ticks; }
          h2[x] = hh; f2[x] = ff; c2[x] = s; continue;
        }
        const cc = c[x]!, hn = Math.max(h[x - 1]!, h[x + 1]!, h[x - N]!, h[x + N]!);
        let cn = cc + D * (c[x - 1]! + c[x + 1]! + c[x - N]! + c[x + N]! - 4 * cc) + kap * (s - cc), ff = f[x]!, hh = h[x]!;
        const r = (hn > hh ? k2 * cc : 0) * g;
        ff += r; cn -= Q * r;
        if (ff >= 1) { ff -= 1; hh++; }
        h2[x] = hh; f2[x] = ff; c2[x] = Math.max(cn, 0);
      }
      this.h = h2; this.f = f2; this.c = c2; this.h2 = h; this.f2 = f; this.c2 = c;
    }
  }
  /** Mean height of the cells on the cube's edges, and of the middles of the faces (layers). */
  rim() { let a = 0, n = 0; for (let face = 0; face < 6; face++) for (let i = 0; i < N; i++) { a += this.h[face * N * N + i]!; n++; } return a / n; }
  mid() { let a = 0; for (let face = 0; face < 6; face++) a += this.h[face * N * N + (N / 2) * N + N / 2]!; return a / 6; }
}

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform float W0, dl, half_;   // the atlas of heights; the seed's half-width; a layer's thickness; the faces' lateral half-width
vec4 cellAt(int face, vec2 ab) { ivec2 c = clamp(ivec2(floor((ab * 0.5 + 0.5) * ${N}.0)), ivec2(0), ivec2(${N - 1})); return texelFetch(S, ivec2(c.x + (face % 3) * ${N}, c.y + (face / 3) * ${N}), 0); }
vec2 lat(vec3 P, int k) { return k == 0 ? P.yz : k == 1 ? P.zx : P.xy; }
bool fails(vec3 P, int k) { float s = P[k]; return abs(s) > W0 + dl * cellAt(2 * k + (s < 0.0 ? 1 : 0), lat(P, k) / half_).r; }
bool inside(vec3 P) { return !(fails(P, 0) || fails(P, 1) || fails(P, 2)); }`;

// bare metal under a film of oxide d nm thick: the Airy sum of the two reflections at normal incidence (film n 2.45, metal 2.2 + 5.5i)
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
uniform vec2 px; uniform mat3 rot; uniform float rb, film0, film1;
out vec4 o;
${FILM}
vec3 env(vec3 d) {   // a dim room: a soft lamp upper left, a cool fill, a dark floor
  vec3 L = normalize(vec3(-0.6, 0.5, 0.65));
  return mix(vec3(0.03, 0.035, 0.05), vec3(0.2, 0.23, 0.3), smoothstep(0.1, 0.9, d.z * 0.5 + 0.5)) + vec3(1.0, 0.93, 0.8) * 1.4 * pow(max(dot(d, L), 0.0), 18.0) + vec3(0.7, 0.8, 1.0) * 0.5 * pow(max(dot(d, normalize(vec3(0.7, -0.3, 0.3))), 0.0), 10.0);
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  vec3 ro = rot * vec3(0.0, -rb * 3.2, 0.0), rd = rot * normalize(vec3(uv.x * 0.62, 1.0, uv.y * 0.62));   // z is up the page
  vec3 inv = 1.0 / rd, t0 = (-vec3(half_ + 0.3) - ro) * inv, t1 = (vec3(half_ + 0.3) - ro) * inv;         // the cube that holds it
  float ta = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)), tb = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tb < ta) { o = vec4(bg, 1.0); return; }
  float st = dl * 0.7, t = ta; bool hit = false;
  for (int i = 0; i < 400; i++) { if (t > tb) break; if (inside(ro + rd * t)) { hit = true; break; } t += st; }
  vec3 col = bg;
  if (hit) {
    float a = t - st, e = t;                                         // the crossing, refined by bisection
    for (int i = 0; i < 7; i++) { float m = 0.5 * (a + e); if (inside(ro + rd * m)) e = m; else a = m; }
    vec3 P = ro + rd * e; float q = dl * 0.15;
    vec3 G = vec3(float(inside(P - vec3(q, 0, 0))) - float(inside(P + vec3(q, 0, 0))), float(inside(P - vec3(0, q, 0))) - float(inside(P + vec3(0, q, 0))), float(inside(P - vec3(0, 0, q))) - float(inside(P + vec3(0, 0, q)))) + vec3(1e-4, 2e-4, 3e-4) * 0.01 + rd * -1e-3;
    vec3 A = abs(G), N = sign(G) * step(max(A.x, max(A.y, A.z)) - 1e-6, A);   // the model is cells: a tread faces straight out, a riser straight sideways
    N = normalize(N + 1e-5);
    vec3 Po = P + N * q * 2.0, Pi = P - N * q * 2.0; int fk = 0;   // the face whose height field made this surface: the one that fails just outside
    for (int k = 0; k < 3; k++) if (fails(Po, k)) { fk = k; break; }
    float age = cellAt(2 * fk + (Pi[fk] < 0.0 ? 1 : 0), lat(Pi, fk) / half_).g;
    vec3 L = normalize(vec3(-0.6, 0.5, 0.65)), Rf = reflect(rd, N);
    float dif = max(dot(N, L), 0.0), s = 0.0;
    vec3 T1 = normalize(cross(N, vec3(0.31, 0.57, 0.76))), T2 = cross(N, T1);
    for (int k = 0; k < 6; k++) { float ang = float(k) * 1.0472; vec3 dir = normalize(N * 0.9 + (T1 * cos(ang) + T2 * sin(ang)) * 0.8); s += float(inside(P + N * q * 3.0 + dir * dl * 3.0)); s += float(inside(P + N * q * 3.0 + dir * dl * 7.0)); }
    float ao = 1.0 - 0.8 * s / 12.0; ao *= ao;                                   // the well is darker, being walled in
    vec3 metal = film(mix(film0, film1, age)) * 1.3 + 0.05;
    float dif2 = max(dot(N, normalize(vec3(0.7, -0.6, 0.25))), 0.0);
    col = metal * (0.2 + 0.85 * dif + 0.4 * dif2) * ao + env(Rf) * metal * 0.3 * ao + vec3(1.0, 0.95, 0.85) * pow(max(dot(Rf, L), 0.0), 70.0) * 0.5 * ao;
  }
  o = vec4(col, 1.0);
}`;

export class Hopper {
  g: GL; sim = new HopperSim(); atlas: Target; drawP: WebGLProgram; buf = new Float32Array(3 * N * 2 * N * 2);
  tpf = K.tpf; yaw = 0.6; pitch = -0.5; spin = 0.012; W0 = 1; dl = 0.11; private up = -1;
  constructor(g: GL) { this.g = g; this.drawP = program(g, DRAW); this.atlas = target(g, 3 * N, 2 * N, 2); }
  start(seed: number) {   // nothing in the rules is random: the seed only turns the crystal to its first view
    this.sim = new HopperSim(); this.sim.setLever(0); this.yaw = (seed % 628) / 100; this.pitch = -0.5 }
  setLever(v: number) { this.sim.setLever(v); }
  step(n: number) { const t0 = performance.now(); for (let i = 0; i < n; i++) { this.sim.step(1); if (performance.now() - t0 > 6) break; } }   // a slow device takes longer, not more of each frame
  progress() { return Math.min(1, this.sim.rim() / K.reach); }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch + dy * 0.008)) }
  draw(w: number, h: number, tick = true) {
    const { g, sim, buf } = this, now = Math.max(sim.ticks, 1);
    let lo = 1e9; for (let face = 0; face < 6; face++) lo = Math.min(lo, sim.h[face * N * N + (N / 2) * N + N / 2]!);
    const span = Math.max(now - sim.layerT[lo]!, 1);   // colour runs from now (the rim's newest layer, thin oxide) to the age of the oldest layer showing (the faces' middles, thick)
    if (tick) this.yaw += this.spin;
    for (let face = 0; face < 6; face++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = face * N * N + j * N + i, o = ((j + Math.floor(face / 3) * N) * 3 * N + i + (face % 3) * N) * 2;
      buf[o] = sim.h[x]!; buf[o + 1] = Math.min(1, (now - sim.layerT[sim.h[x]!]!) / span);
    }
    if (this.up !== sim.ticks) { this.up = sim.ticks; upload(g, this.atlas, buf, 2); }
    const half = this.W0 + this.dl * sim.rim() + 0.001, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const rot = [cy, sy, 0, -sy * cp, cy * cp, sp, sy * sp, -cy * sp, cp];   // the columns: where the screen's right, forward and up go (yaw about the vertical, then pitch)
    pass(g, this.drawP, null, { S: this.atlas, W0: this.W0, dl: this.dl, half_: half, px: [w, h], rot, rb: half * 1.75, film0: 50, film1: 215 }, w, h);
  }
  dispose() { const { gl } = this.g; gl.deleteTexture(this.atlas.tex); gl.deleteFramebuffer(this.atlas.fbo); this.g.bytes = 0; }
}
