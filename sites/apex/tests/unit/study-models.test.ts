// The model room's models (src/rooms/study-models.ts): every study has one, a new study with an object the wall does not draw gets
// the sealed folio, and a drawing that throws gives way to the folio too, in the folio's own frame.
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, test } from "vitest";
import { studyModels } from "../../src/rooms/study-models";
import { ART as WALL_ART } from "../../src/wall/core.js";

// the wall's plain-JS kit, typed as far as this test uses it
const ART = WALL_ART as Record<string, { view: [number, number]; draw: (t: unknown, x: unknown) => string }>;

const REAL = "src/content/research";
const FOLIO = '<circle cx="60" cy="43" r="7.5"'; // the wax seal: only the folio draws it
const symbol = (defs: string, slug: string) => new RegExp(`<symbol id="rm-${slug}" viewBox="([^"]+)">([\\s\\S]*?)</symbol>`).exec(defs);
const slugs = () => readdirSync(REAL).filter((f) => f.endsWith(".yaml")).map((f) => f.replace(/^\d+-/, "").replace(/\.yaml$/, ""));

describe("study models", () => {
  const old = process.env["RESEARCH_DIR"];
  const dir = mkdtempSync(join(tmpdir(), "model-room-"));
  for (const f of readdirSync(REAL)) if (f.endsWith(".yaml")) copyFileSync(join(REAL, f), join(dir, f));
  const NEW = { n: 14, date: "2026-12-27", specimen: "astrolabe", title: "A study whose object is not drawn?", answer: "We do not know yet.", learned: "blind",
    strength: { kind: "descriptive", word: "Descriptive only", line: "One file." } };
  writeFileSync(join(dir, "14-new-object.yaml"), JSON.stringify(NEW));
  afterEach(() => { if (old === undefined) delete process.env["RESEARCH_DIR"]; else process.env["RESEARCH_DIR"] = old; });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("every study in src/content/research has a model, whose <use> names a symbol in the sprite", () => {
    const rm = studyModels();
    expect(slugs().length).toBe(12);
    for (const s of slugs()) {
      const m = rm.models.get(s);
      expect(m, s).toBeDefined();
      expect(m!.svg).toContain(`<use href="#rm-${s}"/>`);
      expect(symbol(rm.defs, s), s).not.toBeNull();
    }
    expect(rm.pictures.get("weather-map")).toMatch(/\.webp/);
  });

  test("one study's page asks only for its own model", () => {
    const rm = studyModels("longer-prompts");
    expect([...rm.models.keys()]).toEqual(["longer-prompts"]);
    expect(rm.defs).not.toContain('id="rm-wrong-note"');
  });

  test("a 13th study naming an object the wall does not draw gets the sealed folio, and nothing throws", () => {
    process.env["RESEARCH_DIR"] = dir;
    const rm = studyModels();
    expect(rm.models.size).toBe(13);
    const m = rm.models.get("new-object");
    expect(m).toBeDefined();
    const sym = symbol(rm.defs, "new-object")!;
    expect(sym[1]).toBe(`0 0 ${ART["spec-generic"]!.view.join(" ")}`);
    expect(sym[2]).toContain(FOLIO);
  });

  test("a study whose drawing throws hangs the folio, in the folio's frame", () => {
    const keep = ART["paper-longer-prompts"]!.draw;
    ART["paper-longer-prompts"]!.draw = () => { throw new Error("broken drawing"); };
    try {
      const rm = studyModels();
      const m = rm.models.get("longer-prompts")!;
      expect(m).toBeDefined();
      const sym = symbol(rm.defs, "longer-prompts")!;
      expect(sym[2]).toContain(FOLIO);
      expect(sym[1]).toBe("0 0 120 84");
      // the other studies still draw their own
      expect(symbol(rm.defs, "wrong-note")![2]).not.toContain(FOLIO);
    } finally { ART["paper-longer-prompts"]!.draw = keep; }
  });
});
