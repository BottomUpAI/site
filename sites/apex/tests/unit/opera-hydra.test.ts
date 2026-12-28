// The second piece's scene, as a pure function of its clock, held to its script.json: the cards, the reading pace, the end of the play (curtain, house lights, a bow, a last card),
// every speaker whole and facing, nothing popping, boards at their depths. Ported in part from the private prototype's tests (small-council, research/prototypes/opera/tests/hydra.test.mjs).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import scene from "../../src/opera/pieces/the-hydra-of-the-rookery-stair/scene.js";
import { hPlay, hBoards, hCardAt, hBackTo, hLay, hReadFor, HM, HCARDS, HSTILLS, HCUES, HEND, HL, HT, MOUTHS } from "../../src/opera/pieces/the-hydra-of-the-rookery-stair/hydra.js";
import { CUTS, FEET } from "../../src/opera/pieces/the-hydra-of-the-rookery-stair/stage.js";
import { stageNoise } from "../../src/opera/engine/noise.js";

type Pose = number[] | null;
interface Item { id?: string; d?: string; who?: string; card?: string; text?: string }
const F = hPlay as unknown as (t: number, o?: { cut?: string; still?: boolean }) => { P: Record<string, Pose>; E: Record<string, any> };
const C = HCARDS as { id: string; in: number; out: number }[];
const cuts = Object.keys(CUTS);
const script = JSON.parse(readFileSync(new URL("../../src/opera/pieces/the-hydra-of-the-rookery-stair/script.json", import.meta.url), "utf8")) as { persons: { id: string }[]; acts: { items: Item[] }[] };
const lines = script.acts.flatMap((a) => a.items).filter((i) => i.id !== undefined);

describe("the script and the cards", () => {
  test("a card for every line, in the script's order; each speaker a person of the play; nothing but id, in, out on a card", () => {
    expect(C.map((c) => c.id)).toEqual(lines.map((l) => l.id));
    for (const l of lines) { expect(l.text, l.id).toBeTruthy(); if (l.who) expect(script.persons.map((p) => p.id)).toContain(l.who); }
    for (const c of C) expect(Object.keys(c).sort()).toEqual(["id", "in", "out"]);
  });
  test("pace: each card stays at least its reading time, the next waits until the last has gone up, the last card is Finis and stays to the end", () => {
    const by = new Map(lines.map((l) => [l.id, l]));
    C.forEach((c, i) => {
      expect(c.out - c.in, c.id).toBeGreaterThanOrEqual(hReadFor(by.get(c.id)!.text!) - 1e-9);
      if (i) expect(c.in, c.id).toBeGreaterThanOrEqual(C[i - 1]!.out + 0.45 - 1e-9);
    });
    expect(C.at(-1)!.id).toBe("fin");
    expect(C.at(-1)!.out).toBe(HEND);
    expect(HEND).toBe(scene.end);
  });
  test("Rook's correction: the Keeper reads the flag wrongly, and someone asks; he does not find it unprompted", () => {
    const order = lines.map((l) => l.id!), t = (id: string) => lines.find((l) => l.id === id)!.text!;
    expect(order.indexOf("e6")).toBeLessThan(order.indexOf("e12"));
    expect(t("e6")).toBe("Say more.");
    expect(t("e4")).toMatch(/Gone stale, I take it/);
  });
  test("back, stills and cues are in order and inside the play; every cue has a sound", () => {
    for (let t = 0; t < HEND; t += 0.37) expect(hBackTo(t) < t || t === 0).toBe(true);
    for (const t of [20, 100, 200]) { const at = hCardAt(hBackTo(t, true)); expect(at && at.p).toBe(1); }
    const sorted = (a: number[]) => a.every((v, i) => !i || v >= a[i - 1]!);
    expect(sorted(HSTILLS as number[])).toBe(true);
    expect(sorted((HCUES as { t: number }[]).map((c) => c.t))).toBe(true);
    expect(Math.max(...(HSTILLS as number[]))).toBeLessThanOrEqual(HEND);
    for (const c of HCUES as { k: string }[]) expect(() => stageNoise(c.k)).not.toThrow();
  });
});

