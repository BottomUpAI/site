// The painted sign (SIGN in src/lib/stage.ts): what must hold of it at every width of the opening, from the numbers and the art's own pixels.
// Heights are u from the stage's top edge (the set's top); the set is 100 u on a phone and up to 250 u wide.
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { BODY_W, bodyAt, CLOUDS, COAST, EYES, GULL_Y, PARTS, SET_H, SIGN, STAGE_H, TAB, beastPoses, cloudShare, cloudX, openingW, signSway } from "../../src/lib/stage.ts";
import { DRAWN, stageCss } from "../../src/lib/stage-css.ts";

const man = JSON.parse(readFileSync(new URL("../../src/stage/art/manifest.json", import.meta.url), "utf8")) as Record<string, { w: number; h: number }>;
const art = (n: string) => new URL(`../../src/stage/art/${n}.webp`, import.meta.url).pathname;
const hOf = (n: string, w: number) => (w * man[n]!.h) / man[n]!.w;
const WIDTHS = [100, 128.125, 184.375, 225, 250]; // the opening at 320/390, 820, 1180, 1440 and 2560 px
const SH = hOf(SIGN.art, SIGN.w);
const signLeft = (W: number) => (W - SIGN.w) / 2;
/** The sign's lead, as a box in u (x from the set's left, y from the stage's top). */
const bob = (W: number) => ({ x0: signLeft(W) + SIGN.bob.x[0] * SIGN.w, x1: signLeft(W) + SIGN.bob.x[1] * SIGN.w, y0: SIGN.top + SIGN.bob.y[0] * SH, y1: SIGN.top + SH });
const hit = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/** The curtain's cloth, from the art's alpha: how far (fraction of its picture's width) it reaches in from its wall side, over a stretch of its height. */
async function cloth(from: number, to: number): Promise<number> {
  const { data, info } = await sharp(art("tab-l")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let far = 0;
  for (let y = Math.floor(from * info.height); y <= Math.min(info.height - 1, Math.ceil(to * info.height)); y++)
    for (let x = info.width - 1; x >= 0; x--) if (data[(y * info.width + x) * 4 + 3]! > 24) { far = Math.max(far, (x + 1) / info.width); break; }
  return far;
}

describe("the sign's size and place", () => {
  test("it is drawn at its own ratio and the two wires end at the picture's two rings", () => {
    expect(man["sign"]).toEqual({ w: 1516, h: 501 });
    const css = stageCss(man as never, { tab: "x", drape: "d", drawn: ["d1", "d2", "d3", "d4"], ply: "y", cream: "z" });
    expect(css).toContain(`.sign{z-index:${SIGN.z};left:50%;top:0;`);
    // each wire is as long as the drop from the stage's top to the ring's hole
    for (const [i, r] of SIGN.ring.entries()) expect(css).toContain(`.sign .wire.${i ? "r" : "l"}{left:calc(${+(r[0] * 100).toFixed(2)}% - 0.5px);height:calc(var(--su) * ${+(SIGN.top + r[1] * SH).toFixed(3)})}`);
    expect(SIGN.ring[0]![0]).toBeCloseTo(135 / 1516, 2);
    expect(SIGN.ring[1]![0]).toBeCloseTo(1380 / 1516, 2);
  });
  test("the board and its rings keep clear of the curtains' cloth, at its height, at every width, with a gap you can see", async () => {
    const reach = await cloth((SIGN.top - TAB.top) / TAB.h, (SIGN.top + SH - TAB.top) / TAB.h);
    const edge = TAB.left + reach * TAB.w; // u from the set's side edge: the cloth's farthest reach over the sign's height
    for (const W of WIDTHS) {
      const L = signLeft(W);
      expect(L - edge, `left gap at ${W} u`).toBeGreaterThanOrEqual(3);
      expect(W - (L + SIGN.w) - edge, `right gap at ${W} u`).toBeGreaterThanOrEqual(3);
      for (const r of SIGN.ring) {
        const x = L + r[0] * SIGN.w;
        expect(x).toBeGreaterThan(edge + 4);
        expect(x).toBeLessThan(W - edge - 4);
      }
    }
  });
  test("it hangs below the valance and the wire shows between", () => {
    // the valance is 200/1505 of 100 u high
    const val = (200 / 1505) * 100;
    expect(SIGN.top).toBeGreaterThan(val + 1);
    expect(SIGN.top + SIGN.ring[0]![1] * SH - val).toBeGreaterThan(3); // a visible length of wire
  });
  test("it stands over every board and the gels, under the frame; the lead hangs clear of everything else", () => {
    expect(SIGN.z).toBeGreaterThan(Math.max(...PARTS.map((p) => p.z), EYES.z, 84, 94)); // the sea's front row is 84, the glow 94
    expect(SIGN.z).toBeLessThan(96);
  });
});

describe("the lead hangs free", () => {
  const sway = 0.6; // degrees, the sign's own sway (about the stage's top): a few tenths of u at its foot
  const slack = (SIGN.top + SH) * Math.sin((sway * Math.PI) / 180) + 0.5;
  test("clear of every cloud, across its whole drawing-out along its wire (±8 u), at every width", () => {
    for (const W of WIDTHS)
      CLOUDS.forEach((c, i) => {
        if (c.wide && W < 156) return; // drawn from 1000 px
        const x0 = cloudShare(c) * (W - c.w);
        const top = SET_H - c.y;
        const b = bob(W);
        const box = { x0: x0 - 8, x1: x0 + c.w + 8, y0: top, y1: top + hOf(c.art, c.w) };
        expect(hit(b, box, slack), `cloud ${i} at ${W} u`).toBe(false);
      });
  });
  test("no cloud's wire passes behind the lead's column", () => {
    for (const W of WIDTHS)
      CLOUDS.forEach((c, i) => {
        if (c.wide && W < 156) return;
        const wx = cloudShare(c) * (W - c.w) + c.pin[0] * c.w;
        const b = bob(W);
        const [lo, hi] = [wx - 8, wx + 8];
        const rope = { x0: b.x0 + 0.2 * (b.x1 - b.x0), x1: b.x0 + 0.8 * (b.x1 - b.x0) };
        expect(lo < rope.x1 + slack && hi > rope.x0 - slack, `cloud ${i}'s wire at ${W} u`).toBe(false);
      });
  });
  test("clear of the sun and the moon at the highest the year takes them (June noon, 73 degrees), and the gull's flight, up or down", () => {
    // the sun in December is lower still; in June it climbs to y 72 above the floor: its disc is 14 u wide
    const b = bob(100);
    const sunBottom = STAGE_H - (bodyAt({ x: 195, alt: 73 }).y + BODY_W.sun / 2);
    expect(sunBottom).toBeGreaterThan(SIGN.top + SH + 1); // bodyAt keeps the disc below the sign's foot at every hour (tests/unit/stage.test.ts)
    const gullTop = SET_H - GULL_Y - 2; // flaps 2 u
    expect(gullTop).toBeGreaterThan(b.y1 + slack);
  });
  test("clear of the town, and of the ship's masts at every roll", () => {
    for (const W of WIDTHS) {
      const b = bob(W);
      const town = { x0: COAST.x, x1: COAST.x + COAST.w, y0: STAGE_H - COAST.y - hOf(COAST.art, COAST.w), y1: STAGE_H };
      expect(hit(b, town, slack), `town at ${W} u`).toBe(false);
      const ship = PARTS.find((p) => p.id === "ship")!;
      const sh = hOf(ship.art, ship.w);
      const mast = { x0: ship.at[0] + (W - 100) / 2 - ship.pin[0] * ship.w - 4, x1: ship.at[0] + (W - 100) / 2 + (1 - ship.pin[0]) * ship.w + 4, y0: STAGE_H - ship.at[1] - (1 - ship.pin[1]) * sh - 4, y1: STAGE_H }; // 4 u for the roll, her lean in the beast's hold, and the picture's margin
      expect(hit(b, mast, slack), `masts at ${W} u`).toBe(false);
    }
  });
  test("the board and the lead keep above the kraken's boards, up or at his eyes", () => {
    const foot = SIGN.top + SH;
    for (const p of [...PARTS, EYES]) {
      const ph = hOf(p.art, p.w);
      const rise = Math.max(0, ...[0.9, 1].map((P) => beastPoses(P, 0, true).parts[p.id]?.[1] ?? 0)); // a pose's dy is up
      const top = STAGE_H - (p.at[1] + (1 - p.pin[1]) * ph) - rise - 3; // 3 u: tilt
      expect(top, p.id).toBeGreaterThan(foot + 3);
    }
  });
});

describe("the sway", () => {
  test("small, and none at all when the stage is still", () => {
    let m = 0;
    for (let t = 0; t < 600; t += 0.37) {
      expect(signSway(t, true)).toBe(0);
      m = Math.max(m, Math.abs(signSway(t, false)));
    }
    expect(m).toBeGreaterThan(0.1); // it does sway
    expect(m).toBeLessThanOrEqual(0.6);
  });
});

describe("the letters are readable in every light", () => {
  test("the painted letters' faces stand 4.5:1 or more off their shading, in the art's own pixels (nothing tints them: the sign is above the gels)", async () => {
    const { data } = await sharp(art("sign-l")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const lum: number[] = [];
    const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! < 250) continue;
      // letters only: gold faces and red sides (not the waves' grey-blue, not the cream rim)
      const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      if (r > b + 25 && r > g) lum.push(0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b));
    }
    lum.sort((a, b) => a - b);
    const q = (p: number) => lum[Math.floor(p * (lum.length - 1))]!;
    const ratio = (q(0.85) + 0.05) / (q(0.12) + 0.05);
    expect(lum.length).toBeGreaterThan(50_000);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
  test("the openings' widths used here are the real ones", () => {
    expect(openingW(390, 3.9)).toBeCloseTo(100);
    expect(openingW(1440, 6.4)).toBeCloseTo(225);
    expect([cloudX(0, 0, true), cloudX(1, 0, true)]).toEqual([0, 0]);
  });
});

test("the curtain's painted frames hand over with the leading edge in the same place, and only ever move to the wall", () => {
  expect(DRAWN[0]).toMatchObject({ at: 0, lead: 1 });
  for (let i = 1; i < DRAWN.length; i++) {
    expect(DRAWN[i]!.at).toBeGreaterThan(DRAWN[i - 1]!.at);
    expect(DRAWN[i]!.lead).toBeLessThan(DRAWN[i - 1]!.lead);
  }
  const css = stageCss(man as never, { tab: "x", drape: "d", drawn: ["d1", "d2", "d3", "d4"], ply: "y", cream: "z" });
  DRAWN.slice(1).forEach((f, i) => expect(css, `frame ${i} is squeezed to where frame ${i + 1} begins`).toContain(`scaleX(${+(f.lead / DRAWN[i]!.lead).toFixed(3)})`));
});
