// Bismuth on the page: the model is bismuth-model.ts (a cluster of hopper crystals, a field, a pouring off, an oxide), the colour table is bismuth-film.ts, and this file is
// the Specimen that drives them and the shader that draws them. The model runs in a Web Worker (bismuth-worker.ts) and hands over the atlas it fills; where there is no worker, or in the
// tests' own-clock mode, it runs here. Each crystal is a skewed cube cut by six height fields kept in a float atlas (height with the layer in progress as a fraction, oxide nm, solute);
// a ray is clipped to each crystal's box, marched through the terrace zone, refined by bisection, and lit as a metal: the film's reflectance (a lookup in the table, by thickness and
// angle) times the room (big soft boxes, dark cards, a few small sharp lamps, all fixed to the camera, so the specimen turns under them), with what the reflected ray meets in the crystal
// itself. The crystals stand on the case's own dark blue ground, with a soft shadow (computed from the crystals' boxes, so it has no grain).
import { program, target, pass, upload, type GL, type Target } from "./gl.ts";
import { Cluster, N, DL, MAXC, AW, AH } from "./bismuth-model.ts";
import { rng } from "./mould.ts";
import { filmTable, FILM_D, FILM_A, FILM_MAX } from "./bismuth-film.ts";

export { N };   // the atlas: each crystal has a slot of 3 x 2 faces of its own n cells, put on shelves (bismuth-model.ts)
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D S, F; uniform vec4 CR[${MAXC * 5}]; uniform int inc; uniform float dl;
vec3 toU(int i, vec3 P) { vec3 d = P - CR[5 * i].xyz; return vec3(dot(CR[5 * i + 2].xyz, d), dot(CR[5 * i + 3].xyz, d), dot(CR[5 * i + 4].xyz, d)); }
int nOf(int i) { return int(CR[5 * i + 2].w); }
vec4 cell(int i, int f, ivec2 c) { return texelFetch(S, ivec2(c.x + (f % 3) * nOf(i) + int(CR[5 * i + 3].w), c.y + (f / 3) * nOf(i) + int(CR[5 * i + 4].w)), 0); }
float phi(int i, int f, vec2 ab) {   // the height in layers between cell centres, with the layer in progress as a fraction: a step edge lies where it crosses a whole number
  int n = nOf(i); vec2 q = clamp((ab * 0.5 + 0.5) * float(n) - 0.5, 0.0, float(n - 1)); ivec2 a = ivec2(q), b = min(a + 1, n - 1); vec2 w = q - vec2(a);
  return mix(mix(cell(i, f, a).r, cell(i, f, ivec2(b.x, a.y)).r, w.x), mix(cell(i, f, ivec2(a.x, b.y)).r, cell(i, f, b).r, w.x), w.y);
}
float marginOf(int i, vec3 u, int k) { int f = 2 * k + (u[k] < 0.0 ? 1 : 0); return CR[5 * i].w + dl * floor(phi(i, f, vec2(u[(k + 1) % 3], u[(k + 2) % 3]) / CR[5 * i + 1].x) + 1e-3) - abs(u[k]); }
bool inC(int i, vec3 u) { return marginOf(i, u, 0) >= 0.0 && marginOf(i, u, 1) >= 0.0 && marginOf(i, u, 2) >= 0.0; }
float nearH(int i, int f, vec2 ab) { int n = nOf(i); return floor(cell(i, f, clamp(ivec2((ab * 0.5 + 0.5) * float(n)), ivec2(0), ivec2(n - 1))).r); }
bool inNear(vec3 P) {   // cheap, for shadows and occlusion: heights read at the nearest cell
  if (P.z < 0.0) return true;
  for (int i = 0; i < ${MAXC}; i++) { if (i >= inc) break; vec3 u = toU(i, P); bool in_ = true;
    for (int k = 0; k < 3; k++) { int f = 2 * k + (u[k] < 0.0 ? 1 : 0); if (abs(u[k]) > CR[5 * i].w + dl * nearH(i, f, vec2(u[(k + 1) % 3], u[(k + 2) % 3]) / CR[5 * i + 1].x)) { in_ = false; break; } }
    if (in_) return true; }
  return false;
}
float sdC(int i, vec3 P) { vec3 q = abs(toU(i, P)) - (CR[5 * i + 1].yzw + dl); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }   // a crystal as its box (the rim stands at the box)
float sdAll(vec3 P) { float d = 1e9; for (int i = 0; i < ${MAXC}; i++) { if (i >= inc) break; d = min(d, sdC(i, P)); } return d; }
`;

const DRAW = `${HEAD}
uniform vec2 px, jv; uniform mat3 rot; uniform float rb, flr; uniform vec3 tgt;
out vec4 o;
const vec3 K1 = vec3(-0.5486, -0.2494, 0.7980), G1 = vec3(0.1662, -0.7754, 0.6092), G2 = vec3(-0.7220, 0.3094, 0.6189);   // where the key box sits in the camera's frame (right, forward, up): for the shadow
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float panel(vec3 e, vec2 c, vec2 h, float s) { vec2 q = abs(vec2(atan(e.x, e.y), asin(clamp(e.z, -1.0, 1.0))) - c) - h; return 1.0 - smoothstep(-s, s, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }   // a rounded rectangle in angle: azimuth from the camera's forward, elevation
vec3 env(vec3 d, float rg) {   // the room, fixed to the camera so the specimen turns under it: the case's dark blue, a big soft box up on the left, a tall cool strip on the right, a soft ceiling, dark cards that take the light away where a flat top would look, and a few small sharp lamps that show on edges
  vec3 e = vec3(dot(d, rot[0]), dot(d, rot[1]), dot(d, rot[2]));
  vec3 c = mix(vec3(0.02, 0.027, 0.05), vec3(0.06, 0.08, 0.14), smoothstep(-0.5, 0.9, e.z)) + vec3(0.05, 0.06, 0.09) * smoothstep(0.35, 0.0, abs(e.z));
  c += vec3(1.0, 0.95, 0.88) * 5.0 * panel(e, vec2(-0.95, 0.85), vec2(0.4, 0.28), 0.16 + rg) + vec3(0.72, 0.84, 1.0) * 2.6 * panel(e, vec2(1.25, 0.3), vec2(0.07, 0.55), 0.1 + rg) + vec3(1.0, 0.92, 0.82) * 1.5 * panel(e, vec2(0.7, 1.2), vec2(0.5, 0.1), 0.15) + vec3(0.9, 0.95, 1.0) * 0.8 * panel(e, vec2(-0.2, -0.1), vec2(0.5, 0.05), 0.2);
  c *= 1.0 - 0.9 * max(panel(e, vec2(0.15, 0.62), vec2(0.38, 0.2), 0.1), panel(e, vec2(-2.0, 0.1), vec2(0.35, 0.4), 0.1));
  return c + vec3(1.0, 0.97, 0.9) * 90.0 * smoothstep(0.9975, 0.9992, dot(e, G1)) + vec3(0.9, 0.95, 1.0) * 60.0 * smoothstep(0.997, 0.999, dot(e, G2));
}
vec3 filmAt(float d, float cv) { vec3 t = texture(F, vec2((d / ${FILM_MAX}.0) * (1.0 - 1.0 / ${FILM_D}.0) + 0.5 / ${FILM_D}.0, clamp(cv, 0.03, 0.99))).rgb; t = t * t; return mix(t, vec3(dot(t, vec3(0.33))), 0.3); }   // a little of the light is scattered by the rough surface, which has no film's colour
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float ground(vec3 P, vec3 LK) {   // how dark the ground is at P, 0 to 1: the key's soft shadow of the crystals' boxes, and the dark just beside and under them
  float res = 1.0, t = 0.08, ao = 0.0;
  for (int s = 0; s < 16; s++) { float d = sdAll(P + LK * t); res = min(res, 5.0 * d / t); t += clamp(d, 0.06, 0.6); if (res < 0.01 || t > 12.0) break; }
  for (int k = 0; k < 4; k++) { float h = 0.12 * pow(2.2, float(k)); ao += (h - clamp(sdAll(P + vec3(0.0, 0.0, h)), 0.0, h)) / h * 0.5 / (1.0 + float(k)); }
  return clamp((1.0 - clamp(res, 0.0, 1.0)) * 0.8 + ao * 0.55, 0.0, 1.0);
}
void main() {
  vec2 uv = (gl_FragCoord.xy + jv - 0.5 * px) / px.y;
  vec3 fwd = rot[1], ro = tgt - rb * fwd, rd = normalize(rot * vec3(uv.x * 0.55, 1.0, uv.y * 0.55)), LK = normalize(rot * K1);
  float tf = rd.z < -1e-4 ? (flr - ro.z) / rd.z : 1e9, bt = 1e9; int bi = -1;
  for (int i = 0; i < ${MAXC}; i++) {
    if (i >= inc) break;
    vec3 ou = toU(i, ro), du = vec3(dot(CR[5 * i + 2].xyz, rd), dot(CR[5 * i + 3].xyz, rd), dot(CR[5 * i + 4].xyz, rd)), B = CR[5 * i + 1].yzw + dl, iv = 1.0 / du;
    vec3 t0 = (-B - ou) * iv, t1 = (B - ou) * iv; float ta = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z)), tb = min(min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z)), min(bt, tf));
    if (tb < ta) continue;
    float st = dl * 0.55, t = max(ta, 0.0); bool hit = false;
    for (int s = 0; s < 220; s++) { if (t > tb) break; if (inC(i, ou + du * t)) { hit = true; break; } t += st; }
    if (hit) { float a = t - st, e = t; for (int s = 0; s < 6; s++) { float m = 0.5 * (a + e); if (inC(i, ou + du * m)) e = m; else a = m; } bt = e; bi = i; }
  }
  float dither = hash(gl_FragCoord.xy) - 0.5, hb = hash(gl_FragCoord.xy + 3.0);
  vec3 col, bg = mix(vec3(0.075, 0.095, 0.15), vec3(0.17, 0.215, 0.32), smoothstep(1.0, 0.0, length(uv * 1.5)));   // the case's own ground, as the other drawers have it
  if (bi < 0) { o = vec4(bg * (1.0 - 0.62 * (tf < 1e8 ? ground(ro + rd * tf, LK) : 0.0)) + dither / 255.0, 1.0); return; }
  int i = bi; vec3 u = toU(i, ro + rd * bt); float q = dl * 0.35;
  vec3 G = vec3(0); for (int k = 0; k < 3; k++) { vec3 e = vec3(0); e[k] = q; G[k] = float(inC(i, u - e)) - float(inC(i, u + e)); }
  if (dot(G, G) < 1e-4) G = vec3(0.0, 0.0, 1.0);
  vec3 Nu = normalize(G), P = ro + rd * bt;
  vec3 A = abs(Nu); int kn = A.x >= max(A.y, A.z) ? 0 : A.y >= A.z ? 1 : 2; vec3 Ns = vec3(0); Ns[kn] = sign(Nu[kn]);
  vec3 ui = u - Ns * q * 2.0; int ks = 0; float mg = 1e9; for (int k = 0; k < 3; k++) { float m = marginOf(i, ui, k); if (m < mg) { mg = m; ks = k; } }   // the slab that made this surface
  int f = 2 * ks + (u[ks] < 0.0 ? 1 : 0); vec2 ab = vec2(u[(ks + 1) % 3], u[(ks + 2) % 3]) / CR[5 * i + 1].x;
  int nq = nOf(i); vec2 qq = clamp((ab * 0.5 + 0.5) * float(nq) - 0.5, 0.0, float(nq - 1)); ivec2 a0 = ivec2(qq), b0 = min(a0 + 1, nq - 1); vec2 w = qq - vec2(a0);
  float layer = floor(phi(i, f, ab) + 1e-3), th = 0.0, ws = 0.0;   // the oxide's thickness over the terrace the point is on: the cells of the same layer, weighted
  ivec2 cs[4] = ivec2[4](a0, ivec2(b0.x, a0.y), ivec2(a0.x, b0.y), b0); float cw[4] = float[4]((1.0 - w.x) * (1.0 - w.y), w.x * (1.0 - w.y), (1.0 - w.x) * w.y, w.x * w.y), sv[4];
  for (int k = 0; k < 4; k++) { vec4 c = cell(i, f, cs[k]); sv[k] = c.b; float ww = cw[k] * (floor(c.r + 1e-3) == layer ? 1.0 : 0.02); th += c.g * ww; ws += ww; }
  th /= max(ws, 1e-4);
  if (kn == ks) {   // a tread is slightly dished: it tilts toward where the solute is poorer (the bath's depletion, from the model), a few degrees at most
    vec2 gr = vec2(mix(sv[1] - sv[0], sv[3] - sv[2], w.y), mix(sv[2] - sv[0], sv[3] - sv[1], w.x)) * float(nq) * 0.04;
    Nu[(ks + 1) % 3] += clamp(gr.x, -0.15, 0.15) * Ns[ks]; Nu[(ks + 2) % 3] += clamp(gr.y, -0.15, 0.15) * Ns[ks]; Nu = normalize(Nu);
  }
  vec3 N = normalize(Nu.x * CR[5 * i + 2].xyz + Nu.y * CR[5 * i + 3].xyz + Nu.z * CR[5 * i + 4].xyz);   // soft near an edge: a small bevel
  if (dot(N, rd) > 0.0) N = -N;
  N = normalize(N + vec3(hash(vec2(float(i), 1.0)) - 0.5, hash(vec2(float(i), 2.0)) - 0.5, hash(vec2(float(i), 3.0)) - 0.5) * 0.05 * dot(P - CR[5 * i].xyz, vec3(hash(vec2(float(i), 4.0)) - 0.5, hash(vec2(float(i), 5.0)) - 0.5, hash(vec2(float(i), 6.0)) - 0.5)));   // the lattice is a little bent (cooling stress): the normal turns smoothly across a crystal
  float cv = max(dot(N, -rd), 0.02); vec3 Rf = reflect(rd, N), F0 = filmAt(th, cv);
  float vis = 1.0;
  for (int s = 1; s <= 10; s++) if (inNear(P + N * dl * 0.6 + Rf * (0.07 * float(s) * float(s)))) { vis = 0.0; break; }
  float amb = 0.0; for (int k = 0; k < 6; k++) { float an = float(k) * 1.047 + 0.7 * hb; vec3 T1 = normalize(cross(N, vec3(0.31, 0.57, 0.76))), T2 = cross(N, T1), d = normalize(N * 0.8 + (T1 * cos(an) + T2 * sin(an)) * 0.7); amb += float(inNear(P + N * dl * 0.6 + d * 0.5)) + float(inNear(P + N * dl * 0.6 + d * 1.2)); }
  amb = 1.0 - 0.9 * amb / 12.0;
  float rgh = 0.01 + 0.03 * hash(vec2(float(i), 7.0));
  vec3 seen = vis > 0.5 ? env(Rf, rgh) : F0 * 0.6 * env(normalize(Rf + N), 0.3) * 0.4 * amb;   // a reflected ray that meets crystal sees it, lit by a dim room
  col = F0 * seen * (0.3 + 0.7 * amb) + F0 * (0.04 + 0.2 * max(dot(N, LK), 0.0)) * amb * amb;
  o = vec4(pow(aces(col * 1.25), vec3(1.0 / 2.2)) + dither / 255.0, 1.0);
}`;

/** What the worker sends back: the atlas it filled, the crystals' uniforms, and where the run stands. */
interface Snap { gen: number; buf: Float32Array; cr: Float32Array; inc: number; tgt: [number, number, number]; ex: number; ticks: number; progress: number }

export class Hopper {
  g: GL; atlas: Target; film: WebGLTexture; drawP: WebGLProgram; buf: Float32Array | null = null; cr = new Float32Array(MAXC * 20);
  sim: Cluster | null = null;   // only when the model runs here (no worker, or ?wctest&hold)
  tpf = 0.9; zoom = 1; shift: [number, number] = [0, 0]; yaw = 0.6; pitch = -0.5; spin = 0.01;
  private up = -1; private inc = 0; private tgt: [number, number, number] = [0, 0, 0]; private ex = 1; private worker: Worker | null = null; private gen = 0; private busy = false; private owed = 0; private lever = 0;
  private pending: Snap | null = null; private spare: Float32Array | null = null; private prog = 0;
  constructor(g: GL) {
    this.g = g; this.drawP = program(g, DRAW); this.atlas = target(g, AW, AH, 4);
    const { gl } = g; this.film = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.film);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FILM_D, FILM_A, 0, gl.RGBA, gl.UNSIGNED_BYTE, filmTable());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    g.bytes += FILM_D * FILM_A * 4;
    const q = new URLSearchParams(location.search);
    if (!(q.has("wctest") && q.has("hold"))) try {   // the tests' own clock runs the model here, in step with the test; anywhere else it runs in a worker
      this.worker = new Worker(new URL("./bismuth-worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (e: MessageEvent<Snap>) => { const m = e.data; this.busy = false; if (m.gen === this.gen) { if (this.pending) this.spare = this.pending.buf; this.pending = m; this.prog = m.progress; } else this.spare = m.buf; this.pump(); };
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.busy = false; this.begin(this.seed); };   // a worker that fails to run: carry on here
    } catch { this.worker = null; }
  }
  private seed = 1;
  private begin(seed: number) { this.seed = seed; this.gen++; this.up = -1; this.pending = null; this.owed = 0; this.prog = 0; this.inc = 0; if (this.worker) this.worker.postMessage({ gen: this.gen, seed }); else { this.sim = new Cluster(seed); this.sim.setLever(0); this.buf ||= new Float32Array(AW * AH * 4); } }
  /** A seed makes a specimen and how it stands to the camera; the room is the case's and the same for all. */
  start(seed: number) { const r = rng(seed * 40503 + 17); this.begin(seed); this.yaw = r() * 6.28; this.pitch = -0.3 - r() * 0.5; }
  setLever(v: number) { this.lever = v; this.sim?.setLever(v); }
  private pump() { if (!this.worker || this.busy || this.owed <= 0) return; this.busy = true; const n = this.owed, buf = this.spare; this.owed = 0; this.spare = null; this.worker.postMessage({ gen: this.gen, n, lever: this.lever, buf }, buf ? [buf.buffer] : []); }
  step(n: number, until = Infinity) {
    if (this.worker) { this.owed = Math.min(this.owed + n, 48); this.pump(); return; }   // the worker takes what it can: the page does not wait for it
    for (let i = 0; i < n; i++) { this.sim!.step(1); if ((i & 1) && performance.now() > until) break; }   // `until`: a slow device takes longer, not more of each frame
  }
  progress() { return this.sim ? this.sim.progress() : this.prog; }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.pitch = Math.max(-1.2, Math.min(-0.15, this.pitch + dy * 0.008)); }
  draw(w: number, h: number, tick = true, jit: [number, number] = [0, 0]) {
    const { g, cr } = this;
    if (tick) this.yaw += this.spin;
    if (this.sim) {
      if (this.up !== this.sim.ticks) { this.up = this.sim.ticks; this.sim.pack(this.buf!); upload(g, this.atlas, this.buf!, 4); const v = this.sim.frame(cr); this.inc = v.inc; this.tgt = v.tgt; this.ex = v.ex; }
    } else if (this.pending) { const m = this.pending; this.pending = null; upload(g, this.atlas, m.buf, 4); cr.set(m.cr); this.inc = m.inc; this.tgt = m.tgt; this.ex = m.ex; this.spare = m.buf; }
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), ex = this.ex, [sx, sy] = this.shift;
    const rot = [cyw, syw, 0, -syw * cp, cyw * cp, sp, syw * sp, -cyw * sp, cp];   // the columns: where the screen's right, forward and up go (yaw about the vertical, then pitch)
    pass(g, this.drawP, null, { S: this.atlas, F: { tex: this.film } as Target, CR: cr, inc: this.inc, dl: DL, px: [w, h], jv: jit, rot, rb: (ex * 3.5 + 1) * this.zoom, flr: 0, tgt: [this.tgt[0] + (rot[0]! * sx + rot[6]! * sy) * ex, this.tgt[1] + (rot[1]! * sx + rot[7]! * sy) * ex, this.tgt[2] + (rot[2]! * sx + rot[8]! * sy) * ex] }, w, h);
  }
  dispose() { this.worker?.terminate(); const { gl } = this.g; gl.deleteTexture(this.atlas.tex); gl.deleteFramebuffer(this.atlas.fbo); gl.deleteTexture(this.film); this.g.bytes = 0; }
}