describe("the stage", () => {
  test("the clock is the only state, in every cut, moving or still", () => {
    for (const cut of cuts) for (const t of [0, 40, 100, 160, 200, HL.CALL + 3, HEND]) expect(F(t, { cut })).toEqual(F(t, { cut }));
  });
  test("every number is finite and every board near the plate, at every tenth of a second, in every cut", () => {
    for (const cut of cuts) for (let t = 0; t <= HEND; t += 0.1) {
      const { P, E } = F(t, { cut });
      for (const [id, v] of Object.entries(P)) if (v) expect(v.every(Number.isFinite) && Math.abs(v[0]!) < 3500 && Math.abs(v[1]!) < 3500, `${cut} ${id} ${t.toFixed(1)}`).toBe(true);
      expect(E.dim >= 0 && E.dim <= 1, `${cut} dim ${t}`).toBe(true);
    }
  });
  test("no more than 150 boards in any cut", () => { for (const cut of cuts) expect(hBoards(cut).length).toBeLessThanOrEqual(150); });
  test("the Keeper is in front of the joists and the cords hang behind him; the hull's line is behind the Keeper; the stair rail and the sign are in front of the stair-head", () => {
    const z = (cut: string) => Object.fromEntries((hBoards(cut) as { id: string; z: number; clip?: boolean }[]).map((p) => [p.id, p]));
    for (const cut of cuts) {
      const b = z(cut);
      for (const id of ["keeper", "keeperArm", "keeperHead", "lantern", "doubter", "doubterH", "barrel"]) expect(b[id]!.clip, id).toBe(true);
      for (const id of ["stopA", "stopB", "handUp", "handLo", "nBl", "nBwl", "nCcord", "nCwl", "lamp1line", "cord1", "hullLine"]) expect(b[id]!.z, id).toBeLessThanOrEqual(24);
      expect(b["stairRail"]!.z).toBeGreaterThan(24);
      expect(b["joists"]!.z).toBeLessThan(b["hdim"]!.z);
    }
  });
});

describe("every speaker whole, and with a face", () => {
  test("while a line is on its card, its speaker stands on the floor, wholly inside the curtains, turned to show a face (never edge-on, never hidden below the boards or above the joists)", () => {
    for (const cut of cuts) {
      const L = hLay(cut) as { v0: number; v1: number; fs: number; dHalf: number };
      for (const c of C) {
        const l = lines.find((x) => x.id === c.id)!;
        if (!l.who) continue;
        for (let t = c.in + 0.7; t < c.out - 0.2; t += 0.25) {
          const { P } = F(t, { cut }), body = l.who === "keeper" ? P["keeper"] : P["doubter"], head = l.who === "keeper" ? P["keeperHead"] : P["doubterH"];
          const at = `${cut} ${c.id} ${t.toFixed(2)}`;
          expect(body && head, `${at}: on stage`).toBeTruthy();
          const half = l.who === "keeper" ? (HM.keeper.w * body![3]! * 0.7) / 2 : L.dHalf; // (the boards have margins: the Keeper's body is about seven tenths of his board, and the Doubter has his own measure of his width)
          expect(body![0]! - half, `${at}: left edge`).toBeGreaterThanOrEqual(L.v0 - 1);
          expect(body![0]! + half, `${at}: right edge`).toBeLessThanOrEqual(L.v1 + 1);
          expect(Math.abs(body![1]! - FEET), `${at}: on the floor`).toBeLessThan(8);
          expect(Math.abs(body![4] ?? 1), `${at}: not edge-on`).toBeGreaterThan(0.85);
          expect(Math.abs(head![4] ?? 1), `${at}: head not edge-on`).toBeGreaterThan(0.85);
        }
      }
    }
  });
});

describe("the end of the play", () => {
  test("the last picture, then the curtain shuts over it, the house lights come up behind it, it opens on the company, they bow, and it shuts for good on a card", () => {
    const e = (t: number) => F(t).E;
    expect(e(HT.END - 0.5)["curtain"]).toBe(0);
    expect(e(HL.LAST_BY + 0.05)["curtain"]).toBeCloseTo(1, 6);
    expect(e(HL.CALL)["curtain"]).toBe(1);
    expect(e(HL.OPEN_BY + 0.05)["curtain"]).toBeCloseTo(0, 6);
    expect(e(HL.DOWN_BY + 0.05)["curtain"]).toBeCloseTo(1, 6);
    expect(e(HEND)["curtain"]).toBe(1);
    expect(e(HL.OPEN_BY)["house"]).toBe(1);
    expect(e(HT.END - 0.5)["house"]).toBe(0);
    expect(hCardAt(HEND)!.c.id).toBe("fin");
    expect(hCardAt(HEND)!.p).toBe(1);
    for (const cut of cuts) {
      for (const k of HL.BOWS) { const mid = F(k + 0.9, { cut }).P, up = F(HL.OPEN_BY + 0.2, { cut }).P; expect(Math.abs(mid["keeper"]![2]! - up["keeper"]![2]!), `${cut} the Keeper bows`).toBeGreaterThan(8); expect(Math.abs(mid["doubter"]![2]! - up["doubter"]![2]!), `${cut} the Doubter bows`).toBeGreaterThan(8); }
      // every head bows low in turn; the Hand nods
      const up = F(HL.OPEN_BY + 0.2, { cut }).E["heads"], bowed = (k: string, d: number) => F(HL.BOWS[1]! + d + 0.6, { cut }).E["heads"][k];
      [["B", 0], ["A", 0.45], ["C", 0.9], ["D", 1.35]].forEach(([k, d]) => { const a = bowed(k as string, d as number).tip, b = up[k as string].tip; expect(a[0] - b[0], `${cut} head ${k} bows forward`).toBeGreaterThan(15); expect(a[1] - b[1], `${cut} head ${k} does not rear up`).toBeGreaterThan(-15); });
    }
  });
  test("the curtain is shut for the whole of the changeover, and for the dark; nothing is seen to swap but behind it", () => {
    for (let t = HL.LAST_BY; t <= HL.CALL; t += 0.05) expect(F(t).E["curtain"], `shut at ${t.toFixed(2)}`).toBeGreaterThan(0.999);
  });
  test("in the call the company is whole inside the curtains, nobody is in a stage business of the play (no lantern, no book, no hatchet), and the dark is lifted", () => {
    for (const cut of cuts) {
      const L = hLay(cut) as { v0: number; v1: number };
      for (let t = HL.OPEN; t <= HL.DOWN; t += 0.5) {
        const { P, E } = F(t, { cut });
        for (const id of ["lantern", "book", "bookOpen", "pen", "hatchet", "broom"]) expect(P[id], `${cut} ${id} ${t}`).toBeNull();
        expect(E["dim"]).toBeLessThan(0.1);
        for (const id of ["keeper", "doubter"]) { const v = P[id]!, half = ((id === "keeper" ? HM.keeper.w : HM.doubter.w) * v[3]!) / 2; expect(v[0]! - half, `${cut} ${id} left`).toBeGreaterThanOrEqual(L.v0 - 1); expect(v[0]! + half, `${cut} ${id} right`).toBeLessThanOrEqual(L.v1 + 1); }
      }
    }
  });
});

