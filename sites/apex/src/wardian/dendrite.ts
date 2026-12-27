// Copper, on the graphics chip: the phase-field model of dendritic growth in the form R. Kobayashi gave it ("Modeling and numerical simulations of
// dendritic crystal growth", Physica D 63, 1993; known to us by its record, written out here from the textbook form). Two fields on a square lattice: the phase p (1 in the metal, 0 in the liquid, a thin
// diffuse interface between) and the temperature T. The interface moves as
//   tau dp/dt = div(e^2 grad p) + d/dx(e e' dp/dy) - d/dy(e e' dp/dx) + p (1 - p) (p - 1/2 + m(T)),   m(T) = (a / pi) atan(g (Teq - T)),
//   dT/dt = lap T + K dp/dt,                                 with e(theta) = e0 (1 + delta cos(4 theta)), theta the direction of grad p.
// The four-fold e(theta) is the whole of the anisotropy (a cubic metal). As written here the arms come out along the lattice's diagonals, not its axes, so the picture is turned 45 degrees to stand them up; a review suspects the sign of the cross term (e e') differs from Kobayashi's, which would make this his model with a different anisotropy, not his. Side branches come
// from a small noise in the driving term. The lever is the undercooling, 1 - T at the start.
import { program, target, pass, read, upload, type GL, type Target } from "./gl.ts";

