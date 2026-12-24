// The house palette the council page draws with is a stylesheet of its own (no <style> in the body, nothing inline); it must be
// exactly what the palette module makes for "house", so the file can never drift from the table.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { agentPaletteCss } from "../../../../packages/ui/src/agents/palette";

test("council-house.css is the house palette, as agentPaletteCss makes it", () => {
  const css = readFileSync(fileURLToPath(new URL("../../src/styles/council-house.css", import.meta.url)), "utf8");
  expect(css.replace(/^\/\*[\s\S]*?\*\/\s*/, "").trim()).toBe(agentPaletteCss("house"));
});
