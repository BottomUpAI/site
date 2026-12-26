// The shared theatre: painted plates by the hour, pieces on pins, ropes laid from a painted rope, light, and the frame (valance, full-length curtains, footlights).
// Space: the "world" is the plate's own pixels (1024 x 1536). The plate is shown at --hp (the stage height, or 133% of its width on a phone), centred, and mirrored sideways
// to the window's width; a piece is placed by plate pixels, so it stays on the stone it was set on at every size. Nothing here swaps a board: boards slide, tilt, pivot; light fades.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const approach = (v, to, step) => (Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step);
/** How much ambient life a scene may show now: 1 while something is happening, easing to 0 a few seconds after (the stage at rest is a still picture, repainting nothing); 0 under reduced motion. */
export const amb = (T) => (T.still ? 0 : T.life ?? 1);

/** The sun's altitude in degrees at a moment over New York (plain solar position, good to about a degree). */
export function sunAlt(d = new Date(), lat = 40.7, lon = -74.0) {
  const R = Math.PI / 180, J = d / 864e5 + 2440587.5 - 2451545, g = (357.5291 + 0.98560028 * J) * R;
  const lam = (280.46 + 0.9856474 * J) * R + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, eps = 23.439 * R;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const H = (280.16 + 360.9856235 * J) * R + lon * R - ra;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(H)) / R;
}
/** How dark the house is: 0 by day, 1 at night, a long dusk between. */
export const nightOf = (alt) => smooth((6 - alt) / 12);

/** A rope hung between two points with length `len` (>= the chord): a true catenary, as dense points [x, y, length-so-far]. y grows downward. */
export function hang(p0, p1, len, n = 40) {
  const h = p1[0] - p0[0], v = p0[1] - p1[1]; // v: p1 above p0 when positive
  const chord = Math.hypot(h, v), L = Math.max(len, chord * 1.0005);
  let pts;
  if (Math.abs(h) < 1e-6) pts = Array.from({ length: n + 1 }, (_, i) => [p0[0], lerp(p0[1], p1[1], i / n)]);
  else {
    const s = Math.sqrt(L * L - v * v) / Math.abs(h); let a = 0, b = 60; // solve sinh(z)/z = s
    for (let i = 0; i < 60; i++) { const z = (a + b) / 2; (Math.sinh(z) / z < s ? (a = z) : (b = z)); }
    const z = (a + b) / 2, k = Math.abs(h) / (2 * z), sg = Math.sign(h), xm = (Math.abs(h) - k * Math.log((L + v) / (L - v))) / 2;
    const f = (x) => k * (Math.cosh((x - xm) / k) - Math.cosh(xm / k)); // height above p0, x measured along |h|
    pts = Array.from({ length: n + 1 }, (_, i) => { const x = (Math.abs(h) * i) / n; return [p0[0] + sg * x, p0[1] - f(x)]; });
  }
  return measure(pts);
}
/** Add the running length to a list of [x, y]. */
export function measure(pts) {
  let L = 0; const out = pts.map((p, i) => { if (i) L += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0], p[1], L]; });
  out.length_u = L; return out;
}
/** The point at length `len` along a measured path (clamped to its ends). */
export function along(r, len) {
  const T = clamp(len, 0, r.length_u); let i = 1;
  while (i < r.length - 1 && r[i][2] < T) i++;
  const a = r[i - 1], b = r[i], f = (T - a[2]) / (b[2] - a[2] || 1);
  return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f) };
}

const el = (tag, cls, parent, css) => { const e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; parent?.append(e); return e; };
export const WORLD = [1024, 1536];
const px = (n) => `calc(var(--k)*${+n.toFixed(2)})`;
const pct = (v, of) => `${+((v / of) * 100).toFixed(3)}%`;

