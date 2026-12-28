// Quartz, drawn. The model is quartz-model.ts (faces, history, what each layer took up), quartz-colour.ts (what the colour centres absorb) and quartz-light.ts (the lightbox). This file is the
// ray tracer and the drawer. For each pixel: the ray enters the body at a face (its normal tilted by the ridges laid there, and blurred by how rough that face is), is refracted, and travels
// inside; along each straight stretch it is sampled `isamp` times, and at each sample the shader asks which face laid that point down and when (the face whose arrival time is latest: one
// table fetch a face that has ever been alive), reads what that layer took up (Fe, Al, fluid, dust) and turns it into absorption (centres made by dose and heat), scattering (bubbles, dust,
// healed cracks) and so colour. At each exit face a share leaves by refraction (three indices, so the edge shows a fringe) and the rest goes on inside as a reflection: up to five exits.
// A group is up to four crystals from one wall. Each is the same history (the tables are shared) at its own age, turned and leant (a rotation and an origin a crystal); the oldest holds
// the space where two meet, and where a ray passes from one into the next it crosses a contact face (a faint sheet), so no table, plane list or sample costs more than for one crystal.
import { program, pass, type GL, type Target } from "./gl.ts";
import { QuartzSim, groupOf, wallLocal, tiltRow, polygons, ZMAX, HMAX, NBIN, NROW, NPLANE, rng, type Member } from "./quartz-model.ts";
import { kappa, heatFactors } from "./quartz-colour.ts";
import { rigOf, bake, EW, EH } from "./quartz-light.ts";
import type { V } from "./quartz-geom.ts";

export { QuartzSim, candidates, polygons, areaOf } from "./quartz-model.ts";
const NP = NPLANE, SHARP = 12;
// backdrop (edge, centre) and rock (dark, light), as the display shows them, and how much the druse of small points glints; one a seed
interface Pal { bgA: number[]; bgB: number[]; rkA: number[]; rkB: number[]; spk: number }
const PALETTES: Pal[] = [
  { bgB: [0.075, 0.095, 0.15], bgA: [0.17, 0.215, 0.32], rkA: [0.02, 0.018, 0.02], rkB: [0.07, 0.06, 0.065], spk: 0.3 },
  { bgB: [0.05, 0.05, 0.055], bgA: [0.2, 0.2, 0.21], rkA: [0.025, 0.025, 0.027], rkB: [0.09, 0.09, 0.095], spk: 0.2 },
  { bgB: [0.07, 0.05, 0.035], bgA: [0.27, 0.2, 0.14], rkA: [0.03, 0.02, 0.015], rkB: [0.11, 0.08, 0.06], spk: 0.4 },
  { bgB: [0.05, 0.065, 0.055], bgA: [0.19, 0.23, 0.2], rkA: [0.02, 0.025, 0.02], rkB: [0.08, 0.09, 0.075], spk: 0.2 },
  { bgB: [0.07, 0.05, 0.075], bgA: [0.26, 0.2, 0.26], rkA: [0.025, 0.02, 0.025], rkB: [0.1, 0.085, 0.1], spk: 0.3 },
  { bgB: [0.3, 0.3, 0.31], bgA: [0.58, 0.58, 0.59], rkA: [0.12, 0.115, 0.115], rkB: [0.3, 0.29, 0.285], spk: 0.1 },
  { bgB: [0.02, 0.02, 0.022], bgA: [0.09, 0.09, 0.1], rkA: [0.015, 0.015, 0.016], rkB: [0.05, 0.048, 0.05], spk: 0.15 },
];

