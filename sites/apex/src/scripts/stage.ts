// What moves home's stage (HomeStage.astro; LOOK=chart): transforms only, one loop, and only while the stage is on screen and
// allowed to move. The poses are lib/stage.ts's; the readings (the clock's sky, the feeds' count of agents and incidents) come from
// scene.ts. Nothing is invented here: the kraken rises for an open incident the feed reported fresh, and for nothing else.
import { moonShadow, SET_H, PARTS, ROWS, approach, beastPoses, beastStart, beastStep, beastTarget, bodyAt, cloudX, flash, gullAt, rowPose, shipRoll, sign, skyBoard, STILL_P, type Pose } from "../lib/stage.ts";
import type { Sky } from "../lib/sky.ts";

const KEY = "stage-paused";
const $ = (id: string) => document.getElementById(id);

export type Stage = {
  sky(sky: Sky): void;
  work(n: number | undefined, faded: boolean): void;
  /** `open`: incidents open in a fresh reading; undefined: no fresh reading (missing, old, or from another day): he stays under. */
  incident(open: number | undefined): void;
};

export function startStage(win: Window): Stage | undefined {
  const found = $("stage");
  const pause = $("pause");
  if (!found || !pause) return undefined;
  const stage: HTMLElement = found;
  const pauseBtn: HTMLElement = pause;
  const reducedMq = win.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  try {
    paused = win.localStorage.getItem(KEY) === "1";
  } catch {}
  const S = { t: 0, last: 0, raf: 0, visible: true, hold: false, open: false, beast: beastStart(), P: 0, eyes: 0, su: 4, loaded: false, wasStill: false };
  const still = () => reducedMq.matches || paused;
  const el = (id: string) => $(id);
  const rows = ROWS.map((r) => ({ r, e: el(`r-${r.id}`)! }));
  const parts = Object.fromEntries(PARTS.filter((p) => p.id !== "ship").map((p) => [p.id, el(`b-${p.id}`)!]));
  const ship = el("b-ship")!, eyes = el("b-eyes")!;
  const clouds = [0, 1, 2].map((i) => el(`cloud${i}`)!);
  const gull = el("gull")!, flashEl = el("flash")!, sun = el("sun")!, moon = el("moon")!;

  // the wires: thin lines from the top of the stage down to each hung board (drawn under every board, so none crosses a face)
  const wires = el("wires")!;
  const wire = () => {
    const w = doc().createElement("i");
    wires.append(w);
    return w;
  };
  const doc = () => stage.ownerDocument;
  const hung = [sun, moon, ...clouds, gull].map((b) => ({ b, w: wire(), dx: 0, dy: 0, l: 0, wd: 0, tp: 0 }));
  // measured once a resize, not read back every frame (a read after a write forces the browser to lay the page out again)
  const gauge = (h: (typeof hung)[number]) => {
    h.l = h.b.offsetLeft;
    h.wd = h.b.offsetWidth;
    h.tp = h.b.offsetTop;
  };
  const place = (h: (typeof hung)[number]) => {
    const r = h.b;
    const cx = h.l + h.dx + h.wd / 2;
    h.w.style.transform = `translate(${cx.toFixed(1)}px,0)`;
    h.w.style.height = `${Math.max(0, h.tp + h.dy).toFixed(1)}px`;
    h.w.hidden = r.hidden;
  };
  const tr = (e: HTMLElement, p: Pose, flip = false) => {
    e.style.transform = `translate3d(${(p[0] * S.su).toFixed(1)}px,${(-p[1] * S.su).toFixed(1)}px,0) rotate(${p[2].toFixed(2)}deg)${flip ? " scaleX(-1)" : ""}`;
  };
  const move = (h: (typeof hung)[number], dx: number, dy: number) => {
    h.dx = dx;
    h.dy = dy;
    h.b.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;
    place(h);
  };

  // pictures of the beast come after the first screen (the page's `load`), and only when an incident asks for him
  const loadBeast = () => {
    if (S.loaded) return Promise.resolve();
    S.loaded = true;
    const imgs = [...stage.querySelectorAll<HTMLImageElement>("img[data-srcset]")];
    for (const i of imgs) {
      i.srcset = i.dataset["srcset"]!;
      delete i.dataset["srcset"];
    }
    return Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => undefined))), new Promise((r) => win.setTimeout(r, 4000))]);
  };

  function pose(): void {
    const quiet = still();
    const t = S.t;
    const b = beastPoses(S.P, t, quiet, quiet ? 0 : sign(t));
    for (const { r, e } of rows) tr(e, rowPose(r, t, quiet));
    const sp = b.ship, rl = shipRoll(t, S.P > 0.5 ? 1 : 0, quiet);
    const sh: Pose = [rl[0] + sp[0], rl[1] + sp[1], rl[2] + sp[2]];
    tr(ship, sh);
    for (const id in parts) {
      const e = parts[id]!;
      e.style.visibility = b.shown[id] ? "visible" : "hidden";
      // her wake and bow wave ride with her, level; the rest are the beast's
      tr(e, b.parts[id] ?? [sh[0], sh[1], 0], e.hasAttribute("data-flip"));
    }
    eyes.style.visibility = S.eyes > 0.01 ? "visible" : "hidden";
    tr(eyes, [0, -9 * (1 - S.eyes), 0]);
    clouds.forEach((_c, i) => move(hung[2 + i]!, cloudX(i, t, quiet) * S.su, 0));
    const g = quiet ? null : gullAt(t);
    gull.hidden = !g;
    if (g) move(hung[5]!, g.x * S.su, 2 * g.flap * S.su);
    const f = quiet ? 0 : flash(t, S.open);
    flashEl.style.opacity = String(f * 0.28);
    stage.dataset["p"] = S.P.toFixed(2);
  }

  const running = () => S.visible && !document.hidden && !still() && !S.hold;
  function frame(now: number): void {
    S.raf = 0;
    const dt = Math.min(0.05, (now - S.last) / 1000 || 0.016);
    S.last = now;
    S.t += dt;
    S.beast = beastStep(S.beast, S.open, now);
    S.P = approach(S.P, beastTarget(S.beast), dt);
    S.eyes = approach(S.eyes, S.beast.mode === "watch" ? 1 : 0, dt * 2);
    pose();
    if (running()) S.raf = win.requestAnimationFrame(frame);
  }
  /** Where things rest when nothing may move: under, or (an incident open) the one composed pose. */
  const settle = () => {
    S.P = S.open ? STILL_P : 0;
    S.eyes = 0;
    pose();
  };
  const wake = () => {
    stage.classList.toggle("rest", !running());
    if (still()) {
      stage.classList.add("still");
      const pending = S.raf;
      if (pending) win.cancelAnimationFrame(pending);
      S.raf = 0;
      if (!S.wasStill || pending) settle();
      S.wasStill = true;
      return;
    }
    stage.classList.remove("still");
    if (S.wasStill) {
      S.wasStill = false;
      S.beast = beastStart();
    }
    if (!S.raf && running()) {
      S.last = win.performance.now();
      S.raf = win.requestAnimationFrame(frame);
    }
  };

  // The tests' hand: `stage:pose` stops the loop and puts the set at a given P and time, so every pose can be looked at.
  stage.addEventListener("stage:pose", (e) => {
    const d = (e as CustomEvent<{ p: number; t: number; eyes?: number }>).detail;
    if (!d || !Number.isFinite(d.p) || !Number.isFinite(d.t)) return;
    S.hold = true;
    win.cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.t = d.t;
    S.P = d.p;
    S.eyes = d.eyes ?? 0;
    void loadBeast().then(pose);
    pose();
  });
  const measure = () => {
    S.su = Math.min(stage.clientWidth / 100, 6);
    hung.forEach(gauge);
    pose();
    hung.forEach(place);
    if (lastSky) setSky(lastSky);
  };
  new IntersectionObserver((e) => {
    S.visible = e[0]!.isIntersecting;
    wake();
  }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  reducedMq.addEventListener("change", wake);
  new ResizeObserver(measure).observe(stage);
  pauseBtn.hidden = false;
  pauseBtn.setAttribute("aria-pressed", String(paused));
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.setAttribute("aria-pressed", String(paused));
    try {
      win.localStorage.setItem(KEY, paused ? "1" : "0");
    } catch {}
    wake();
  });

  let asked = 0;
  let lastSky: Sky | undefined;
  const root = $("scene")!;
  const setSky = (sky: Sky) => {
    lastSky = sky;
    for (const [k, v] of Object.entries(sky.vars)) root.style.setProperty(k, v);
    const active = skyBoard(sky.alt);
    // The backdrop that is wanted comes down on its lines once its picture is in; the others are raised out of sight (and, if never needed, never fetched).
    const board = el(active) as HTMLImageElement | null;
    const raise = () => {
      stage.dataset["sky"] = active.slice(4);
      for (const k of ["sky-day", "sky-dusk", "sky-night"]) el(k)?.classList.toggle("up", k !== active);
    };
    if (board?.dataset["srcset"]) {
      board.srcset = board.dataset["srcset"];
      delete board.dataset["srcset"];
      void board.decode().catch(() => undefined).then(() => {
        void board.offsetWidth; // it has just been put on the stage: let it stand a frame where it hangs, so it comes down on its lines and does not pop
        raise();
      });
    } else raise();
    const body = (e: HTMLElement, b: { x: number; y: number }, visible: boolean, h: number) => {
      const p = bodyAt(b);
      const y = visible ? p.y : 38;
      const w = e.offsetWidth;
      e.style.transform = `translate3d(${((p.x - 0) * S.su - w / 2).toFixed(1)}px,${((SET_H - y) * S.su - h * w / 2).toFixed(1)}px,0)`;
      const h2 = hung.find((x) => x.b === e)!;
      h2.dx = 0;
      h2.dy = 0;
      h2.w.style.transform = `translate(${(p.x * S.su).toFixed(1)}px,0)`;
      h2.w.style.height = `${((SET_H - y) * S.su - (h * w) / 2 + 2).toFixed(1)}px`;
    };
    body(sun, sky.sun, sky.sun.visible, 1.08);
    moon.hidden = false;
    body(moon, sky.moon, sky.moon.visible, 1.08);
    $("moon-dark")?.setAttribute("d", moonShadow(sky.moon.lit, sky.moon.waxing, 11));
  };
  measure();
  wake();
  win.setTimeout(() => stage.classList.add("ready"), 50);

  return {
    sky: setSky,
    work: (n, faded) => {
      stage.querySelectorAll(".port").forEach((p, i) => p.classList.toggle("lit", n !== undefined && i < Math.min(12, n)));
      ship.classList.toggle("faded", faded);
    },
    incident: (open) => {
      const want = open !== undefined && open > 0;
      const mine = ++asked;
      const go = () => {
        if (mine !== asked) return; // a newer reading came while his pictures were loading
        S.open = want;
        if (!want && !running()) {
          // resting (off screen, hidden) when the reading went old or the incident closed: he is under when the stage wakes
          S.beast = beastStart();
          settle();
        } else if (still()) settle();
        wake();
      };
      // he rises only once his pictures are in, so the rise is seen and not played as blanks
      if (want) void loadBeast().then(go);
      else go();
    },
  };
}
