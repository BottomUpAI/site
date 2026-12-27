// The first round's painter, kept as the fallback for a browser with no WebGL2 or no float targets (src/scripts/crystals.ts chooses). The page is complete without it (a still of each drawer); with it, the specimen in the tray is
// computed live by the engine (src/wardian/engine.ts): a few ticks a frame, painted at most 30 times a second, nothing at all
// while the tray is off the screen or the tab is hidden. Left alone, the lever rises by itself as the crystal grows, so one
// specimen walks from flat faces through stairs to branches; a hand on the lever takes it over until the next specimen.
import { MINERALS, specimen, sigmaAt, progress, type Mineral } from "./minerals.ts";
import { makeMap, paintCells, blit } from "./paint.ts";
import type { Crystal } from "./engine.ts";

export function startFlat(root: HTMLElement) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tray = root.querySelector<HTMLElement>("[data-tray]")!;
  const still = tray.querySelector<HTMLImageElement>("img")!;
  const lever = root.querySelector<HTMLInputElement>("[data-lever]")!;
  const again = root.querySelector<HTMLButtonElement>("[data-again]")!;
  const drawers = [...root.querySelectorAll<HTMLButtonElement>("[data-drawer]")].filter((d) => calm || MINERALS.some((x) => x.id === d.dataset["drawer"]) || (d.remove(), false));   // the painter has no quartz: with motion that drawer is not offered (reduced motion shows stills, and quartz has one)
  const live = root.querySelector<HTMLElement>("[data-live]")!;
  const card = root.querySelector<HTMLElement>("[data-card]")!;
  const stills = JSON.parse(root.dataset["stills"] || "{}") as Record<string, { src: string; alt: string; line: string; w: number; h: number }>;
  root.classList.add("wc-js");

  let m: Mineral = MINERALS[0]!;
  let c: Crystal, canvas: HTMLCanvasElement | null = null, ctx: CanvasRenderingContext2D | null = null;
  let map: Int32Array, cells: Uint32Array, px: Uint32Array, img: ImageData;
  let manual = false, doneAt = 0, owed = 0, last = 0, lastPaint = 0, dirty = true, gen = 0, onScreen = true;
  let cost = 4;

  const say = (s: string) => { live.textContent = s; };
  const habit = (v: number) => (v < 0.34 ? "flat faces" : v < 0.67 ? "stairs" : "branches");
  const setLever = (v: number) => { lever.value = String(Math.round(v * 1000)); lever.setAttribute("aria-valuetext", `${v < 0.5 ? "slow" : "fast"}, ${habit(v)}`); };

  const label = (id: string) => `${MINERALS.find((x) => x.id === id)?.name ?? id}, growing: a flat picture in small cells, drawn live from local rules.`;
  function show(id: string) {
    const s = stills[id]!;
    card.textContent = calm ? s.line : "Put in: one dissolved substance that spreads, and one rate at which a crystal takes it up, set by how many neighbours are crystal. Came out: what you see. (This browser can't run the full model, so this is a simpler one.)";
    if (calm) { still.src = s.src; still.width = s.w; still.height = s.h; } // with motion the drawer's still is never fetched
    still.alt = s.alt; canvas?.setAttribute("aria-label", label(id));
    drawers.forEach((d) => d.setAttribute("aria-pressed", String(d.dataset["drawer"] === id)));
    tray.dataset["mineral"] = id;
  }

  function grow(id: string) {
    gen++;
    show(id);
    if (calm) { canvas?.remove(); canvas = null; still.hidden = false; return; }
    m = MINERALS.find((x) => x.id === id)!;
    manual = false; doneAt = 0; owed = 0; dirty = true;
    setLever(0);
    c = specimen(m, 0, 1 + ((Math.random() * 1e6) | 0));
    const v = makeMap(m.kind, m.w, m.h, m.scale, m.stretch);
    map = v.map; cells = new Uint32Array(c.n); px = new Uint32Array(v.W * v.H);
    if (!canvas) { canvas = document.createElement("canvas"); canvas.className = "wc-canvas"; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label(id)); tray.append(canvas); ctx = canvas.getContext("2d"); }
    canvas.width = v.W; canvas.height = v.H;
    img = new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), v.W, v.H);
    paint();
    // the still stays under the canvas until the first frame is painted, so the tray is never empty
    still.hidden = true; canvas.hidden = false;
  }

  function paint() {
    if (!ctx) return;
    const t0 = performance.now();
    tray.dataset["progress"] = String(c.still ? 100 : Math.round(progress(m, c) * 100)); // read by the tests and the screenshots
    paintCells(c, m.mat, cells, { stairs: m.stairs, light: [-0.7, -0.7], glow: 1 });
    blit(map, null, cells, px);
    ctx.putImageData(img, 0, 0);
    cost = cost * 0.8 + (performance.now() - t0) * 0.2;
    dirty = false;
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (calm || !onScreen || document.hidden || !ctx) { last = now; return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    const running = !c.still && progress(m, c) < 1;
    if (running) {
      owed = Math.min(owed + m.cps * dt, m.cps / 4);
      const t0 = performance.now(), start = c.count;
      while (owed > 0 && c.count - start < owed && performance.now() - t0 < 7 && !c.still) {
        if (!manual) { const p = progress(m, c); c.p.sigma = sigmaAt(m, p); }
        else c.p.sigma = sigmaAt(m, +lever.value / 1000);
        c.step();
        if (progress(m, c) >= 1) break;
      }
      owed = Math.max(-m.cps, owed - (c.count - start)); // a tick freezes many cells at once: the debt is paid by waiting
      if (!manual) setLever(progress(m, c));
      dirty = true;
    } else if (!doneAt) { doneAt = now; if (!manual) say(`${m.name}: finished.`); }
    else if (now - doneAt > 9000 && !manual) { grow(m.id); return; }
    // never paint more than 30 a second, fewer when a frame costs too much
    if (dirty && now - lastPaint > (cost > 10 ? 66 : 33)) { lastPaint = now; paint(); }
  }

  drawers.forEach((d) => d.addEventListener("click", () => { grow(d.dataset["drawer"]!); say(`${d.textContent?.trim() ?? ""}.`); }));
  again.addEventListener("click", () => { const keep = manual, v = lever.value; grow(m.id); if (keep) { manual = true; lever.value = v; } say("Growing again."); });
  lever.addEventListener("input", () => {
    manual = true;
    const v = +lever.value / 1000; lever.setAttribute("aria-valuetext", `${v < 0.5 ? "slow" : "fast"}, ${habit(v)}`);
  });
  lever.addEventListener("change", () => say(`${habit(+lever.value / 1000)}.`));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { onScreen = es[es.length - 1]!.isIntersecting; }, { rootMargin: "80px" }).observe(tray);

  const first = new URLSearchParams(location.search).get("drawer");
  grow(MINERALS.some((x) => x.id === first) ? first! : "snow");
  root.querySelectorAll<HTMLElement>("[data-js]").forEach((e) => { e.hidden = false; });
  if (!calm) root.querySelectorAll<HTMLElement>("[data-motion]").forEach((e) => { e.hidden = false; });
  requestAnimationFrame(frame);
}
