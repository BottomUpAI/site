#!/usr/bin/env node
// Writes tests/fixtures/notebooks/: a miniature notebooks repo that exercises
// every case the site handles. The output is committed; run this again only to
// change the fixtures:
//
//   node tests/fixtures/make-fixtures.mjs
//
// Everything here is deterministic (no dates from the clock, no randomness),
// because the browser tests compare screenshots of these pages.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "notebooks");
rmSync(root, { recursive: true, force: true });

const write = (path, content) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};

/** An RGB PNG whose pixels come from `pixel(x, y)`. */
function png(width, height, pixel) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rows.set(pixel(x, y), y * (1 + width * 3) + 1 + x * 3);
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const GRID = png(48, 32, (x, y) => ((x >> 3) + (y >> 3)) % 2 === 0 ? [40, 90, 160] : [230, 225, 210]);
const RAMP = png(64, 16, (x) => [x * 4, 120, 255 - x * 4]);
const DOT = png(12, 12, (x, y) => ((x - 6) ** 2 + (y - 6) ** 2 < 25 ? [190, 60, 50] : [245, 245, 240]));

const md = (source, extra = {}) => ({ cell_type: "markdown", metadata: {}, source, ...extra });
const code = (source, outputs = [], count = 1) => ({ cell_type: "code", execution_count: count, metadata: {}, source, outputs });
const notebook = (...cells) =>
  `${JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { language_info: { name: "python" } }, cells }, null, 1)}\n`;

const stream = (name, text) => ({ output_type: "stream", name, text });
const result = (text) => ({ output_type: "execute_result", execution_count: 1, metadata: {}, data: { "text/plain": text } });
const image = (bytes) => ({ output_type: "display_data", metadata: {}, data: { "image/png": bytes.toString("base64"), "text/plain": "<Figure>" } });

// ---------- basics ----------

write(
  "basics/index.yaml",
  `title: Basics
description: Fixture notebooks, one for each kind of content the site shows.
notebooks:
  00-markdown:
    status: complete
    started: 2026-11-01
    completed: 2026-11-03
  01-outputs:
    status: complete
    started: 2026-11-08
    completed: 2026-11-10
    by: nathan
    description: Every kind of output a code cell can leave behind.
  02-rough-edges:
    status: in-progress
    started: 2026-11-12
    by: claude
  03-draft:
    status: draft
`,
);
write("basics/images/grid.png", GRID);
write("basics/checks.py", "def check(value):\n    assert value\n");

write(
  "basics/00-markdown.ipynb",
  notebook(
    md(
      "# Markdown, start to finish\n\nA first paragraph with *emphasis*, `inline code`, and a [link](https://example.com/). It is the summary lists show when the index gives no description.",
    ),
    md("## A table\n\n| Shape | Elements |\n| :-- | --: |\n| `(2, 3)` | 6 |\n| `(4, 4, 4)` | 64 |\n"),
    md("## An image stored beside the notebook\n\n![A blue and cream checkerboard](images/grid.png)\n"),
    md("## Lists\n\n1. First\n2. Second\n   - nested\n   - again\n\n- [x] done\n- [ ] not yet\n"),
    md("## A quotation and a note\n\n> Quoted text.\n\nA claim with a footnote.[^1]\n\n[^1]: The footnote.\n"),
    md('## Folded detail\n\n<details><summary>Show the detail</summary>\n\nHidden until opened, with x<sup>2</sup> and H<sub>2</sub>O.\n\n</details>\n'),
    md("## Code in prose\n\n```python\ndef double(x):\n    return 2 * x  # a comment\n```\n"),
    md("# A second top-level heading\n\nIt becomes a second-level heading on the page.\n"),
  ),
);

