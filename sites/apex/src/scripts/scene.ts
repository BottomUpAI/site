// What paints home's ship (HomeScene.astro, LOOK=chart): the clock draws the sky, the sun, the moon and the watch's bells;
// the live feeds draw the hands on deck, the lanterns, the wake under the keel and the squall. Every figure is either the
// clock or a number a feed gave, checked by render.ts as every live reading is; a feed that fails or is stale draws nothing
// it did not know (an hour that is not reported yet is hatched, never zero). Text reaches the page only through textContent.
import { HOME_ZONE, isStale, todayIn } from "@bottomuplabs/ui/live/core";
import { clock, hourReadings, isCount, isObj, isStr, isTime, readNow, shaped, type Loose } from "./render.ts";
import { minutesInZone, moonAt, skyAt, watchAt } from "../lib/sky.ts";

const SVG = "http://www.w3.org/2000/svg";
const el = (name: string, attrs: Record<string, string | number> = {}, parent?: Element): SVGElement => {
  const n = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent?.append(n);
  return n;
};
const $ = (doc: Document, id: string) => doc.getElementById(id);

/** A small deterministic scatter for the sun's glints on the water: the same every minute, so the sea does not flicker. */
const glint = (i: number) => ((i * 7919) % 97) / 97;

/** Paints the sky and the plaque for `now`. Idempotent; called at load and each minute. */
export function paintSky(doc: Document, now: Date): void {
  const scene = $(doc, "scene");
  if (!scene) return;
  const sky = skyAt(now);
  for (const [k, v] of Object.entries(sky.vars)) scene.style.setProperty(k, v);
  const sun = $(doc, "sc-sun-g");
  if (sun) {
    sun.setAttribute("transform", `translate(${sky.sun.x.toFixed(1)} ${sky.sun.y.toFixed(1)})`);
    sun.toggleAttribute("hidden", !sky.sun.visible);
  }
  const moon = $(doc, "sc-moon-g");
  const lit = $(doc, "sc-moon-lit");
  if (moon && lit) {
    const m = sky.moon;
    moon.toggleAttribute("hidden", !m.visible);
    moon.setAttribute("transform", `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${m.waxing ? 1 : -1} 1)`);
    const r = 11;
    const rx = Math.abs(1 - 2 * m.lit) * r;
    lit.setAttribute("d", `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(2)} ${r} 0 0 ${m.lit > 0.5 ? 1 : 0} 0 ${-r}`);
  }
  // Glints under whichever of the two is up.
  const g = $(doc, "sc-glints");
  if (g) {
    const body = sky.sun.visible && sky.alt > 0 ? sky.sun : sky.moon.visible ? sky.moon : undefined;
    g.replaceChildren();
    if (body) {
      for (let i = 0; i < 14; i++) {
        const y = 266 + (i % 7) * 4.5;
        const spread = 6 + (y - 262) * 0.7;
        el("rect", { x: (body.x + (glint(i) - 0.5) * 2 * spread - 5).toFixed(1), y, width: 5 + glint(i + 3) * 11, height: 1.4, opacity: (0.3 + glint(i + 5) * 0.5).toFixed(2) }, g);
      }
    }
  }
  const mins = minutesInZone(now, HOME_ZONE);
  const w = watchAt(mins);
  const plaque = $(doc, "scene-plaque");
  if (plaque) {
    const date = new Intl.DateTimeFormat("en-US", { timeZone: HOME_ZONE, weekday: "short", day: "numeric", month: "short" }).format(now).replace(",", "");
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    $(doc, "scene-watch")!.textContent = w.name;
    $(doc, "scene-clock")!.textContent = `${date} · ${hh}:${mm} ET`;
    $(doc, "scene-bells")!.textContent = w.words;
    plaque.hidden = false;
    const note = $(doc, "scene-note");
    if (note) {
      note.dataset["moon"] = `Moon ${Math.round(moonAt(now).lit * 100)}% lit`;
      note.textContent = `${note.dataset["moon"]}${note.dataset["weather"] ?? ""}`;
      note.hidden = false;
    }
  }
}

// ---- the feeds ----

const HAND_SPOTS: [number, number][] = [[143, 258], [208, 268], [268, 268], [331, 262], [180, 268], [240, 268]];
const LANTERN_SPOTS: [number, number][] = [[160, 184], [235, 154], [310, 166], [124, 252]];

