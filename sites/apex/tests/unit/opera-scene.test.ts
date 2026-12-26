// The first piece's scene, as a pure function of its clock: ported from the private prototype's tests (research/prototypes/opera/tests/snuffer.test.mjs
// in the small-council repository), with the site's modules. Left out: the words against the prototype's markdown (here script.json is the one
// source, and opera-script.test.ts holds the cards to it).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { CALL, BOWS } from "../../src/opera/pieces/put-out-by-his-own-hand/call.js";
import { sweeperZ } from "../../src/opera/pieces/put-out-by-his-own-hand/act2.js";
import snuffer, { boards, DROP, CARDS, STILLS, CUES, END, FEET, CLIP, PEEP, seg, fall, frame, cardAt, backTo } from "../../src/opera/pieces/put-out-by-his-own-hand/snuffer.js";
import { FALL, CUTS, SWITCH } from "../../src/opera/pieces/put-out-by-his-own-hand/stage.js";
import { stageNoise } from "../../src/opera/engine/noise.js";

type Pose = number[] | null;
type Frame = { P: Record<string, Pose>; E: { dim: number; lights: [number, number, number][]; glows: unknown[] } & Record<string, number> };
const F = frame as unknown as (t: number, o?: { cut?: string; still?: boolean }) => Frame;
const C = CARDS as { id: string; in: number; out: number }[];
const cuts = Object.keys(CUTS) as (keyof typeof CUTS)[];
const json = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as Record<string, unknown>;

test("the clock is the only state: the same second gives the same stage, in every cut", () => {
  for (const cut of cuts) for (const t of [0, 7, 31, 44.3, 49, 58, 64.5, 110, 160, END]) expect(F(t, { cut }), `${cut} ${t}`).toEqual(F(t, { cut }));
});

test("cards come down and go up on their cords: never two at once, nothing shown before the first", () => {
  expect(cardAt(0)).toBeNull();
  const c = cardAt(C[0]!.in + 1)!;
  expect(c.c.id).toBe("c1");
  expect(c.p).toBe(1);
  for (let t = 0; t < END; t += 0.05) expect(C.filter((x) => t >= x.in && t < x.out + 0.45).length, `two cards at ${t.toFixed(2)}`).toBeLessThanOrEqual(1);
});

test("back one line: never forward; running, to just before the line on show (or the one before if it has only just come down); held, to the line already down", () => {
  for (let t = 0; t < END; t += 0.37) expect(backTo(t) < t || t === 0, `at ${t}`).toBe(true);
  expect(backTo(C[2]!.in + 4)).toBeCloseTo(C[2]!.in - 0.7, 9);
  expect(backTo(C[2]!.in + 0.6)).toBeCloseTo(C[1]!.in - 0.7, 9);
  expect(backTo(1)).toBe(0);
  expect(backTo(C[4]!.in + 5, true)).toBeCloseTo(C[4]!.in + 1, 9);
  for (const t of [12, 40, 55, 120, 170]) { const b = backTo(t, true), at = cardAt(b); expect(at && at.p, `held back from ${t} shows its card`).toBe(1); }
  expect(backTo(END)).toBeLessThan(C.at(-1)!.in);
});

test("every number is finite and every board sits on the plate at every tenth of a second, running and still", () => {
  for (const still of [false, true]) for (let t = 0; t <= END + 0.01; t += 0.1) {
    const { P, E } = F(t, { still });
    for (const [id, v] of Object.entries(P)) if (v) { expect(v.slice(0, 3).every(Number.isFinite), `${id} at ${t}`).toBe(true); expect(v[0]! > -200 && v[0]! < 1300, `${id} x ${v[0]} at ${t}`).toBe(true); }
    for (const k of ["dim", "glowC", "glowW", "glowM", "smoke"]) expect(E[k]! >= 0 && E[k]! <= 1, `${k} at ${t}`).toBe(true);
  }
});