const DRAW = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const int NP = ${NP};
uniform vec4 pl[NP]; uniform vec4 dk[NP]; uniform vec4 rf[NP]; uniform vec4 cR[12], cO[4], cB[4], cW[4]; uniform vec4 ck[4], ck2[4], ck3[4];
uniform int inev, isamp, incr, imask, icl;
uniform sampler2D tabA, tabB, tilt, envT, prevT;
uniform vec2 px, yc; uniform vec3 cam, fw, rt, up, gdir, cA, cC, cG, cS; uniform float dose, gamt, acc, fr, spk; uniform vec3 bgA, bgB, rkA, rkB;
out vec4 o;
const vec3 IOR = vec3(1.5420, 1.5462, 1.5535);   // quartz's ordinary index at about 656, 546 and 436 nm (from memory of Cauchy-fit tables, not checked)
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// the lightbox is a picture (quartz-light.ts), turned with the camera; a rougher surface, or a wider spread of the three colours' directions, reads a coarser mip level
float lodOf(float s) { return log2(max(s, 0.012) / 0.01227); }
vec3 envL(vec3 d, float lod) { vec2 q = vec2(yc.x * d.x + yc.y * d.y + 1e-6, -yc.y * d.x + yc.x * d.y); return textureLod(envT, vec2(atan(q.y, q.x) * 0.15915494 + 0.5, asin(clamp(d.z, -1.0, 1.0)) * 0.31830989 + 0.5), lod).rgb; }
vec3 env(vec3 d, float ro) { return envL(d, lodOf(0.012 + ro * 0.7)) / (1.0 + 4.0 * ro); }
vec3 toL(int c, vec3 v) { return vec3(dot(cR[3 * c].xyz, v), dot(cR[3 * c + 1].xyz, v), dot(cR[3 * c + 2].xyz, v)); }
vec3 toW(int c, vec3 v) { return cR[3 * c].xyz * v.x + cR[3 * c + 1].xyz * v.y + cR[3 * c + 2].xyz * v.z; }
bool hitS(int c, vec3 ro, vec3 rd) { vec3 oc = ro - cO[c].xyz; float b = dot(oc, rd), cc = dot(oc, oc) - cO[c].w * cO[c].w, h = b * b - cc; return h > 0.0 && (b < 0.0 || cc < 0.0); }
// crystal c, in its own frame: the planes n . x <= d (d of 1e4: not a face of this one) and its wall; t0 may be negative (the ray starts inside)
void clipP(vec4 p, int i, vec3 ro, vec3 rd, inout float t0, inout float t1, inout int i0, inout int i1, inout bool ok) {
  float a = dot(p.xyz, rd), s = dot(p.xyz, ro) - p.w;
  if (abs(a) < 1e-7) { if (s > 0.0) ok = false; return; }
  float t = -s / a;
  if (a < 0.0) { if (t > t0) { t0 = t; i0 = i; } } else if (t < t1) { t1 = t; i1 = i; }
}
bool bodyL(int c, vec3 ro, vec3 rd, out float t0, out float t1, out int i0, out int i1) {
  t0 = -1e9; t1 = 1e9; i0 = -1; i1 = -1; bool ok = true;
  for (int i = 0; i < NP; i++) { if (i >= inev) break; float d = dk[i][c]; if (d < 1e3) clipP(vec4(pl[i].xyz, d), i, ro, rd, t0, t1, i0, i1, ok); }
  clipP(vec4(cW[c].xyz, 0.0), NP, ro, rd, t0, t1, i0, i1, ok);   // the wall: index NP
  return ok && t0 < t1 && t1 > 1e-4;
}
vec4 lay(vec3 x, out int bj, out float hh) {   // the layer was laid down by the face the crystal's surface reached x by last
  float bt = -1e9; vec4 w = vec4(-1e9); bj = 0; hh = 0.0;
  for (int j = 0; j < NP; j++) {
    if (j >= inev) break;
    float h = dot(pl[j].xyz, x); vec4 a = texture(tabA, vec2(h / ${HMAX.toFixed(1)}, (floor(pl[j].w * 0.0625) + 0.5) / ${NROW.toFixed(1)}));
    if (a.x > bt) { bt = a.x; w = a; bj = j; hh = h; }
  }
  return w;
}
// what is at x: absorption a unit of path (kap), scattering (sc, of colour scol); D is the dose here
void mat(vec3 x, float D, out vec3 kap, out float sc, out vec3 scol) {
  int bj; float hh; vec4 w = lay(x, bj, hh);
  float amp = rf[bj].y;
  if (amp > 0.0) {   // a face with a dislocation grows a hillock, and takes up more where its slope is steeper: iron in patches, roundish, centred on the outcrop
    vec3 nn = pl[bj].xyz, u = normalize(cross(nn, abs(nn.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(nn, u); vec2 qq = vec2(dot(u, x), dot(v, x)) - rf[bj].zw;
    w.y *= max(0.15, 1.0 + min(1.0, amp * 40.0) * (2.2 * exp(-dot(qq, qq) / 2.4) - 0.7));
  }
  float dust = 0.0, e1 = exp(-D), rad = 1.0 - e1;
  if ((int(pl[bj].w) & 1) == 1) dust = texture(tabB, vec2(hh / ${HMAX.toFixed(1)}, (floor(pl[bj].w * 0.0625) + 0.5) / ${NROW.toFixed(1)})).x * (0.2 + 0.8 * clamp(0.5 + 0.35 * sin(dot(x, vec3(4.1, 3.3, 5.2))) + 0.3 * sin(dot(x, vec3(-2.9, 5.6, 3.1)) + 1.7), 0.0, 1.0)) * (0.55 + 0.45 * step(0.3, hash3(floor(x * 24.0))));   // dust is a veil that thickens and thins, with grains in it; read only for faces that had any
  kap = w.y * (rad * (cA + cG) + (0.3 + 0.7 * rad) * cC) + w.z * (1.0 - exp(-1.3 * D)) * cS + dust * vec3(16.0, 7.0, 18.0);
  sc = w.w + 8.0 * dust; scol = mix(vec3(0.9, 0.94, 1.0), vec3(0.5, 0.62, 0.42), min(1.0, dust * 2.0));
}
// a crack is a sheet (in crystal 0's frame, with an irregular rim, partly open, feathered at the edge). Healed, it is drops (the film broke up, spaced by how thick it was); open, a gap of air
// that reflects: totally past the critical angle, less where the gap is thin (the light leaks across), and as a thin film does elsewhere, in colours that follow its thickness. A ray meets it
// once, so it is found by where the ray crosses the plane, not by sampling.
vec3 film(float t, float ca) {   // thin-film reflection of a gap of t nm, at four wavelengths, as RGB (all four reflecting fully gives white)
  vec4 ph = 12.566 * t * ca / vec4(630.0, 570.0, 520.0, 460.0), r = 0.3 * (0.5 - 0.5 * cos(ph)) + 0.03;
  return vec3(r.x * 1.0 + r.y * 0.45, r.x * 0.12 + r.y * 0.85 + r.z * 0.7 + r.w * 0.1, r.y * 0.02 + r.z * 0.3 + r.w * 0.95) / vec3(1.45, 1.77, 1.27);
}
void cracks(vec3 p, vec3 d, float t1, inout vec3 L, inout vec3 T, float k, float amb) {
  for (int c = 0; c < 4; c++) {
    if (c >= incr) break;
    vec3 n = ck[c].xyz; float den = dot(n, d), tc = (ck[c].w - dot(n, p)) / den;
    if (abs(den) < 1e-4 || tc < 0.0 || tc > t1) continue;
    vec3 x = p + d * tc, dx = x - ck3[c].xyz, uu = normalize(cross(n, abs(n.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), vv = cross(n, uu);
    vec2 q = vec2(dot(uu, dx), dot(vv, dx)) / ck3[c].w, sd = ck3[c].xy * 3.7 + ck3[c].z * 1.9;
    float rr = length(q), rim = 0.45 + 0.55 * vnoise(q / max(rr, 1e-3) * 1.7 + sd), e = rr / rim;   // the rim wanders: a crack is not a circle
    if (e > 1.0) continue;
    float edge = 1.0 - smoothstep(0.5, 1.0, e), pm = 0.6 * vnoise(q * 3.1 + sd) + 0.4 * vnoise(q * 9.0 + sd * 1.3);
    if (ck2[c].w > 0.5) {
      float open = smoothstep(0.3, 0.62, pm) * edge, gap = ck2[c].z * edge * (0.25 + 1.1 * pm);   // open only in patches; the gap is thickest in the middle of a patch
      if (open < 0.01) continue;
      vec3 nr = normalize(n + 0.07 * vec3(vnoise(q * 7.0 + sd) - 0.5, vnoise(q * 7.0 + sd + 9.0) - 0.5, vnoise(q * 5.0 + sd + 4.0) - 0.5));   // a fracture surface is not a mirror
      float ca = abs(dot(nr, d)), si = sqrt(max(0.0, 1.0 - ca * ca)), tir = step(1.0, si * 1.546);
      vec3 Rf = mix(film(gap, ca) * 1.8 + 0.05, vec3(0.9) * (1.0 - exp(-gap / 70.0)), tir) * open;   // total only where the gap is wide enough for the light not to leak across it
      L += T * k * Rf * (1.1 * envL(vec3(-yc.x, -yc.y, 0.25), 4.0) + envL(reflect(d, nr), 3.0)); T *= 1.0 - Rf;   // what a crack shows is the light round the stone, broadly, not one strip of it
    } else {
      int bj; float hh; vec4 w = lay(x, bj, hh);
      if (w.x > ck2[c].x) continue;   // what grew after the crack grew over it
      vec2 qv = q * ck3[c].w / (ck2[c].y * 5.0), cell = floor(qv), f = fract(qv) - 0.5; float hj = hash(cell);
      float dr = smoothstep(0.06 + 0.2 * hj, 0.02, length(f - 0.5 * (vec2(hj, hash(cell + 7.0)) - 0.5))) * edge * smoothstep(0.25, 0.5, pm);
      float tau = ck2[c].z * dr * 2.5 / max(abs(den), 0.2);
      L += T * k * vec3(0.9, 0.94, 1.0) * (1.0 - exp(-tau)) * amb; T *= exp(-tau);
    }
  }
}
vec3 ground(vec3 q, vec3 rd, float tf) {   // the wall the group stands on: dark rock, with a druse of small points that glint, darker round the crystals' feet
  float n = vnoise(q.xy * 1.7) * 0.6 + vnoise(q.xy * 6.0) * 0.3 + vnoise(q.xy * 23.0) * 0.3;
  vec3 rock = mix(rkA, rkB, n);
  vec2 g = q.xy * 5.5, ci = floor(g), cf = fract(g) - 0.5, j = vec2(hash(ci + 1.3), hash(ci + 7.1)) - 0.5;
  float m = smoothstep(0.1 + 0.22 * hash(ci + 4.4), 0.05, length(cf - 0.5 * j)) * step(0.72, hash(ci + 9.9)) * (1.0 - smoothstep(0.5, 1.4, tf)) * spk;
  vec3 fn = normalize(vec3((hash(ci + 3.3) - 0.5) * 1.5, (hash(ci + 5.5) - 0.5) * 1.5, 1.0));
  float ao = 1.0; for (int c = 0; c < 4; c++) { if (c >= icl) break; ao = min(ao, smoothstep(0.7, 2.4, length(q.xy - cB[c].xy) / max(cB[c].w, 0.3))); }
  return (rock * (0.5 + 0.5 * n) + m * (vec3(0.03, 0.03, 0.035) + 0.12 * envL(reflect(rd, fn), 1.5))) * (0.12 + 0.88 * ao);
}
vec3 path(vec3 p, vec3 d, int c, float jit) {   // inside the glass: absorbed, scattered, out by refraction (a share) or round again by reflection
  vec3 L = vec3(0.0), T = vec3(1.0); float k = 1.0; int nb = 0;
  for (int b = 0; b < 8; b++) {
    vec3 pl_ = toL(c, p - cB[c].xyz), dl_ = toL(c, d); float t0, t1; int i0, i1;
    if (!bodyL(c, pl_, dl_, t0, t1, i0, i1) || i1 < 0) return L + T * k * env(d, 0.0);
    float te = t1; int sw = -1; vec3 cn = vec3(0.0);
    for (int q = 0; q < 4; q++) {   // an older crystal ahead takes the glass over where its face is; failing that, a younger one carries on where this one ends (a contact face either way)
      if (q >= c) break;
      vec3 a = toL(q, p - cB[q].xyz), b2 = toL(q, d); float u0, u1; int j0, j1;
      if (hitS(q, p, d) && bodyL(q, a, b2, u0, u1, j0, j1) && u0 > 1e-4 && u0 < te && j0 < NP) { te = u0; sw = q; cn = toW(q, pl[j0].xyz); }
    }
    if (sw < 0 && i1 < NP) for (int q = 1; q < 4; q++) {
      if (q >= icl) break; if (q <= c) continue;
      vec3 a = toL(q, p - cB[q].xyz), b2 = toL(q, d); float u0, u1; int j0, j1;
      if (hitS(q, p, d) && bodyL(q, a, b2, u0, u1, j0, j1) && u0 <= t1 + 1e-3 && u1 > t1 + 4e-3) { sw = q; cn = toW(c, pl[i1].xyz); break; }
    }
    float ds = te / float(min(isamp, 32)), amb = 0.3 + 0.35 * env(d, 0.9).g;
    float D0 = dose * (1.0 + gamt * dot(gdir, pl_) * 0.25), D1 = dose * gamt * dot(gdir, dl_) * 0.25 * ds;
    for (int s = 0; s < 32; s++) {
      if (s >= isamp) break;
      float fs = float(s) + jit; vec3 kap, scol; float sc; mat(pl_ + dl_ * (fs * ds), max(0.0, D0 + D1 * fs), kap, sc, scol);
      L += T * k * sc * scol * amb * ds;
      T *= exp(-(kap + sc) * ds);
    }
    if (c == 0) cracks(pl_, dl_, te, L, T, k, amb);
    p += d * te;
    if (sw >= 0) { L += T * k * 0.16 * vec3(0.9, 0.94, 1.0) * amb * (0.5 + 0.5 * abs(dot(cn, d))); T *= 0.9; c = sw; p += d * 2e-3; continue; }   // a contact face: a faint sheet where two crystals met
    vec3 n = i1 == NP ? vec3(0.0, 0.0, -1.0) : toW(c, pl[i1].xyz);
    if (i1 == NP) return L + T * k * vec3(0.05, 0.045, 0.045) * (0.4 + 0.6 * amb);   // the rock the crystal stands in, seen through its foot
    float cc = clamp(dot(d, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - cc, 5.0), ro = rf[i1].x;
    vec3 rg = refract(d, -n, IOR.g), rr = refract(d, -n, IOR.r), rb = refract(d, -n, IOR.b);
    if (dot(rg, rg) > 0.0) {
      float spread = (dot(rr, rr) > 0.0 && dot(rb, rb) > 0.0) ? length(rr - rb) : 0.0;
      if (spread == 0.0) { rr = rg; rb = rg; }
      float lod = lodOf(max(0.012 + ro * 0.7, 1.7 * spread));   // the three colours see overlapping parts of the light: no pure blue where one of them looks at a strip and the others at the dark
      vec3 e = vec3(envL(rr, lod).r, envL(rg, lod).g, envL(rb, lod).b) / (1.0 + 4.0 * ro);
      L += T * k * (1.0 - F) * e; k *= F;
      if (k < 0.01) return L;
    }
    d = reflect(d, n); p += d * 1e-3;
    if (++nb >= 5) break;
  }
  return L + T * k * env(d, 0.0) * 0.5;
}
void main() {
  vec2 jp = acc > 0.0 ? vec2(fract(fr * 0.7548777) - 0.5, fract(fr * 0.5698403) - 0.5) : vec2(0.0);
  vec2 uv = (gl_FragCoord.xy + jp - 0.5 * px) / px.y;
  vec3 rd = normalize(fw + rt * uv.x * 0.75 + up * uv.y * 0.75), ro = cam;
  vec3 bg = pow(mix(bgB, bgA, smoothstep(1.0, 0.0, length(uv * 1.5))), vec3(2.2));
  float cd = length(ro - cB[0].xyz);
  vec3 col = bg; float tf = rd.z < -1e-4 ? -ro.z / rd.z : 1e9;
  int c0 = -1, h0 = -1; float th = 1e9;
  for (int c = 0; c < 4; c++) {   // the nearest crystal the ray enters (bounding spheres first: most of the picture is ground and sky)
    if (c >= icl) break;
    if (!hitS(c, ro, rd)) continue;
    float t0, t1; int i0, i1;
    if (bodyL(c, toL(c, ro - cB[c].xyz), toL(c, rd), t0, t1, i0, i1) && t0 > 1e-4 && i0 >= 0 && i0 < NP && t0 < th) { th = t0; c0 = c; h0 = i0; }
  }
  bool hb = c0 >= 0 && th < tf;
  if (hb) {
    vec3 p0 = ro + rd * th, pL = toL(c0, p0 - cB[c0].xyz), nl = pl[h0].xyz; int iw = int(pl[h0].w), tr = ((iw >> 1) & 7) - 1;
    if (tr >= 0) { float t = texture(tilt, vec2(pL.z / ${ZMAX.toFixed(1)}, (float(tr) + 0.5) / 6.0)).r; nl = normalize(nl + vec3(0.0, 0.0, t)); }   // the ridges laid there
    vec4 rr = rf[h0]; vec3 nn = pl[h0].xyz;
    if (rr.y != 0.0) {   // a hillock round where a dislocation comes out on this face; or, on a break, ripples round where it was struck
      vec3 u = normalize(cross(nn, abs(nn.z) > 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(nn, u); vec2 qq = vec2(dot(u, pL), dot(v, pL)) - rr.zw; float r = length(qq) + 1e-3; vec3 rad = (u * qq.x + v * qq.y) / r;
      nl = normalize(nl + (rr.y > 0.0 ? rr.y * smoothstep(0.0, 0.5, r) : 0.01 * sin(r * 30.0) * smoothstep(0.0, 0.3, r)) * rad);
    }
    nl = normalize(nl + (vec3(vnoise(pL.yz * 3.0), vnoise(pL.zx * 3.0), vnoise(pL.xy * 3.0)) - 0.5) * 0.024 + (vec3(vnoise(pL.yz * 22.0), vnoise(pL.zx * 22.0), vnoise(pL.xy * 22.0)) - 0.5) * 0.008);   // no face is a mirror: a slow waviness of growth and a fine etch
    vec3 n = toW(c0, nl);
    float ro2 = rr.x, cs = clamp(-dot(rd, n), 0.0, 1.0), F = 0.04 + 0.96 * pow(1.0 - cs, 5.0);
    vec3 refl = env(reflect(rd, n), ro2);
    vec3 tr3 = path(p0, refract(rd, n, 1.0 / IOR.g), c0, fract(hash(gl_FragCoord.xy) + fr * 0.618034));
    col = tr3 * (1.0 - F) + refl * F;
  } else if (tf < 1e8) {
    vec3 q = ro + rd * tf; col = mix(ground(q, rd, tf / cd), bg, smoothstep(1.1, 3.0, tf / cd));
  }
  if (imask > 0) col = vec3(hb ? 1.0 : 0.0);   // for the tools: where the crystal is, for measuring it
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);   // a filmic curve, then the display's gamma
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  if (acc > 0.0 && acc < 1.0) col = mix(texelFetch(prevT, ivec2(gl_FragCoord.xy), 0).rgb, col, acc);   // sharpening: the mean of the frames so far
  o = vec4(col, 1.0);
}`;
const COPY = `#version 300 es
precision highp float; uniform sampler2D src; out vec4 o; void main() { o = vec4(texelFetch(src, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }`;

type Cr = { m: Member; d: number[]; alive: boolean[]; top: number; wide: number; key: number };
export class Quartz {
  g: GL; sim = new QuartzSim(1); drawP: WebGLProgram; copyP: WebGLProgram; tpf = 0.7; yaw = 0.7; spin = 0.004; elev = 0.17; roll = 0; samples = 5; mask = 0;
  private grp: Member[] = [{ o: [0, 0, 0], R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], a: 1 }]; private cs: Cr[] = []; private csAt = -1; private size = 1; private cz = 0.3; private tx = 0; private ty = 0; private up = -1;
  private pal: Pal = PALETTES[0]!;
  private ta: Target; private tb: Target; private tt: Target; private envT: WebGLTexture; private ac: Target[] = []; private f = SHARP; private cache = new Map<number, { alive: boolean[]; top: number; wide: number }>();
  private kap = { a: kappa("amethyst"), c: kappa("citrine"), g: kappa("green"), s: kappa("smoky") };
  constructor(g: GL) {
    this.g = g; this.drawP = program(g, DRAW); this.copyP = program(g, COPY);
    const mk = (w: number, h: number, f: number): Target => {
      const { gl } = g, tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, f === 4 ? gl.RGBA16F : gl.R16F, w, h, 0, f === 4 ? gl.RGBA : gl.RED, gl.FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
      g.bytes += w * h * f * 2; return { tex, fbo: null as unknown as WebGLFramebuffer, w, h };
    };
    this.ta = mk(NBIN, NROW, 4); this.tb = mk(NBIN, NROW, 4); this.tt = mk(1024, 6, 1);
    const { gl } = g; this.envT = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.envT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, EW, EH, 0, gl.RGBA, gl.FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    g.bytes += EW * EH * 8 * 1.34;
  }
  start(seed: number) {
    const { gl } = this.g, { r } = rng((seed * 7919 + 31) >>> 0);
    this.sim = new QuartzSim(seed); this.grp = groupOf(seed); this.samples = this.grp.length > 1 ? 4 : 5;   // a group fills about 1.6 times the pixels of a single point: a sample less, and a wider frame, keep a frame's cost near a single crystal's
    this.cs = []; this.csAt = -1; this.up = -1; this.f = SHARP; this.cache.clear();
    this.pal = PALETTES[Math.floor(r() * PALETTES.length)]!;
    this.yaw = 6.283 * r(); this.elev = 0.06 + 0.5 * r() ** 1.6; this.roll = r() < 0.5 ? 0 : (r() - 0.5) * 0.3;   // turned and tilted as the seed says
    gl.bindTexture(gl.TEXTURE_2D, this.envT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, EW, EH, gl.RGBA, gl.FLOAT, bake(rigOf(seed))); gl.generateMipmap(gl.TEXTURE_2D);
  }
  setLever(v: number) { this.sim.manual = true; this.sim.setLever(v); }   // a hand on the lever; otherwise the model runs its own bath from how far it has got
  step(n: number) { this.sim.step(n); }
  progress() { return this.sim.prog; }
  turn(dx: number, dy: number) { this.yaw += dx * 0.008; this.elev = Math.max(0.05, Math.min(1.2, this.elev + dy * 0.006)); }
  private put(t: Target, d: Float32Array, w: number, h: number, f: number) { const { gl } = this.g; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f === 4 ? gl.RGBA : gl.RED, gl.FLOAT, d); }
  /** The crystals of the group as they are now: the first is the model's own; the others are the same history at an earlier moment (its age times how far the first has got). */
  private crystals() {
    const { sim } = this; if (this.csAt === sim.ticks) return this.cs; this.csAt = sim.ticks;
    this.cs = this.grp.map((m, k) => {
      if (k === 0 || !sim.snaps.length) return { m, d: sim.d, alive: sim.last.alive, top: sim.last.top, wide: sim.last.wide, key: -1 };
      const want = sim.prog * m.a; let si = 0; for (let i = 0; i < sim.snaps.length; i++) if (sim.snaps[i]!.p <= want) si = i;
      const key = si * 64 + sim.p.length; let b = this.cache.get(key); if (!b) { b = sim.body(polygons, sim.snaps[si]!.d); this.cache.set(key, b); }
      return { m, d: sim.snaps[si]!.d, alive: b.alive, top: b.top, wide: b.wide, key };
    });
    return this.cs;
  }
  private frame(w: number, h: number, to: Target | null, prev: Target | null, mix: number, fr: number, tick: boolean) {
    const { sim } = this, cs = this.crystals();
    const cr = this.cs, tip = (c: Cr): V => [c.m.o[0] + c.m.R[2][0] * c.top, c.m.o[1] + c.m.R[2][1] * c.top, c.m.o[2] + c.m.R[2][2] * c.top];
    const T = Math.max(...cr.map((c) => tip(c)[2])), mx = cr.reduce((a, c) => a + (c.m.o[0] + tip(c)[0]) / 2, 0) / cr.length, my = cr.reduce((a, c) => a + (c.m.o[1] + tip(c)[1]) / 2, 0) / cr.length;
    const H = Math.max(...cr.map((c) => Math.max(Math.hypot(c.m.o[0] - mx, c.m.o[1] - my) + c.wide, Math.hypot(tip(c)[0] - mx, tip(c)[1] - my) + 0.5 * c.wide)));
    const tz = T * 0.42, sz = (Math.max(T * 0.62, H * 0.95) + 0.3) * (cr.length > 1 ? 1.1 : 1);
    if (!prev) { this.size += (sz - this.size) * 0.3; this.cz += (tz - this.cz) * 0.3; this.tx += (mx - this.tx) * 0.3; this.ty += (my - this.ty) * 0.3; }   // the camera settles in live frames, not while a still is being averaged
    const D = this.size * 3.2, ce = Math.cos(this.elev), se = Math.sin(this.elev), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), ro = Math.cos(this.roll), rs = Math.sin(this.roll);
    const cam: V = [this.tx + D * ce * cy, this.ty + D * ce * sy, this.cz + D * se], f: V = [-ce * cy, -ce * sy, -se], r0: V = [-sy, cy, 0], u0: V = [-se * cy, -se * sy, ce];
    const r: V = [r0[0] * ro + u0[0] * rs, r0[1] * ro + u0[1] * rs, r0[2] * ro + u0[2] * rs], u: V = [-r0[0] * rs + u0[0] * ro, -r0[1] * rs + u0[1] * ro, -r0[2] * rs + u0[2] * ro];
    if (this.up !== sim.ticks) { this.put(this.ta, sim.tab, NBIN, NROW, 4); this.put(this.tb, sim.tab2, NBIN, NROW, 4); this.put(this.tt, sim.tilt, 1024, 6, 1); this.up = sim.ticks; }   // what was laid down since the last draw (about 100 KB)
    const pl = new Float32Array(NP * 4), dk = new Float32Array(NP * 4).fill(1e4), rf = new Float32Array(NP * 4), ck = new Float32Array(16), ck2 = new Float32Array(16), ck3 = new Float32Array(16);
    const cR = new Float32Array(48), cO = new Float32Array(16), cB = new Float32Array(16), cW = new Float32Array(16);
    let ne = 0;
    sim.p.forEach((q, i) => {
      if (!sim.ever[i]) return;
      const tr = tiltRow(q), hl = q.hill ?? [0, 0];
      pl.set([q.n[0], q.n[1], q.n[2], i * 16 + (tr + 1) * 2 + (sim.dusty[i] ? 1 : 0)], ne * 4);
      rf.set(q.kind === "b" ? [0.3, -1, hl[0], hl[1]] : [0.003 + 0.03 * (1 - Math.exp(-sim.rate[i]! / 2.5)), q.spiral > 0 ? 0.03 * (q.spiral / (1 + q.spiral)) : 0, hl[0], hl[1]], ne * 4);
      cs.forEach((c, k) => { if (c.alive[i]) dk[ne * 4 + k] = c.d[i]!; });
      ne++;
    });
    cs.forEach((c, k) => {
      const R = c.m.R; for (let a = 0; a < 3; a++) cR.set([...R[a]!, 0], (3 * k + a) * 4);
      const mid: V = [0, 0, c.top / 2], wc: V = [R[0][0] * mid[0] + R[1][0] * mid[1] + R[2][0] * mid[2], R[0][1] * mid[0] + R[1][1] * mid[1] + R[2][1] * mid[2], R[0][2] * mid[0] + R[1][2] * mid[1] + R[2][2] * mid[2]];
      cO.set([c.m.o[0] + wc[0], c.m.o[1] + wc[1], c.m.o[2] + wc[2], Math.hypot(c.wide, c.top / 2 + c.wide * Math.tan(Math.acos(Math.min(1, R[2][2])))) + 0.3], k * 4);   // down to where the wall cuts a leaning foot
      cB.set([c.m.o[0], c.m.o[1], c.m.o[2], 1.2 * (c.d.slice(0, 6).reduce((a, b) => a + b, 0) / 6)], k * 4);
      cW.set([...wallLocal(c.m), 0], k * 4);   // the wall z = 0 in the crystal's own frame
    });
    sim.cracks.slice(0, 4).forEach((c, i) => { ck.set([...c.n, c.c], i * 4); ck2.set([c.tau, c.w, c.open ? c.t0 : c.s, c.open ? 1 : 0], i * 4); ck3.set([...c.p, c.R], i * 4); });
    const hf = heatFactors(sim.heat), k = this.kap, sc = (a: number, v: readonly number[]) => v.map((x) => x * a);
    pass(this.g, this.drawP, to, { pl, dk, rf, cR, cO, cB, cW, ck, ck2, ck3, inev: ne, isamp: this.samples, incr: Math.min(4, sim.cracks.length), imask: this.mask, icl: cs.length, tabA: this.ta, tabB: this.tb, tilt: this.tt, envT: { tex: this.envT } as Target, prevT: prev ?? this.ta, px: [w, h], yc: [Math.cos(this.yaw), Math.sin(this.yaw)], cam, fw: f, rt: r, up: u,
      gdir: sim.gdir, gamt: sim.gamt, dose: sim.dose, cA: sc(1.8 * hf.amethyst, k.a), cC: sc(2.6 * hf.citrine, k.c), cG: sc(1.3 * hf.green, k.g), cS: sc(0.9 * hf.smoky, k.s), acc: mix, fr, spk: this.pal.spk, bgA: this.pal.bgA, bgB: this.pal.bgB, rkA: this.pal.rkA, rkB: this.pal.rkB }, w, h);
    void tick;
  }
  draw(w: number, h: number, tick = true) {
    if (tick) this.yaw += this.spin;
    this.f = 0; this.frame(w, h, null, null, 0, 0, tick);
  }
  /** Once the crystal is finished and nothing moves: a few more frames, each with other sample positions and a shift of under a pixel, averaged. Returns whether another is wanted. */
  sharpen(w: number, h: number) {
    if (!this.sim.done || this.f >= SHARP || this.mask) return false;
    if (!this.ac.length || this.ac[0]!.w !== w) { this.freeAcc(); this.ac = [this.acc8(w, h), this.acc8(w, h)]; }
    const to = this.ac[this.f & 1]!, prev = this.ac[(this.f + 1) & 1]!;
    this.frame(w, h, to, prev, this.f === 0 ? 1 : 1 / (this.f + 1), this.f + 1, false); this.f++;
    pass(this.g, this.copyP, null, { src: to }, w, h);
    return this.f < SHARP;
  }
  /** 8-bit targets for the sharpening: the mean of up to 12 frames of what the screen would show anyway (4 MB each at 1000 px, where a float target is 16). */
  private acc8(w: number, h: number): Target {
    const { gl } = this.g, tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.g.bytes += w * h * 4; return { tex, fbo, w, h };
  }
  private freeAcc() { const { gl } = this.g; for (const t of this.ac) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); this.g.bytes -= t.w * t.h * 4; } this.ac = []; }
  dispose() { const { gl } = this.g; this.freeAcc(); for (const t of [this.ta, this.tb, this.tt]) gl.deleteTexture(t.tex); gl.deleteTexture(this.envT); this.g.bytes = 0; }
}
