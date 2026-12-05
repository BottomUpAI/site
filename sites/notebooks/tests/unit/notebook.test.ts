import { describe, expect, test } from "vitest";
import { pngSize, renderNotebook, terminalText, type RenderOptions } from "../../src/lib/notebook.ts";

// A 1×1 PNG.
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==";

type CellJson = Record<string, unknown>;
const markdown = (source: string | string[]): CellJson => ({ cell_type: "markdown", metadata: {}, source });
const code = (source: string, outputs: unknown[] = []): CellJson => ({
  cell_type: "code",
  execution_count: 1,
  metadata: {},
  source,
  outputs,
});
const notebook = (...cells: CellJson[]) =>
  JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { language_info: { name: "python" } }, cells });

const render = (...cells: CellJson[]) => renderNotebook(notebook(...cells), "test.ipynb");
const renderAs = (options: RenderOptions, ...cells: CellJson[]) => renderNotebook(notebook(...cells), "test.ipynb", options);
const htmlOf = (result: { cells: { html: string }[] }) => result.cells.map((c) => c.html).join("\n");

describe("terminalText", () => {
  test("strips ANSI colour codes", () => {
    expect(terminalText("\x1b[2mUsing\x1b[0m \x1b[1m3 packages\x1b[0m")).toBe("Using 3 packages");
  });

  test("keeps only what follows the last carriage return on a line", () => {
    expect(terminalText("10%\r50%\r100%\ndone\n")).toBe("100%\ndone");
  });
});

describe("pngSize", () => {
  test("reads width and height", () => {
    expect(pngSize(Buffer.from(PNG, "base64"))).toEqual({ width: 1, height: 1 });
  });

  test("rejects bytes that aren't a PNG", () => {
    expect(() => pngSize(Buffer.from("not a png at all, not at all"))).toThrow(/not a PNG/);
  });
});