test("the whole play in every cut: finite and on the plate, the dark between 0 and 1, every light finite", () => {
  for (const cut of cuts) for (let t = 0; t <= END; t += 0.1) {
    const { P, E } = F(t, { cut });
    for (const [id, v] of Object.entries(P)) if (v) expect(v.every((x) => Number.isFinite(x)) && Math.abs(v[0]!) < 3000 && Math.abs(v[1]!) < 3000, `${cut} ${id} at ${t}`).toBe(true);
    expect(E.dim >= 0 && E.dim <= 1, `${cut} dim ${t}`).toBe(true);
    for (const [x, y, r] of E.lights) expect(Number.isFinite(x + y + r), `${cut} light ${t}`).toBe(true);
  }
});

test("no pops: a board never jumps more than it could move in a frame (50 units in 0.02 s), but at the changeover behind the curtain", () => {
  const ids = Object.keys(F(0).P), jump: Record<string, { d: number; t: number }> = {};
  for (let t = 0.02; t < END; t += 0.02) {
    if (Math.abs(t - SWITCH) < 0.03 || Math.abs(t - CALL) < 0.03) continue; // the two changeovers, each behind a shut curtain (below)
    const a = F(t - 0.02).P, b = F(t).P;
    for (const id of ids) { const p = a[id], q = b[id]; if (!p || !q) continue; const d = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!); if (d > (jump[id]?.d ?? 0)) jump[id] = { d, t }; }
  }
  for (const [id, j] of Object.entries(jump)) expect(j.d, `${id} jumps ${j.d.toFixed(1)} units at ${j.t.toFixed(2)}`).toBeLessThan(50);
});

