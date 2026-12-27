// Bismuth on the page: the model is bismuth-model.ts (a cluster of hopper crystals, a field, a pouring off, an oxide), the colour table is bismuth-film.ts, and this file is
// the Specimen that drives them and the shader that draws them. Each crystal is a skewed cube cut by six height fields kept in a float atlas (height with the layer in
// progress as a fraction, and the oxide's thickness in nm); a ray is clipped to each crystal's box, marched through the terrace zone, refined by bisection, and lit as a metal:
// the film's reflectance (a lookup in the table, by thickness and angle) times a studio, with what the reflected ray meets in the crystal itself. The crystals stand on the
// crust the melt froze into (grains, each a little tilted), under a lamp, on a seed's own sort of backdrop.
import { program, target, pass, upload, type GL, type Target } from "./gl.ts";
import { Cluster, N, DL, MAXC } from "./bismuth-model.ts";
import { rng } from "./mould.ts";
import { filmTable, FILM_D, FILM_A, FILM_MAX } from "./bismuth-film.ts";

export { N };
const AW = 3 * N, AH = 2048;   // the atlas: each crystal has a slot of 3 x 2 faces of its own n cells, put on shelves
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
}`;

const DRAW = `${HEAD}
uniform vec2 px, jv; uniform mat3 rot; uniform float rb, flr; uniform vec3 tgt, lad; uniform vec4 scn;   // scn: backdrop brightness, how much of the floor is crust, grain size, warmth
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 env(vec3 d, float rg) {   // a studio: a big soft lamp (where lad points), a cool strip beside it, white boards, a dark floor
  vec3 LB = normalize(vec3(-lad.y, lad.x, 0.35)), LC = normalize(vec3(lad.xy * -0.8, 0.5));
  vec3 c = mix(vec3(0.01), vec3(0.09, 0.088, 0.085), smoothstep(-0.3, 0.6, d.z)) * (0.6 + 0.4 * step(0.0, sin(d.x * 6.0 + d.y * 4.0)));
  c += vec3(0.1) * smoothstep(0.25, 0.95, d.z) + vec3(1.0, 0.94, 0.84) * 18.0 * smoothstep(0.95 - rg, 0.985 - rg * 0.5, dot(d, lad)) + vec3(1.0, 0.94, 0.84) * 0.6 * pow(max(dot(d, lad), 0.0), 5.0);
  c += vec3(0.85, 0.9, 1.0) * 6.0 * smoothstep(0.93 - rg, 0.96 - rg * 0.5, dot(d, LB)) + vec3(1.0, 0.97, 0.92) * 3.0 * smoothstep(0.9 - rg, 0.94 - rg * 0.5, dot(d, LC));
  return c;
}
vec3 filmAt(float d, float cv) { vec3 t = texture(F, vec2((d / ${FILM_MAX}.0) * (1.0 - 1.0 / ${FILM_D}.0) + 0.5 / ${FILM_D}.0, clamp(cv, 0.03, 0.99))).rgb; t = t * t; return mix(t, vec3(dot(t, vec3(0.33))), 0.3); }   // a little of the light is scattered by the rough surface, which has no film's colour
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 crust(vec2 p, out float edge) {   // the floor: grains of frozen crust, each a little tilted; the nearest of a jittered grid (Voronoi), its id hashed into a tilt
  vec2 g = p / scn.z, id = floor(g); float best = 9.0, second = 9.0; vec2 bid = id;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 n = id + vec2(float(x), float(y)), c = n + vec2(hash(n), hash(n + 7.0)); float d = length(g - c); if (d < best) { second = best; best = d; bid = n; } else if (d < second) second = d; }
  edge = second - best; return vec3((hash(bid + 3.0) - 0.5) * 0.1, (hash(bid + 5.0) - 0.5) * 0.1, hash(bid + 11.0));
}
void main() {
  vec2 uv = (gl_FragCoord.xy + jv - 0.5 * px) / px.y;
  vec3 fwd = rot[1], ro = tgt - rb * fwd, rd = normalize(rot * vec3(uv.x * 0.55, 1.0, uv.y * 0.55));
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
  vec3 col; float dither = hash(gl_FragCoord.xy) - 0.5, hb = hash(gl_FragCoord.xy + 3.0);
  vec3 back = scn.x * mix(vec3(0.9, 0.95, 1.05), vec3(1.1, 1.0, 0.85), scn.w);
  if (bi < 0 && tf > 1e8) { col = back * (0.5 + 0.5 * smoothstep(-0.2, 0.5, rd.z)); }
  else if (bi < 0) {   // the floor, lit by the lamp, shadowed by the crystals, and walled in by them
    vec3 P = ro + rd * tf; float ao = 0.0, lit = 0.0;
    for (int k = 0; k < 8; k++) { vec3 Lk = normalize(lad + (vec3(hash(gl_FragCoord.xy + float(k)), hash(gl_FragCoord.xy + float(k) + 9.0), hash(gl_FragCoord.xy + float(k) + 19.0)) - 0.5) * 0.3); bool b = false; for (int s = 1; s <= 9; s++) if (inNear(P + Lk * (0.1 * float(s) * float(s)))) { b = true; break; } lit += b ? 0.0 : 0.125; }
    for (int k = 0; k < 8; k++) { float an = float(k) * 0.785 + 6.28 * hb; vec3 d = normalize(vec3(cos(an), sin(an), 0.9)); ao += float(inNear(P + d * 0.5)) + float(inNear(P + d * 1.3)); }
    ao = 1.0 - 0.8 * ao / 16.0;
    float far = length(P.xy - tgt.xy), ed; vec3 cr = crust(P.xy, ed); vec3 Nf = normalize(vec3(cr.xy * scn.y, 1.0));
    vec3 diff = back * (0.25 + 0.9 * lit * lad.z) * ao * exp(-far * far * 0.004);
    vec3 spec = (0.05 + 0.05 * cr.z) * env(reflect(rd, Nf), 0.12) * (0.2 + 0.8 * lit) * ao * (0.85 + 0.15 * smoothstep(0.0, 0.3, ed)) * 0.3;
    col = mix(diff, diff * 0.3 + spec + vec3(0.015), scn.y);
    col = mix(col, back * 0.5, smoothstep(14.0, 40.0, tf));
  } else {
    int i = bi; vec3 u = toU(i, ro + rd * bt); float q = dl * 0.35;
    vec3 G = vec3(0); for (int k = 0; k < 3; k++) { vec3 e = vec3(0); e[k] = q; G[k] = float(inC(i, u - e)) - float(inC(i, u + e)); }
    if (dot(G, G) < 1e-4) G = vec3(0.0, 0.0, 1.0);
    vec3 Nu = normalize(G), P = ro + rd * bt, N = normalize(Nu.x * CR[5 * i + 2].xyz + Nu.y * CR[5 * i + 3].xyz + Nu.z * CR[5 * i + 4].xyz);   // soft near an edge: a small bevel
    if (dot(N, rd) > 0.0) N = -N;
    vec3 A = abs(Nu); int kn = A.x >= max(A.y, A.z) ? 0 : A.y >= A.z ? 1 : 2; vec3 Ns = vec3(0); Ns[kn] = sign(Nu[kn]);
    vec3 ui = u - Ns * q * 2.0; int ks = 0; float mg = 1e9; for (int k = 0; k < 3; k++) { float m = marginOf(i, ui, k); if (m < mg) { mg = m; ks = k; } }   // the slab that made this surface
    int f = 2 * ks + (u[ks] < 0.0 ? 1 : 0); vec2 ab = vec2(u[(ks + 1) % 3], u[(ks + 2) % 3]) / CR[5 * i + 1].x;
    int nq = nOf(i); vec2 qq = clamp((ab * 0.5 + 0.5) * float(nq) - 0.5, 0.0, float(nq - 1)); ivec2 a0 = ivec2(qq), b0 = min(a0 + 1, nq - 1); vec2 w = qq - vec2(a0);
    float layer = floor(phi(i, f, ab) + 1e-3), th = 0.0, ws = 0.0;   // the oxide's thickness over the terrace the point is on: the cells of the same layer, weighted
    ivec2 cs[4] = ivec2[4](a0, ivec2(b0.x, a0.y), ivec2(a0.x, b0.y), b0); float cw[4] = float[4]((1.0 - w.x) * (1.0 - w.y), w.x * (1.0 - w.y), (1.0 - w.x) * w.y, w.x * w.y);
    for (int k = 0; k < 4; k++) { vec4 c = cell(i, f, cs[k]); float ww = cw[k] * (floor(c.r + 1e-3) == layer ? 1.0 : 0.02); th += c.g * ww; ws += ww; }
    th /= max(ws, 1e-4);
    N = normalize(N + vec3(hash(vec2(float(i), 1.0)) - 0.5, hash(vec2(float(i), 2.0)) - 0.5, hash(vec2(float(i), 3.0)) - 0.5) * 0.05 * dot(P - CR[5 * i].xyz, vec3(hash(vec2(float(i), 4.0)) - 0.5, hash(vec2(float(i), 5.0)) - 0.5, hash(vec2(float(i), 6.0)) - 0.5)));   // the lattice is a little bent (cooling stress): the normal turns smoothly across a crystal
    float cv = max(dot(N, -rd), 0.02); vec3 Rf = reflect(rd, N), F0 = filmAt(th, cv);
    float vis = 1.0;
    for (int s = 1; s <= 10; s++) if (inNear(P + N * dl * 0.6 + Rf * (0.07 * float(s) * float(s)))) { vis = 0.0; break; }
    float amb = 0.0; for (int k = 0; k < 6; k++) { float an = float(k) * 1.047 + 0.7 * hb; vec3 T1 = normalize(cross(N, vec3(0.31, 0.57, 0.76))), T2 = cross(N, T1), d = normalize(N * 0.8 + (T1 * cos(an) + T2 * sin(an)) * 0.7); amb += float(inNear(P + N * dl * 0.6 + d * 0.5)) + float(inNear(P + N * dl * 0.6 + d * 1.2)); }
    amb = 1.0 - 0.9 * amb / 12.0;
    float rgh = 0.01 + 0.03 * hash(vec2(float(i), 7.0));
    vec3 seen = vis > 0.5 ? env(Rf, rgh) : F0 * 0.6 * env(normalize(Rf + N), 0.3) * 0.4 * amb;   // a reflected ray that meets crystal sees it, lit by a dim room
    col = F0 * seen * (0.3 + 0.7 * amb) + F0 * (0.04 + 0.2 * max(dot(N, lad), 0.0)) * amb * amb;
  }
  col = pow(aces(col * 1.25), vec3(1.0 / 2.2)) + dither / 255.0;
  o = vec4(col, 1.0);
}`;

export class Hopper {
  g: GL; sim = new Cluster(1); atlas: Target; film: WebGLTexture; drawP: WebGLProgram; buf = new Float32Array(AW * AH * 2); cr = new Float32Array(MAXC * 20); slots: [number, number][] = [];
  tpf = 0.9; yaw = 0.6; pitch = -0.5; spin = 0.01; private up = -1; scn = [0.1, 0, 1.4, 0.5]; lad: number[] = [-0.55, 0.5, 0.7];
  constructor(g: GL) {
    this.g = g; this.drawP = program(g, DRAW); this.atlas = target(g, AW, AH, 2);
    const { gl } = g; this.film = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.film);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FILM_D, FILM_A, 0, gl.RGBA, gl.UNSIGNED_BYTE, filmTable());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    g.bytes += FILM_D * FILM_A * 4;
  }
  /** A seed makes a specimen and the room it was photographed in: the backdrop (dark cloth to pale paper, cool or warm), whether it stands on frozen crust, where the lamp is, the angle of view. */
  start(seed: number) {
    this.sim = new Cluster(seed); this.sim.setLever(0); this.up = -1;
    const r = rng(seed * 40503 + 17), az = r() * 6.28, el = 0.6 + r() * 0.6;
    this.lad = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
    this.scn = [r() < 0.25 ? 0.25 + r() * 0.35 : 0.02 + r() * 0.1, r() < 0.55 ? 1 : 0, 0.08 + r() * 0.12, r()];
    this.yaw = r() * 6.28; this.pitch = -0.3 - r() * 0.5;
    this.slots = []; let x = 0, y = 0, rowH = 0;   // shelves: left to right, a new one when the row is full
    for (const c of this.sim.cr) { const w = 3 * c.N, h = 2 * c.N; if (x + w > AW) { x = 0; y += rowH; rowH = 0; } this.slots.push([x, y]); x += w; rowH = Math.max(rowH, h); }
  }
  setLever(v: number) { this.sim.setLever(v); }
  step(n: number, until = Infinity) { for (let i = 0; i < n; i++) { this.sim.step(1); if ((i & 1) && performance.now() > until) break; } }   // `until`: a slow device takes longer, not more of each frame
  progress() { return this.sim.progress(); }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.pitch = Math.max(-1.2, Math.min(-0.15, this.pitch + dy * 0.008)); }
  draw(w: number, h: number, tick = true, jit: [number, number] = [0, 0]) {
    const { g, sim, buf, cr } = this, act = sim.active();
    if (tick) this.yaw += this.spin;
    if (this.up !== sim.ticks) {
      this.up = sim.ticks;
      act.forEach((c) => {
        const n = c.N, [sx, sy] = this.slots[sim.cr.indexOf(c)]!;
        for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = f * n * n + j * n + i, o = ((sy + Math.floor(f / 3) * n + j) * AW + sx + (f % 3) * n + i) * 2; buf[o] = c.h[x]! + c.f[x]!; buf[o + 1] = c.air[x] ? Cluster.thick(c.ox[x]!) : 0; }
      });
      upload(g, this.atlas, buf, 2);
    }
    let wsum = 0, cx = 0, cy = 0, cz = 0, ex = 1;
    act.forEach((c) => { const wd = c.W0 + DL * c.rim(); wsum += wd * wd; cx += c.c[0] * wd * wd; cy += c.c[1] * wd * wd; cz += c.c[2] * wd * wd; });
    cx /= wsum; cy /= wsum; cz /= wsum;
    act.forEach((c, ci) => {
      const half = c.half(c.rim()), o = ci * 20, hm = [0, 0, 0], [sx, sy] = this.slots[sim.cr.indexOf(c)]!;
      for (let f = 0; f < 6; f++) { let m = 0; const n2 = c.N * c.N; for (let x = f * n2; x < (f + 1) * n2; x++) if (c.h[x]! > m) m = c.h[x]!; hm[f >> 1] = Math.max(hm[f >> 1]!, m); }
      cr.set([c.c[0], c.c[1], c.c[2], c.W0, half, c.W0 + DL * (hm[0]! + 1), c.W0 + DL * (hm[1]! + 1), c.W0 + DL * (hm[2]! + 1), ...c.r[0]!, c.N, ...c.r[1]!, sx, ...c.r[2]!, sy], o);
      ex = Math.max(ex, Math.hypot(c.c[0] - cx, c.c[1] - cy, c.c[2] - cz) + Math.max(cr[o + 5]!, cr[o + 6]!, cr[o + 7]!) * 1.45);
    });
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const rot = [cyw, syw, 0, -syw * cp, cyw * cp, sp, syw * sp, -cyw * sp, cp];   // the columns: where the screen's right, forward and up go (yaw about the vertical, then pitch)
    pass(g, this.drawP, null, { S: this.atlas, F: { tex: this.film } as Target, CR: cr, inc: act.length, dl: DL, px: [w, h], jv: jit, rot, rb: ex * 3.5 + 1, flr: 0, tgt: [cx, cy, cz * 0.8], lad: this.lad, scn: this.scn }, w, h);
  }
  dispose() { const { gl } = this.g; gl.deleteTexture(this.atlas.tex); gl.deleteFramebuffer(this.atlas.fbo); gl.deleteTexture(this.film); this.g.bytes = 0; }
}
