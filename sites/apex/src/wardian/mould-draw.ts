// How the dish is painted: agar in a glass dish, the mould as a yellow body lit from the upper left, oat flakes, a lamp's pool of light.
// Two painters for one picture: a fragment shader (the trail goes up as an 8-bit texture each frame, so no float targets are needed), and,
// for a browser with no graphics chip, the same colours worked out on the processor into a 2D canvas, with a flatter light.
import { SIDE, type Flake, type Mould } from "./mould.ts";
import { program, pass, type GL } from "./gl.ts";

export interface Scene { flakes: Flake[]; lamp: number; pool: { x: number; y: number; r: number } }
export interface Painter { draw(m: Mould, s: Scene, px: number): void; dispose(): void }
export const MAXFLAKES = 8;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTrail; uniform vec4 uFlake[${MAXFLAKES}]; uniform vec4 uPool; uniform float uLamp, uPx;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float tone(vec2 q){ return texture(uTrail, q).r; }
void main(){
  vec2 q = vec2(gl_FragCoord.x, uPx - gl_FragCoord.y) / uPx, p = q * 2.0 - 1.0;
  float r = length(p), dish = ${(180 / 192).toFixed(5)};
  vec3 cloth = vec3(0.075, 0.095, 0.15) * (1.0 - 0.35 * r * r);
  // agar: a deep amber-brown, slightly clouded, darker toward the wall
  float cloud = noise(p * 5.0) * 0.6 + noise(p * 17.0) * 0.4;
  vec3 col = mix(vec3(0.115, 0.082, 0.040), vec3(0.165, 0.115, 0.052), cloud) * (1.0 - 0.45 * smoothstep(0.55, dish, r));
  // the mould: tone from the trail, a height from it, light from the upper left
  float e = 1.5 / ${SIDE}.0, t = tone(q);
  float tx = tone(q + vec2(e, 0.0)) - tone(q - vec2(e, 0.0)), ty = tone(q + vec2(0.0, e)) - tone(q - vec2(0.0, e));
  vec3 n = normalize(vec3(-tx * 5.0, -ty * 5.0, 1.0));
  float lit = clamp(dot(n, normalize(vec3(-0.55, -0.6, 0.75))), 0.0, 1.0);
  float body = smoothstep(0.04, 0.42, t);
  float under = tone(q + vec2(2.5, 2.5) * e);                     // the shadow it throws on the agar, to the lower right
  col *= 1.0 - 0.5 * smoothstep(0.1, 0.7, under) * (1.0 - body);
  vec3 thin = vec3(0.50, 0.37, 0.09), thick = vec3(0.93, 0.74, 0.20);
  vec3 skin = mix(thin, thick, smoothstep(0.15, 0.85, t)) * (0.62 + 0.55 * lit) * (0.93 + 0.14 * noise(p * 90.0));
  col = mix(col, skin, body * 0.96);
  // oat flakes: a pale ragged oval with a darker edge and a grain
  for (int i = 0; i < ${MAXFLAKES}; i++) {
    vec4 f = uFlake[i]; if (f.z <= 0.0) continue;
    vec2 d = (p - (f.xy * 2.0 - 1.0)) / f.z; float a = float(i) * 2.4 + 0.7;
    d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; d.y *= 1.45;
    float rag = 1.0 + 0.16 * noise(d * 4.0 + float(i) * 9.0) - 0.08;
    float s = length(d) / rag;
    col *= 1.0 - 0.45 * smoothstep(1.35, 0.9, length(d + vec2(0.25, 0.3)) / rag) * step(1.0, s);   // its shadow
    float inside = smoothstep(1.0, 0.92, s);
    vec3 oat = mix(vec3(0.80, 0.68, 0.45), vec3(0.93, 0.85, 0.66), noise(d * 6.0 + float(i))) * (0.78 + 0.3 * clamp(dot(normalize(vec3(-d * 0.5, 1.0)), normalize(vec3(-0.55, -0.6, 0.75))), 0.0, 1.0));
    oat *= 0.7 + 0.3 * smoothstep(0.55, 0.95, 1.0 - s);                                              // the edge goes dark
    col = mix(col, oat, inside);
  }
  // the lamp: a warm pool that fades toward its edge, brightest in the middle; it lifts what lies under it more than it paints over it
  float pd = length(p - (uPool.xy * 2.0 - 1.0)) / uPool.z, pool = 1.0 - smoothstep(0.45, 1.2, pd);
  col = col * (1.0 + 2.6 * pool * pool * uLamp * vec3(1.0, 0.78, 0.45)) + vec3(0.075, 0.05, 0.02) * pool * uLamp;
  // the dish: a clear glass wall with a bright upper-left edge and a dark lower-right one
  float wall = smoothstep(dish + 0.0, dish + 0.012, r) * smoothstep(dish + 0.055, dish + 0.035, r);
  float side = dot(normalize(p + 1e-5), normalize(vec2(-0.55, -0.6)));
  col = mix(col, vec3(0.20, 0.25, 0.30) + 0.35 * max(side, 0.0) * vec3(0.9, 0.95, 1.0), wall * 0.85);
  col *= 1.0 - 0.5 * smoothstep(dish - 0.045, dish - 0.004, r) * (0.5 - 0.5 * side) * step(r, dish);
  col = mix(col, cloth, smoothstep(dish + 0.045, dish + 0.06, r));
  // a bright arc of window on the glass, upper left
  float arc = smoothstep(0.03, 0.0, abs(r - (dish - 0.04))) * smoothstep(0.55, 0.9, side) * 0.35;
  col += vec3(0.8, 0.85, 0.9) * arc;
  col += (hash(gl_FragCoord.xy) - 0.5) / 128.0;                                                // a little grain, so the dark has no steps
  o = vec4(col, 1.0);
}`;

export function glPainter(canvas: HTMLCanvasElement, g: GL): Painter {
  const { gl } = g, tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SIDE, SIDE, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const bytes = new Uint8Array(SIDE * SIDE), fl = new Float32Array(MAXFLAKES * 4), prog = program(g, FRAG);
  return {
    draw(m, s, px) {
      m.pack(bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RED, gl.UNSIGNED_BYTE, bytes);
      fl.fill(0); s.flakes.slice(0, MAXFLAKES).forEach((f, i) => { fl[i * 4] = f.x / SIDE; fl[i * 4 + 1] = f.y / SIDE; fl[i * 4 + 2] = 0.05; });
      gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(prog); gl.uniform1i(gl.getUniformLocation(prog, "uTrail"), 0);
      pass(g, prog, null, { uFlake: fl, uPool: [s.pool.x / SIDE, s.pool.y / SIDE, (s.pool.r / SIDE) * 2, 0], uLamp: s.lamp, uPx: px }, px, px);
    },
    dispose() { gl.deleteTexture(tex); },
  };
}

/** No graphics chip: the same picture with the arithmetic done here, a flat light and no glass. Drawn at the lattice's size and scaled up smoothly. */
export function flatPainter(canvas: HTMLCanvasElement): Painter {
  const ctx = canvas.getContext("2d")!, small = document.createElement("canvas"); small.width = small.height = SIDE;
  const sc = small.getContext("2d")!, img = sc.createImageData(SIDE, SIDE), d = img.data, bytes = new Uint8Array(SIDE * SIDE);
  const c = SIDE / 2;
  return {
    draw(m, s, px) {
      m.pack(bytes);
      const R = 180, { pool } = s;
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
        const k = j * SIDE + i, o = k * 4, rr = Math.hypot(i - c, j - c) / R, t = bytes[k]! / 255;
        let r = 0.14, g = 0.10, b = 0.045;
        if (rr > 1.03) { r = 0.075; g = 0.095; b = 0.15; }
        else {
          const f = 1 - 0.4 * Math.max(0, rr - 0.6); r *= f; g *= f; b *= f;
          const body = Math.min(1, Math.max(0, (t - 0.04) / 0.38));
          if (body > 0) {
            const lit = 0.62 + 0.55 * Math.min(1, Math.max(0, 0.5 + (bytes[k - 1 - SIDE]! - bytes[k + 1 + SIDE]!) / 60)), u = Math.min(1, t / 0.85);
            r += (0.50 + 0.43 * u) * lit * body - r * body; g += (0.37 + 0.37 * u) * lit * body - g * body; b += (0.09 + 0.11 * u) * lit * body - b * body;
          }
          const pd = Math.hypot(i - pool.x, j - pool.y) / pool.r; if (s.lamp > 0 && pd < 1.15) { const w = Math.min(1, (1.15 - pd) / 0.2) * s.lamp; r += 0.30 * w; g += 0.21 * w; b += 0.09 * w; }
        }
        d[o] = Math.min(255, r * 255); d[o + 1] = Math.min(255, g * 255); d[o + 2] = Math.min(255, b * 255); d[o + 3] = 255;
      }
      sc.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(small, 0, 0, px, px);
      const k = px / SIDE, mid = px / 2, wall = 187 * k;                                    // the glass wall: a grey ring, bright at the upper left
      ctx.lineWidth = 7 * k; ctx.strokeStyle = "#4d5b6a"; ctx.beginPath(); ctx.arc(mid, mid, wall, 0, 6.29); ctx.stroke();
      ctx.lineWidth = 2.5 * k; ctx.strokeStyle = "#a9b7c5"; ctx.beginPath(); ctx.arc(mid, mid, wall, 3.4, 4.8); ctx.stroke();
      for (const f of s.flakes.slice(0, MAXFLAKES)) {
        ctx.fillStyle = "#0006"; ctx.beginPath(); ctx.ellipse((f.x + 1.5) * k, (f.y + 2) * k, 9 * k, 6 * k, 0.6, 0, 6.3); ctx.fill();
        ctx.fillStyle = "#d9c49a"; ctx.strokeStyle = "#8f7a52"; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.ellipse(f.x * k, f.y * k, 9 * k, 6 * k, 0.6, 0, 6.3); ctx.fill(); ctx.stroke();
      }
    },
    dispose() {},
  };
}
