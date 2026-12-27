// Snow, on the graphics chip: the lattice map of J. Gravner and D. Griffeath, "Modeling snow crystal growth II: a mesoscopic lattice
// map with plausible dynamics" (2008; Section 5 of the revised manuscript of September 2007, which is the version read here), as it sets them out: every cell of a
// triangular lattice has an attached flag a, boundary mass b (a quasi-liquid film), crystal mass c and diffusive mass d (vapour).
// One tick is: (i) diffusion of d over the cells not in the crystal, weight 1/7 on a cell and each of its six neighbours, with
// reflection at the crystal; (ii) freezing at boundary cells, kappa of d to c and the rest to b; (iii) attachment, by the number of
// attached neighbours n: n = 1 or 2 needs b >= beta; n = 3 needs b >= 1, or b >= alpha when the vapour in the neighbourhood is < theta;
// n >= 4 always; (iv) melting, mu of b and gamma of c back to d. Vapour density rho is the lever. The lattice is the paper's T':
// integer pairs with the neighbours E, W, N, S, NE, SW. The paper's noise step (v) is left out: the flake is deterministic, so the
// six arms are alike because the lattice and a one-cell start are, and tests/e2e/wardian-physics.spec.ts checks that on the field.
import { openGL, program, target, pass, read, upload, type GL, type Target } from "./gl.ts";

export interface SnowParams { rho: number; beta: number; alpha: number; theta: number; kappa: number; mu: number; gamma: number }

const HEAD = `#version 300 es
precision highp float; precision highp int;
const ivec2 N6[6] = ivec2[6](ivec2(1,0), ivec2(-1,0), ivec2(0,1), ivec2(0,-1), ivec2(1,1), ivec2(-1,-1));
uniform sampler2D S; uniform int iL, iR; uniform float rho;
out vec4 o;
float q(float x) { return floor(x * 2097152.0 + 0.5) / 2097152.0; }   // every mass is a multiple of 2^-21, so a sum of seven is exact in any order: the six arms are then bit-for-bit alike
int hexd(ivec2 p) { ivec2 q = p - iL / 2; return max(max(abs(q.x), abs(q.y)), abs(q.x - q.y)); }`;

// (i) diffusion and (ii) freezing: both need only the attached flags and vapour of the six neighbours
const DIFFUSE = `${HEAD}
uniform float kappa;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(S, p, 0);
  if (hexd(p) >= iR) { o = vec4(0.0, 0.0, 0.0, rho); return; }   // the far field: the room's vapour, held at rho
  if (s.x > 0.5) { o = s; return; }
  float sum = s.w; int n = 0;
  for (int i = 0; i < 6; i++) { vec4 t = texelFetch(S, p + N6[i], 0); if (t.x > 0.5) { n++; sum += s.w; } else sum += t.w; }
  float d = q(sum / 7.0); o = vec4(0.0, s.y, s.z, d);
  if (n > 0) { float f = q(kappa * d); o.y += d - f; o.z += f; o.w = 0.0; }
}`;

// (iii) attachment and (iv) melting
const ATTACH = `${HEAD}
uniform float beta, alpha, theta, mu, gamma;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(S, p, 0); o = s;
  if (hexd(p) >= iR || s.x > 0.5) return;
  int n = 0; float dsum = s.w;
  for (int i = 0; i < 6; i++) { vec4 t = texelFetch(S, p + N6[i], 0); if (t.x > 0.5) n++; dsum += t.w; }
  if (n == 0) return;
  bool join = n >= 4 || (n == 3 ? (s.y >= 1.0 || (dsum < theta && s.y >= alpha)) : s.y >= beta);
  if (join) { o = vec4(1.0, 0.0, s.z + s.y, 0.0); }
  else { float m = q(mu * s.y), g = q(gamma * s.z); o.w = s.w + m + g; o.y = s.y - m; o.z = s.z - g; }
}`;

