// Hostile strings as every option and every field, through every draw kind, the frame and every part (ported from test-escape.mjs).
// A string that reaches markup is text: no raw copy of any payload, no script, no handler, and every id is [A-Za-z0-9-] only.
import { afterEach, describe, expect, test } from "vitest";
import * as D from "../../src/agents/draw";
import { PARTS, asOf } from "../../src/agents/parts";
import { AT, NOW } from "./fixtures";

const PAY = ["<script>alert(1)</script>", '"><svg onload=x>', "&amp;", "'", '"onfocus="x', "</title><b>"].map((p) => `ZQ${p}ZQ`);
const ok = { state: "ok", at: AT, source: "s" };
const days = [{ date: "2026-12-21", v: 4 }, { date: "2026-12-22", v: 0, partial: true }, { date: "2026-12-23", v: 7 }];
const READ: Record<string, any> = {
  dial: { ...ok, value: 3, of: 9 }, level: { ...ok, value: 3, hi: 5, lo: 1, scale: 8 }, tide: { ...ok, days, samples: [1, 2] },
  strip: { ...ok, samples: [1, 0, null, 4] }, tally: { ...ok, parts: [{ label: "open", n: 2, cls: "open" }, { label: "held", n: 1, cls: "held" }, { label: "finished", n: 3, cls: "finished" }] },
  lamp: { ...ok, word: "up", s: "ok" }, log: { ...ok, rows: [{ at: AT, text: "x", id: "i", opened: AT, closed: null }] },
};
const OPT = ["agent", "id", "unit", "aria", "word", "windowText", "t0", "t1", "t2", "t3", "variant"];
const flat = (d: any) => [d.body, d.lead, d.readout].flatMap((b) => (typeof b === "string" ? [b] : b ? Object.values(b) : [])).join("\n");
const TAG = /<[a-z][^\s>/]*((?:\s+[^\s=>/"]+(?:="[^"]*")?)*)\s*\/?>/gi;
let renders = 0;
const problems: string[] = [];
const IDOK = /^[A-Za-z0-9-]+$/;
// plain checks, collected: thousands of renders, so no expect() per attribute
function seen(html: string, tag: string) {
  renders++;
  const bad = (what: string) => problems.length < 20 && problems.push(`${tag}: ${what}`);
  if (/<script/i.test(html)) bad("<script");
  for (const m of html.matchAll(TAG)) for (const a of m[1]!.matchAll(/\s+([^\s=>/"]+)(?:="[^"]*")?/g)) if (/^on/i.test(a[1]!)) bad(`handler ${a[1]}`);
  if (/<[^>]*"[^">]*<[a-z]/i.test(html.replace(TAG, ""))) bad("a tag that does not parse");
  for (const p of PAY) if (html.includes(p)) bad(`raw ${p}`);
  for (const m of html.matchAll(/\b(?:id|aria-describedby|for)="([^"]*)"/g)) if (!IDOK.test(m[1]!)) bad(`id ${m[1]}`);
  for (const m of html.matchAll(/url\(#([^)]*)\)/g)) if (!IDOK.test(m[1]!)) bad(`url ref ${m[1]}`);
}
afterEach(() => {
  const p = problems.splice(0);
  expect(p).toEqual([]);
});

describe("draw kinds", () => {
  test("every option, hero or not, ok and missing readings", () => {
    for (const kind of Object.keys(D.KINDS) as (keyof typeof D.KINDS)[]) for (const hero of [false, true]) for (const rd of [READ[kind], { state: "missing" }]) for (const key of OPT) for (const p of PAY)
      seen(flat(D.KINDS[kind](rd, { hero, agent: "rook", id: "t1", unit: "turns", aria: "a", word: "w", now: NOW, [key]: p })), `${kind}.${key}`);
  });
  test("arrays, spans and the fields of the reading", () => {
    for (const p of PAY) {
      seen(flat(D.strip(READ.strip, { agent: "rook", axis: [p, p, "x"] })), "strip.axis");
      seen(flat(D.log({ ...ok, rows: [{ id: p, opened: AT, closed: null, postmortem: p }] }, { agent: "rook", spans: true, unit: p, now: NOW })), "log.spans");
      seen(flat(D.tally({ ...ok, parts: [{ label: p, n: 2, cls: p }, { label: "held", n: 1, cls: "held" }] }, { agent: "rook" })), "tally.label");
      seen(flat(D.lamp({ ...ok, word: p, s: p }, { agent: "rook" })), "lamp.word");
      seen(flat(D.log({ ...ok, rows: [{ at: AT, text: p }] }, { agent: "rook" })), "log.text");
      seen(flat(D.tide({ ...READ.tide, source: p }, { agent: p, unit: p, word: p, id: p, aria: p })), "tide.all");
    }
  });
  test("the frame and the details fold", () => {
    for (const p of PAY) {
      const body = flat(D.dial(READ.dial, { agent: "rook", aria: p, word: p }));
      for (const hero of [false, true]) {
        const det = D.details({ voiceLabel: p, why: p, rows: [[p, p]], headers: [p, p] });
        seen(D.frame({ name: p, state: p, body: hero ? { object: body, read: D.esc(p) } : body, reading: D.esc(p), details: det, hero, kind: p, tag: p, sentence: p, byline: p, aside: "" }), `frame.${hero}`);
      }
      seen(D.readingLine({ state: "stale", at: AT, source: p }, NOW), "readingLine");
    }
  });
});

describe("parts", () => {
  const PARTREAD: Record<string, any[]> = {
    log: [{ ...ok, rows: [{ at: AT, text: "x" }, { id: "inc", opened: AT, closed: null, office: "o" }] }, { ...ok, rows: [{ on: "2026-12-23", text: "x", figure: "3" }] }],
    almanac: [{ ...ok, days }],
    watchBill: [{ ...ok, samples: Array.from({ length: 24 }, (_, i) => i % 5), now: { value: 2, state: "stale", at: AT } }, { ...ok, samples: [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4] }],
    hoist: [{ ...ok, flags: [{ label: "a", word: "up", s: "ok", at: AT }, { label: "b", word: "down", s: "bad", at: AT, state: "stale" }] }],
    manifest: [{ ...ok, open: 2, held: 1, finished: 3 }],
    scale: [{ ...ok, value: 3, of: 9, lo: 1, hi: 5 }, { ...ok, value: 3, lo: 1, hi: 5 }],
  };
  const POPT = ["title", "eyebrow", "unit", "why", "voiceLabel", "empty", "peakWord", "slot", "agent", "caption", "lead", "word", "window", "now"];
  test("every option and every field", () => {
    for (const name of Object.keys(PARTS)) for (const rd of [...PARTREAD[name]!, { state: "missing" }]) for (const p of PAY) {
      const fn = (PARTS as any)[name];
      for (const key of POPT) for (const extra of [{}, { line: true, compact: true }]) seen(fn(rd, { ...extra, [key]: p }), `${name}.${key}`);
      seen(fn(rd, { axis: [p, p, p], names: [p, p], legend: [[p, p]], noPeak: false }), `${name}.arrays`);
      seen(fn({ ...rd, source: p }, {}), `${name}.source`);
    }
  });
  test("hostile field values inside readings", () => {
    for (const p of PAY) {
      seen(PARTS.hoist({ ...ok, flags: [{ label: p, word: p, s: p, at: p }] }), "hoist.fields");
      seen(PARTS.manifest({ ...ok, parts: [{ label: p, n: 2, cls: p }] }, { line: true, lead: p, caption: p }), "manifest.fields");
      seen(PARTS.log({ ...ok, rows: [{ id: p, opened: AT, closed: null, office: p }] }), "log.fields");
      seen(PARTS.log({ ...ok, rows: [{ on: "2026-12-23", text: p, figure: p }] }), "log.dated");
      seen(PARTS.watchBill({ ...ok, samples: [1, 2, 3], now: { value: 1, state: p, at: p } }, { names: [p, p, p], legend: [[p, p]] }), "bill.now");
      seen(asOf({ at: p, sources: [p, p] }), "asOf");
    }
  });
  test("an object where a string is meant never prints [object Object]", () => {
    for (const name of Object.keys(PARTS)) for (const rd of PARTREAD[name]!) {
      const html = (PARTS as any)[name]({ ...rd, source: { a: 1 } }, { title: {}, unit: {}, eyebrow: [], peakWord: {}, slot: {}, why: {}, voiceLabel: {} });
      expect(html).not.toContain("[object");
    }
  });
  test("the number of hostile-string renders", () => {
    expect(renders).toBeGreaterThan(4000);
  });
});
