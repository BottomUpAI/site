// The slime mould page's one script. The page is complete without it (a still). With it, the mould is run on the processor
// (src/wardian/mould.ts) and painted on the graphics chip (mould-draw.ts); with no chip, on a 2D canvas; with reduced motion, the still.
// Flakes are real buttons laid over the dish, so a finger drags them, the arrow keys move them, and a screen reader can name them.
import { openGL, revive } from "../wardian/gl.ts";
import { Mould, SIDE, DISH } from "../wardian/mould.ts";
import { glPainter, flatPainter, type Painter, type Scene } from "../wardian/mould-draw.ts";
import { MAX, clampToDish, freeSpot, nudge, placeName } from "../wardian/mould-flakes.ts";

const root = document.querySelector<HTMLElement>("[data-wm]");
const q = new URLSearchParams(location.search), test = q.has("wctest");
if (root && !matchMedia("(prefers-reduced-motion: reduce)").matches) start(root);

function start(root: HTMLElement) {
  const tray = root.querySelector<HTMLElement>("[data-tray]")!, still = tray.querySelector<HTMLImageElement>("img")!, layer = root.querySelector<HTMLElement>("[data-flakes]")!;
  const live = root.querySelector<HTMLElement>("[data-live]")!, put = root.querySelector<HTMLButtonElement>("[data-put]")!, lampB = root.querySelector<HTMLButtonElement>("[data-lamp]")!;
  const again = root.querySelector<HTMLButtonElement>("[data-again]")!, hold = root.querySelector<HTMLButtonElement>("[data-hold]")!;
  const say = (s: string) => { live.textContent = s; };
  let canvas = document.createElement("canvas"), g = q.has("painter") ? null : openGL(canvas, test, false), painter: Painter;
  if (!g) { canvas = document.createElement("canvas"); painter = flatPainter(canvas); } else painter = glPainter(canvas, g);
  canvas.className = "wc-canvas"; canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "A slime mould in a glass dish, spreading from an oat flake and reaching for the others, drawn live from local rules");
  still.after(canvas); still.hidden = true; root.classList.add("wc-js");

  // ---- the dish
  const pool = { x: 262, y: 250, r: 46 };
  let m: Mould, scene: Scene, lampTarget = 0, held = false, resting = false, dirty = true, lost = false, idleSince = performance.now();   // held: the visitor paused it; resting: nobody has touched it for a while
  const flakes = [{ x: 140, y: 192 }, { x: 250, y: 130 }, { x: 232, y: 300 }];
  function seed(n = 1 + ((Math.random() * 1e6) | 0)) {
    dirty = true; m = new Mould(n); m.flakes = flakes; m.shine(pool.x, pool.y, pool.r); m.lamp = scene?.lamp ?? 0;
    const f = flakes[0] ?? { x: SIDE / 2, y: SIDE / 2 }; m.sow(f.x, f.y, 14);
    scene = { flakes, lamp: m.lamp, pool };
  }
  seed();

  // ---- flakes as buttons
  const btns: HTMLButtonElement[] = [];
  const label = (i: number) => `Oat flake ${i + 1}, ${placeName(flakes[i]!)}`;
  function sync(i: number) { dirty = true; const b = btns[i]!, f = flakes[i]!; b.style.left = `${(f.x / SIDE) * 100}%`; b.style.top = `${(f.y / SIDE) * 100}%`; b.setAttribute("aria-label", label(i)); }
  function add(f: { x: number; y: number }) {
    const b = document.createElement("button"); b.type = "button"; b.className = "wm-flake"; b.setAttribute("aria-describedby", "wm-hint");
    flakes.push(f); btns.push(b); layer.append(b); sync(flakes.length - 1); wire(b); put.disabled = flakes.length >= MAX; m.disturb(); return b;
  }
  function take(b: HTMLButtonElement) {
    const i = btns.indexOf(b); flakes.splice(i, 1); btns.splice(i, 1); b.remove(); btns.forEach((_, k) => sync(k)); put.disabled = false; m.disturb(); say(`Oat flake lifted out. ${flakes.length} left.`);
  }
  function wire(b: HTMLButtonElement) {
    let drag = false;
    const to = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * SIDE, y: ((e.clientY - r.top) / r.height) * SIDE }; };
    b.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; drag = true; b.setPointerCapture(e.pointerId); b.classList.add("wm-held"); wake(); e.preventDefault(); });
    b.addEventListener("pointermove", (e) => {
      if (!drag) return; const i = btns.indexOf(b), p = to(e), out = Math.hypot(p.x - SIDE / 2, p.y - SIDE / 2) > DISH + 6;
      Object.assign(flakes[i]!, out ? p : clampToDish(p.x, p.y)); m.disturb(); b.classList.toggle("wm-out", out); sync(i);
    });
    const end = () => { if (!drag) return; drag = false; b.classList.remove("wm-held"); if (b.classList.contains("wm-out")) take(b); else say(`${label(btns.indexOf(b))}.`); };
    b.addEventListener("pointerup", end); b.addEventListener("pointercancel", end);
    b.addEventListener("keydown", (e) => {
      const i = btns.indexOf(b), s = e.shiftKey ? 24 : 8, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, number[]>)[e.key];
      if (d) { e.preventDefault(); Object.assign(flakes[i]!, nudge(flakes[i]!, d[0]!, d[1]!)); sync(i); m.disturb(); wake(); say(`${label(i)}.`); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); take(b); (btns[Math.min(i, btns.length - 1)] ?? put).focus(); }
    });
  }
  flakes.splice(0).forEach((f) => add(f));
  // a tap on the bare agar puts a flake down; a vertical swipe is the page's (the tray says pan-y), so it never gets here
  canvas.addEventListener("click", (e) => {
    if (flakes.length >= MAX) return; const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * SIDE, y = ((e.clientY - r.top) / r.height) * SIDE;
    if (Math.hypot(x - SIDE / 2, y - SIDE / 2) > DISH - 12) return;
    add(clampToDish(x, y)); wake(); say(`${label(flakes.length - 1)}.`);
  });
  put.addEventListener("click", () => { const b = add(freeSpot(flakes, pool)); b.focus(); wake(); say(`${label(flakes.length - 1)}. Arrow keys move it.`); });
  lampB.addEventListener("click", () => { lampTarget = lampTarget ? 0 : 1; m.disturb(); lampB.setAttribute("aria-pressed", String(!!lampTarget)); wake(); say(lampTarget ? "The lamp is on over the lower right. The mould draws back from it." : "The lamp is off."); });
  again.addEventListener("click", () => { seed(); wake(); say("Started again from the first flake."); });
  const label2 = () => { hold.textContent = held || resting ? "Carry on" : "Pause"; hold.setAttribute("aria-pressed", String(held || resting)); };
  hold.addEventListener("click", () => { if (held || resting) { held = false; resting = false; idleSince = performance.now(); } else held = true; label2(); });
  const wake = () => { idleSince = performance.now(); if (resting) { resting = false; label2(); } };

  // ---- pacing (as the crystals': about 50 frames a second is the aim, a governor scales the work and the picture, nothing while off screen)
  // The governor reads the time the work took (steps and drawing), not the time between frames, so a phone that caps itself at 30 frames a second
  // to save its battery is not mistaken for a slow one. The picture's size moves in steps, and back up only after a good stretch.
  let onScreen = true, gov = 1, work = 6, level = 0, good = 0, carry = 0, last = 0;
  const TPF = 3, SIZES = [1, 0.8, 0.64, 0.5];                      // lattice steps a frame at 60 frames a second, before the governor; the picture's sizes
  const size = () => {
    const r = tray.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), s = Math.max(256, Math.min(900, 32 * Math.round((Math.min(r.width, r.height) * dpr * SIZES[level]!) / 32)));
    if (canvas.width !== s) { canvas.width = s; canvas.height = s; dirty = true; }
    return s;
  };
  const stopped = () => held || resting || (test && q.has("hold"));
  function frame(now: number) {
    requestAnimationFrame(frame);
    if (lost || !onScreen || document.hidden) { last = now; if (!onScreen) idleSince = performance.now(); return; }
    if (stopped()) { last = now; if (dirty) { painter.draw(m, scene, size()); dirty = false; } return; }   // paused: still repainted when something was changed
    const dt = Math.min(0.1, (now - (last || now)) / 1000), t0 = performance.now(); last = now;
    m.lamp += (lampTarget - m.lamp) * 0.04; if (Math.abs(lampTarget - m.lamp) < 0.002) m.lamp = lampTarget; scene.lamp = m.lamp;
    carry += TPF * gov * dt * 60; const n = Math.min(Math.floor(carry), Math.ceil(TPF * 3 * gov)); carry = Math.min(1, carry - n);
    for (let i = 0; i < n && performance.now() < t0 + 8; i++) m.step(1);
    tray.dataset["ticks"] = String(m.ticks);
    painter.draw(m, scene, size()); dirty = false;
    work += (performance.now() - t0 - work) * 0.05;
    if (work > 11) { gov = Math.max(0.2, gov * 0.97); good = 0; if (work > 16 && level < SIZES.length - 1 && gov < 0.4) { level++; work = 8; } } else if (work < 7) { gov = Math.min(1.4, gov * 1.01); if (++good > 240 && level > 0) { level--; good = 0; } }
    if (now - idleSince > 4 * 60_000) { resting = true; label2(); say("The dish is resting. Touch it to wake it."); }   // nobody has touched it for four minutes
  }
  const wakeOnTray = wake;
  new ResizeObserver(() => { dirty = true; }).observe(tray);
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { onScreen = es[es.length - 1]!.isIntersecting; }, { rootMargin: "80px" }).observe(tray);
  if (g) {
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; still.hidden = false; canvas.hidden = true; layer.hidden = true; });
    canvas.addEventListener("webglcontextrestored", () => { revive(g!); painter = glPainter(canvas, g!); lost = false; dirty = true; still.hidden = true; canvas.hidden = false; layer.hidden = false; });
  }
  root.querySelectorAll<HTMLElement>("[data-js]").forEach((e) => { e.hidden = false; });
  painter.draw(m, scene, size()); requestAnimationFrame(frame);
  if (test) (window as unknown as { __wm: unknown }).__wm = { get m() { return m; }, flakes, seed, step(n: number) { m.step(n); }, draw() { painter.draw(m, scene, size()); }, lamp(v: number) { lampTarget = v; m.lamp = v; scene.lamp = v; }, painter: g ? "gl" : "flat" };
}
