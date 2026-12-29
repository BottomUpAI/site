// The stage's rules (src/lib/stage.ts): pure functions, no DOM. The look is held by the browser tests (tests/e2e/stage.spec.ts).
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { MOON_DISC, SET_H, STAGE_H, approach, SIGN, beastPoses, cloudShare, FAR_SHIPS, openingW, OPEN_MAX, ROW_COPIES, ROW_LEFT, ROW_PITCH, ROW_W, EYES, beastStart, beastStep, beastTarget, bodyAt, bodyY, CLOUDS, COAST, cloudX, flash, gullAt, HORIZON_Y, moonShadow, PLANES, ROWS, PARTS, RISE_S, rowPose, shipRoll, sign, skyMix, SINK_S, STAGES, stageAt, TAB } from "../../src/lib/stage.ts";
import { gelAt, skyAt } from "../../src/lib/sky.ts";
import { stageCss } from "../../src/lib/stage-css.ts";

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
    const sorted = [...ROWS].sort((a, b) => a.z - b.z);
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

describe("the sea (note 1): open water from the quay to the footlights", () => {
  test("no row of stones, sand or flat water: the surf line and the calm strip are gone from the rows and from the art", () => {
    for (const r of ROWS) expect(r.art).not.toMatch(/surf|calm/);
    expect(readFileSync(new URL("../../src/stage/art/manifest.json", import.meta.url), "utf8")).not.toMatch(/surf-line|calm-strip/);
  });
  test("the town's feet are hidden behind a wave row whose crest stands above them (the quay never shows)", () => {
    const swell = ROWS.find((r) => r.id === "swell")!;
    expect(swell.top).toBeGreaterThan(COAST.y + 4); // a crest well above the town's base (the pixel proof is tests/e2e/stage-bases.spec.ts)
    expect(swell.z).toBeGreaterThan(COAST.z);
  });
});

describe("the town (note 3)", () => {
  const man = Object.fromEntries(["ring", "tab"].map((k) => [k, { w: 300, h: 1320 }]));
  const css = stageCss(new Proxy(man, { get: (t, k: string) => t[k] ?? { w: 1000, h: 300 } }) as never, { tab: "x", drape: "d", drawn: ["d1", "d2", "d3", "d4"], ply: "y", cream: "z" });
  test("its straight cut side stands inside the set's edge, under the tab curtain on that side, and the curtain's wall side is at the edge or past it", () => {
    const cutX = COAST.mirror ? COAST.x : 100 - (COAST.x + COAST.w); // distance of the cut from the set's edge it runs off, u
    expect(cutX).toBeGreaterThanOrEqual(0); // nothing of the board lies outside the set's edge, where a wide window would show it beyond the curtain
    expect(cutX).toBeLessThanOrEqual(1.5); // and it is well under the cloth, which is about 4 u wide where it is gathered
    expect(TAB.left).toBeLessThanOrEqual(0);
    expect(css).toContain(`.tab.l{left:calc(50% - var(--op) / 2 + var(--su) * ${TAB.left})}`); // the sheet really puts the curtain at the opening's edge (and a wing outside it)
    expect(css).toContain(`.wing{width:calc(50% - var(--op) / 2)}`);
    expect(css).toContain(COAST.mirror ? "scaleX(-1)" : "#coast{");
  });
  test("mirrored, the lighthouse is at the sea end (the right) and the town leaves the kraken's side (the right of the set) clear", () => {
    expect(COAST.mirror).toBe(true);
    expect(COAST.x + COAST.w).toBeLessThanOrEqual(65);
    expect(COAST.x + COAST.w).toBeLessThan(72 - 5); // the head of the beast stands at 72 u
  });
});

describe("the hung boards (notes 2 and 5)", () => {
  test("eight planes, one each, in a fixed order, behind the sea and in front of the sky; the planes do not depend on the pose", () => {
    const order = [PLANES.sun, PLANES.moon, PLANES.cloud0, PLANES.cloud1, PLANES.cloud2, PLANES.cloud3, PLANES.cloud4, PLANES.gull];
    expect(new Set(order).size).toBe(8);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(Math.min(...order)).toBeGreaterThan(1); // above the flash
    expect(Math.max(...order)).toBeLessThan(Math.min(COAST.z, ...ROWS.map((r) => r.z)));
    expect(CLOUDS.length).toBe(5);
  });
});

