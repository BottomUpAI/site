// A reading some source did not make is hatched (data-unreported). The light's
// state sets the background shorthand, which resets background-image, so the
// hatch must be the more specific rule or it never shows (a tie goes to the
// later rule, and the states come first). Read from the real home.css.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { expect, test } from "vitest";

const css = readFileSync(fileURLToPath(new URL("../../../../packages/ui/src/styles/home.css", import.meta.url)), "utf8");

/** Specificity of a selector with no :is/:not: attributes and classes count, as the file's own selectors are. */
const weight = (selector: string) => (selector.match(/\[[^\]]+\]|\.[\w-]+/g) ?? []).length;
const rules = postcss.parse(css).nodes.flatMap((n) => (n.type === "rule" ? [n] : []));
const sets = (r: postcss.Rule, prop: RegExp) => r.nodes.some((d) => d.type === "decl" && prop.test(d.prop));

test("the hatch outweighs every rule that sets a light's or a cell's background", () => {
  const hatch = rules.filter((r) => sets(r, /^background-image$/) && r.selector.includes("data-unreported"));
  expect(hatch.length).toBe(1);
  const selectors = hatch[0]!.selectors;
  expect(selectors.some((s) => s.startsWith(".light"))).toBe(true);
  for (const sel of selectors) {
    const kind = sel.startsWith(".light") ? ".light" : ".cell";
    for (const r of rules) {
      if (r === hatch[0] || !sets(r, /^background(-image)?$/)) continue;
      for (const other of r.selectors.filter((o) => o.startsWith(kind))) {
        const later = rules.indexOf(r) < rules.indexOf(hatch[0]!);
        expect(weight(sel) > weight(other) || (weight(sel) === weight(other) && later && sets(r, /^background-image$/) === false), `${sel} vs ${other}`).toBe(true);
      }
    }
  }
});