/** Hands on deck: one for each agent at work now, up to six; the wake's line says the real number. Old or missing readings are drawn faded. */
export function renderHands(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("activity", snap);
  const slot = $(doc, "sc-hands");
  if (!s || !slot) return;
  const { at, total, silent } = readNow(s, now);
  slot.replaceChildren();
  const scene = $(doc, "scene");
  if (at === undefined || !isCount(total)) return;
  scene?.style.setProperty("--swell", String(Math.min(total, 8) / 8));
  slot.setAttribute("opacity", silent ? "0.45" : "1");
  for (const [x, y] of HAND_SPOTS.slice(0, Math.min(total, HAND_SPOTS.length))) el("use", { href: "#sc-hand", x: x - 4, y: y - 14, width: 8, height: 14 }, slot);
}

/** A lantern for each entry the council filed today (up to four hang aloft; the log below has them all). */
export function renderLanterns(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("council", snap);
  const slot = $(doc, "sc-lanterns");
  if (!s || !slot) return;
  slot.replaceChildren();
  // Only the day's own entries (New York), as the council band counts them: a snapshot from yesterday hangs no lanterns.
  const day = todayIn(HOME_ZONE, now);
  const n = (Array.isArray(s.today) ? (s.today as unknown[]) : []).filter((e) => isObj(e) && isTime(e.at as unknown) && isStr(e.summary) && todayIn(HOME_ZONE, new Date(e.at as string)) === day).length;
  for (const [x, y] of LANTERN_SPOTS.slice(0, Math.min(n, LANTERN_SPOTS.length))) el("use", { href: "#sc-lamp", x: x - 11, y: y - 9, width: 22, height: 26 }, slot);
}

/** A squall to windward while an incident is open; nothing is drawn for a feed that did not say. */
export function renderWeather(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("incidents", snap);
  const squall = $(doc, "sc-squall");
  const w = $(doc, "scene-note");
  if (!s || !squall || !w) return;
  const open = isCount(s.open) ? s.open : 0;
  // An old reading claims nothing: no squall, and the words say the reading is old.
  if (isStale(s.at as string, now)) {
    squall.setAttribute("hidden", "");
    w.dataset["weather"] = " · Incident reading is old";
    w.textContent = `${w.dataset["moon"] ?? ""}${w.dataset["weather"]}`.replace(/^ · /, "");
    return;
  }
  squall.toggleAttribute("hidden", open === 0);
  w.dataset["weather"] = open === 0 ? " · No incident open" : ` · ${open} incident${open === 1 ? "" : "s"} open: a squall to windward`;
  w.textContent = `${w.dataset["moon"] ?? ""}${w.dataset["weather"]}`.replace(/^ · /, "");
}

const H = 200;
const CAP = 20;

type Col = { at: string; n: number; reported: boolean; name: string; faded: boolean };

