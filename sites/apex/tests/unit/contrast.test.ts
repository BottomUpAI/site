import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { contrast } from "@bottomuplabs/ui/contrast";
import { CODE_BG, SHIKI } from "@bottomuplabs/ui/shiki";
import { readFrom, renderNotebook } from "../../src/lib/notebook";

test("every highlighted token in a vendored notebook clears 4.5:1 in both schemes", async () => {
  expect(SHIKI.transformers?.some((t) => t.name === "bottomuplabs:contrast")).toBe(true);
  const root = new URL("../../src/content/notebooks/", import.meta.url);
  const slugs = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  expect(slugs.length).toBeGreaterThan(0);
  for (const slug of slugs) {
    // Like the loader, take the one .ipynb in the directory, whatever its name.
    const ipynb = readdirSync(new URL(`${slug}/`, root)).find((f) => f.endsWith(".ipynb"))!;
    const json = readFileSync(new URL(`${slug}/${ipynb}`, root), "utf8");
    const { cells } = await renderNotebook(json, slug, { readFile: readFrom(fileURLToPath(new URL(`${slug}/`, root))) });
    const html = cells.map((c) => c.html).join("");
    for (const [, scheme, colour] of html.matchAll(/--shiki-(light|dark):(#[0-9a-f]{6})/gi)) {
      expect(contrast(colour!, CODE_BG[scheme as "light" | "dark"]), `${slug} ${scheme} ${colour}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
