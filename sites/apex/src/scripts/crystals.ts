// The crystals page's one script. The page is complete without it (a still of each drawer). With it, the specimen is computed live on the
// graphics chip (src/wardian/live.ts); a browser with no WebGL2, or none that can draw into float textures, gets the first round's painter
// (src/wardian/flat.ts) instead, and reduced motion gets the stills.
import { openGL, revive } from "../wardian/gl.ts";
import { liveDrawers, startLive } from "../wardian/live.ts";
import { startFlat } from "../wardian/flat.ts";

const root = document.querySelector<HTMLElement>("[data-wc]");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const probe = document.createElement("canvas");
const g = calm ? null : openGL(probe, new URLSearchParams(location.search).has("wctest"));
if (root) {
  if (!g) startFlat(root);
  else start(root, probe, g);
}

function start(root: HTMLElement, canvas: HTMLCanvasElement, g: NonNullable<ReturnType<typeof openGL>>) {
  const tray = root.querySelector<HTMLElement>("[data-tray]")!;
  const still = tray.querySelector<HTMLImageElement>("img")!;
  const lever = root.querySelector<HTMLInputElement>("[data-lever]")!;
  const again = root.querySelector<HTMLButtonElement>("[data-again]")!;
  const hold = root.querySelector<HTMLButtonElement>("[data-hold]")!;
  const drawers = [...root.querySelectorAll<HTMLButtonElement>("[data-drawer]")];
  const live = root.querySelector<HTMLElement>("[data-live]")!;
  const card = root.querySelector<HTMLElement>("[data-card]")!;
  const stills = JSON.parse(root.dataset["stills"] || "{}") as Record<string, { src: string; alt: string; line: string; name: string; habit: string[] }>;
  root.classList.add("wc-js");
  canvas.className = "wc-canvas"; canvas.setAttribute("role", "img"); tray.append(canvas);

  // a phone takes the chip back from a page in the background: the open drawer's still stands in until it returns, and then the crystal starts again
  let lost = false, held = false;
  const showStill = (id: string) => { still.src = stills[id]!.src; still.alt = stills[id]!.alt; still.hidden = false; canvas.hidden = true; };
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; api.pause(true); showStill(tray.dataset["mineral"]!); });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; revive(g); pick(tray.dataset["mineral"]!); api.pause(held); });
  const say = (s: string) => { live.textContent = s; };
  const habit = (id: string, v: number) => stills[id]!.habit[v < 0.34 ? 0 : v < 0.67 ? 1 : 2]!;
  const setLever = (v: number) => { lever.value = String(Math.round(v * 1000)); };
  const text = (v: number) => `${v < 0.5 ? "slow" : "fast"}, ${habit(api.id, v)}`;
  const api = startLive(canvas, g, { say, setLever: (v) => { setLever(v); lever.setAttribute("aria-valuetext", text(v)); }, lever: () => +lever.value / 1000, show: () => {} }, new URLSearchParams(location.search).has("wctest"));

  function pick(id: string) {
    const s = stills[id]!;
    card.textContent = s.line; canvas.setAttribute("aria-label", `${s.name}, growing: drawn live from local rules. When it is done: ${s.alt}`);
    drawers.forEach((d) => d.setAttribute("aria-pressed", String(d.dataset["drawer"] === id)));
    tray.dataset["mineral"] = id;
    if (lost) { showStill(id); return; }
    api.open(id);
    still.hidden = true; canvas.hidden = false;
  }
  drawers.forEach((d) => d.addEventListener("click", () => { pick(d.dataset["drawer"]!); say(`${stills[d.dataset["drawer"]!]!.name}.`); }));
  again.addEventListener("click", () => { api.again(); say("Growing again."); });
  hold.addEventListener("click", () => { held = !held; if (!lost) api.pause(held); hold.textContent = held ? "Carry on" : "Pause"; });
  lever.addEventListener("input", () => { api.manual(); lever.setAttribute("aria-valuetext", text(+lever.value / 1000)); });
  lever.addEventListener("change", () => say(`${habit(api.id, +lever.value / 1000)}.`));
  const first = new URLSearchParams(location.search).get("drawer");
  hold.hidden = false;
  pick(liveDrawers().includes(first!) ? first! : "snow");
  root.querySelectorAll<HTMLElement>("[data-js],[data-motion]").forEach((e) => { e.hidden = false; });
}