describe("renderNotebook", () => {
  test("takes the title from the first cell and drops it from the body", async () => {
    const result = await render(markdown(["# My title\n", "\n", "Intro."]));
    expect(result.title).toBe("My title");
    expect(result.cells).toHaveLength(1);
    expect(result.cells[0]).toMatchObject({ kind: "markdown" });
    expect(JSON.stringify(result.cells)).not.toContain("My title");
  });

  test("a title keeps its inline Markdown in titleHtml and is plain text in title", async () => {
    const result = await render(markdown("# What is `torch.nn` *really*? A & B"));
    expect(result.titleHtml).toBe("What is <code>torch.nn</code> <em>really</em>? A &#x26; B");
    expect(result.title).toBe("What is torch.nn really? A & B");
  });

  test("a title-only first cell leaves no empty cell", async () => {
    const result = await render(markdown("# Title"), code("x = 1"));
    expect(result.cells.map((c) => c.kind)).toEqual(["code"]);
  });

  test("turns later top-level headings into h2, under the page's h1", async () => {
    const result = await render(markdown("# Title"), markdown("# Summary"));
    expect(result.cells[0]).toMatchObject({ html: expect.stringMatching(/^<h2 id="summary">Summary<\/h2>$/) });
  });

  test("highlights code cells, with colours only as custom properties", async () => {
    const result = await render(markdown("# T"), code("import numpy"));
    const cell = result.cells[0];
    expect(cell).toMatchObject({ kind: "code", number: 2 });
    const html = cell?.kind === "code" ? cell.html : "";
    expect(html).toContain('data-language="python"');
    // Every inline style is custom properties only (html-validate's no-inline-style).
    for (const [, style] of html.matchAll(/style="([^"]*)"/g)) {
      for (const declaration of style!.split(";").filter((d) => d.trim() !== "")) {
        expect(declaration.trim()).toMatch(/^--/);
      }
    }
  });

  test("a code cell holding ``` can't close its own fence", async () => {
    const result = await render(markdown("# T"), code('s = """\n```\n"""'));
    const html = result.cells[0]?.kind === "code" ? result.cells[0].html : "";
    expect(html.match(/<pre/g)).toHaveLength(1);
    expect(html).toContain("```");
  });

  test("converts stream, result, error and image outputs, in order", async () => {
    const result = await render(
      markdown("# T"),
      code("run()", [
        { output_type: "stream", name: "stdout", text: ["\x1b[1mhello\x1b[0m\n"] },
        { output_type: "stream", name: "stderr", text: "" },
        { output_type: "execute_result", execution_count: 1, metadata: {}, data: { "text/plain": "(6, 96, 96, 3)" } },
        { output_type: "display_data", metadata: {}, data: { "image/png": `${PNG}\n`, "text/plain": "<Figure>" } },
        { output_type: "error", ename: "ValueError", evalue: "bad", traceback: ["\x1b[31mValueError\x1b[0m: bad"] },
      ]),
    );
    const cell = result.cells[0];
    expect(cell?.kind === "code" && cell.outputs).toEqual([
      { kind: "text", text: "hello", stream: "stdout" },
      { kind: "text", text: "(6, 96, 96, 3)", stream: "result" },
      { kind: "image", file: expect.stringMatching(/^[0-9a-f]{16}\.png$/), width: 1, height: 1 },
      { kind: "text", text: "ValueError: bad", stream: "error" },
    ]);
    expect(result.images).toEqual([{ file: expect.stringMatching(/\.png$/), base64: PNG }]);
  });

  test("the same image twice is stored once", async () => {
    const image = { output_type: "display_data", metadata: {}, data: { "image/png": PNG } };
    const result = await render(markdown("# T"), code("a", [image]), code("b", [image]));
    expect(result.images).toHaveLength(1);
  });

  test("an ipywidgets output becomes a widget placeholder, not its text/plain repr", async () => {
    const widget = {
      output_type: "display_data",
      metadata: {},
      data: {
        "application/vnd.jupyter.widget-view+json": { model_id: "abc", version_major: 2, version_minor: 0 },
        "text/plain": "interactive(children=(IntSlider(value=0, description='f', max=179), Output()))",
      },
    };
    const result = await render(markdown("# T"), code("interact(look)", [widget]));
    const cell = result.cells[0];
    expect(cell?.kind === "code" && cell.outputs).toEqual([{ kind: "widget" }]);
  });

  test("the title comes from index.yaml first, then the first cell, then any heading, then the file name", async () => {
    const given = await renderAs({ title: "From the index", fallbackTitle: "file" }, markdown("# In the notebook\n\nIntro."));
    expect(given.title).toBe("From the index");
    // The notebook's own leading heading is still dropped: the page has one <h1>.
    expect(htmlOf(given)).not.toContain("In the notebook");

    const late = await renderAs({ fallbackTitle: "file" }, code("x = 1"), markdown("Intro.\n\n# Late title\n\nMore."));
    expect(late.title).toBe("Late title");
    expect(htmlOf(late)).toContain('<h2 id="late-title">Late title</h2>');

    const none = await renderAs({ fallbackTitle: "00-file-name" }, code("x = 1"));
    expect(none.title).toBe("00-file-name");
    expect((await render(code("x = 1"))).title).toBe("test.ipynb");
    expect([...given.warnings, ...late.warnings, ...none.warnings]).toEqual([]);
  });

  test("an output with no renderer is noted on the page and warned about", async () => {
    const html = { output_type: "display_data", metadata: {}, data: { "text/html": "<b>x</b>", "application/json": "{}" } };
    const result = await render(markdown("# T"), code("x", [html]));
    expect(result.cells[0]).toMatchObject({ outputs: [{ kind: "unrendered", types: ["text/html", "application/json"] }] });
    expect(result.warnings).toEqual(["test.ipynb: cell 2: output not shown (text/html, application/json)"]);
  });

  test("an output of a shape nbformat doesn't define is noted too, not a failure", async () => {
    const result = await render(markdown("# T"), code("x", [{ output_type: "update_display_data", data: {} }, { output_type: "stream", name: "log", text: "x" }]));
    expect(result.cells[0]).toMatchObject({
      outputs: [
        { kind: "unrendered", types: ["update_display_data"] },
        { kind: "unrendered", types: ["stream"] },
      ],
    });
  });

  test("a JPEG output is an image", async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 2, 0, 3]), Buffer.alloc(12)]).toString("base64");
    const result = await render(markdown("# T"), code("x", [{ output_type: "display_data", metadata: {}, data: { "image/jpeg": jpeg } }]));
    expect(result.cells[0]).toMatchObject({ outputs: [{ kind: "image", file: expect.stringMatching(/\.jpg$/), width: 3, height: 2 }] });
  });

  test("a table's column alignment is a class, not the deprecated align attribute", async () => {
    const result = await render(markdown("# T"), markdown("| a | b | c |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |"));
    const html = htmlOf(result);
    expect(html).not.toContain("align=");
    expect(html).toContain('<th class="align-left">a</th>');
    expect(html).toContain('<td class="align-center">2</td>');
    expect(html).toContain('<td class="align-right">3</td>');
  });

  test("a task list's checkboxes say what they mean to a screen reader", async () => {
    const html = htmlOf(await render(markdown("# T"), markdown("- [x] done\n- [ ] not yet")));
    expect(html).toContain('<input type="checkbox" checked disabled aria-label="Done">');
    expect(html).toContain('<input type="checkbox" disabled aria-label="Not done">');
  });

  test("a second heading with the same text gets its own id", async () => {
    const result = await render(markdown("# T"), markdown("## Setup"), markdown("## Setup\n\n## Setup"));
    // Within one cell the second is "-1" (Astro's own numbering); across cells, the next free "-2".
    expect(htmlOf(result).match(/id="[^"]+"/g)).toEqual(['id="setup"', 'id="setup-2"', 'id="setup-1"']);
    expect(result.warnings).toEqual([]);
  });

  test("[[WRITE: ...]] in a notebook is ordinary text here", async () => {
    const result = await render(markdown("# T"), markdown("[[WRITE: intro]]"));
    expect(htmlOf(result)).toBe("<p>[[WRITE: intro]]</p>");
  });

  test("links: fragments and web addresses stay; relative links and other schemes become their text", async () => {
    const result = await render(
      markdown("# T"),
      markdown("[a](#setup) [b](https://example.com/x) [c](mailto:x@example.com) [d](../other.ipynb) [e](javascript:alert(1)) [f](//x.example/y)"),
    );
    const html = htmlOf(result);
    expect(html).toContain('<a href="#setup">a</a> <a href="https://example.com/x">b</a> <a href="mailto:x@example.com">c</a> d e f');
    expect(result.warnings).toEqual([
      "test.ipynb: cell 2: link to ../other.ipynb removed (only web addresses and #fragments work on the site)",
      "test.ipynb: cell 2: link to javascript:alert(1) removed (only web addresses and #fragments work on the site)",
      "test.ipynb: cell 2: link to //x.example/y removed (only web addresses and #fragments work on the site)",
    ]);
  });

  test("the summary is the first paragraph, as plain text, cut at a word", async () => {
    const short = await render(markdown("# T\n\n![x](missing.png)\n\nA *short* `intro` &amp; more.\n\nSecond."));
    expect(short.summary).toBe("A short intro & more.");
    const long = await render(markdown(`# T\n\n${"word ".repeat(100)}`));
    expect(long.summary.length).toBeLessThanOrEqual(240);
    expect(long.summary).toMatch(/word word…$/);
    expect((await render(code("x"))).summary).toBe("");
  });

  test("cells nbformat doesn't define are skipped with a warning; a missing outputs list is empty", async () => {
    const result = await render(markdown("# T"), { cell_type: "heading", source: "x" }, { cell_type: "code", source: "y = 2" });
    expect(result.cells).toMatchObject([{ kind: "code", number: 3, outputs: [] }]);
    expect(result.warnings).toEqual(["test.ipynb: cell 2: unknown cell type heading skipped"]);
  });

  test("a file that isn't JSON, or isn't an nbformat 4 notebook, is an error", async () => {
    await expect(renderNotebook("{ nope", "test.ipynb")).rejects.toThrow(/^test.ipynb: not valid JSON$/);
    await expect(renderNotebook('{"nbformat": 3, "worksheets": []}', "test.ipynb")).rejects.toThrow(/^test.ipynb: not an nbformat 4 notebook/);
  });

  test("a title that starts with a number stays a title, not a list", async () => {
    const numbered = await render(markdown("# 00. PyTorch Fundamentals"));
    expect(numbered.titleHtml).toBe("00. PyTorch Fundamentals");
    const bulleted = await render(markdown("# - dash first"));
    expect(bulleted.titleHtml).toBe("- dash first");
  });
});

