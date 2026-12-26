// The preloads home's built page carries for its scripts (src/lib/preload-home.mjs): every script the module scripts pull in, static or dynamic, is asked for
// at the first look at the page, ahead of the pictures, instead of one after another (the stage's chunk was asked for only after render's had come and run).
import { expect, test } from "vitest";
import { chunksOf, withPreloads } from "../../src/lib/preload-home.mjs";

const FILES: Record<string, string> = {
  "entry.js": 'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/scene.js","_astro/render.js"])))=>i.map(i=>d[i]);import{a as e}from"./render.js";import{t as s}from"./helper.js";var l=s(()=>import(`./scene.js`),__vite__mapDeps([0,1]))',
  "render.js": "export const a=1;",
  "helper.js": "export const t=1;",
  "scene.js": 'import{a}from"./render.js";import("./late.js");',
  "late.js": "export {};",
};
const read = (n: string) => FILES[n];
const PAGE = '<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title></head><body><script type="module" src="/_astro/entry.js"></script></body></html>';

test("a chunk is found through static imports, dynamic imports and the bundler's lists, once, and never the entry itself", () => {
  expect(chunksOf("entry.js", read).sort()).toEqual(["helper.js", "late.js", "render.js", "scene.js"]);
});

test("the preloads are the entry and its chunks, right after the viewport tag and before anything else in the head", () => {
  const html = withPreloads(PAGE, read);
  const links = [...html.matchAll(/<link rel="modulepreload" href="\/_astro\/([\w.-]+)">/g)].map((m) => m[1]);
  expect(links.slice(0, 1)).toEqual(["entry.js"]);
  expect(links.sort()).toEqual(["entry.js", "helper.js", "late.js", "render.js", "scene.js"]);
  expect(html.indexOf('<meta name="viewport"')).toBeLessThan(html.indexOf("modulepreload"));
  expect(html.indexOf("modulepreload")).toBeLessThan(html.indexOf("<title>"));
  expect(html.indexOf("<meta charset")).toBeLessThan(1024); // the charset stays within the first kilobyte
});

test("a page without module scripts, or whose scripts import nothing, is left as it was", () => {
  expect(withPreloads("<html><head></head><body></body></html>", read)).toBe("<html><head></head><body></body></html>");
  expect(withPreloads(PAGE, (n) => (n === "entry.js" ? "console.log(1)" : undefined))).toBe(PAGE);
});
