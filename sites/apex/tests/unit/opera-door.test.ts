// The opera house's door (src/opera/gate.mjs): which pieces the build takes in. The fixtures in tests/fixtures/opera/ are one piece that plays and one for each way of being left out.
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { judge, published, survey } from "../../src/opera/gate.mjs";

const FIX = fileURLToPath(new URL("../fixtures/opera", import.meta.url));
const TODAY = "2026-12-26";
const why = (slug: string) => survey(FIX, TODAY).find((p) => p.slug === slug)?.why;

test("of the fixtures only the piece that was said yes to, by its author, on a real day, plays", () => {
  expect(published(FIX, TODAY).map((p) => p.slug)).toEqual(["plays-fine"]);
});

describe("each way of being left out says so", () => {
  test.each([
    ["publish-no", /publish is "no"/],
    ["publish-unsaid", /publish is null/],
    ["no-consent", /postern has not consented/],
    ["consent-no", /last word is "no"/],
    ["consent-withdrawn", /last word is "withdrawn"/],
    ["wrong-agent", /postern has not consented/],
    ["future-consent", /dated in the future/],
    ["bad-slug", /no usable slug/],
    ["slug-differs", /is not the folder's name/],
    ["no-record", /no record\.json/],
  ])("%s", (slug, pattern) => {
    expect(why(slug)).toMatch(pattern);
  });
});

test("a later yes after a withdrawal is a yes again; a consent is the latest word of that agent", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "consent-withdrawn")!.record));
  rec.consent.push({ agent: "postern", answer: "yes", on: "2026-12-10", kept: "a fixture" });
  expect(judge(rec, "consent-withdrawn", TODAY).ok).toBe(true);
});

test("every agent whose entry it follows must have consented", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  rec.from.push({ agent: "rook", entry: { title: "An entry", date: "2026-11-01" } });
  expect(judge(rec, "plays-fine", TODAY)).toEqual({ ok: false, why: "rook has not consented" });
});

test("an answer is a yes only when it is exactly 'yes' (no 'Yes', no true), and publish likewise", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  for (const v of ["Yes", true, "yes "]) expect(judge({ ...rec, publish: v }, "plays-fine", TODAY).ok, String(v)).toBe(false);
  for (const v of ["Yes", true]) expect(judge({ ...rec, consent: [{ ...rec.consent[0], answer: v }] }, "plays-fine", TODAY).ok, String(v)).toBe(false);
});

test("the real first piece plays, and today's date is not what holds it back", () => {
  const mine = survey(undefined, "2999-01-01").find((p) => p.slug === "put-out-by-his-own-hand");
  expect(mine?.ok, mine?.why).toBe(true);
});
