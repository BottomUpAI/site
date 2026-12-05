// The commit check (the catalog) and the build (the renderer) must agree: a
// notebook the catalog accepts can never make the renderer throw. Otherwise a
// push that passed the check would halt every publish.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { loadCatalog } from "../../src/lib/catalog.ts";
import { imageInfo, renderNotebook } from "../../src/lib/notebook.ts";

const md = (source: unknown, more: object = {}) => ({ cell_type: "markdown", metadata: {}, source, ...more });
const code = (source: unknown, outputs: unknown = []) => ({ cell_type: "code", metadata: {}, source, outputs });
const display = (data: unknown) => ({ output_type: "display_data", metadata: {}, data });
const b64 = (bytes: number[] | string) => Buffer.from(bytes as never).toString("base64");

const TRUNCATED = {
  png: b64([0x89, 0x50, 0x4e, 0x47]),
  gif: b64("GIF8"),
  webp: b64("RIFFxxxxWEBPVP8X"),
  webpLossless: b64("RIFFxxxxWEBPVP8L"),
  jpeg: b64([0xff, 0xd8, 0xff, 0xc0]),
};

const HOSTILE: Record<string, unknown> = {
  "metadata is null": { nbformat: 4, metadata: null, cells: [] },
  "metadata is a number": { nbformat: 4, metadata: 5, cells: [md("# T")] },
  "no metadata": { nbformat: 4, cells: [md("# T")] },
  "language_info is odd": { nbformat: 4, metadata: { language_info: { name: 7 } }, cells: [code("x")] },
  "a language that would break the fence": { nbformat: 4, metadata: { language_info: { name: "py\n```\n<b>" } }, cells: [code("x = 1")] },
  "cells of every wrong shape": { nbformat: 4, metadata: {}, cells: [null, 3, "x", [], {}, md(5), md(null), code(null, null), code(["a"], "x"), { cell_type: "code" }] },
  "truncated image outputs": {
    nbformat: 4,
    metadata: {},
    cells: [code("x", [display({ "image/png": "iVBORw==" }), display({ "image/png": TRUNCATED.png }), display({ "image/jpeg": TRUNCATED.jpeg }), display({ "image/png": 5 })])],
  },
  "truncated attachments": {
    nbformat: 4,
    metadata: {},
    cells: [md("![a](attachment:a) ![b](attachment:b) ![c](attachment:c) ![d](attachment:d)", { attachments: { a: { x: TRUNCATED.gif }, b: { x: TRUNCATED.webp }, c: { x: TRUNCATED.webpLossless }, d: 5 } })],
  },
  "truncated image files": { nbformat: 4, metadata: {}, cells: [md("![a](gif) ![b](webp) ![c](png)")] },
  "3000 nested divs": { nbformat: 4, metadata: {}, cells: [md("# T"), md("<div>".repeat(3000)), md("after")] },
  "3000 nested quotes": { nbformat: 4, metadata: {}, cells: [md(">".repeat(3000) + " deep")] },
  "a title that is only a script": { nbformat: 4, metadata: {}, cells: [md("# <script>alert(1)</script>")] },
  "outputs of every wrong shape": { nbformat: 4, metadata: {}, cells: [code("x", [null, 3, {}, { output_type: "error" }, { output_type: "stream", text: 5 }, display(null), display([])])] },
};

const FILES: Record<string, Buffer> = {
  gif: Buffer.from("GIF8"),
  webp: Buffer.from("RIFFxxxxWEBPVP8X"),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
};

describe("a notebook the catalog accepts always renders", () => {
  for (const [name, notebook] of Object.entries(HOSTILE)) {
    test(name, async () => {
      const root = mkdtempSync(join(tmpdir(), "accepted-"));
      mkdirSync(join(root, "s"));
      writeFileSync(join(root, "s/index.yaml"), "title: S\nnotebooks:\n  n:\n    status: in-progress\n");
      writeFileSync(join(root, "s/n.ipynb"), JSON.stringify(notebook));
      // Accepted by the check...
      expect(loadCatalog(root).subjects[0]!.notebooks).toHaveLength(1);
      // ...so it renders, with a title, whatever else it has to leave out.
      const rendered = await renderNotebook(JSON.stringify(notebook), "s/n.ipynb", { fallbackTitle: "n", readFile: (path) => FILES[path] });
      expect(rendered.title).not.toBe("");
      expect(rendered.titleHtml).not.toBe("");
    });
  }

  test("a cell that can't be rendered is replaced by a note, and the cells around it are kept", async () => {
    const rendered = await renderNotebook(JSON.stringify(HOSTILE["3000 nested divs"]), "s/n.ipynb");
    const html = rendered.cells.map((cell) => cell.html).join("\n");
    expect(html).toContain('<span class="not-shown">This cell could not be shown.</span>');
    expect(html).toContain("<p>after</p>");
    expect(rendered.warnings.some((warning) => /^s\/n\.ipynb: cell 2: could not be shown \(/.test(warning))).toBe(true);
  });

  test("a truncated image is an output that isn't shown, with a warning, not a failure", async () => {
    const rendered = await renderNotebook(JSON.stringify(HOSTILE["truncated image outputs"]), "s/n.ipynb");
    expect(rendered.cells[0]).toMatchObject({ outputs: [{ kind: "unrendered" }, { kind: "unrendered" }, { kind: "unrendered" }, { kind: "unrendered" }] });
    expect(rendered.warnings).toHaveLength(4);
  });

  test("a language name that isn't one falls back to python", async () => {
    const rendered = await renderNotebook(JSON.stringify(HOSTILE["a language that would break the fence"]), "s/n.ipynb");
    expect(rendered.cells).toHaveLength(1);
    expect(rendered.cells[0]!.html).toContain('data-language="python"');
  });

  test("a title with nothing left after sanitising falls back to the file's name", async () => {
    const rendered = await renderNotebook(JSON.stringify(HOSTILE["a title that is only a script"]), "s/n.ipynb", { fallbackTitle: "n" });
    expect(rendered.title).toBe("n");
  });
});

test("imageInfo never throws, whatever the bytes", () => {
  for (const base64 of Object.values(TRUNCATED)) expect(() => imageInfo(Buffer.from(base64, "base64"))).not.toThrow();
  expect(imageInfo(Buffer.from(TRUNCATED.png, "base64"))).toBeUndefined();
  expect(imageInfo(Buffer.alloc(0))).toBeUndefined();
});
