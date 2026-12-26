// How home's stage opens (HomeStage.astro; the holds are in stage.css, "the opening"): the house first, then the set.
// The title card stands first: the valance, the footlights and the curtains drawn across, on a dark stage, and the sign lowered on its wires. When
// the set behind it is in (its pictures decoded, and the stage's own script has set the sun and the sky by the clock), the lights come up
// over it and the curtains draw back. Nothing here moves a board: it adds classes to #stage (dressed, draped, hung, up), and the style does the rest, by
// transitions. Reduced motion, a paused stage, and a page without script have no opening: the stage is whole at once (the style holds
// nothing then). If this script never runs, the style opens the stage by itself after a while (stage.css).
const PAUSED = "stage-paused"; // the stage's own pause mark (stage.ts)
const OFF = "stage-opening"; // "off" in local storage: no opening at all (the tests' hand: it has no control on the page)
const PLAYED = "stage-opened"; // in session storage once the opening has been played: the next time home is shown in the tab, it is played short
const HOUSE_MS = 4500; // the longest the title card waits for its pictures
const SET_MS = 7500; // the longest the lights wait for the set
const LATE_MS = 9000; // the longest a board that came after the lights is kept waiting
const BEAT_MS = 500; // the title card is seen this long before the lights come up, when the set came later (not when the opening is played short)

const quiet = (p: Promise<unknown>) => p.catch(() => undefined);
const within = (p: Promise<unknown>, ms: number) => Promise.race([quiet(p), new Promise((r) => setTimeout(r, ms))]);
const decoded = (img: HTMLImageElement) => quiet(img.decode());
// the house is cued when a picture is in, not when it is decoded (a decode waits for a frame, and on a slow phone that is most of a second): its fade covers the rest
const loaded = (img: HTMLImageElement) => new Promise<void>((done) => (img.complete ? done() : (img.addEventListener("load", () => done(), { once: true }), img.addEventListener("error", () => done(), { once: true }))));

export function openStage(doc: Document, win: Window): void {
  const stage = doc.getElementById("stage");
  if (!stage) return;
  stage.classList.add("scripted"); // from here the script's limits decide, not the style's fallbacks
  let paused = false;
  let played = false;
  try {
    paused = win.localStorage.getItem(PAUSED) === "1" || win.localStorage.getItem(OFF) === "off";
    played = win.sessionStorage.getItem(PLAYED) === "1";
    win.sessionStorage.setItem(PLAYED, "1");
  } catch {}
  if (played) stage.classList.add("quick");
  // a script that comes after the style's own fallbacks have begun (5 s) finds the stage already opening itself: it is shown whole, not darkened again
  if (paused || win.performance.now() > 5000 || win.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    stage.classList.add("now", "dressed", "draped", "hung", "up");
    return;
  }
  // the house, piece by piece as each comes: the valance and the footlights, the curtains (a background of the style's: its picture is asked for by the same address), the sign
  const loadedAll = (sel: string) => Promise.all([...stage.querySelectorAll<HTMLImageElement>(sel)].map(loaded));
  const tab = /url\(["']?([^"')]+)/.exec(win.getComputedStyle(stage.querySelector(".tab")!).backgroundImage)?.[1];
  const cloth = new Image();
  if (tab) cloth.src = tab;
  // the set: when the stage's script has stood the sun and the sky (it adds `ready`), and the boards that stand have their pictures. The boards that hang
  // (the sun, the clouds) are asked for last; those that are not in by then are flown in on their wires when they come (see `late` below), none popped in.
  const inView = (i: HTMLImageElement) => !i.dataset["srcset"] && i.getClientRects().length > 0 && !i.closest("#sky-dusk, #sky-night");
  const seen = () => [...stage.querySelectorAll<HTMLImageElement>(".set img, .skies img")].filter(inView);
  const ready = new Promise<void>((done) => {
    const check = () => stage.classList.contains("ready") && (observer.disconnect(), done(), true);
    const observer = new MutationObserver(check);
    observer.observe(stage, { attributes: true, attributeFilter: ["class"] });
    check();
  }).then(() => Promise.all(seen().filter((i) => !i.closest(".hang")).map(decoded)));
  const cue = (name: string, wait: Promise<unknown>) =>
    within(wait, HOUSE_MS).then(() => {
      stage.classList.add(name);
      return win.performance.now();
    });
  const house = [cue("dressed", loadedAll(".tiles img")), cue("draped", tab ? loaded(cloth) : Promise.resolve()), cue("hung", loadedAll("#sign img"))];
  const lit = within(ready, SET_MS);
  void Promise.all([...house, lit]).then((done) => {
    const wait = Math.max(0, (stage.classList.contains("quick") ? 0 : BEAT_MS) - (win.performance.now() - Math.max(...(done.slice(0, 3) as number[]))));
    win.setTimeout(() => {
      try {
        // a board whose picture is not in yet stands out of sight (a hung one above the stage, any other clear) until all of its pictures are, then comes in: the hung ones lowered, the rest as a fade
        const boards = new Map<Element, HTMLImageElement[]>();
        for (const i of seen().filter((i) => !i.complete)) {
          const board = i.closest(".hang") ?? i;
          board.classList.add("wait");
          boards.set(board, [...(boards.get(board) ?? []), i]);
        }
        for (const [board, pics] of boards) void within(Promise.all(pics.map(decoded)), LATE_MS).then(() => board.classList.remove("wait"));
      } finally {
        stage.classList.add("up");
      }
    }, wait);
  });
}
