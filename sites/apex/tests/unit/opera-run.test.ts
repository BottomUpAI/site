// The player's one rule for whether the play runs, draws and sounds (src/opera/player/run.js).
import { expect, test } from "vitest";
import { decide } from "../../src/opera/player/run.js";

const base = { held: false, credits: false, hidden: false, out: false, ended: false, sound: true };

test("the play runs, draws and sounds only when nothing holds it", () => {
  expect(decide(base)).toEqual({ playing: true, frames: true, audible: true });
  for (const k of ["held", "credits", "out", "ended"] as const) expect(decide({ ...base, [k]: true }), k).toEqual({ playing: false, frames: false, audible: false });
  expect(decide({ ...base, hidden: true })).toEqual({ playing: true, frames: false, audible: false });
  expect(decide({ ...base, sound: false }).audible).toBe(false);
});

test("Again with Sound pressed is heard (the end no longer holds it); Again out of sight neither plays nor sounds", () => {
  const again = { ...base, ended: false };
  expect(decide(again).audible).toBe(true);
  expect(decide({ ...again, out: true })).toEqual({ playing: false, frames: false, audible: false });
});

test("Credits closed with the set out of view, or Back from the end out of view: stopped while out, and runs again when it is back (not left under Hold)", () => {
  const closedOut = { ...base, credits: false, out: true };
  expect(decide(closedOut).playing).toBe(false);
  expect(decide({ ...closedOut, out: false }).playing).toBe(true);
  expect(decide({ ...base, ended: false, out: true }).playing).toBe(false);
  expect(decide({ ...base, ended: false, out: false }).playing).toBe(true);
});

test("every way the player stops or goes asks the one rule", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../src/opera/player/player.js", import.meta.url), "utf8");
  expect(src).not.toMatch(/S\.playing = (true|false|!|wasPlaying)/); // only apply() sets it (and the scene, at the end)
  expect(src).not.toMatch(/paused|wasPlaying/);
  for (const k of ["dlg.onclose = () => { apply();", "observe(T.box)", "visibilitychange', () => { if (!T.box.isConnected) return; apply();"]) expect(src).toContain(k);
});

test("a board or sheet that fails is a failed start: the loaders reject, and the entry says so once in its status line", async () => {
  const { readFileSync } = await import("node:fs");
  const player = readFileSync(new URL("../../src/opera/player/player.js", import.meta.url), "utf8"), entry = readFileSync(new URL("../../src/opera/player/entry.js", import.meta.url), "utf8");
  expect(player).not.toMatch(/onerror = ok/);
  expect(entry).toContain('status.textContent = "The stage did not load. Press Begin to try again.";');
});

test("with no container range queries (older Safari) one poster still shows: the mid one, unless a query hides it", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../../src/opera/player/page.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const plain = css.replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ""); // what a browser without them reads
  expect(plain).toMatch(/\.op-poster > \[data-cut="mid"\] \{ display: block; \}/);
  expect(plain).not.toMatch(/data-cut="(narrow|wide)"\] \{ display: block/);
  for (const q of css.match(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g)!) expect(q, q).toMatch(/data-cut="mid"\] \{ display: none; \}/); // each query that shows another hides the mid
});
