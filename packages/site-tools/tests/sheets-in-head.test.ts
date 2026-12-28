import { describe, expect, it } from "vitest";
import { sheetsInHead } from "../sheets-in-head.mjs";

const L = (n: string) => `<link rel="stylesheet" href="/_astro/${n}.css">`;
const page = (head: string, body: string) => `<html><head>${head}</head><body>${body}</body></html>`;

describe("a page's stylesheets", () => {
  it("move from the body to the end of the head, in their order", () => {
    expect(sheetsInHead(page(L("base"), `<nav></nav>${L("a")} <p>x</p>${L("b")}`))).toBe(page(L("base") + L("a") + L("b"), `<nav></nav> <p>x</p>`));
  });
  it("keep their noscript, and their place among the others", () => {
    expect(sheetsInHead(page("", `${L("a")}<noscript>${L("n")}</noscript>${L("b")}`))).toBe(page(`${L("a")}<noscript>${L("n")}</noscript>${L("b")}`, ""));
  });
  it("linked twice are linked once, whatever other attributes they have", () => {
    const hi = '<link rel="stylesheet" href="/r.css" fetchpriority="high">';
    expect(sheetsInHead(page("", hi + hi))).toBe(page(hi, ""));
  });
  it("leave a page alone that has none in its body, with its other links and its noscript text", () => {
    const p = page(L("base"), '<link rel="preload" as="image" href="/x.webp"><noscript><p>no script</p></noscript>');
    expect(sheetsInHead(p)).toBe(p);
    expect(sheetsInHead("no head")).toBe("no head");
  });
});
