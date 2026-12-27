// The graphics chip, as little of it as the crystals need: one context, full-screen passes, and render targets that hold numbers
// (32-bit floats where the browser lets a page draw into them, 16-bit otherwise). Nothing is fetched; every shader is a string here.
export interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
export interface GL { gl: WebGL2RenderingContext; float32: boolean; bytes: number }

/** A WebGL2 context that can draw into float textures, or null (then the page keeps the first round's painter). */
export function openGL(canvas: HTMLCanvasElement): GL | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
  if (!gl) return null;
  const float32 = !!gl.getExtension("EXT_color_buffer_float");
  if (!float32) return null;   // half-float targets are not read back portably (readPixels), and the finish is read off the chip: the painter is the better fallback
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); // a bare triangle needs no buffers: gl_VertexID makes it
  return { gl, float32, bytes: 0 };
}

const VERT = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const made = new WeakMap<GL, Map<string, WebGLProgram>>();
/** Compiled once per context and source: a new specimen (another drawer, "Grow another") reuses its programs, so nothing leaks and nothing stalls on a recompile. */
export function program(g: GL, frag: string, defs = ""): WebGLProgram {
  const key = defs + "\u0000" + frag, cache = made.get(g) ?? new Map<string, WebGLProgram>(); made.set(g, cache);
  const hit = cache.get(key); if (hit) return hit;
  const p = build(g, frag, defs); cache.set(key, p); return p;
}
function build(g: GL, frag: string, defs: string): WebGLProgram {
  const { gl } = g, mk = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, mk(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, frag.replace("#version 300 es", `#version 300 es\n${defs}`)));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
}

/** A w x h target of RGBA, RG or one red channel of numbers, or (`bytes`) two 8-bit channels that may be filtered; otherwise nearest-neighbour, so a texel is read as itself. */
export function target(g: GL, w: number, h: number, channels: 1 | 2 | 4 = 4, bytes = false): Target {
  const { gl } = g;
  const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
  const f32 = g.float32;
  if (bytes) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, null);
  else {
    const [ifmt, fmt] = channels === 4 ? [f32 ? gl.RGBA32F : gl.RGBA16F, gl.RGBA] : channels === 2 ? [f32 ? gl.RG32F : gl.RG16F, gl.RG] : [f32 ? gl.R32F : gl.R16F, gl.RED];
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, f32 ? gl.FLOAT : gl.HALF_FLOAT, null);
  }
  const fl = bytes ? gl.LINEAR : gl.NEAREST;
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, fl], [gl.TEXTURE_MAG_FILTER, fl], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  g.bytes += w * h * channels * (bytes ? 1 : f32 ? 4 : 2);
  return { tex, fbo, w, h };
}

type U = Record<string, number | number[] | Float32Array | Target>;
/** Draw one full-screen pass of `prog` into `to` (null: the canvas), with uniforms by name; a Target is bound as a texture unit in order. */
export function pass(g: GL, prog: WebGLProgram, to: Target | null, u: U, w = 0, h = 0) {
  const { gl } = g;
  gl.useProgram(prog);
  gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
  gl.viewport(0, 0, to ? to.w : w, to ? to.h : h);
  let unit = 0;
  for (const k in u) {
    const v = u[k]!, loc = gl.getUniformLocation(prog, k);
    if (!loc) continue;
    if (typeof v === "number") (Number.isInteger(v) && k[0] === "i" ? gl.uniform1i(loc, v) : gl.uniform1f(loc, v));
    else if ("length" in v) { if (v.length === 9) gl.uniformMatrix3fv(loc, false, v); else [gl.uniform1fv, gl.uniform2fv, gl.uniform3fv, gl.uniform4fv][Math.min(v.length, 4) - 1]!.call(gl, loc, v); }   // a longer array is a vec4 array
    else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(loc, unit++); }
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Read a window of a float target back to the page (a few rows at a time: the page does this for the crystal's reach and for the tests). */
export function read(g: GL, t: Target, x: number, y: number, w: number, h: number): Float32Array {   // RGBA32F and RG32F targets read as RGBA (the rest is 0, 0, 1)
  const { gl } = g, out = new Float32Array(w * h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  if (g.float32) gl.readPixels(x, y, w, h, gl.RGBA, gl.FLOAT, out);
  else { const raw = new Uint16Array(w * h * 4); gl.readPixels(x, y, w, h, gl.RGBA, gl.HALF_FLOAT, raw); for (let i = 0; i < raw.length; i++) out[i] = half(raw[i]!); }
  return out;
}
const half = (h: number) => { const e = (h >> 10) & 31, m = h & 1023, s = h & 0x8000 ? -1 : 1; return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15); };

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const f16 = (v: number) => { f32[0] = v; const x = u32[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 1023; return e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | m; };
/** Fill a float target from the page (a start, or a state grown elsewhere): `ch` numbers a texel, 2 or 4. */
export function upload(g: GL, t: Target, d: Float32Array, ch: 2 | 4) {
  const { gl } = g, fmt = ch === 4 ? gl.RGBA : gl.RG;
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  if (g.float32) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, fmt, gl.FLOAT, d);
  else { const h = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) h[i] = f16(d[i]!); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, fmt, gl.HALF_FLOAT, h); }
}