// the picture: a plate of ice on dark cloth, lit from the upper left. The edge is the flake's coverage, blurred over a cell and cut at a half,
// which straightens the lattice's steps into the facets they are; the surface is bevelled at the edge and raised where crystal mass is
// thick (the ridges of the arms); thin ice takes the colours of thin films; the faint cool haze is the vapour the flake has eaten.
const DRAW = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform int iL; uniform float rho, view, dark; uniform vec2 px;
out vec4 o;
vec4 at(vec2 l) { vec2 f = floor(l), w = l - f; ivec2 i = ivec2(f);
  return mix(mix(texelFetch(S, i, 0), texelFetch(S, i + ivec2(1,0), 0), w.x), mix(texelFetch(S, i + ivec2(0,1), 0), texelFetch(S, i + ivec2(1,1), 0), w.x), w.y); }
vec2 lat(vec2 P) { float y = P.y / 0.8660254; return vec2(P.x + 0.5 * y, y) + float(iL / 2); }
float cover(vec2 P) {   // the flake's coverage, blurred over a cell: the middle twice, the six round it once
  float s = 2.0 * at(lat(P)).x;
  for (int k = 0; k < 6; k++) { float a = float(k) * 1.0471976; s += at(lat(P + 0.85 * vec2(cos(a), sin(a)))).x; }
  return s * 0.125;
}
float height(vec2 P) { vec4 v = at(lat(P)); return smoothstep(0.2, 0.8, cover(P)) * 1.2 + 0.9 * clamp(v.z - 1.0, -0.2, 0.8); }
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * px) / px.y, P = uv * 2.0 * view;
  vec3 bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));
  float cv = cover(P), fw = fwidth(cv) * 0.8 + 0.02, edge = smoothstep(0.5 - fw, 0.5 + fw, cv);
  float e = 0.8, hx = height(P + vec2(e, 0.0)) - height(P - vec2(e, 0.0)), hy = height(P + vec2(0.0, e)) - height(P - vec2(0.0, e));
  vec4 v = at(lat(P)); float t = v.z / max(v.x, 0.05);          // crystal mass here: how thick the plate is
  vec3 N = normalize(vec3(-1.1 * vec2(hx, hy), 1.0));
  vec3 L = normalize(vec3(-0.55, 0.65, 0.5)), H = normalize(L + vec3(0.0, 0.0, 1.0));
  float dif = max(dot(N, L), 0.0), spec = pow(max(dot(N, H), 0.0), 45.0), rim = pow(1.0 - N.z, 1.5);
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (t * 2.2 + vec3(0.0, 0.33, 0.67)));
  vec3 body = mix(vec3(0.46, 0.62, 0.84), vec3(0.88, 0.94, 1.0), smoothstep(1.0, 1.7, t));   // thin ice is clear and blue; thick is white
  vec3 ice = mix(body, film, 0.14) * (0.5 + 0.62 * dif) + vec3(0.8, 0.9, 1.0) * (0.85 * spec + 0.35 * rim);
  vec3 haze = bg + vec3(0.04, 0.07, 0.12) * clamp((rho - v.w) / rho, 0.0, 1.0) * (1.0 - edge);
  o = vec4(mix(haze, ice, edge), 1.0);
}`;

/** One flake's parameters from its seed and the lever: the paper's set for its Fig. 9 (beta, alpha, theta, kappa, mu, gamma) nudged a little per seed, and
 *  vapour density rho on the lever from .42 (a plate) through .47 (a sectored plate) to .55 (a dendrite with side branches). The figure's own range is .40 to .50; we go a little past it, because on this lattice the side branches come in at about .515. */
export function snowParams(seed: number, lever: number): SnowParams {
  let s = (seed * 2654435761) >>> 0; const r = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 374761393) >>> 0) / 4294967296);
  const j = (lo: number, hi: number) => lo + (hi - lo) * r();
  return { rho: 0.42 + 0.13 * Math.max(0, Math.min(1, lever)), beta: j(1.2, 1.45), alpha: j(0.06, 0.1), theta: j(0.02, 0.03), kappa: j(0.002, 0.006), mu: j(0.06, 0.08), gamma: 0.00005 };
}

export class Snow {
  g: GL; progs: Record<"diffuse" | "attach" | "draw", WebGLProgram>; a: Target; b: Target; L: number; R: number;
  p!: SnowParams; ticks = 0; view = 40; dark = 1; tpf = 5; seed = 1; reached = 0;
  constructor(g: GL, L = 576) {
    this.g = g; this.L = L; this.R = L / 2 - 3;
    this.progs = { diffuse: program(g, DIFFUSE), attach: program(g, ATTACH), draw: program(g, DRAW) };
    this.a = target(g, L, L); this.b = target(g, L, L);
    // the draw pass interpolates by hand (texelFetch), so no filtering extension is needed
  }
  /** Start a flake: a single frozen cell in vapour of the seed's density. */
  start(seed: number, lever = 0) { this.seed = seed; this.reset(snowParams(seed, lever)); }
  setLever(v: number) { this.p = { ...snowParams(this.seed, v) }; }
  progress() { this.reached = this.reach(); return Math.min(1, this.reached / (this.R * 0.55)); }
  dispose() { const { gl } = this.g; for (const t of [this.a, this.b]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } this.g.bytes = 0; }
  reset(p: SnowParams) {
    this.p = { ...p }; this.ticks = 0; this.view = 36; this.reached = 0;
    const { L } = this, d = new Float32Array(L * L * 4);
    for (let i = 0; i < L * L; i++) d[i * 4 + 3] = p.rho;
    const c = (L / 2) * L + L / 2; d[c * 4] = 1; d[c * 4 + 2] = 1; d[c * 4 + 3] = 0;
    upload(this.g, this.a, d, 4);
  }
  /** Take a state grown elsewhere (the tools that make the stills and the film grow it on the processor, where a browser with no chip is slow). */
  load(d: Float32Array, ticks: number) { upload(this.g, this.a, d, 4); this.ticks = ticks; this.reached = this.reach(); this.view = Math.min(this.L * 0.3, Math.max(34, this.reached * 1.12 + 8)); }
  /** Advance n ticks (the paper's steps i to iv, in order, each tick). */
  step(n: number) {
    const { g, progs, p, L, R } = this;
    const common = { iL: L, iR: R, rho: p.rho };
    for (let i = 0; i < n; i++) {
      pass(g, progs.diffuse, this.b, { S: this.a, ...common, kappa: p.kappa });
      pass(g, progs.attach, this.a, { S: this.b, ...common, beta: p.beta, alpha: p.alpha, theta: p.theta, mu: p.mu, gamma: p.gamma });
    }
    this.ticks += n;
  }
  /** How far the flake reaches along its E-W row and N-S column, in cells: two thin reads. */
  reach(): number {
    const { L } = this, row = read(this.g, this.a, 0, L / 2, L, 1), col = read(this.g, this.a, L / 2, 0, 1, L);
    let r = 0;
    for (let i = 0; i < L; i++) { if (row[i * 4]! > 0.5) r = Math.max(r, Math.abs(i - L / 2)); if (col[i * 4]! > 0.5) r = Math.max(r, Math.abs(i - L / 2)); }
    return r;
  }
  draw(w: number, h: number) {
    this.view += (Math.min(this.L * 0.3, Math.max(34, this.reached * 1.12 + 8)) - this.view) * 0.04;   // the camera backs away as the flake reaches
    pass(this.g, this.progs.draw, null, { S: this.a, iL: this.L, rho: this.p.rho, view: this.view, dark: this.dark, px: [w, h] }, w, h);
  }
  /** The whole field, for the tests. */
  field(): Float32Array { return read(this.g, this.a, 0, 0, this.L, this.L); }
}

export { openGL };
