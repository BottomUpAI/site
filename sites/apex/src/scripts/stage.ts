// What moves home's stage (HomeStage.astro; LOOK=chart): transforms only, one loop, and only while the stage is on screen and
// allowed to move. The poses are lib/stage.ts's; the readings (the clock's sky, the feeds' count of agents and incidents) come from
// scene.ts. Nothing is invented here: the kraken rises for an open incident the feed reported fresh, and for nothing else.
import { CLOUDS, DISC, MOON_DISC, moonShadow, openingW, STAGE_H, PARTS, ROWS, approach, beastPoses, beastStart, beastStep, beastTarget, bodyAt, cloudX, courseOf, flash, gullAt, newYorkClock, passAt, rowPose, shipRoll, sign, signSway, skyMix, STILL_P, type Pose } from "../lib/stage.ts";
import type { Sky } from "../lib/sky.ts";
import { footlight, hourOf, lightValues } from "../lib/depth-light.ts";

const KEY = "stage-paused";
const $ = (id: string) => document.getElementById(id);

export type Stage = {
  sky(sky: Sky): void;
  work(n: number | undefined, faded: boolean): void;
  /** `open`: incidents open in a fresh reading; undefined: no fresh reading (missing, old, or from another day): he stays under. */
  incident(open: number | undefined): void;
  /** Each minute: a stage at rest (reduced motion, paused) moves the passing ship in place. */
  tick(): void;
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
  const S = { at: undefined as number | undefined, ny: undefined as ReturnType<typeof newYorkClock> | undefined, nyAt: 0, setW: 0, shape: "", t: 0, last: 0, raf: 0, visible: true, hold: false, open: false, beast: beastStart(), P: 0, eyes: 0, su: 4, W: 100, loaded: false, wasStill: false };
  const still = () => reducedMq.matches || paused;
  const el = (id: string) => $(id);
  const rows = ROWS.map((r) => ({ r, e: el(`r-${r.id}`)! }));
  const parts = Object.fromEntries(PARTS.filter((p) => p.id !== "ship").map((p) => [p.id, el(`b-${p.id}`)!]));
  const ship = el("b-ship")!, eyes = el("b-eyes")!;
  const clouds = CLOUDS.map((_c, i) => el(`cloud${i}`)!);
  const signEl = el("sign")!;
  // the picture of the sign is the page's first sight: if it does not come (pictures off, a bad link), the real words show in its place
  const signPic = signEl.querySelector("img")!;
  const noPic = () => signEl.classList.add("nopic");
  if (signPic.complete && !signPic.naturalWidth) noPic();
  signPic.addEventListener("error", noPic);
  const gull = el("gull")!, flashEl = el("flash")!, sun = el("sun")!, moon = el("moon")!;

  // the passing ship rides a track at the horizon: her course is the night's (lib/stage.ts), her place is the New York clock's, so it is the same for everyone
  const pass = el("pass")!, setEl = stage.querySelector<HTMLElement>(".set")!;
  const place = () => {
    const ms = S.at ?? Date.now();
    if (!S.ny || Math.abs(ms - S.nyAt) > 30_000 || S.ny.sod + (ms - S.nyAt) / 1000 >= 86400) [S.ny, S.nyAt] = [newYorkClock(ms), ms];
    const c = courseOf(S.ny.day);
    const p = passAt(c, S.ny.sod + (ms - S.nyAt) / 1000);
    if (pass.hidden !== (p === undefined)) pass.hidden = p === undefined;
    if (p === undefined) return;
    const shape = `${S.ny.day}:${S.su}`;
    if (S.shape !== shape) [S.shape, pass.style.width, pass.style.bottom] = [shape, `${c.w * S.su}px`, `${c.y * S.su}px`];
    const w = c.w * S.su, x = (c.dir > 0 ? p : 1 - p) * (S.setW + w) - w;
    pass.style.transform = `translate3d(${x.toFixed(1)}px,0,0)${c.dir < 0 ? " scaleX(-1)" : ""}`;
  };

  // a hung board's wire and ring are its own children (HomeStage.astro): they move with it and stand in its plane, so the board is all that moves here
  const hung = [sun, moon, ...clouds, gull].map((b) => ({ b }));
  /** An inline style written only when it changes: a write of the same value every frame still costs a style pass. */
  const put = (e: HTMLElement, prop: "visibility" | "opacity", v: string) => {
    if (e.style[prop] !== v) e.style[prop] = v;
  };
  const tr = (e: HTMLElement, p: Pose, flip = false) => {
    e.style.transform = `translate3d(${(p[0] * S.su).toFixed(1)}px,${(-p[1] * S.su).toFixed(1)}px,0) rotate(${p[2].toFixed(2)}deg)${flip ? " scaleX(-1)" : ""}`;
  };
  const move = (h: (typeof hung)[number], dx: number, dy: number) => {
    h.b.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;
  };

  // what comes after the first screen (the beast's pictures, the dusk's and the night's) is asked for only once the set is up (opening.ts adds `up`), so it takes no bandwidth from the set
  const opened = () =>
    stage.classList.contains("up")
      ? Promise.resolve()
      : new Promise<void>((done) => {
          const watch = new MutationObserver(() => stage.classList.contains("up") && (watch.disconnect(), done()));
          watch.observe(stage, { attributes: true, attributeFilter: ["class"] });
          window.setTimeout(() => (watch.disconnect(), done()), 12_000); // if the opening's script never comes, the beast and the night are not held for ever
        });
  // Asks for a held picture, once: two that waited for the set may hold the same board, and the second finds nothing left to ask for.
  const ask = (i: HTMLImageElement) => {
    const held = i.dataset["srcset"];
    if (!held) return;
    i.srcset = held;
    delete i.dataset["srcset"];
  };
  // pictures of the beast come after the first screen, and only when an incident asks for him
  const loadBeast = async () => {
    if (S.loaded) return;
    S.loaded = true;
    await opened();
    const imgs = [...stage.querySelectorAll<HTMLImageElement>("img[data-srcset]")];
    imgs.forEach(ask);
    await Promise.race([Promise.all(imgs.map((i) => i.decode().catch(() => undefined))), new Promise((r) => win.setTimeout(r, 4000))]);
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
      put(e, "visibility", b.shown[id] ? "visible" : "hidden");
      // her wake and bow wave ride with her, level; the rest are the beast's
      tr(e, b.parts[id] ?? [sh[0], sh[1], 0], e.hasAttribute("data-flip"));
    }
    place();
    signEl.style.transform = quiet ? "" : `rotate(${signSway(t, false).toFixed(3)}deg)`;
    put(eyes, "visibility", S.eyes > 0.01 ? "visible" : "hidden");
    tr(eyes, [0, -9 * (1 - S.eyes), 0]);
    clouds.forEach((_c, i) => move(hung[2 + i]!, cloudX(i, t, quiet) * S.su, 0));
    const g = quiet ? null : gullAt(t, S.W);
    gull.hidden = !g;
    if (g) move(hung[2 + clouds.length]!, g.x * S.su, 2 * g.flap * S.su);
    const f = quiet ? 0 : flash(t, S.open);
    put(flashEl, "opacity", String(f * 0.28));
    const ps = S.P.toFixed(2);
    if (stage.dataset["p"] !== ps) stage.dataset["p"] = ps; // only when it changes: an attribute written every frame costs a style pass
  }

  const running = () => S.visible && !document.hidden && !still() && !S.hold;
  /** The least time between two drawn frames (ms): 60 and 90 Hz screens draw every second frame (30 and 45 a second), 120 Hz every third. The drift is by time, so half the frames look the same; a 60 Hz screen does half the style and layer work (80 % of a 4x-slowed phone's main thread, measured, went to this loop). */
  const FRAME_MS = 25;
  function frame(now: number): void {
    S.raf = 0;
    if (S.last && now - S.last < FRAME_MS) {
      if (running()) S.raf = win.requestAnimationFrame(frame);
      return;
    }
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
    const d = (e as CustomEvent<{ p: number; t: number; eyes?: number; at?: string }>).detail;
    if (!d || !Number.isFinite(d.p) || !Number.isFinite(d.t)) return;
    S.hold = true;
    if (d.at !== undefined) S.at = Date.parse(d.at);
    win.cancelAnimationFrame(S.raf);
    S.raf = 0;
    S.t = d.t;
    S.P = d.p;
    S.eyes = d.eyes ?? 0;
    void loadBeast().then(pose);
    pose();
  });
  const measure = () => {
    S.su = Math.min(stage.clientWidth / 100, 6.4);
    S.setW = setEl.offsetWidth;
    S.W = openingW(stage.clientWidth, S.su);
    pose();
    if (!lastSky) return;
    // The sun and the moon glide for a minute to each minute's place; to their place in a window of another size they go at once, or they would stand
    // for that minute where the old window had them, out of sight in a narrower one.
    stage.classList.add("resizing");
    setSky(lastSky);
    void sun.offsetWidth; // the new place is taken with no glide before the glide is given back
    stage.classList.remove("resizing");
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
  const matrices: Record<string, Element | null> = {};
  let first = true;
  const setSky = (sky: Sky) => {
    lastSky = sky;
    for (const [k, v] of Object.entries(sky.vars)) root.style.setProperty(k, v);
    // the light by depth: each board's colour matrix for the hour (only what changed is written: a write costs the board a new raster)
    const hr = hourOf(sky);
    for (const [id, v] of Object.entries(lightValues(hr))) {
      const m = id in matrices ? matrices[id] : (matrices[id] = document.querySelector(`#lf-${id} feColorMatrix`));
      if (m && m.getAttribute("values") !== v) m.setAttribute("values", v);
    }
    root.style.setProperty("--foot", footlight(hr).toFixed(3));
    // The dusk and the night come over the day's backdrop as the sun goes down: each stands at its share (a fade of a few degrees), and is fetched only when its share is above nothing.
    const mix = skyMix(sky.alt);
    for (const [k, v] of [["sky-dusk", mix.dusk], ["sky-night", mix.night]] as const) {
      const boards = [...(el(k)?.querySelectorAll<HTMLImageElement>("img[data-srcset]") ?? [])];
      const set = () => root.style.setProperty(`--${k}`, (lastSky ? skyMix(lastSky.alt)[k === "sky-dusk" ? "dusk" : "night"] : v).toFixed(3));
      if (v > 0 && boards.length) {
        void opened().then(() => {
          boards.forEach(ask);
          return Promise.all(boards.map((b) => b.decode().catch(() => undefined)));
        }).then(() => {
          void el(k)!.offsetWidth; // let it stand a frame at nothing, so it comes in as a fade and does not pop
          set();
        });
      } else set();
    }
    // the sun and the moon hang at the height of their true altitude (bodyAt). The sun sets behind the sea. A moon that is not up fades out where it hangs
    // (with its wire and ring) and is not drawn down in view; it is put behind the sea only until it has first been up.
    const place = (e: HTMLElement, x: number, alt: number, disc: readonly [number, number]) => {
      const w = e.offsetWidth;
      const p = bodyAt({ x, alt }, S.W, w / S.su / 2);
      e.style.transform = `translate3d(${(((p.x * S.W) / 100) * S.su - w * disc[0]).toFixed(1)}px,${((STAGE_H - p.y) * S.su - w * disc[1]).toFixed(1)}px,0)`;
    };
    place(sun, sky.sun.x, sky.sun.alt, DISC.sun);
    moon.hidden = false;
    if (sky.moon.visible) {
      place(moon, sky.moon.x, sky.moon.alt, DISC.moon);
      moon.dataset["placed"] = "1";
    } else if (!moon.dataset["placed"]) place(moon, sky.moon.x, -12, DISC.moon);
    moon.style.opacity = sky.moon.visible ? (0.78 + 0.22 * sky.night).toFixed(2) : "0"; // paler against a day sky
    $("moon-dark")?.setAttribute("d", moonShadow(sky.moon.lit, sky.moon.waxing, MOON_DISC.r));
    if (first) {
      first = false;
      settled();
    }
  };
  measure();
  wake();
  // `ready`: every board is in its place (the first sky has stood the sun, the moon and the clouds). The opening waits for it (opening.ts); the glides of the sun and the moon begin after it.
  // (A script that comes after the curtains have parted, on a slow line, finds the hung boards lifted out of sight by the style, and they are lowered on their wires once it has placed them: stage.css.)
  win.setTimeout(() => stage.classList.add("ready"), 3000); // if no sky ever comes, the stage is not held for ever
  // The curtains part on `ready` (opening.ts), so the boards must have been drawn in their places, and have stood there a beat, before it. 50 ms after the script wrote them was too soon: with the house already in
  // (a second visit, a late stylesheet) `up` followed within 80 ms, and the last frame 80 ms before the reveal (what the specs compare with) still had the sun at the stage's corner. It was hidden then (under the lights), so
  // this is not seen on screen; but a board is to stand where it will stand before the curtains move, not be written while they do.
  const STAND_MS = 100;
  const settled = () => {
    win.requestAnimationFrame(() => win.setTimeout(() => stage.classList.add("ready"), STAND_MS));
    win.setTimeout(() => stage.classList.add("glide"), 6000); // the sun and the moon glide to each minute's place only once any lowering is over
  };

  return {
    sky: setSky,
    tick: () => still() && place(),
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
