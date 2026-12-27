// The crystals page, drawn on the graphics chip. One canvas and one context for all the drawers; each drawer is a Specimen (snow.ts,
// solid.ts, dendrite.ts) that owns its textures while it is open. This file does the pacing: a few ticks a frame that a governor
// scales to what the device manages (about 50 a second is the aim), nothing while the tray is off screen or the tab hidden, a finished
// crystal left alone (no ticks, no draws), and then a slow fade and a quiet start of the next.
import type { GL } from "./gl.ts";
import { Snow } from "./snow.ts";
import { Dendrite } from "./dendrite.ts";
import { Solid, BISMUTH, type Kind } from "./solid.ts";

export interface Specimen {
  tpf: number;                          // ticks a frame at 60 frames a second, before the governor
  start(seed: number): void;
  setLever(v: number): void;
  step(n: number): void;
  draw(w: number, h: number): void;
  progress(): number;                   // 0 to 1; reading it may read back from the chip, so it is asked for a few times a second
  turn?(dx: number, dy: number): void;   // a drag, in pixels (the solid ones)
  load?(d: Float32Array, ticks: number): void;   // a state grown elsewhere (the tools that make the stills and the film)
  dispose(): void;
}
// ?n=48 and the like (tests and trials only): the same model on a smaller lattice, for a machine with no graphics chip
const trial = (): Record<string, number> => { const q = new URLSearchParams(location.search), o: Record<string, number> = {}; if (q.has("wctest")) q.forEach((v, k) => { if (/^(n|L|k1|k2|B|Q|noise|seedR)$/.test(k)) o[k] = +v; }); return o; };
const solid = (): Kind => { const t = trial(), k = { ...BISMUTH, ...t }; if (t["n"]) { k.tx = Math.ceil(Math.sqrt(k.n)); k.reach = BISMUTH.reach * k.n / BISMUTH.n; if (!t["seedR"]) k.seedR = Math.max(2, Math.round(BISMUTH.seedR * k.n / BISMUTH.n)); } return k; };
const MAKE: Record<string, (g: GL) => Specimen> = { snow: (g) => new Snow(g, trial()["L"] ?? 576), bismuth: (g) => new Solid(g, solid()), copper: (g) => new Dendrite(g, trial()["L"] ?? 512) };
export const liveDrawers = () => Object.keys(MAKE);

export interface Hooks { say(s: string): void; setLever(v: number): void; lever(): number; show(id: string): void }

export function startLive(canvas: HTMLCanvasElement, g: GL, h: Hooks, wctest: boolean) {
  const hold = wctest && new URLSearchParams(location.search).has("hold");   // ?wctest&hold: the tests' own clock
  const tray = canvas.parentElement!;
  let said = false, id = "", t0 = 0, speed = 1, spec: Specimen | null = null, manual = false, state: "grow" | "done" | "fade" = "grow", doneAt = 0, frames = 0, last = 0, gov = 1, ema = 16.7, scale = 1, onScreen = true, paused = hold, dirty = true, carry = 0;
  let seq = 0;

  const size = () => {
    const r = tray.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = Math.max(256, Math.min(1000, Math.round(Math.min(r.width, r.height) * dpr * scale)));
    if (canvas.width !== s) { canvas.width = s; canvas.height = s; dirty = true; }
    return s;
  };

  function open(next: string) {
    spec?.dispose(); id = next; seq++;
    spec = MAKE[id]!(g);
    manual = false; state = "grow"; frames = 0; carry = 0; dirty = true; t0 = 0; speed = 1;
    spec.start(1 + ((Math.random() * 1e6) | 0));
    h.setLever(0);
    canvas.classList.remove("wc-faded");
  }
  const draw = () => { if (spec) { const s = size(); spec.draw(s, s); dirty = false; } };

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (paused || !spec || !onScreen || document.hidden) { last = now; return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (state === "grow") {
      ema += (dt * 1000 - ema) * 0.05;
      if (ema > 24) { gov = Math.max(0.25, gov * 0.97); if (ema > 34) scale = Math.max(0.55, scale * 0.98); } else if (ema < 18) { gov = Math.min(1.4, gov * 1.01); scale = Math.min(1, scale * 1.004); }
      if (!t0) t0 = now;
      carry += spec.tpf * gov * speed * dt * 60; const n = Math.floor(carry); carry -= n;
      spec.step(n); frames++;
      if (frames % 15 === 0) {
        const p = spec.progress(); tray.dataset["progress"] = String(Math.round(p * 100));   // read by the tests and the screenshots
        // pacing: a specimen should take about 45 seconds whatever the device; ticks a frame follow how far behind that line the crystal is
        speed = Math.max(0.2, Math.min(6, speed * (p < Math.min(1, (now - t0) / 45000) ? 1.12 : 0.92)));
        if (!manual) { h.setLever(ramp(p)); spec.setLever(ramp(p)); }
        if (p >= 1) { state = "done"; doneAt = now; if (!manual && !said) { said = true; h.say("Finished. It grows again by itself."); } }
      }
      draw();
    } else if (state === "done") {
      if (dirty) draw();                                         // the last picture, again if it was resized or turned by hand; otherwise nothing at all
      if (now - doneAt > 9000 && !manual) { state = "fade"; doneAt = now; canvas.classList.add("wc-faded"); }
    } else if (now - doneAt > 1500) open(id);                    // faded out: the next one starts in the dark and comes up by itself
  }
  new ResizeObserver(() => { dirty = true; if (state !== "grow") requestAnimationFrame(() => spec && draw()); }).observe(tray);
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { onScreen = es[es.length - 1]!.isIntersecting; }, { rootMargin: "80px" }).observe(tray);

  // a finger or a mouse turns the solid ones (a horizontal drag; the page still scrolls under a vertical one)
  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener("pointerdown", (e) => { if (spec?.turn) { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener("pointermove", (e) => { if (!drag || !spec?.turn) return; spec.turn(e.clientX - drag.x, e.pointerType === "mouse" ? e.clientY - drag.y : 0); drag = { x: e.clientX, y: e.clientY }; dirty = true; });
  for (const ev of ["pointerup", "pointercancel"]) canvas.addEventListener(ev, () => { drag = null; });

  requestAnimationFrame(frame);
  const ramp = (p: number) => id === "snow" ? Math.sqrt(p) : p;   // snow starts in the richer air, so a flake is not a minute of slow plate
  const api = {
    open, again: () => open(id), manual: () => { manual = true; spec?.setLever(h.lever()); if (state !== "grow") dirty = true; },
    get id() { return id; }, get spec() { return spec; }, get g() { return g; },
    // for the tests: stop the clock and drive the chip by hand
    run(n: number) { spec!.step(n); const p = spec!.progress(); if (!manual) { h.setLever(ramp(p)); spec!.setLever(ramp(p)); } draw(); return p; },
    load(d: Float32Array, ticks: number, p: number) { spec!.load!(d, ticks); h.setLever(ramp(p)); spec!.setLever(ramp(p)); tray.dataset["progress"] = String(Math.round(p * 100)); draw(); },
    pause(v = true) { paused = v; },
  };
  if (wctest) (window as unknown as { __wc: typeof api }).__wc = api;
  return api;
}
