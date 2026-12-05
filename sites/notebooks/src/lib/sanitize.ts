// Raw HTML in a notebook's Markdown cells, cut down to formatting.
//
// A notebook may be someone else's. The site's CSP already stops scripts and
// other origins; this keeps the markup itself to what a page of prose needs,
// so a pasted <style>, form or event handler can't restyle or break the page.
//
// Only HTML the author wrote is touched. Elements Markdown itself generated
// (task-list checkboxes, footnotes, tables) are marked before raw HTML is
// parsed and left alone after; the mark is a random attribute name, so raw
// HTML can't carry it.
import { randomBytes } from "node:crypto";
import type { Element, ElementContent, Root } from "hast";

/** Elements kept, with their own attributes filtered. */
const ALLOWED = new Set(
  (
    "a abbr b blockquote br caption cite code col colgroup dd del details dfn div dl dt em figcaption figure " +
    "h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q s samp small span strong sub summary sup " +
    "table tbody td tfoot th thead tr u ul var"
  ).split(" "),
);

/** Elements removed along with everything inside them. Any other element not
 *  in ALLOWED is unwrapped: it goes, its contents stay. */
const DROPPED = new Set(
  (
    "script style iframe object embed form template noscript svg math audio video canvas " +
    "select textarea button input link meta base head title"
  ).split(" "),
);

/** Attributes kept (as hast property names), and the elements they're kept on. */
const ATTRIBUTES: Record<string, Set<string> | "any"> = {
  id: "any",
  title: "any",
  href: new Set(["a"]),
  src: new Set(["img"]),
  alt: new Set(["img"]),
  width: new Set(["img"]),
  height: new Set(["img"]),
  colSpan: new Set(["td", "th"]),
  rowSpan: new Set(["td", "th"]),
  open: new Set(["details"]),
  start: new Set(["ol"]),
};

const attributeName = (property: string) => (property === "className" ? "class" : property.toLowerCase());

export type Sanitizer = {
  /** Rehype plugin, to run before rehype-raw: marks every element as generated. */
  mark: () => (tree: Root) => void;
  /** Rehype plugin, to run after rehype-raw: filters the elements that aren't marked.
   *  `report` is given what was removed, in document order, if anything was. */
  sanitize: (report: (removed: string[]) => void) => () => (tree: Root) => void;
};

export function createSanitizer(): Sanitizer {
  // "data-g<letters>" as an attribute; letters only, so it survives the trip
  // through the HTML parser unchanged.
  const marker = `dataG${[...randomBytes(12)].map((byte) => String.fromCharCode(97 + (byte % 26))).join("")}`;

  const markAll = (node: Root | Element) => {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      child.properties[marker] = "";
      markAll(child);
    }
  };

  const clean = (parent: Root | Element, removed: string[]) => {
    const kept: ElementContent[] = [];
    const note = (what: string) => {
      if (!removed.includes(what)) removed.push(what);
    };
    for (const child of parent.children) {
      if (child.type === "comment" || child.type === "doctype") continue;
      if (child.type !== "element") {
        kept.push(child as ElementContent);
        continue;
      }
      if (marker in child.properties) {
        delete child.properties[marker];
        clean(child, removed);
        kept.push(child);
        continue;
      }
      if (DROPPED.has(child.tagName)) {
        note(`<${child.tagName}>`);
        continue;
      }
      if (!ALLOWED.has(child.tagName)) {
        clean(child, removed);
        kept.push(...child.children);
        continue;
      }
      for (const [property, value] of Object.entries(child.properties)) {
        const on = ATTRIBUTES[property];
        if (on === "any" || on?.has(child.tagName)) continue;
        // A code block's language, so it's highlighted like a fenced one.
        if (property === "className" && child.tagName === "code" && Array.isArray(value)) {
          const languages = value.map(String).filter((name) => name.startsWith("language-"));
          if (languages.length === value.length) continue;
          child.properties[property] = languages;
        } else {
          delete child.properties[property];
        }
        note(attributeName(property));
      }
      clean(child, removed);
      kept.push(child);
    }
    (parent.children as ElementContent[]) = kept;
  };

  return {
    mark: () => (tree) => markAll(tree),
    sanitize: (report) => () => (tree) => {
      const removed: string[] = [];
      clean(tree, removed);
      if (removed.length > 0) report(removed);
    },
  };
}