const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform int iL, iTick; uniform float tau, e0, delta, kk, alpha, gam, teq, dx, dt, noise, t0;
out vec4 o;
vec2 at(ivec2 p) { return texelFetch(S, clamp(p, ivec2(0), ivec2(iL - 1)), 0).rg; }
float hash(ivec2 v) { return fract(sin(dot(vec2(v) + float(iTick) * 0.37, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec2 s = at(p);
  if (p.x < 2 || p.y < 2 || p.x > iL - 3 || p.y > iL - 3) { o = vec4(0.0, t0, 0.0, 0.0); return; }
  float c = s.x, E = at(p + ivec2(1, 0)).x, W = at(p - ivec2(1, 0)).x, N = at(p + ivec2(0, 1)).x, S_ = at(p - ivec2(0, 1)).x;
  float NE = at(p + ivec2(1, 1)).x, NW = at(p + ivec2(-1, 1)).x, SE = at(p + ivec2(1, -1)).x, SW = at(p + ivec2(-1, -1)).x;
  float px = (E - W) / (2.0 * dx), py = (N - S_) / (2.0 * dx), g2 = px * px + py * py, h2 = dx * dx;
  float pxx = (E + W - 2.0 * c) / h2, pyy = (N + S_ - 2.0 * c) / h2, pxy = (NE - NW - SE + SW) / (4.0 * h2);
  float lap = (4.0 * (E + W + N + S_) + NE + NW + SE + SW - 20.0 * c) / (6.0 * h2);          // the nine-point Laplacian: no direction of its own
  // div(e^2 grad p) + dx(e e' p_y) - dy(e e' p_x), with e a function of the direction theta of grad p, written out:
  //   e^2 lap p + 2 e e' (grad theta . grad p) + (e'^2 + e e'') (theta_x p_y - theta_y p_x)
  float div = e0 * e0 * (1.0 + delta) * (1.0 + delta) * lap;
  if (g2 > 1e-6) {
    float th = atan(py, px), c4 = cos(4.0 * th), s4 = sin(4.0 * th);
    float e = e0 * (1.0 + delta * c4), e1 = -4.0 * e0 * delta * s4, e2 = -16.0 * e0 * delta * c4;
    float a = (px * px * pxy - px * py * pxx + px * py * pyy - py * py * pxy) / g2;       // grad theta . grad p
    float bb = -(py * py * pxx - 2.0 * px * py * pxy + px * px * pyy) / g2;               // theta_x p_y - theta_y p_x
    div = e * e * lap + 2.0 * e * e1 * a + (e1 * e1 + e * e2) * bb;
  }
  float m = alpha / 3.14159265 * atan(gam * (teq - s.y));
  float ph = s.x, react = ph * (1.0 - ph) * (ph - 0.5 + m + noise * (hash(p) - 0.5));
  float dp = dt / tau * (div + react);
  float lapT = (at(p + ivec2(1, 0)).y + at(p - ivec2(1, 0)).y + at(p + ivec2(0, 1)).y + at(p - ivec2(0, 1)).y - 4.0 * s.y) / (dx * dx);
  o = vec4(clamp(ph + dp, 0.0, 1.0), s.y + dt * lapT + kk * dp, 0.0, 0.0);
}`;

// copper: the metal is lit from the upper left, thicker where the phase is full; the glow is the warmth the growth sheds
const DRAW = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform int iL; uniform float view, t0; uniform vec2 px;
out vec4 o;
vec4 at(vec2 l) { vec2 f = floor(l - 0.5), w = l - 0.5 - f; ivec2 i = ivec2(f);
  return mix(mix(texelFetch(S, i, 0), texelFetch(S, i + ivec2(1, 0), 0), w.x), mix(texelFetch(S, i + ivec2(0, 1), 0), texelFetch(S, i + ivec2(1, 1), 0), w.x), w.y); }
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y; vec2 ur = vec2(uv.x + uv.y, uv.y - uv.x) * 0.7071068;   // the arms grow along the lattice diagonals; the picture is turned so they stand upright
  vec2 l = ur * 2.0 * view + float(iL) * 0.5;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  float e = 1.1; vec4 v = at(l);
  float px1 = 2.0 * view / px.y;
  vec2 g = vec2(at(l + vec2(e, 0.0)).x - at(l - vec2(e, 0.0)).x, at(l + vec2(0.0, e)).x - at(l - vec2(0.0, e)).x) * 0.5;
  float cover = smoothstep(0.5 - 0.5 * max(px1, 0.5) * length(g) - 0.02, 0.5 + 0.5 * max(px1, 0.5) * length(g) + 0.02, v.x);
  vec3 N = normalize(vec3(-g * 2.2, 1.0)); vec3 L = normalize(vec3(-0.55, 0.65, 0.55)), H = normalize(L + vec3(0, 0, 1));
  float dif = max(dot(N, L), 0.0), spec = pow(max(dot(N, H), 0.0), 30.0);
  vec3 cu = mix(vec3(0.55, 0.27, 0.12), vec3(0.95, 0.52, 0.27), clamp(v.x * 0.9 + dif * 0.4, 0.0, 1.0));
  vec3 metal = cu * (0.35 + 0.8 * dif) + vec3(1.0, 0.8, 0.6) * spec * 0.7;
  float warm = clamp((v.y - t0) * 0.5, 0.0, 0.6);
  vec3 haze = bg + vec3(0.22, 0.1, 0.03) * warm * (1.0 - cover) * 0.6;
  o = vec4(mix(haze, metal, cover), 1.0);
}`;

export class Dendrite {
  g: GL; sim: WebGLProgram; drawP: WebGLProgram; a: Target; b: Target; L: number;
  ticks = 0; lastDraw = 0; tpf = 14; view = 60; reached = 0; under = 0.6; seed = 1;
  // The numbers are ours (a lattice spacing of 0.03, a 4-fold anisotropy of 0.08), set by trial until a fern grew; the paper was not read
  P = { tau: 0.0003, e0: 0.01, delta: 0.08, kk: 2, alpha: 0.9, gam: 10, teq: 1, dx: 0.03, dt: 0.0001, noise: 0.004 };
  constructor(g: GL, L = 512) {
    this.g = g; this.L = L;
    this.sim = program(g, FS); this.drawP = program(g, DRAW);
    const q = new URLSearchParams(location.search); if (q.has("wctest")) for (const k of Object.keys(this.P)) if (q.has(k)) (this.P as Record<string, number>)[k] = +q.get(k)!;   // trials
    this.a = target(g, L, L, 2); this.b = target(g, L, L, 2);
  }
  start(seed: number) {
    const { L, g } = this; this.seed = seed; this.ticks = 0; this.reached = 0; this.view = 40;
    this.setLever(0.5);
    const d = new Float32Array(L * L * 2);
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const i = (y * L + x) * 2, r = Math.hypot(x - L / 2, y - L / 2); d[i] = r < 4 ? 1 : 0; d[i + 1] = this.t0(); }
    upload(g, this.a, d, 2);
  }
  t0() { return 1 - this.under; }
  /** the lever is the undercooling, but only at the edge of the box and in the haze: the field is already laid, so on this drawer it barely changes the tree (a known limit, in the PR) */
  setLever(v: number) { const q = new URLSearchParams(location.search); this.under = q.has("under") && q.has("wctest") ? +q.get("under")! : 0.75 + 0.2 * Math.max(0, Math.min(1, v)); }
  step(n: number) {
    const { g, P, L } = this;
    for (let i = 0; i < n; i++) {
      this.ticks++;
      pass(g, this.sim, this.b, { S: this.a, iL: L, iTick: this.ticks, ...P, delta: P.delta, t0: this.t0() });
      [this.a, this.b] = [this.b, this.a];
    }
  }
  private lastReach = -1e9; private lastR = 0;
  reach(): number {   // (a whole-field read, so no more than once in 300 ticks)
    if (this.ticks - this.lastReach < 300 && this.ticks >= this.lastReach) return this.lastR;
    this.lastReach = this.ticks; return (this.lastR = this.reach0());
  }
  private reach0(): number {   // the arms run along the diagonals (the picture is turned to stand them up), so read those, in cells along the arm
    const { L } = this, f = read(this.g, this.a, 0, 0, L, L), c = L / 2; let r = 0;
    for (let i = 0; i < c; i++) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) if (f[((c + sy * i) * L + c + sx * i) * 4]! > 0.5) r = Math.max(r, i * Math.SQRT2);
    return r;
  }
  progress() { this.reached = this.reach(); return Math.min(1, this.reached / (this.L * 0.3)); }
  draw(w: number, h: number) {
    this.view += (Math.min(this.L * 0.355, Math.max(40, this.reached * 1.3 + 14)) - this.view) * (this.ticks - this.lastDraw >= 100 ? 1 : 0.04); this.lastDraw = this.ticks;   // the camera backs away as the tree reaches
    pass(this.g, this.drawP, null, { S: this.a, iL: this.L, view: this.view, t0: this.t0(), px: [w, h] }, w, h);
  }
  dispose() { const { gl } = this.g; for (const t of [this.a, this.b]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } this.g.bytes = 0; }
  field(): Float32Array { return read(this.g, this.a, 0, 0, this.L, this.L); }
}