describe("the necks are lit (Nathan, Dec 28: the heads did not look joined to the engine)", () => {
  // a hole in the dark at every joint and the tip of a neck whose head lives, and none where it is stopped
  for (const cut of cuts) {
    test(`${cut}: a living neck is lit at its socket and its tip, a stopped one goes dark with its head`, () => {
      const near = (E: Record<string, any>, k: string) => {
        const h = E["heads"][k], pts = [h.joints[0], h.tip] as number[][]; // (the socket end and the tip; a long chain is lit at every second joint between)
        return pts.filter((q) => (E["lights"] as number[][]).some((l) => Math.hypot(l[0]! - q[0]!, l[1]! - q[1]!) < 1 && l[2]! > 1)).length / pts.length;
      };
      const alive = F(HT.STOP - 1, { cut }).E, dead = F(HT.dead + 1, { cut }).E;
      for (const k of "ABCD") { expect(near(alive, k), `${k} alive`).toBe(1); expect(near(dead, k), `${k} dead`).toBe(0); }
      const mid = F(HT.dieB + 5.5, { cut }).E; // B was stopped first: its neck is dark while A, C and D are still lit
      expect(near(mid, "B"), "B stopped").toBe(0);
      for (const k of "ACD") expect(near(mid, k), `${k} still lit`).toBe(1);
    });
  }
});

// Nathan, twice (Dec 28): "I'm... definitely not seeing the hydra necks joined to the engine." They stood behind it, and its four mouths stood empty.
const T = HT as unknown as Record<string, number>, mouths = MOUTHS as { x: number; rx: number; y: number; ry: number }[];
describe("the necks rise out of the engine's mouths", () => {
  for (const cut of cuts) {
    test(`${cut}: the engine behind, the necks, then the engine's front with its mouths open; the two in one place`, () => {
      const by = new Map((hBoards(cut) as { id: string; z: number; art: string; css?: string }[]).map((b) => [b.id, b]));
      const back = by.get("engine")!, front = by.get("engineF")!;
      for (const k of "ABCD") { expect(by.get(`n${k}0`)!.z).toBeGreaterThan(back.z); expect(by.get(`n${k}0`)!.z).toBeLessThan(front.z); }
      expect(front.art).toBe(back.art);
      expect(front.css).toMatch(/^clip-path:polygon\(/);
      const { P } = F(T["II"]! + 3, { cut }); expect(P["engineF"]).toEqual(P["engine"]);
    });
    test(`${cut}: at every moment each neck's foot is under the near lip of its own mouth, and the neck comes up through the opening`, () => {
      const m = (HM as unknown as Record<string, { w: number; h: number }>)["engine"]!, es = (hLay(cut) as { es: number }).es;
      for (let t = T["II"]!; t < T["sl2"]!; t += 0.25) {
        const { P, E } = F(t, { cut }), [ex, ey] = P["engine"] as [number, number];
        const at = (q: number[]) => [0.5 - (q[0]! - ex) / (m.w * es), 1 + (q[1]! - ey) / (m.h * es)] as const; // a point on the engine's picture (it stands turned about)
        const seen = new Set<number>();
        for (const k of "ABCD") {
          const j = E["heads"][k].joints as number[][], [x, y] = at(j[0]!), i = mouths.findIndex((q) => Math.abs(q.x - x) < q.rx);
          expect(i, `${k} at ${t}: over a mouth`).toBeGreaterThanOrEqual(0); seen.add(i);
          const q = mouths[i]!; expect(y, `${k} at ${t}: under the lip`).toBeGreaterThan(q.y + q.ry + 0.04);
          const [x2, y2] = at(j[1] ?? E["heads"][k].tip); if (E["life"][k].d === 0) expect(Math.abs(x + ((x2 - x) * (y - q.y)) / (y - y2) - q.x), `${k} at ${t}: through the opening`).toBeLessThan(q.rx * 0.7);
        }
        expect(seen.size).toBe(4);
      }
    });
  }
});