test("nothing appears or vanishes in plain sight: only in the dark, behind the curtain, past a wing or off the top", () => {
  const bad: string[] = [];
  for (const cut of cuts) {
    const v = CUTS[cut].view as [number, number, number, number]; let prev = F(0, { cut });
    for (let t = 0.02; t <= END; t += 0.02) {
      const f = F(t, { cut });
      for (const id of Object.keys(f.P)) {
        const a = prev.P[id], b = f.P[id]; if (!!a === !!b) continue; const at = (a || b)!;
        // the two faces of a leaf change over edge-on; flame and smoke swap in one place; the collar card goes below the floor; a flame grows from nothing
        if (/^k[0-3T][lr][io]$/.test(id) || (["flame", "smoke"].includes(id) && (Math.abs(f.P["flame"]?.[0]! - f.P["smoke"]?.[0]!) < 5 || (prev.P["flame"] && f.P["smoke"]))) || id === "card" || (at[3] !== undefined && at[3] < 0.3 && /f$/.test(id))) continue;
        const hidden = f.E.dim >= 0.6 || f.E["curtain"]! >= 1 || at[0]! < v[0] - 140 || at[0]! > v[1] + 25 || at[1]! < v[2] || at[1]! > 1500;
        if (!hidden) bad.push(`${cut} ${id} ${b ? "appears" : "vanishes"}`);
      }
      prev = f;
    }
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("the drop: the platform falls after the line is let go, no further than the floor lets it, and is drawn up again part way on the same line", () => {
  expect(fall(0)).toBe(0);
  expect(fall(DROP - 0.1)).toBe(0);
  expect(fall(DROP + 0.6) > 100 && fall(DROP + 0.6) < FALL).toBe(true);
  expect(fall(DROP + 0.9)).toBeCloseTo(FALL, 6);
  let prev = 0; for (let t = DROP; t < DROP + 0.8; t += 0.01) { expect(fall(t)).toBeGreaterThanOrEqual(prev); prev = fall(t); }
  expect(fall(DROP + 3.2)).toBeCloseTo(150, 6);
  expect(F(DROP + 0.9).P["apprentice"]![1]! - FEET).toBeGreaterThanOrEqual(FALL - 1e-6);
  expect(F(DROP + 0.9).P["apprentice"]![1]! - 300 * CUTS.mid.fs, "the whole figure is below the floor line").toBeGreaterThanOrEqual(CLIP);
});

test("the hand lets go: the weight rises as the figure falls (one line over one pulley), and the hand is gone before he lands", () => {
  const y = (t: number) => F(t).P["weight"]![1]!;
  expect(y(DROP - 0.1) - y(DROP + 0.9)).toBeCloseTo(FALL, 6);
  expect(F(DROP - 1).P["hand"], "the hand holds the line before the drop").toBeTruthy();
  expect(F(DROP + 0.3).P["hand"], "the hand has let go").toBeFalsy();
});

test("the candle goes out when the cone comes down; the dark follows and the smoke curls", () => {
  expect(F(40).P["flame"]).toBeTruthy();
  expect(F(DROP + 1).P["flame"]).toBeNull();
  expect(F(40).E.dim <= 0.4 && F(DROP + 2).E.dim > 0.6).toBe(true);
  expect(F(40).E["glowC"]! > 0.7 && F(DROP + 2).E["glowC"] === 0).toBe(true);
  expect(F(DROP + 1.5).E["smoke"]).toBeGreaterThan(0.3);
  expect(F(DROP + 1.0).P["snuffer"]![2]).toBeLessThan(-8);
  expect(F(10).P["snuffer"]![2] === 0).toBe(true);
});

test("the shutters: three, shut one at a time, the right-hand first, and none opened again", () => {
  const sh = (t: number) => PEEP.map((_: number, i: number) => F(t).P["shutter" + i]![1]!);
  expect(sh(29)).toEqual([1315, 1315, 1315]);
  expect(sh(30.5)[2]! < 1315 && sh(30.5)[1] === 1315 && sh(30.5)[0] === 1315).toBe(true);
  for (const t of [35, 46, 52, 58]) expect(sh(t)).toEqual([1235, 1235, 1235]);
  expect((CUES as { k: string }[]).filter((c) => c.k === "clack").length).toBeGreaterThanOrEqual(3);
});

test("the card goes with the collar, comes off in the Warden's hand and ends in the drawer, the drawer shut", () => {
  const c = (t: number) => F(t).P["card"];
  expect(Math.abs(c(10)![0]! - (530 - 4))).toBeLessThan(1);
  expect(c(DROP + 1)).toBeNull();
  expect(c(55)![0]).not.toBe(c(52)![0]);
  expect(Math.abs(c(59)![0]! - 745)).toBeLessThan(2);
  expect(F(59).P["drawer"]![3]).toBeCloseTo(1, 6);
});

describe("the stills", () => {
  test("in order, inside the play, and a still for every card, with that card down", () => {
    expect(STILLS).toEqual([...STILLS].sort((a: number, b: number) => a - b));
    expect(STILLS.every((t: number) => t >= 0 && t <= END)).toBe(true);
    for (const c of C) {
      const t = STILLS.find((s: number) => s >= c.in + 0.6 && s <= c.out);
      expect(t, `no still shows ${c.id}`).toBeDefined();
      expect(cardAt(t)!.c.id).toBe(c.id);
    }
  });
  test("a walker in a still does not bob", () => {
    expect(F(1.8, { still: true }).P["warden"]![2]).toBe(0);
  });
});

test("the interval is a real curtain: shut between the acts, open at the start and through Act II; the acts change over behind it", () => {
  expect(F(0).E["curtain"]).toBe(0);
  expect(F(62.5).E["curtain"]).toBe(1);
  expect(F(66).E["curtain"]).toBe(1);
  expect(F(75).E["curtain"]).toBe(0);
  expect(F(180).E["curtain"]).toBe(0);
  expect(SWITCH > 62.5 && SWITCH < 68).toBe(true);
});

test("Act II: the flats fold open into four cabins, a candle in each, and the tin comes down on its thread", () => {
  const P = F(125, { cut: "wide" }).P;
  expect(Object.keys(P).filter((k) => /^k\d/.test(k) && P[k]).length).toBeGreaterThanOrEqual(20);
  expect(F(125, { cut: "wide" }).E.glows.length).toBeGreaterThanOrEqual(4);
  expect(F(163, { cut: "wide" }).P["tin"]![1]).toBeGreaterThan(F(161.8, { cut: "wide" }).P["tin"]![1]!);
});

test("Act II's drop: once he is down and the loft is struck, nothing of the Apprentice, the ladder or the trap is on the stage", () => {
  for (const cut of cuts) for (const t of [106, 130, 170, CALL - 0.1]) for (const id of ["apprentice", "apprenticeH", "ladder", "platform", "slot"]) expect(F(t, { cut }).P[id], `${cut} ${id} at ${t}`).toBeNull();
  for (const cut of cuts) expect(F(91, { cut }).P["apprentice"]![1]! - 300 * CUTS[cut].fl).toBeGreaterThanOrEqual(CLIP - 1);
});

test("Again and Back restore Act I: the flat, the easel and the platform stand at the start, and Act II has struck them", () => {
  for (const cut of cuts) for (const id of ["flat", "easel", "platform"]) {
    expect(F(5, { cut }).P[id], `${id} at 5`).toBeTruthy();
    expect(F(110, { cut }).P[id], `${id} in Act II`).toBeNull();
    // going back from Act II to a line of Act I stands them again
    expect(F(backTo(C[3]!.in + 3), { cut }).P[id], `${id} after Back`).toBeTruthy();
  }
});

test("the noises are in time order, inside the play, and silent until asked for", () => {
  const ts = (CUES as { t: number }[]).map((c) => c.t);
  expect(ts).toEqual([...ts].sort((a, b) => a - b));
  expect(ts.every((t) => t <= END)).toBe(true);
  expect(() => stageNoise("clack")).not.toThrow();
});

test("every board the scene stands has its picture, every id once, and every board the clock poses is one of them", () => {
  const man = { ...json("../../src/opera/engine/art/manifest.json"), ...json("../../src/opera/pieces/put-out-by-his-own-hand/art/manifest.json") };
  const s = snuffer({ t: 0, playing: false }) as { pieces: { id: string; art?: string }[] };
  const ids = s.pieces.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const p of s.pieces) if (p.art) expect(man[p.art], `no picture ${p.art} for ${p.id}`).toBeDefined();
  for (const id of Object.keys(F(10).P)) expect(ids, `frame poses ${id}`).toContain(id);
});

test("seg eases between keys and walks evenly on a walk key", () => {
  const k = [[0, 0], [2, 10, "l"], [4, 20]];
  expect(seg(k, 1).v[0]).toBe(5);
  expect(seg(k, 1).walk).toBe(true);
  expect(seg(k, 3).v[0]).toBe(15);
  expect(seg(k, 3).walk).toBe(false);
  expect(seg(k, 9).v[0]).toBe(20);
});

// (ported from the prototype, small-council 437ae991: z-index 26.5 is dropped by a browser, and the board falls to the back)
const B = boards as unknown as (cut: string) => { id: string; z: number; at: number[]; w: number }[];
test("every board has a whole layer (the Doubter played a night without a head)", () => {
  for (const cut of cuts) for (const b of B(cut)) expect(Number.isInteger(b.z), `${cut}: ${b.id} at ${b.z}`).toBe(true);
});
test("a head is in front of its own body, and the Sweeper and his broom are in front of the doorway he stands in", () => {
  for (const cut of cuts) {
    const bs = B(cut), over = (a: string, b: string) => { const i = bs.findIndex((x) => x.id === a), j = bs.findIndex((x) => x.id === b); expect(i >= 0 && j >= 0, `${a} and ${b} are boards`).toBe(true); expect(bs[i]!.z > bs[j]!.z || (bs[i]!.z === bs[j]!.z && i > j), `${cut}: ${a} over ${b}`).toBe(true); };
    over("doubterH", "doubter"); over("apprenticeH", "apprentice"); over("sweeper", "doorframe"); over("broom", "sweeper");
  }
});
test("the Sweeper is clear of the stone wall whenever a line of his is up, in every cut", () => {
  const script = json("../../src/opera/pieces/put-out-by-his-own-hand/script.json") as { acts: { items: { id?: string; who?: string }[] }[] };
  const ids = new Set(script.acts.flatMap((a) => a.items).filter((l) => l.who === "sweeper").map((l) => l.id));
  const his = C.filter((c) => ids.has(c.id)); expect(his.length).toBeGreaterThan(0);
  for (const cut of cuts) {
    const wall = B(cut).find((b) => b.id === "flat")!, edge = wall.at[0]! + wall.w / 2;
    for (const c of his) { const x = F((c.in + c.out) / 2, { cut }).P["sweeper"]![0]!; expect(x >= edge + 20, `${cut} ${c.id}: his face at ${Math.round(x)}, the wall's edge at ${Math.round(edge)}`).toBe(true); }
  }
});
test("the play ends as a play does: the curtain shuts, the house lights come up, the company bows, and it shuts for good", () => {
  const E = (t: number) => F(t).E as Record<string, number>;
  for (const t of [CALL - 0.05, CALL, CALL + 0.05]) expect(E(t)["curtain"], `the changeover at ${t}`).toBe(1);
  expect(E(180)["house"]).toBe(0);
  expect(E(BOWS[0]!)["curtain"]).toBe(0); expect(E(BOWS[0]!)["house"]).toBe(1); expect(E(BOWS[0]!)["dim"]).toBeLessThan(0.1);
  expect(E(END)["curtain"]).toBe(1); expect(E(END)["house"]).toBe(1);
});
test("the whole company is on for the call, inside the frame, in every cut, and every one of them bows toward the middle", () => {
  for (const cut of cuts) {
    const v = CUTS[cut].view as [number, number, number, number], up = F(BOWS[0]!, { cut }).P, down = F(BOWS[0]! + 0.8, { cut }).P, mid = (v[0] + v[1]) / 2;
    for (const id of ["doubter", "sweeper", "apprentice", "househand", "warden"]) {
      const p = up[id]!, q = down[id]!; expect(p, `${cut} ${id}`).toBeTruthy();
      expect(p[0]! - 50 * p[3]! > v[0] && p[0]! + 50 * p[3]! < v[1], `${cut} ${id} at ${p[0]}`).toBe(true);
      expect(p[2]).toBeCloseTo(0, 6); expect(p[0]! < mid - 1 ? q[2]! > 5 : p[0]! > mid + 1 ? q[2]! < -5 : down["apprenticeH"]![2]! < -10, `${cut} ${id} bows`).toBe(true);
    }
  }
});
// Nathan, Dec 26: the ropes of the right-hand cabin went behind the window, and the Sweeper went about the door and its frame as no one could
test("the window is in the back wall: every board but the cock is in front of it", () => {
  for (const cut of cuts) { const bs = B(cut) as unknown as { id: string; z: number; clip?: boolean }[], w = bs.find((b) => b.id === "windowframe")!.z; for (const b of bs) if (!b.clip && !["windowframe", "cock"].includes(b.id)) expect(b.z, `${cut}: ${b.id}`).toBeGreaterThan(w); }
});
test("the door opens toward the house: the Sweeper passes in front of its leaf, and it shuts over him only when he is back in", () => {
  for (const cut of cuts) {
    const bs = B(cut), z = (id: string) => bs.find((b) => b.id === id)!.z, leaf = z("doorleaf");
    expect(leaf).toBeGreaterThan(z("doorframe")); expect(z("hand2")).toBeGreaterThan(leaf); expect(z("sweeper")).toBeGreaterThan(z("hand2"));
    for (let t = 70; t < 88; t += 0.1) {
      const P = F(t, { cut }).P, x = P["sweeper"]![0]!, home = F(70, { cut }).P["sweeper"]![0]!;
      if (Math.abs(x - home) > 0.5) expect(Number(sweeperZ(t)), `${cut} at ${t.toFixed(1)}, out of the door`).toBeGreaterThan(leaf);
      if (P["doorleaf"]![4]! > 0.5) expect(Number(sweeperZ(t)), `${cut} at ${t.toFixed(1)}, the door shutting`).toBeLessThan(leaf);
      expect(Number(sweeperZ(t))).toBeGreaterThan(z("doorframe"));
    }
  }
});