describe("the hour", () => {
  const at = (iso: string) => skyAt(new Date(iso));
  test("the sun's height grows with its true altitude, everywhere, and is out of sight behind the sea below the horizon", () => {
    let last = -Infinity;
    for (let alt = -14; alt <= 75; alt += 0.25) {
      const y = bodyY(alt);
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
    expect(bodyY(-5) + 7).toBeLessThanOrEqual(HORIZON_Y); // the whole disc, rays and all, is behind the far swell
    expect(bodyY(0)).toBeCloseTo(HORIZON_Y, 5); // at the horizon it is half sunk
  });
  test("Dec 25 at 15:31 the sun is about 9 degrees up and stands clear of the water; it touches only when it is really low", () => {
    const sky = at("2026-12-25T20:31:00Z");
    expect(sky.sun.alt).toBeGreaterThan(7.5);
    expect(sky.sun.alt).toBeLessThan(10.5);
    const gap = bodyY(sky.sun.alt) - 7 - HORIZON_Y; // the lowest ray above the far swell's crest line, u (a crest rocks 1.4 u)
    expect(gap).toBeGreaterThan(3);
    for (const alt of [9, 12, 26, 40, 73]) expect(bodyY(alt) - 7).toBeGreaterThan(HORIZON_Y + 3);
    expect(bodyY(1) - 7).toBeLessThan(HORIZON_Y); // low: it touches
    // noon in December (26 degrees) and in June (73) differ, and neither reaches the title board's lower edge (about 85 u up on a phone)
    expect(bodyY(73)).toBeGreaterThan(bodyY(26));
    expect(bodyY(73) + 7).toBeLessThan(80);
  });
  test("the moon takes the same mapping by its altitude", () => {
    expect(bodyAt({ x: 195, alt: 10 }).y).toBe(bodyY(10));
    expect(bodyAt({ x: -400, alt: 0 }).x).toBeGreaterThanOrEqual(6);
    expect(bodyAt({ x: 900, alt: 0 }).x).toBeLessThanOrEqual(94);
  });
  test("the dusk and the night backdrops come over the day's by degrees: none at 9 degrees, whole when the sun is really low or gone", () => {
    expect(skyMix(9)).toEqual({ dusk: 0, night: 0 });
    expect(skyMix(40)).toEqual({ dusk: 0, night: 0 });
    expect(skyMix(0).dusk).toBe(1);
    expect(skyMix(-14).night).toBe(1);
    let last = { dusk: -1, night: -1 };
    for (let alt = 30; alt >= -20; alt -= 0.1) {
      const m = skyMix(alt);
      expect(m.dusk).toBeGreaterThanOrEqual(last.dusk);
      expect(m.night).toBeGreaterThanOrEqual(last.night);
      last = m;
    }
  });
  test("the light warms continuously: gold, then rose, then violet; the dawn is cooler and weaker than the dusk at the same height", () => {
    const hue = (c: [number, number, number]) => {
      const [r, g, b] = c.map((v) => v / 255) as [number, number, number];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return h * 60;
    };
    const gold = hue(gelAt(8, false).rgb), rose = hue(gelAt(0, false).rgb), violet = hue(gelAt(-6, false).rgb);
    expect(gold).toBeGreaterThan(25);
    expect(gold).toBeLessThan(55);
    expect(rose < 15 || rose > 340).toBe(true);
    expect(violet).toBeGreaterThan(255);
    expect(violet).toBeLessThan(290);
    expect(gelAt(30, false).a).toBe(0);
    expect(gelAt(-16, false).a).toBe(0);
    for (const alt of [8, 3, 0, -3, -6]) {
      const dusk = gelAt(alt, false), dawn = gelAt(alt, true);
      expect(dawn.a).toBeLessThan(dusk.a);
      expect(dawn.rgb[2]).toBeGreaterThan(dusk.rgb[2]);
    }
  });
  test("across a whole day in December and in June the light changes in small steps, minute by minute", () => {
    const num = (v: string) => Number(v);
    for (const day of ["2026-12-25", "2026-06-21"]) {
      let prev = skyAt(new Date(`${day}T05:00:00Z`));
      let worst = { y: 0, warm: 0, rgb: 0, mix: 0, night: 0 };
      for (let m = 1; m <= 1440; m++) {
        const now = new Date(Date.parse(`${day}T05:00:00Z`) + m * 60000);
        const sky = skyAt(now);
        const dm = (a: { dusk: number; night: number }, b: { dusk: number; night: number }) => Math.max(Math.abs(a.dusk - b.dusk), Math.abs(a.night - b.night));
        worst = {
          y: Math.max(worst.y, Math.abs(bodyY(sky.sun.alt) - bodyY(prev.sun.alt)), Math.abs(bodyY(sky.moon.alt) - bodyY(prev.moon.alt)) * (sky.moon.visible && prev.moon.visible ? 1 : 0)),
          warm: Math.max(worst.warm, Math.abs(num(sky.vars["--warm-a"]!) - num(prev.vars["--warm-a"]!))),
          rgb: Math.max(worst.rgb, ...sky.vars["--warm-rgb"]!.split(" ").map((v, i) => Math.abs(Number(v) - Number(prev.vars["--warm-rgb"]!.split(" ")[i]))) ),
          mix: Math.max(worst.mix, dm(skyMix(sky.alt), skyMix(prev.alt))),
          night: Math.max(worst.night, Math.abs(num(sky.vars["--night"]!) - num(prev.vars["--night"]!))),
        };
        prev = sky;
      }
      expect(worst.y).toBeLessThan(0.7); // u: a few px a minute
      expect(worst.warm).toBeLessThan(0.03);
      expect(worst.rgb).toBeLessThan(16);
      expect(worst.mix).toBeLessThan(0.06);
      expect(worst.night).toBeLessThan(0.03);
    }
  });
  test("the footlights lie under the sign and the plaques, so their text keeps its own contrast at every light; no gel, veil or blend lies over the boards (stage-light-2)", () => {
    const css = readFileSync(new URL("../../src/styles/stage.css", import.meta.url), "utf8");
    const z = (sel: string) => Number(new RegExp(`${sel.replace(/[.]/g, "\\.")} \\{[^}]*z-index: (\\d+)`).exec(css)?.[1]);
    expect(css).not.toMatch(/\.(warm|gel)\b|\.stage::after/); // the old overlays are gone: the light is each board's own (lib/depth-light.ts)
    expect(css).not.toMatch(/mix-blend-mode:\s*(multiply|soft-light|color|overlay)/);
    expect(SIGN.z).toBeGreaterThan(z(".glow"));
    expect(SIGN.z).toBeGreaterThan(Math.max(...ROWS.map((r) => r.z + 1)));
    expect(SIGN.z).toBeLessThan(z(".frame")); // its wires start under the valance
    const val = (name: string) => new RegExp(`${name}: (#[0-9a-f]{6})`).exec(css)![1]!; // the title board's own ink and card, whatever the light
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    expect((lum(val("--cream-c")) + 0.05) / (lum(val("--ink")) + 0.05)).toBeGreaterThan(10);
  });
  test("the moon's dark part is drawn to the painted disc, not to the picture's box", () => {
    // moon-l.webp, measured: 400 wide, the disc's centre at 49.85, 52.27 and its outer radius 49.7, in hundredths of the width
    expect(Math.hypot(MOON_DISC.x - 49.85, MOON_DISC.y - 52.27)).toBeLessThan(0.5);
    expect(MOON_DISC.r).toBeGreaterThan(47.5);
    expect(MOON_DISC.r).toBeLessThan(49.7);
  });
  test("the moon's dark part is darker than the painted moon by day and by night (paler, it reads as the lit side, turned from the sun)", () => {
    const css = readFileSync(new URL("../../src/styles/stage.css", import.meta.url), "utf8"), rule = /\.phase path \{ fill: ([^;]+);/.exec(css)![1]!;
    expect(rule).not.toContain("--sky"); // the sky's flat colours are not the painted sky's: its midday one is near white
    const hexes = rule.match(/#[0-9a-f]{6}/g)!;
    expect(hexes).toHaveLength(2);
    for (const h of hexes) expect(Math.max(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))).toBeLessThan(0x70); // the lit part's paint is about #b0a594
  });
  test("the lit side faces the sun whenever both are up", () => {
    let both = 0;
    for (let h = 0; h < 60 * 24; h++) {
      const s = skyAt(new Date(Date.UTC(2026, 11, 1, h)));
      if (!s.sun.visible || !s.moon.visible) continue;
      both++;
      expect(s.moon.waxing, new Date(Date.UTC(2026, 11, 1, h)).toISOString()).toBe(s.sun.x > s.moon.x); // moonShadow darkens a waxing moon's left
    }
    expect(both).toBeGreaterThan(200);
  });
  test("the moon's dark part is a closed shape for any phase", () => {
    for (const lit of [0.04, 0.25, 0.5, 0.75, 0.99]) for (const waxing of [true, false]) expect(moonShadow(lit, waxing, 11)).toMatch(/^M0 -11A11 11 0 0 [01] 0 11A[\d.]+ 11 0 0 [01] 0 -11$/);
  });
});

describe("a wide opening (stage-wide): the same scale, composed again", () => {
  const widths = [100, 128, 160, 184, 213, 225, 250];
  test("the opening is the window's width in u up to 250 u, and 100 u on a phone (a window narrower than 640 px scales the set)", () => {
    expect(openingW(390, 3.9)).toBeCloseTo(100);
    expect(openingW(320, 3.2)).toBeCloseTo(100);
    expect(openingW(820, 6.4)).toBeCloseTo(128.125);
    expect(openingW(1180, 6.4)).toBeCloseTo(184.375);
    expect(openingW(1440, 6.4)).toBeCloseTo(225);
    expect(openingW(2560, 6.4)).toBe(OPEN_MAX);
  });
  test("every board of the ship's and the beast's group stays on the stage at every width, and keeps its place in the group", () => {
    for (const W of widths)
      for (const p of [...PARTS, EYES]) {
        const x = p.at[0] + (W - 100) / 2; // the middle anchor
        expect(x - p.w).toBeGreaterThan(-p.w * 0.6); // not off the left of the opening by more than the picture's own margin
        expect(x + p.w * 0.5).toBeLessThan(W + p.w * 0.1);
      }
  });
  test("the wave rows' boards cover the whole opening, whatever their slide and the cam's sway", () => {
    for (const r of ROWS) {
      const left = ROW_LEFT - ROW_PITCH - r.off;
      const right = ROW_LEFT + (ROW_COPIES - 2) * ROW_PITCH + ROW_W - r.off;
      expect(left).toBeLessThan(-r.cam[0] - 1);
      expect(right).toBeGreaterThan(OPEN_MAX + r.cam[0] + 1);
      // the boards meet with the seam 1.8 u of overlap
      expect(ROW_PITCH).toBeLessThan(ROW_W);
    }
    // no two rows meet in a mirror seam at the same x on a wide opening
    const seams = ROWS.map((r) => (ROW_LEFT + ROW_PITCH - r.off + 1000 * ROW_PITCH) % ROW_PITCH);
    seams.sort((a, b) => a - b);
    const gaps = seams.map((x, i) => (i ? x - seams[i - 1]! : Infinity));
    expect(Math.min(...gaps)).toBeGreaterThan(3);
  });
  test("the painted curtain is drawn at its own ratio, never squeezed", () => {
    const m = JSON.parse(readFileSync(new URL("../../src/stage/art/manifest.json", import.meta.url), "utf8")).tab as { w: number; h: number };
    expect(TAB.w / TAB.h).toBeCloseTo(m.w / m.h, 2);
  });
  test("the clouds spread: at 100 u they stand where they stood, and wider they keep their size and are not on top of one another", () => {
    const old = [2, 64, 50]; // the middle one moved off the sign's lead (stage-sign)
    CLOUDS.slice(0, 3).forEach((c, i) => expect(cloudShare(c) * (100 - c.w)).toBeCloseTo(old[i]!));
    for (const W of widths.filter((w) => w >= 156)) { // the extra two are drawn from 1000 px (the sheet's container query)
      const box = CLOUDS.map((c) => ({ c, x0: cloudShare(c) * (W - c.w), y: c.y }));
      for (let i = 0; i < box.length; i++)
        for (let j = i + 1; j < box.length; j++) {
          const a = box[i]!, b = box[j]!;
          const overlapX = Math.min(a.x0 + a.c.w, b.x0 + b.c.w) - Math.max(a.x0, b.x0) + 0; // at rest; each then draws out 8 u either way and may pass another (they hang in planes of their own)
          const overlapY = 10 - Math.abs(a.y - b.y);
          expect(overlapX > 0 && overlapY > 0, `clouds ${i} and ${j} at ${W} u`).toBe(false);
        }
    }
  });
  test("the gull flies the whole opening, in and out of the wings", () => {
    for (const W of [100, 184, 250]) {
      const xs = Array.from({ length: 370 }, (_, k) => gullAt(60 + k / 10, W)?.x).filter((x): x is number => x !== undefined);
      expect(Math.min(...xs)).toBeLessThan(-12);
      expect(Math.max(...xs)).toBeGreaterThan(W + 12);
    }
    expect(gullAt(80)!.x).toBeCloseTo(gullAt(80, 100)!.x);
  });
  test("the far ships stand on the horizon in the middle of the opening and not under the town or the curtains", () => {
    for (const f of FAR_SHIPS) {
      expect(f.x).toBeGreaterThan(0.55);
      expect(f.x).toBeLessThan(0.93);
    }
  });
  test("the sheet puts everything by the opening: the set and the sky are --op wide, boards keep to the middle or an edge, clouds by their share", () => {
    const css = stageCss(new Proxy({}, { get: () => ({ w: 1000, h: 300 }) }) as never, { tab: "x", drape: "d", drawn: ["d1", "d2", "d3", "d4"], ply: "y", cream: "z" });
    expect(css).toContain("#b-ship{left:calc(50% + var(--su) * -19)");
    expect(css).toContain("#cloud1{");
    expect(css).toMatch(/#cloud3\{z-index:7;left:calc\(\(100% - var\(--su\) \* 30\) \* 0\.26\)/);
    expect(css).toContain("#r-chop-c .strip{left:calc(var(--su) * -23)}");
  });
  test("the sun and the moon keep to the opening whatever its width (bodyAt gives a share of it)", () => {
    for (const x of [-100, 0, 195, 390, 600]) expect(bodyAt({ x, alt: 20 }).x).toBeGreaterThanOrEqual(6);
  });
});

describe("the sign stands clear (stage-light-2, part A)", () => {
  const man = JSON.parse(readFileSync(new URL("../../src/stage/art/manifest.json", import.meta.url), "utf8")) as Record<string, { w: number; h: number }>;
  const signBottom = SIGN.top + (SIGN.w * man[SIGN.art]!.h) / man[SIGN.art]!.w;
  test("no cloud, at any width or drift, reaches up into the sign's box (no puff shows above its lower edge)", () => {
    for (const W of [100, 128, 160, 184, 213, 250]) {
      for (const c of CLOUDS) {
        if (c.wide && W < 160) continue;
        const left = (W - c.w) * cloudShare(c);
        const top = SET_H - c.y;
        const overlapsX = left + c.w + 8 > W / 2 - SIGN.w / 2 - 1 && left - 8 < W / 2 + SIGN.w / 2 + 1;
        if (overlapsX) expect(top, `${c.art} at ${W}`).toBeGreaterThanOrEqual(signBottom + 1);
      }
    }
  });
  test("the sun and the moon never touch the sign, at any altitude, hour or width, and move without jumping", () => {
    for (const W of [100, 128, 184, 250]) for (const r of [7, 6]) {
      let last: { x: number; y: number } | null = null;
      for (let x = 0; x <= 390; x += 3) {
        const p = bodyAt({ x, alt: 73 }, W, r);
        const cx = (p.x * W) / 100;
        const under = Math.abs(cx - W / 2) < SIGN.w / 2 + r;
        if (under) expect(STAGE_H - (p.y + r + 1.4) /* the ring over the disc */, `x ${x} W ${W}`).toBeGreaterThanOrEqual(signBottom + 1);
        if (last) expect(Math.abs(p.y - last.y)).toBeLessThan(2);
        last = p;
      }
    }
    expect(bodyAt({ x: 195, alt: 26 }).y).toBeGreaterThan(bodyY(26) - 2); // December noon is hardly lowered
    expect(bodyAt({ x: 40, alt: 26 }, 250).y).toBeCloseTo(bodyY(26)); // and not at all beside the sign
  });
});