/** The wake: a cutaway of the sea under the keel, one column for each hour the feed lists, oldest at the left; a bubble for each agent at work in that hour's busiest moment. */
export function renderWake(doc: Document, snap: unknown, now: Date, council?: unknown): void {
  const s: Loose | undefined = shaped("activity", snap);
  const wrap = $(doc, "scene-wake");
  const svg = $(doc, "wake-svg") as SVGSVGElement | null;
  const read = $(doc, "wake-read");
  if (!wrap || !svg || !read) return;
  const cols: Col[] = s ? hourReadings(s, now).slice(-24) : [];
  if (!s || cols.length < 2) return emptyWake(doc);
  wrap.hidden = false;
  const W = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 390);
  const cw = W / cols.length;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.replaceChildren();
  const defs = el("defs", {}, svg);
  const fade = el("linearGradient", { id: "wk-fade", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el("stop", { offset: 0, "stop-color": "#000", "stop-opacity": 0 }, fade);
  el("stop", { offset: 1, "stop-color": "#02080e", "stop-opacity": 0.5 }, fade);
  const hatch = el("pattern", { id: "wk-hatch", width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: "#f6ecd2", "stroke-opacity": 0.35, "stroke-width": 1 }, hatch);
  const peak = Math.max(1, ...cols.map((c) => c.n));
  const step = Math.min(9.4, (H - 56) / Math.min(peak, CAP));
  cols.forEach((c, i) => {
    const sky = skyAt(new Date(Date.parse(c.at) + 1800000));
    const x = i * cw;
    const g = el("g", { class: "wk-col", "data-i": i }, svg);
    el("rect", { x: x.toFixed(2), y: 0, width: (cw + 0.6).toFixed(2), height: H, fill: sky.vars["--sea-top"]!, opacity: c.faded ? 0.55 : 1 }, g);
    el("rect", { x: x.toFixed(2), y: H * 0.35, width: (cw + 0.6).toFixed(2), height: H * 0.65, fill: sky.vars["--sea-deep"]!, opacity: 0.55 }, g);
    if (!c.reported) el("rect", { x: x.toFixed(2), y: 0, width: cw.toFixed(2), height: H - 30, fill: "url(#wk-hatch)" }, g);
    else if (c.n === 0) el("line", { x1: (x + cw / 2).toFixed(1), y1: 3, x2: (x + cw / 2).toFixed(1), y2: 10, stroke: "#f6ecd2", "stroke-opacity": 0.5 }, g);
    for (let k = 0; k < Math.min(c.n, CAP); k++) {
      const cx = x + cw / 2 + (k % 2 ? -1 : 1) * Math.min(3.2, cw * 0.18);
      el("circle", { cx: cx.toFixed(1), cy: (12 + k * step).toFixed(1), r: Math.max(1.6, 3.1 - 0.04 * k).toFixed(1), fill: "#f3ead2", "fill-opacity": (c.faded ? 0.5 : 0.92 - k * 0.025).toFixed(2), stroke: "#fff", "stroke-opacity": 0.5, "stroke-width": 0.6 }, g);
    }
    if (c.n > CAP) el("text", { x: (x + cw / 2).toFixed(1), y: 12 + CAP * step + 6, "text-anchor": "middle", class: "wk-more" }, g).textContent = "+";
    if (i % 4 === 0 || i === cols.length - 1) {
      const hh = clock(c.at, now, false).slice(-5).slice(0, 2);
      el("text", { x: (x + cw / 2).toFixed(1), y: H - 8, "text-anchor": "middle", class: "wk-hour" }, g).textContent = hh;
    }
    el("line", { x1: x.toFixed(1), y1: H - 30, x2: x.toFixed(1), y2: i % 4 ? H - 24 : H - 20, stroke: "#e9dcc0", "stroke-opacity": 0.35 }, g);
  });
  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#wk-fade)", "pointer-events": "none" }, svg);
  // Lamps on the sea floor: an entry the council filed, at its own hour.
  const cs = shaped("council", council);
  if (cs && Array.isArray(cs.today)) {
    const t0 = Date.parse(cols[0]!.at);
    const span = cols.length * 3600000;
    for (const e of cs.today as unknown[]) {
      if (!isObj(e) || !isTime(e.at as unknown) || !isStr(e.summary)) continue;
      const f = (Date.parse(e.at as string) - t0) / span;
      if (f < 0 || f > 1) continue;
      el("use", { href: "#sc-lamp", x: (f * W - 11).toFixed(1), y: H - 56, width: 22, height: 26 }, svg);
    }
  }
  // Now.
  const nowAt = readNow(s, now);
  const nx = W - 1.5;
  el("line", { x1: nx, y1: 0, x2: nx, y2: H - 34, stroke: "#ffb067", "stroke-width": 1.5, "pointer-events": "none" }, svg);
  const counted = nowAt.at !== undefined && isCount(nowAt.total);
  const upTo = nowAt.at !== undefined ? clock(nowAt.at, now, false) : undefined;
  // An old reading says so: the hours are the last ones the house reported, not the last ones there were.
  const head = nowAt.silent ? `Old reading: the ${cols.length} hours up to ${upTo ?? "the last report"}, Eastern.` : `The last ${cols.length} hours, Eastern.`;
  const base = `${head} One bubble is one agent at work in that hour's busiest moment${peak > CAP ? ` (drawn up to ${CAP})` : ""}.${counted ? ` ${nowAt.silent ? "Last count" : "Now"} ${nowAt.total} at work.` : ""} Press the water to read an hour.`;
  // The water is a slider for a reader with a screen reader or a keyboard: an hour at a time, its words as the value's text.
  svg.setAttribute("role", "slider");
  svg.setAttribute("tabindex", "0");
  svg.setAttribute("aria-label", "Agents at work, by hour");
  svg.setAttribute("aria-orientation", "horizontal");
  svg.setAttribute("aria-valuemin", "0");
  svg.setAttribute("aria-valuemax", String(cols.length - 1));
  const pick = (i: number, say = true) => {
    wakeSel = Math.max(0, Math.min(cols.length - 1, i));
    const c = cols[wakeSel]!;
    if (say) read.textContent = c.name;
    svg.setAttribute("aria-valuenow", String(wakeSel));
    svg.setAttribute("aria-valuetext", c.name);
    svg.querySelectorAll(".wk-col").forEach((g, j) => g.classList.toggle("on", j === wakeSel));
  };
  // A redraw (a resize, the minute's tick) keeps the hour the reader chose, and does not rewrite what they were reading.
  if (wakeSel >= 0 && wakeSel < cols.length) {
    pick(wakeSel, false);
    if (read.textContent === "" || read.textContent === base || read.textContent?.startsWith("The last") || read.textContent?.startsWith("Old reading")) read.textContent = base;
  } else {
    wakeSel = -1;
    read.textContent = base;
    svg.setAttribute("aria-valuenow", String(cols.length - 1));
    svg.setAttribute("aria-valuetext", cols[cols.length - 1]!.name);
  }
  svg.onpointerdown = svg.onpointermove = (ev: PointerEvent) => {
    if (ev.type === "pointermove" && ev.buttons === 0) return;
    const r = svg.getBoundingClientRect();
    pick(Math.floor(((ev.clientX - r.left) / r.width) * cols.length));
  };
  svg.onkeydown = (ev: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[ev.key];
    if (ev.key === "Home") pick(0);
    else if (ev.key === "End") pick(cols.length - 1);
    else if (d !== undefined) pick(wakeSel < 0 ? cols.length - 1 + (d > 0 ? 0 : -1) : wakeSel + d);
    else return;
    ev.preventDefault();
  };
}

/** The hour the reader chose in the wake, kept across redraws (-1: none). */
let wakeSel = -1;

/** The cutaway keeps its room (nothing below moves) and says plainly when the house did not report: still water, no slider. */
function emptyWake(doc: Document): void {
  const svg = $(doc, "wake-svg") as SVGSVGElement | null;
  const read = $(doc, "wake-read");
  const wrap = $(doc, "scene-wake");
  if (!svg || !read || !wrap) return;
  wrap.hidden = false;
  svg.replaceChildren();
  for (const a of ["role", "tabindex", "aria-label", "aria-orientation", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) svg.removeAttribute(a);
  svg.onpointerdown = svg.onpointermove = svg.onkeydown = null;
  wakeSel = -1;
  read.textContent = "The wake is not reported.";
}

/** Everything the feeds draw into the scene, once they are in (a feed that did not arrive is undefined and draws nothing). */
export function paintFeeds(doc: Document, snaps: Partial<Record<string, unknown>>, now: Date): void {
  renderHands(doc, snaps["activity"], now);
  renderLanterns(doc, snaps["council"], now);
  renderWeather(doc, snaps["incidents"], now);
  renderWake(doc, snaps["activity"], now, snaps["council"]);
}

/** Starts the scene: the sky now and each minute, and a redraw of the wake when the width changes. */
export function startScene(doc: Document, win: Window, getSnaps: () => Partial<Record<string, unknown>>): void {
  paintSky(doc, new Date());
  let ticks = 0;
  win.setInterval(() => {
    const now = new Date();
    paintSky(doc, now);
    // Readings age while the page is open: every five minutes the feeds are judged again (fresh, old, or from another day).
    if (++ticks % 5 === 0) paintFeeds(doc, getSnaps(), now);
  }, 60000);
  let w = doc.getElementById("wake-svg")?.getBoundingClientRect().width ?? 0;
  win.addEventListener("resize", () => {
    const n = doc.getElementById("wake-svg")?.getBoundingClientRect().width ?? 0;
    if (Math.abs(n - w) < 2) return;
    w = n;
    renderWake(doc, getSnaps()["activity"], new Date(), getSnaps()["council"]);
  });
}