write(
  "basics/01-outputs.ipynb",
  notebook(
    md("# Every kind of output"),
    code('print("to standard output")', [stream("stdout", "to standard output\n")]),
    code('import sys\nprint("to standard error", file=sys.stderr)', [stream("stderr", "to standard error\n")], 2),
    code("(6, 96, 96, 3)", [result("(6, 96, 96, 3)")], 3),
    code("show(ramp)", [image(RAMP)], 4),
    code("1 / 0", [
      {
        output_type: "error",
        ename: "ZeroDivisionError",
        evalue: "division by zero",
        traceback: [
          "\u001b[31m---------------------------------------------------------------------------\u001b[39m",
          "\u001b[31mZeroDivisionError\u001b[39m                         Traceback (most recent call last)",
          "Cell \u001b[32mIn[5]\u001b[39m, line 1\n----> 1 1 / 0",
          "\u001b[31mZeroDivisionError\u001b[39m: division by zero",
        ],
      },
    ], 5),
    code("interact(look, frame=(0, 179))", [
      {
        output_type: "display_data",
        metadata: {},
        data: {
          "application/vnd.jupyter.widget-view+json": { model_id: "abc123", version_major: 2, version_minor: 0 },
          "text/plain": "interactive(children=(IntSlider(value=0, max=179), Output()))",
        },
      },
    ], 6),
    code("frame.to_html()", [{ output_type: "display_data", metadata: {}, data: { "text/html": "<table><tr><td>1</td></tr></table>" } }], 7),
    code(`long = "${"wide ".repeat(40).trim()}"\nlong`, [result(`'${"wide ".repeat(40).trim()}'`)], 8),
    code("for i in range(3):\n    print(i)\nshow(dot)", [stream("stdout", "0\n1\n2\n"), image(DOT)], 9),
  ),
);

write(
  "basics/02-rough-edges.ipynb",
  notebook(
    code("# No title cell: this notebook starts with code.\nx = 1"),
    md("Some prose before any heading.\n\n## Setup\n\nA pasted image: ![pasted](attachment:dot.png)\n", {
      attachments: { "dot.png": { "image/png": DOT.toString("base64") } },
    }),
    md("## Setup\n\nThe same heading again. An image on another host: ![remote](https://example.com/figure.png)\n"),
    md(
      'Raw HTML: <span style="color: red" onclick="alert(1)">styled</span> text.\n\n<script>alert("no")</script>\n\n<center>Centred, once.</center>\n',
    ),
    md("A link into the author's own files: [the helper](../checks.py). And a missing image: ![gone](images/gone.png)\n"),
    { cell_type: "raw", metadata: {}, source: "raw cells are not shown" },
    code("", []),
  ),
);

write("basics/03-draft.ipynb", "{ a draft may be anything, even this\n");
write("basics/zz-scratch.ipynb", notebook(md("# Scratch"), code("pass")));

// ---------- borrowed ----------

write(
  "borrowed/index.yaml",
  `title: Borrowed
notebooks:
  tutorial:
    status: complete
    started: 2026-10-18
    completed: 2026-10-20
    by: third-party
    source: https://example.com/tutorial
    licence: TUTORIAL-LICENSE
    title: A tutorial, worked through
`,
);
write("borrowed/tutorial/TUTORIAL-LICENSE", "MIT License\n\nCopyright (c) 2026 An Example Author\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.\n");
write("borrowed/tutorial/figure.png", GRID);
write("borrowed/tutorial/utils.py", "VALUE = 1\n");
write(
  "borrowed/tutorial/tutorial.ipynb",
  notebook(
    md("# The original title\n\nThe index gives this notebook a different title; the original heading is not shown.\n\n![The same checkerboard](figure.png)"),
    code("from utils import VALUE\nVALUE", [result("1")]),
  ),
);

// ---------- long-form ----------

write(
  "long-form/index.yaml",
  `title: Long Form
description: Where a long notebook and its neighbours live.
notebooks:
  00-long:
    status: in-progress
    started: 2026-11-15
  01-short:
    status: complete
    started: 2026-11-18
    completed: 2026-11-20
    description: A short one, described in the index.
  02-next:
    status: complete
    started: 2026-11-24
    completed: 2026-11-25
    by: claude
`,
);
const long = [md("# A long notebook\n\nOne hundred and fifty cells, to check that a long page holds together.")];
for (let i = 1; long.length < 150; i++) {
  long.push(md(`## Step ${i}\n\nProse for step ${i}, long enough to wrap onto a second line on a phone-sized screen.`));
  long.push(code(`step_${i} = ${i} * 2\nstep_${i}`, [result(String(i * 2))], i));
}
write("long-form/00-long.ipynb", notebook(...long.slice(0, 150)));
write("long-form/01-short.ipynb", notebook(md("# A short notebook\n\nIts own first paragraph, which the index's description replaces in lists."), code("1 + 1", [result("2")])));
write("long-form/02-next.ipynb", notebook(md("# The one after\n\nThe last notebook in its subject, so it has a previous link and no next."), code("2 + 2", [result("4")])));

// ---------- not subjects ----------

write("empty/index.yaml", "title: Nothing Yet\nnotebooks: {}\n");
write("tools/drill.py", "print('not a subject')\n");
write("tools/drill.ipynb", notebook(md("# A tool, not a notebook for the site"), code("pass")));

console.log(`wrote ${root}`);
