// The virtual module the player and the page read (src/opera/plugin.mjs): made only from the pieces the door lets in, with explicit imports and no glob over the pieces folder.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { published } from "../../src/opera/gate.mjs";
import { loadersModule, operaPlugin, pieceModule, postersModule } from "../../src/opera/plugin.mjs";

const FIX = fileURLToPath(new URL("../fixtures/opera", import.meta.url));
const pieces = published(FIX, "2026-12-26");
const plugin = operaPlugin({ dir: () => FIX }) as unknown as { resolveId(id: string): string | undefined; load(id: string): string | undefined };
const load = (id: string) => plugin.load(plugin.resolveId(id)!);

test("the loaders name only the published piece, each a lazy import of its own module", () => {
  const m = load("virtual:opera")!;
  expect(m).toBe(loadersModule(pieces));
  expect(m).toContain('"plays-fine":()=>import("virtual:opera/piece/plays-fine")');
  for (const left of ["publish-no", "no-consent", "consent-no", "wrong-agent", "future-consent", "bad-slug", "no-record", "MARK-"]) expect(m, left).not.toContain(left);
  expect(m).not.toMatch(/^import /m);
});

test("a piece's module imports its scene and each of its pictures by name, as urls, and no glob", () => {
  const m = load("virtual:opera/piece/plays-fine")!;
  expect(m).toBe(pieceModule(pieces[0]));
  expect(m).toContain(`import scene from ${JSON.stringify(`${FIX}/plays-fine/scene.js`)};`);
  expect(m).toContain("board-MARK-PLAYS-3f9a.webp?url");
  expect(m).toContain('"board-MARK-PLAYS-3f9a":a0');
  expect(m).not.toMatch(/glob/);
});

test("a piece the door left out cannot be asked for", () => {
  for (const slug of ["publish-no", "no-consent", "future-consent", "no-record", "nothing"]) expect(() => load(`virtual:opera/piece/${slug}`), slug).toThrow(/not a published piece/);
});

test("the posters are those of the published piece, by cut", () => {
  const m = load("virtual:opera/posters")!;
  expect(m).toBe(postersModule(pieces));
  expect(m).toContain('"plays-fine":{"mid":u0}');
  expect(m).not.toContain("publish-no");
});

test("other ids are not the plugin's", () => {
  expect(plugin.resolveId("./x.js")).toBeUndefined();
  expect(plugin.load("something")).toBeUndefined();
});

test("the config turns the plugin on, and the page reads no pieces folder by glob", () => {
  expect(readFileSync(new URL("../../astro.config.mjs", import.meta.url), "utf8")).toContain("operaPlugin()");
  for (const f of ["src/pages/opera/[slug]/index.astro", "src/opera/player/entry.js", "src/opera/player/player.js"]) expect(readFileSync(new URL(`../../${f}`, import.meta.url), "utf8"), f).not.toMatch(/import\.meta\.glob/);
});
