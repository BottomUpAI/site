// The stage's rules (src/lib/stage.ts): pure functions, no DOM. The look is held by the browser tests (tests/e2e/stage.spec.ts).
import { describe, expect, test } from "vitest";
import { approach, beastPoses, beastStart, beastStep, beastTarget, bodyAt, cloudX, flash, gullAt, moonShadow, ROWS, PARTS, RISE_S, rowPose, shipRoll, sign, skyBoard, SINK_S, STAGES, stageAt } from "../../src/lib/stage.ts";

describe("the beast", () => {
  test("he rises only for an open incident: once, then to his eyes while it stays open, and goes when it closes", () => {
    let b = beastStart();
    b = beastStep(b, false, 1000);
    expect(b.mode).toBe("down");
    b = beastStep(b, true, 2000);
    expect(b.mode).toBe("up");
    expect(beastTarget(b)).toBe(1);
    b = beastStep(b, true, 2000 + 5000);
    expect(b.mode).toBe("up");
    b = beastStep(b, true, 2000 + 9001);
    expect(b.mode).toBe("watch");
    expect(beastTarget(b)).toBe(0);
    b = beastStep(b, true, 60000);
    expect(b.mode).toBe("watch"); // no second rising while the same incident stays open
    b = beastStep(b, false, 61000);
    expect(b.mode).toBe("down");
    b = beastStep(b, true, 62000);
    expect(b.mode).toBe("up"); // a later incident calls him again
  });
  test("the pace: up in 5.5 s, down in 2.4 s", () => {
    let v = 0;
    for (let t = 0; t < RISE_S - 0.05; t += 0.05) v = approach(v, 1, 0.05);
    expect(v).toBeGreaterThan(0.95);
    expect(v).toBeLessThan(1.0001);
    for (let t = 0; t < SINK_S + 0.06; t += 0.05) v = approach(v, 0, 0.05);
    expect(v).toBe(0);
  });
  test("the sequence is in order: churn, arm, head, grip, sailor, look", () => {
    const order = ["churn", "arm", "head", "grip", "sailor", "look"] as const;
    for (let i = 1; i < order.length; i++) expect(STAGES[order[i]!][0]).toBeGreaterThanOrEqual(STAGES[order[i - 1]!][0]);
    expect(stageAt(0, "head")).toBe(0);
    expect(stageAt(1, "look")).toBe(1);
  });
  test("under the sea nothing of him is shown, and every board moves only as a rigid board does (slide and tilt: a pose is three numbers)", () => {
    const down = beastPoses(0, 3, false);
    expect(Object.entries(down.shown).filter(([id]) => id !== "wake" && id !== "bow" && id !== "churn-curl").some(([, on]) => on)).toBe(false); // her own wake and bow are the ship's; the ripple is the idle sign
    for (const P of [0, 0.2, 0.5, 0.7, 0.9, 1]) for (const p of Object.values(beastPoses(P, 1.7, false).parts)) expect(p.every(Number.isFinite) && p.length === 3).toBe(true);
  });
  test("the sailor is one board, carried by the arm: it moves with the coil and has no pose of its own to swap", () => {
    expect(PARTS.filter((p) => p.art.startsWith("sailor")).map((p) => p.art)).toEqual(["sailor-held"]);
    for (const P of [0.7, 0.8, 1]) {
      const k = beastPoses(P, 0, true).parts;
      expect(k["sailor"]![1]).toBe(k["coil-back"]![1]);
    }
  });
  test("no picture swaps in view: every part has one picture, and only one face", () => {
    expect(PARTS.filter((p) => p.art.startsWith("head")).length).toBe(1);
  });
  test("a few arms at once, not eleven", () => {
    expect(PARTS.filter((p) => /^(curl|grip|coil|arm)/.test(p.art)).length).toBeLessThanOrEqual(5);
  });
  test("the still pose with nothing moving is the same every time", () => {
    expect(beastPoses(0.9, 0, true)).toEqual(beastPoses(0.9, 99, true));
  });
  test("with no incident the sign of him is small and rare: a ripple that is off most of the time", () => {
    let on = 0;
    for (let t = 0; t < 830; t += 0.5) if (sign(t) > 0) on++;
    expect(on / 1660).toBeLessThan(0.1);
    for (let t = 0; t < 200; t += 0.1) expect(sign(t)).toBeLessThanOrEqual(1);
  });
});

describe("the set", () => {
  test("every row has its own crest height and its own cam: no two read as the same board", () => {
    expect(new Set(ROWS.map((r) => r.top)).size).toBe(ROWS.length);
    expect(new Set(ROWS.map((r) => r.cam.join())).size).toBe(ROWS.length);
    expect(new Set(ROWS.map((r) => r.art)).size).toBe(ROWS.length);
  });
  test("small behind, large in front: the rows come down the stage as they come forward", () => {
    const sorted = ROWS.filter((r) => r.id !== "surf").sort((a, b) => a.z - b.z); // the line of surf lies on the stones, above the calm water it stands in
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]!.top).toBeLessThanOrEqual(sorted[i - 1]!.top);
  });
  test("a still stage has still rows; a moving one stays within a few u", () => {
    for (const r of ROWS) {
      expect(rowPose(r, 5, true)).toEqual([0, 0, 0]);
      for (let t = 0; t < 120; t += 0.7) expect(Math.abs(rowPose(r, t, false)[0])).toBeLessThanOrEqual(5);
    }
    for (let t = 0; t < 60; t += 0.5) expect(Math.abs(shipRoll(t, 1, false)[2])).toBeLessThanOrEqual(5.2);
  });
  test("the clouds drift slowly along their wires and stay within the set's wings; the gull is out for a short while and the flash only for an incident", () => {
    for (let t = 0; t < 600; t += 3) for (const i of [0, 1, 2]) expect(Math.abs(cloudX(i, t, false))).toBeLessThanOrEqual(8);
    expect(cloudX(0, 50, true)).toBe(0);
    let out = 0;
    for (let t = 0; t < 970; t += 1) if (gullAt(t)) out++;
    expect(out / 970).toBeLessThan(0.45);
    for (let t = 0; t < 100; t += 0.05) expect(flash(t, false)).toBe(0);
  });
});

describe("the hour", () => {
  test("a backdrop for each light: day above 6 degrees, dusk to -9, night below", () => {
    expect([skyBoard(40), skyBoard(2), skyBoard(-5), skyBoard(-20)]).toEqual(["sky-day", "sky-dusk", "sky-dusk", "sky-night"]);
  });
  test("the sun and the moon stay on the stage and go behind the sea when they set", () => {
    const hi = bodyAt({ x: 195, y: 60 }), lo = bodyAt({ x: 195, y: 262 });
    expect(hi.y).toBeGreaterThan(lo.y);
    expect(bodyAt({ x: -400, y: 0 }).x).toBeGreaterThanOrEqual(6);
    expect(bodyAt({ x: 900, y: 0 }).y).toBeLessThanOrEqual(102);
  });
  test("the moon's dark part is a closed shape for any phase", () => {
    for (const lit of [0.04, 0.25, 0.5, 0.75, 0.99]) for (const waxing of [true, false]) expect(moonShadow(lit, waxing, 11)).toMatch(/^M0 -11A11 11 0 0 [01] 0 11A[\d.]+ 11 0 0 [01] 0 -11$/);
  });
});