describe("renderNotebook, images in Markdown cells", () => {
  // A 3×2 GIF header, enough for its size.
  const GIF = Buffer.concat([Buffer.from("GIF89a"), Buffer.from([3, 0, 2, 0]), Buffer.alloc(16)]);
  const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="117" height="20"></svg>');
  const files: Record<string, Buffer> = {
    "images/tiny.png": Buffer.from(PNG, "base64"),
    "images/anim.gif": GIF,
    "badge.svg": SVG,
  };
  const renderWith = (...cells: CellJson[]) =>
    renderNotebook(notebook(...cells), "test.ipynb", { base: "/notebooks/t/", readFile: (path) => files[path] });

  test("a relative image is served by content hash from the page's directory, with its size", async () => {
    const result = await renderWith(markdown("# T"), markdown("![a tiny thing](images/tiny.png)"));
    const html = result.cells[0]?.html ?? "";
    expect(html).toMatch(/<img src="\/notebooks\/t\/[0-9a-f]{16}\.png" alt="a tiny thing"/);
    expect(html).toContain('width="1" height="1" loading="lazy" decoding="async"');
    expect(result.images).toEqual([{ file: expect.stringMatching(/^[0-9a-f]{16}\.png$/), base64: PNG }]);
  });

  test("raw HTML <img> tags, GIFs and SVGs work too", async () => {
    const result = await renderWith(
      markdown("# T"),
      markdown('<a href="https://example.com"><img src="badge.svg" alt="badge"/></a>\n\n![g](./images/anim.gif)'),
    );
    const html = result.cells[0]?.html ?? "";
    expect(html).toMatch(/src="\/notebooks\/t\/[0-9a-f]{16}\.svg" alt="badge" width="117" height="20"/);
    expect(html).toMatch(/src="\/notebooks\/t\/[0-9a-f]{16}\.gif" alt="g" width="3" height="2"/);
    expect(result.images.map((i) => i.file.split(".")[1]).sort()).toEqual(["gif", "svg"]);
  });

  test("a remote image, one outside the notebook's directory, or a missing one becomes a note", async () => {
    const result = await renderWith(
      markdown("# T"),
      markdown("![x](https://example.com/x.png)\n\n![y](../tiny.png)\n\n![z](images/nope.png)"),
    );
    const html = htmlOf(result);
    expect(html).not.toContain("<img");
    expect(html).toContain('<span class="not-shown">Image not shown: <a href="https://example.com/x.png">https://example.com/x.png</a></span>');
    expect(html).toContain('<span class="not-shown">Image not shown: ../tiny.png</span>');
    expect(html).toContain('<span class="not-shown">Image not shown: images/nope.png</span>');
    expect(result.warnings).toEqual([
      "test.ipynb: cell 2: image https://example.com/x.png not shown (the site serves only images stored beside the notebook)",
      "test.ipynb: cell 2: image ../tiny.png not shown (the site serves only images stored beside the notebook)",
      "test.ipynb: cell 2: image images/nope.png not shown (no such file beside the notebook)",
    ]);
  });

  test("a file that isn't an image becomes a note", async () => {
    const result = await renderNotebook(notebook(markdown("# T"), markdown("![x](notes.txt)")), "test.ipynb", {
      readFile: () => Buffer.from("hello"),
    });
    expect(htmlOf(result)).toContain("Image not shown: notes.txt");
    expect(result.warnings).toEqual(["test.ipynb: cell 2: image notes.txt not shown (not a PNG, JPEG, GIF, WebP or SVG image)"]);
  });

  test("a Markdown attachment is stored like any other image; a missing one becomes a note", async () => {
    const cell = { ...markdown("![pasted](attachment:shot.png) ![gone](attachment:other.png)"), attachments: { "shot.png": { "image/png": PNG } } };
    const result = await renderWith(markdown("# T"), cell);
    const html = htmlOf(result);
    expect(html).toMatch(/<img src="\/notebooks\/t\/[0-9a-f]{16}\.png" alt="pasted" width="1" height="1"/);
    expect(html).toContain("Image not shown: attachment:other.png");
    expect(result.images).toHaveLength(1);
  });
});
