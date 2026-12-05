import { describe, expect, test } from "vitest";
import { renderNotebook } from "../../src/lib/notebook.ts";

const render = async (source: string) => {
  const json = JSON.stringify({
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {},
    cells: [
      { cell_type: "markdown", metadata: {}, source: "# T" },
      { cell_type: "markdown", metadata: {}, source },
    ],
  });
  const result = await renderNotebook(json, "t.ipynb", { readFile: () => undefined });
  return { html: result.cells.map((c) => c.html).join("\n"), warnings: result.warnings };
};

describe("raw HTML in a Markdown cell", () => {
  test("scripts, styles, frames and forms are removed with their contents", async () => {
    const { html, warnings } = await render(
      'Before.\n\n<script>alert(1)</script>\n<style>p { color: red }</style>\n<iframe src="https://x.example/"></iframe>\n<form action="/x"><input name="q"><button>Go</button></form>\n<object data="x"></object><embed src="x">\n\nAfter.',
    );
    expect(html).toContain("<p>Before.</p>");
    expect(html).toContain("<p>After.</p>");
    expect(html).not.toMatch(/alert|color: red|<iframe|<form|<input|<button|<object|<embed|<script|<style/);
    expect(warnings).toEqual(["t.ipynb: cell 2: removed from raw HTML: <script>, <style>, <iframe>, <form>, <object>, <embed>"]);
  });

  test("event handlers, inline styles and classes are removed; the element stays", async () => {
    const { html, warnings } = await render('<div onclick="alert(1)" style="color:red" class="x" id="box">Kept <b onmouseover="x()">bold</b></div>');
    expect(html).toContain('<div id="box">Kept <b>bold</b></div>');
    expect(warnings).toEqual(["t.ipynb: cell 2: removed from raw HTML: onclick, style, class, onmouseover"]);
  });

  test("a javascript: link in raw HTML becomes its text", async () => {
    const { html } = await render('<a href="javascript:alert(1)">click</a> <a href="JaVaScRiPt:alert(1)">me</a> <a href=" data:text/html,x">too</a>');
    expect(html).not.toMatch(/<a\b/);
    expect(html).toContain("click");
  });

  test("unknown elements are unwrapped: their text stays", async () => {
    const { html } = await render("<center><font color=red>Centred</font></center> <marquee>text</marquee>");
    expect(html).toContain("Centred");
    expect(html).toContain("text");
    expect(html).not.toMatch(/<center|<font|<marquee/);
  });

  test("ordinary formatting survives: details, tables, lists, sub and sup, kbd, images", async () => {
    const source =
      '<details open><summary>More</summary>\n\nInside *Markdown*.\n\n</details>\n\n<table><thead><tr><th colspan="2">H</th></tr></thead><tbody><tr><td>a</td><td rowspan="1">b</td></tr></tbody></table>\n\nx<sup>2</sup> H<sub>2</sub>O <kbd>Ctrl</kbd><br>\n<img src="pic.png" alt="pic" width="10" height="5">';
    const { html } = await render(source);
    expect(html).toContain("<details open><summary>More</summary>");
    expect(html).toContain("<em>Markdown</em>");
    expect(html).toContain('<th colspan="2">H</th>');
    expect(html).toContain('<td rowspan="1">b</td>');
    expect(html).toContain("x<sup>2</sup> H<sub>2</sub>O <kbd>Ctrl</kbd><br>");
    // The image has no file here, so it's a note; the point is that it reached the image step.
    expect(html).toContain("Image not shown: pic.png");
  });

  test("what Markdown itself generates is untouched: task lists, footnotes, highlighted code", async () => {
    const { html, warnings } = await render("- [x] done\n- [ ] not\n\nNote.[^1]\n\n```python\nx = 1\n```\n\n[^1]: The note.");
    expect(html).toContain('class="contains-task-list"');
    expect(html).toContain('<input type="checkbox" checked disabled aria-label="Done">');
    expect(html).toContain("data-footnote-ref");
    expect(html).toContain('data-language="python"');
    expect(warnings).toEqual([]);
  });

  test("raw HTML can't pass itself off as generated", async () => {
    const { html } = await render('<pre class="astro-code" onclick="x()" data-md><code>x</code></pre>');
    // It's highlighted like any code block (as plain text), with only what the highlighter writes.
    expect(html).not.toMatch(/onclick|data-md/);
    expect(html).toContain('data-language="plaintext"');
  });

  test("a code block written as raw HTML is still highlighted", async () => {
    const { html } = await render('<pre><code class="language-python">x = 1\n</code></pre>');
    expect(html).toContain('data-language="python"');
  });
});