export class Theatre {
  /** root: an empty element; art: {name: {src, w, h, ...}}; opts.still: reduced motion. */
  constructor(root, art, opts = {}) {
    this.art = art; this.still = !!opts.still; this.t = 0; this.ch = {}; this.target = {}; this.running = false; this.n = 1; this.life = 1;
    const box = (this.box = el('div', 'th', root));
    for (const [nm, cls] of [['night', 'pl night'], ['noon', 'pl noon']]) { // the open harbor runs to the window's width; the tower's own plate stands in its middle, its edges feathered into it
      const a = art['plate-' + nm], b = art['pano-' + nm], bt = b.bt ?? 0.505 - b.hz * 1.08, bh = b.bh ?? 1.08, bx = b.bx ?? -1.62 * b.ch;
      const p = el('div', cls, box, `--top:${a.top};--bot:${a.bot};--img:url(${a.src});--pano:url(${b.src});--bt:${bt};--bh:${bh};--bx:${bx}${a.filter ? `;--tint:${a.filter}` : ''}${art['sky-' + nm] ? `;--sky:url(${art['sky-' + nm].src})` : ''}`); el('b', '', p); if (art['sky-' + nm]) el('u', '', p); el('i', '', p); // u: one wide painted sky, cropped to fit and never repeated
    }
    const sk = el('div', 'sky', box); this.stars = el('canvas', 'stars', box); this.world = el('div', 'world', box); this.pc = {}; this.glow = [];
    this.fr = el('div', 'frame', box); const fi = (cls, name) => el('div', cls, this.fr, `background-image:url(${art[name].src})`);
    fi('valance d3', 'valance'); fi('foot d3', 'footlights'); el('div', 'footglow', this.fr);
    if (art.tab) { this.tabs = ['l', 'r'].map((side) => el('div', `tab ${side}`, this.fr, `background-image:url(${art.tab.src});visibility:hidden`)); }
    for (const side of ['l', 'r']) { const c = el('img', `curtain d3 ${side}`, this.fr); c.src = art.curtain.src; c.alt = ''; c.draggable = false; }
    box.addEventListener('pointerdown', (e) => { this.scene?.poke?.(this, e); this.start(); });
    const iv = setInterval(() => { if (!box.isConnected) return clearInterval(iv); if (!this.running && !document.hidden) { this.step(0); if (!this.still && this.moving()) this.start(); } }, 15000); // the hours go by while the stage sleeps (and a theatre taken away stops)
    this.canvas = el('canvas', 'ropes', this.world, 'z-index:26'); this.cx = this.canvas.getContext('2d');
    this.rope = new Image(); this.rope.src = art.rope.src; this.rope.onload = () => this.drawRopes();
    new ResizeObserver(() => { this.drawRopes(); this.drawStars(); }).observe(this.world);
    this.setNight(opts.n ?? 1);
  }
  img(name, parent) { const a = this.art[name]; if (!a) throw new Error(`theatre: no picture ${name}`); const i = new Image(); i.src = a.src; i.alt = ''; i.draggable = false; i.decoding = 'async'; parent.append(i); return i; }
  /** Stand a scene: scene = the object a scene file returns (pieces, ropes, lights, rates, drive, tick). */
  mount(scene) {
    this.scene = scene; this.box.dataset.scene = scene.id; if (scene.fit) this.box.style.setProperty('--fit', scene.fit); if (scene.hf) this.box.style.setProperty('--hf', scene.hf); if (scene.sh) this.box.style.setProperty('--sh', scene.sh);
    if (scene.clip) this.lc = { el: el('div', 'lc', this.world, `z-index:${scene.clip.z};height:${pct(scene.clip.y, 1536)}`), dims: [1024, scene.clip.y] };
    for (const p of scene.pieces) this.add(p);
    for (const g of scene.lights ?? []) {
      const e = el('div', 'light' + (g.cls ? ' ' + g.cls : ''), this.world, `z-index:${g.z ?? 60};left:${pct(g.at[0] - g.rx, 1024)};top:${pct(g.at[1] - g.ry, 1536)};width:${pct(2 * g.rx, 1024)};height:${pct(2 * g.ry, 1536)};background:radial-gradient(closest-side,rgba(${g.rgb},${g.a}),rgba(${g.rgb},${g.a * (g.veil ? 0.8 : 0.35)}) ${g.veil ? 62 : 55}%,rgba(${g.rgb},0));${g.screen ? 'mix-blend-mode:screen' : ''}${g.dur ? `;animation-duration:${g.dur}s;animation-delay:-${(g.dur * 0.37).toFixed(2)}s` : ''}`);
      this.glow.push({ e, g });
    }
    this.ropes = scene.ropes ?? []; this.drawRopes(); this.drawStars(); scene.start?.(this); this.step(0);
  }
  add(p) {
    if (p.z !== undefined && !Number.isInteger(p.z)) throw new Error(`${p.id}: layer ${p.z} is not a whole number (a browser would drop it)`);
    const par = p.parent ? this.pc[p.parent] : null, into = p.clip ? this.lc : { el: this.world, dims: WORLD }, e = el('div', `pc ${p.cls ?? ''}`, par ? par.el : into.el, `z-index:${p.z ?? 20}`);
    if (p.css) e.style.cssText += ';' + p.css;
    const i = p.art ? this.img(p.art, e) : document.createElement('i'); if (!p.art) e.append(i); if (p.flip) i.style.transform = 'scaleX(-1)'; if (p.flipy) i.style.transform = 'scaleY(-1)'; if (p.mask) i.style.cssText += `;-webkit-mask-image:${p.mask};mask-image:${p.mask}`;
    if (p.layers) e.style.background = p.layers.map((l) => { const [n, ...r] = l.split(' '); return `url(${this.art[n].src}) ${r.join(' ')}`; }).join(',');
    if (p.dk != null) { e.style.setProperty('--dk', p.dk); e.classList.add('dk'); } // (only a board set back in the dark carries a filter)
    e.dataset.id = p.id; const c = (this.pc[p.id] = { el: e, p, pose: [0, 0, 0], into, par }); this.fit(c);
  }
  /** Set a piece's rectangle and pin from its description (again, when the scene is cut differently for another size of window). */
  fit(c) {
    const p = c.p, a = this.art[p.art] ?? { w: 1, h: 1 }, h = p.h ?? (p.w * a.h) / a.w, pin = p.pin ?? [0.5, 0.5], e = c.el, par = c.par, into = c.into;
    const again = !!c.base; Object.assign(c, { w: p.w, h, base: p.at });
    if (par) e.style.cssText += `;left:${(p.at[0] - pin[0] * (p.w / par.w)) * 100}%;top:${(p.at[1] - pin[1] * (h / par.h)) * 100}%;width:${(p.w / par.w) * 100}%;height:${(h / par.h) * 100}%`;
    else e.style.cssText += `;left:${pct(p.at[0] - pin[0] * p.w, 1024)};top:${pct(p.at[1] - pin[1] * h, into.dims[1])};width:${pct(p.w, 1024)};height:${pct(h, into.dims[1])}`;
    e.style.transformOrigin = `${pin[0] * 100}% ${pin[1] * 100}%`;
    if (p.flipy) e.firstChild.style.transformOrigin = `${pin[0] * 100}% ${pin[1] * 100}%`;
    if (again && c.pose) this.put(p.id, c.pose); // (a piece keeps its pose when it is refitted)
  }
  /** Cut the set for another window: each piece in `ps` takes its new place (same ids, same pictures). */
  recut(ps) { for (const p of ps) { const c = this.pc[p.id]; if (c) { c.p = p; this.fit(c); } } }
  /** Stand another plate (its own width in plate units, beginning at x0) behind the set. */
  plate(name) { const a = this.art[name]; for (const pl of this.box.querySelectorAll('.pl')) { pl.style.setProperty('--img', `url(${a.src})`); pl.style.setProperty('--px0', a.x0 ?? 0); pl.style.setProperty('--pw', a.wu ?? 1024); if (a.top) { pl.style.setProperty('--top', a.top); pl.style.setProperty('--bot', a.bot); } } }
  /** Pose a piece: plate-pixel offset from where it was set, and degrees about its pin. null hides it. */
  put(id, pose) {
    const c = this.pc[id]; if (!c) return;
    if (!pose) { c.el.style.visibility = 'hidden'; c.pose = null; return; }
    c.el.style.visibility = ''; c.pose = pose;
    const tf = `translate(${px(pose[0])},${px(pose[1])}) rotate(${pose[2].toFixed(2)}deg)${pose[3] ? ` scale(${pose[3].toFixed(3)})` : ''}${pose[4] != null && pose[4] !== 1 ? ` scaleX(${pose[4].toFixed(3)})` : ''}${pose[5] != null && pose[5] !== 1 ? ` scaleY(${pose[5].toFixed(3)})` : ''}`; // pose[4]: a board turned on a vertical pin (1 facing as drawn, -1 turned about); pose[5]: one hung on a horizontal pin, swung (its height)
    c.el.style.transform = tf;
  }
  /** Set a piece's rectangle outright (top-left x, y, size w, h, in plate pixels): for boards whose size follows the readings. */
  rect(id, x, y, w, h) { const c = this.pc[id], H = c.p.clip ? this.lc.dims[1] : 1536; Object.assign(c.el.style, { left: pct(x, 1024), top: pct(y, H), width: pct(w, 1024), height: pct(h, H) }); }
  /** Put a piece's pin at (x, y) on the plate. */
  putAt(id, x, y, deg = 0, sc = 0, sx, sy) { const [bx, by] = this.pc[id].base; this.put(id, [x - bx, y - by, deg, sc, sx, sy]); }
  setNight(n) { this.n = n; this.box.style.setProperty('--n', n.toFixed(3)); const noon = this.box.querySelector('.noon').style; noon.opacity = (1 - n).toFixed(3); noon.visibility = n >= 1 ? 'hidden' : ''; } // (the noon plate at night is not painted at all)
  setHour(alt) { this.setNight(nightOf(alt)); }
  /** Change the hour over `sec` seconds (an instant cut only under reduced motion). */
  hourTo(alt, sec = 1.6) { this.nTo = nightOf(alt); this.nRate = this.still ? 9 : 1 / sec; if (this.still) this.setNight(this.nTo); else if (this.nTo !== this.n) this.start(); }
  /** Lay each rope: pts is a measured path; drawn from the painted rope, one slice at a time along the curve. */
  drawRopes() {
    const c = this.canvas, r = this.world.getBoundingClientRect(); c.style.display = this.ropes?.length ? '' : 'none'; if (!this.ropes?.length) { if (c.width > 1) c.width = c.height = 1; return; } if (!r.width || !this.rope.complete) return; // (a scene with no wing ropes holds no canvas: one of that size is tens of megabytes)
    const dpr = Math.min(2, devicePixelRatio || 1), s = (r.width * dpr) / 1024; c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const x = this.cx, T = this.rope, TW = this.art.rope.w, TH = this.art.rope.h; x.setTransform(s, 0, 0, s, 0, 0);
    for (const rp of this.ropes) {
      const th = rp.w ?? 9, pts = rp.pts, step = 2, f = TH / th; let off = 0; // f: picture pixels per plate pixel
      for (let d = 0; d < pts.length_u; d += step) {
        const a = along(pts, d), b = along(pts, d + step), ang = Math.atan2(b.y - a.y, b.x - a.x), sx = off % TW, sw = Math.min((step + 0.6) * f, TW - sx);
        x.save(); x.translate(a.x, a.y); x.rotate(ang); x.drawImage(T, sx, 0, sw, TH, 0, -th / 2, sw / f, th); x.restore(); off += step * f;
      }
      for (const k of rp.knots ?? []) { const g = x.createRadialGradient(k[0] - 1.5, k[1] - 1.5, 1, k[0], k[1], th * 0.95); g.addColorStop(0, '#d9ad66'); g.addColorStop(1, '#6a4a22'); x.fillStyle = g; x.beginPath(); x.arc(k[0], k[1], th * 0.95, 0, 7); x.fill(); x.strokeStyle = '#1a1208'; x.lineWidth = 1; x.stroke(); }
    }
  }
  /** Small stars over the sky wherever the window shows sky (never over the tower); one still canvas. */
  drawStars() {
    const c = this.stars, W = this.box.clientWidth, H = this.box.clientHeight; if (!W || !c.isConnected) return; const [cw, ct] = this.scene?.starsClear ?? [0.24, 0.2], hp = Math.min(H * (this.scene?.hf ?? 1), (this.scene?.fit ?? 1.33) * W), top = (H - hp) * 0.72, hor = top + hp * (this.scene?.starsTo ?? 0.5), dpr = Math.min(2, devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < Math.round((W * hor) / 9000); i++) {
      const px = rnd() * W, py = rnd() * hor * 0.92, r = 0.6 + rnd() * rnd() * 1.6;
      if (Math.abs(px - W / 2) < cw * hp && py > top + ct * hp) continue;
      const g = x.createRadialGradient(px, py, 0, px, py, r * 3); g.addColorStop(0, 'rgba(255,236,190,.95)'); g.addColorStop(0.3, 'rgba(255,214,150,.4)'); g.addColorStop(1, 'rgba(255,214,150,0)'); x.fillStyle = g; x.fillRect(px - r * 3, py - r * 3, r * 6, r * 6);
    }
  }
  setState(state) { this.state = state; this.target = this.scene?.drive?.(state, this) ?? {}; if (this.still) { Object.assign(this.ch, this.target); this.step(0); } else this.start(); }
  /** Is anything still on its way: the hour, a channel short of its target, or what the scene says (a window gliding, a raven out). */
  moving() { if (this.nTo != null && this.nTo !== this.n) return true; for (const k in this.target) if (this.ch[k] !== this.target[k]) return true; return !!this.scene?.busy?.(this); }
  step(dt) {
    const s = this.scene; if (!s) return;
    if (!this.still) this.t += dt;
    if (this.nTo != null && this.nTo !== this.n) this.setNight(approach(this.n, this.nTo, this.nRate * dt));
    for (const [k, v] of Object.entries(this.target)) this.ch[k] = this.still || this.ch[k] === undefined ? v : approach(this.ch[k], v, (s.rates?.[k] ?? 0.5) * dt);
    s.tick?.(this, dt);
    if (!this.still && dt) this.life = approach(this.life, this.moving() ? 1 : 0, (this.life < 1 && this.moving() ? 3 : 0.5) * dt);
    for (const { e, g } of this.glow) {
      const lamp = this.ch[g.chan] ?? 0, fl = g.flicker ? 1 - amb(this) * 0.1 * (1 - Math.sin(this.t * 9) * Math.sin(this.t * 5.3)) : 1;
      const v = clamp((g.fixed ? g.fixed : g.veil ? 1 - lamp : lamp * (g.k ?? 1) * fl) * this.n).toFixed(3); if (v !== g.last) { g.last = v; e.style.opacity = v; }
    }
  }
  start() {
    if (this.still || this.running) return; this.running = true; this.box.classList.remove('rest'); let last = performance.now();
    const loop = (now) => { if (!this.running || !this.box.isConnected) { this.running = false; return; } const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; this.step(dt); if (real > dt && !this.moving()) this.life = Math.max(0, this.life - (real - dt) * 0.5); /* (slow frames, as a phone with no graphics chip draws: the stage's life fades by the clock, not by frames) */ if (this.life <= 0 && !this.moving()) { this.running = false; this.box.classList.add('rest'); return; } this.raf = requestAnimationFrame(loop); }; // nothing moving and no life left: stop asking for frames
    this.raf = requestAnimationFrame((n) => { last = n; loop(n); });
  }
  /** Draw the tab curtains across the stage (0 open, 1 shut); open, they are out of sight and cost nothing. */
  curtain(v) { if (!this.tabs || v === this.cv) return; this.cv = v; for (const [i, e] of this.tabs.entries()) { e.style.visibility = v > 0 ? '' : 'hidden'; e.style.transform = `translateX(${((i ? 1 : -1) * (1 - v) * 104).toFixed(2)}%)`; } }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
}
