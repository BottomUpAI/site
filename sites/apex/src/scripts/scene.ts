// What the stage on home (HomeStage.astro, stage.ts; LOOK=chart) is told: the clock gives the sky, the sun and the moon and the watch's plaque;
// the live feeds give the agents at work, the incident and the wake. Every figure is either the clock or a number a feed gave, checked by
// render.ts as every live reading is; a feed that fails or is stale draws nothing it did not know (an hour that is not reported yet is
// hatched, never zero; an old incident reading raises no one). Text reaches the page only through textContent.
import { HOME_ZONE, isStale } from "@bottomuplabs/ui/live/core";
import { clock, hourReadings, isCount, isObj, isStr, isTime, readNow, shaped, type Loose } from "./render.ts";
import { minutesInZone, moonAt, skyAt, watchAt } from "../lib/sky.ts";
import { startStage, type Stage } from "./stage.ts";

const SVG = "http://www.w3.org/2000/svg";
const el = (name: string, attrs: Record<string, string | number> = {}, parent?: Element): SVGElement => {
  const n = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent?.append(n);
  return n;
};
const $ = (doc: Document, id: string) => doc.getElementById(id);
/** The stage's mover, once started (a build or a test without one still gets the plaques). */
let stage: Stage | undefined;

/** Paints the sky and the watch's plaque for `now`. Idempotent; called at load and each minute. */
export function paintSky(doc: Document, now: Date): void {
  const sky = skyAt(now);
  stage?.sky(sky);
  const mins = minutesInZone(now, HOME_ZONE);
  const w = watchAt(mins);
  const plaque = $(doc, "scene-plaque");
  if (!plaque) return;
  const date = new Intl.DateTimeFormat("en-US", { timeZone: HOME_ZONE, weekday: "short", day: "numeric", month: "short" }).format(now).replace(",", "");
  const hh = String(Math.floor(mins / 60)).padStart(2, "0");
  const mm = String(mins % 60).padStart(2, "0");
  $(doc, "scene-clock")!.textContent = `${hh}:${mm} ET`;
  $(doc, "scene-watch")!.textContent = w.name;
  $(doc, "scene-bells")!.textContent = `${date} · ${w.words}`;
  plaque.classList.add("on");
  const moon = $(doc, "moon-name");
  if (moon) moon.textContent = sky.moon.visible ? `Moon ${Math.round(moonAt(now).lit * 100)}% lit` : "";
}

// ---- the feeds ----

const plaque = (doc: Document, id: string, big: string, small: string, cls: string[] = []) => {
  const p = $(doc, id);
  if (!p) return;
  p.querySelector("b")!.textContent = big;
  p.querySelector("span")!.textContent = small;
  p.classList.toggle("on", big !== "");
  for (const c of ["old", "hot"]) p.classList.toggle(c, cls.includes(c));
};

/** The count of agents at work now, on its plaque and in the hull's ports (one lit each, twelve at most); an old reading is drawn faded and says so. */
export function renderHands(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("activity", snap);
  if (!s) {
    plaque(doc, "p-work", "Agents at work", "not reported", ["old"]);
    stage?.work(undefined, false);
    return;
  }
  const { at, total, silent } = readNow(s, now);
  if (at === undefined || !isCount(total)) {
    plaque(doc, "p-work", "", "");
    stage?.work(undefined, false);
    return;
  }
  plaque(doc, "p-work", total === 0 ? "None at work" : `${total} at work`, silent ? "Old reading" : "Small Council", silent ? ["old"] : []);
  stage?.work(total, silent);
}

/** The incident plaque, and the kraken: raised only by a fresh reading that says one is open; an old or missing reading raises no one, and its plaque says so. */
export function renderWeather(doc: Document, snap: unknown, now: Date): void {
  const s = shaped("incidents", snap);
  if (!s) {
    plaque(doc, "p-inc", "Incident reading", "not reported", ["old"]);
    stage?.incident(undefined);
    return;
  }
  const open = isCount(s.open) ? s.open : 0;
  if (isStale(s.at as string, now)) {
    plaque(doc, "p-inc", "Incident reading", "is old", ["old"]);
    stage?.incident(undefined);
    return;
  }
  plaque(doc, "p-inc", open === 0 ? "No incident" : `${open} incident${open === 1 ? "" : "s"} open`, open === 0 ? "open" : "Small Council", open === 0 ? [] : ["hot"]);
  stage?.incident(open);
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
  wrap.classList.remove("empty");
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
  const base = `${nowAt.silent ? `Old reading, up to ${upTo ?? "the last report"} Eastern. ` : ""}${counted ? `${nowAt.silent ? "Last count" : "Now"} ${nowAt.total} at work.` : ""}`.trim();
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
    if (read.textContent === "" || read.textContent === base || read.textContent?.startsWith("Old reading")) read.textContent = base;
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

/** No hours to draw: the brass window folds away (an empty slab would be the page's biggest object) and the one line says plainly the house did not report; no slider. */
function emptyWake(doc: Document): void {
  const svg = $(doc, "wake-svg") as SVGSVGElement | null;
  const read = $(doc, "wake-read");
  const wrap = $(doc, "scene-wake");
  if (!svg || !read || !wrap) return;
  wrap.hidden = false;
  wrap.classList.add("empty");
  svg.replaceChildren();
  for (const a of ["role", "tabindex", "aria-label", "aria-orientation", "aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"]) svg.removeAttribute(a);
  svg.onpointerdown = svg.onpointermove = svg.onkeydown = null;
  wakeSel = -1;
  read.textContent = "The wake is not reported.";
}

/** Everything the feeds draw on the stage, once they are in (a feed that did not arrive is undefined and draws nothing). */
export function paintFeeds(doc: Document, snaps: Partial<Record<string, unknown>>, now: Date): void {
  renderHands(doc, snaps["activity"], now);
  renderWeather(doc, snaps["incidents"], now);
  renderWake(doc, snaps["activity"], now, snaps["council"]);
}

/** Lights the tick of the reader's own minute (their clock, not New York's); one class moves, nothing else is written. */
export function paintTicks(doc: Document, now: Date): void {
  const ticks = $(doc, "ticks");
  if (!ticks) return;
  ticks.querySelector(".now")?.classList.remove("now");
  ticks.children[now.getMinutes()]?.classList.add("now");
}

/** The ticks follow the clock to the minute's edge, and sleep while the tab is hidden (the first look on return catches up). */
function startTicks(doc: Document, win: Window): void {
  let timer = 0;
  const step = () => {
    win.clearTimeout(timer);
    if (doc.hidden) return;
    const now = new Date();
    paintTicks(doc, now);
    timer = win.setTimeout(step, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 20);
  };
  doc.addEventListener("visibilitychange", step);
  step();
}

/** Starts the stage: the sky now and each minute, and a redraw of the wake when the width changes. */
export function startScene(doc: Document, win: Window, getSnaps: () => Partial<Record<string, unknown>>): void {
  stage = startStage(win);
  paintSky(doc, new Date());
  startTicks(doc, win);
  let ticks = 0;
  win.setInterval(() => {
    const now = new Date();
    paintSky(doc, now);
    stage?.tick();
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
