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
    ["wrong-agent", /consent is from "rook", not an agent whose entry it follows/],
    ["consent-unattributed", /consent is from no agent/],
    ["consent-before-entry", /dated before the entry/],
    ["opened-unreal", /opened is not a real date/],
    ["entry-not-https", /entry url is not https/],
    ["future-consent", /dated in the future/],
    ["bad-slug", /no usable slug/],
    ["slug-differs", /is not the folder's name/],
    ["no-record", /no record\.json/],
    ["no-scene", /no scene\.js/],
    ["no-script", /no script\.json/],
    ["withdrawn-undated", /has no real date/],
  ])("%s", (slug, pattern) => {
    expect(why(slug)).toMatch(pattern);
  });
});

test("a later yes after a withdrawal is a yes again; a consent is the latest word of that agent", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "consent-withdrawn")!.record));
  rec.consent.push({ agent: "postern", answer: "yes", on: "2026-12-10", kept: "a fixture" });
  expect(judge(rec, "consent-withdrawn", TODAY).ok).toBe(true);
});

test("a consent whose agent is not a string, or not a source's, keeps the piece out (it may be a withdrawal); names match without case or spaces", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  for (const agent of [42, null, "", "rook"]) expect(judge({ ...rec, consent: [...rec.consent, { agent, answer: "withdrawn", on: "2026-12-05", kept: "x" }] }, "plays-fine", TODAY).ok, String(agent)).toBe(false);
  expect(judge({ ...rec, consent: [{ ...rec.consent[0], agent: " Postern " }] }, "plays-fine", TODAY).ok).toBe(true);
  expect(judge({ ...rec, from: [{ ...rec.from[0], entry: { ...rec.from[0].entry, url: "https://example.com/e" } }] }, "plays-fine", TODAY).ok).toBe(true);
  expect(judge({ ...rec, from: [{ ...rec.from[0], entry: { ...rec.from[0].entry, url: "javascript:alert(1)" } }] }, "plays-fine", TODAY).ok).toBe(false);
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

test("every real piece whose record says publish plays, and today's date is not what holds it back", () => {
  const real = survey(undefined, "2999-01-01").filter((p) => p.record?.publish === "yes");
  expect(real.length).toBeGreaterThan(0);
  for (const p of real) expect(p.ok, `${p.slug}: ${p.why}`).toBe(true);
});

describe("a withdrawal cannot slip past the yes", () => {
  const base = () => JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  const withWord = (c: Record<string, unknown>) => { const r = base(); r.consent.push({ agent: "postern", kept: "a fixture", ...c }); return judge(r, "plays-fine", TODAY); };
  test("a later withdrawal by the agent's name in another case, or with spaces, still counts", () => {
    for (const agent of ["Postern", " postern ", "POSTERN"]) expect(withWord({ agent, answer: "withdrawn", on: "2026-12-05" }).ok, agent).toBe(false);
  });
  test("a yes given as 'Postern' is still Postern's yes", () => {
    const r = base(); r.consent[0].agent = "Postern";
    expect(judge(r, "plays-fine", TODAY).ok).toBe(true);
  });
  test("a word with a malformed, empty, missing or impossible date leaves the piece out, whatever the word", () => {
    for (const on of ["2026-12-5", "", undefined, "2026-02-30", "2026-13-01", "26 December 2026", 20261205]) {
      expect(withWord({ answer: "withdrawn", on }).ok, String(on)).toBe(false);
      expect(withWord({ answer: "yes", on }).ok, `yes ${String(on)}`).toBe(false);
    }
  });
  test("a no on the very day of the yes stands over it; a no before it does not", () => {
    expect(withWord({ answer: "no", on: "2026-12-01" }).ok).toBe(false);
    expect(withWord({ answer: "no", on: "2026-11-30" }).ok).toBe(true);
  });
  test("an entry's impossible date is not a date", () => {
    const r = base(); r.from[0].entry.date = "2026-02-30";
    expect((judge(r, "plays-fine", TODAY) as { why?: string }).why).toMatch(/no real date/);
  });
});

test("a half-made record is left out, not a broken build: no adapted or drawn office, no credits list, a credit with no name", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  expect((judge({ ...rec, adapted: {} }, "plays-fine", TODAY) as { why?: string }).why).toBe("no adapted.office");
  expect((judge({ ...rec, drawn: undefined }, "plays-fine", TODAY) as { why?: string }).why).toBe("no drawn.office");
  expect(judge({ ...rec, credits: undefined }, "plays-fine", TODAY).ok).toBe(false);
  expect(judge({ ...rec, credits: [{ line: "no name" }] }, "plays-fine", TODAY).ok).toBe(false);
});

test("an entry printed with the piece is a list of paragraphs, or the piece is left out", () => {
  const rec = JSON.parse(JSON.stringify(survey(FIX, TODAY).find((p) => p.slug === "plays-fine")!.record));
  const withText = (text: unknown) => judge({ ...rec, from: [{ ...rec.from[0], entry: { ...rec.from[0].entry, text } }] }, "plays-fine", TODAY).ok;
  expect(withText(["One.", "Two."])).toBe(true);
  for (const bad of ["One.", [], [42], [""], null]) expect(withText(bad), JSON.stringify(bad)).toBe(false);
});
