# The Wardian Case (`/wardian-case/`)

A place for things that grow, drawn live in the visitor's browser. It holds one piece so far, `/wardian-case/crystals/`; the home draws only what `sites/apex/src/wardian/pieces.ts` lists, and its other drawers are paint. The link is in the footer map ("Watch") on every host, and both pages are in `content/public-things.json`.

## The crystals

`sites/apex/src/wardian/`:

| File | What it is |
|---|---|
| `engine.ts` | The one model: a lattice of cells (square, or hexagonal in odd-q columns), a dissolved substance settled quasi-statically (a few SOR sweeps a tick, a sink at every cell touching the crystal), and the rule that a touching cell takes up substance at a rate set by which neighbours are crystal (Kossel-Stranski), with, on flat faces, the classical two-dimensional nucleation rate `exp(-B/u)` (in the manner of Burton-Cabrera-Frank's steps); it freezes when it has taken a cell's worth. Pure arrays, seeded, no DOM. |
| `minerals.ts` | The drawers: lattice, bonds, temper, k0, lever range (log scale), seed, pace. A mineral is a place among the kinds of growth, not a drawn shape. |
| `paint.ts` | Cells to pixels, shared by the page and by `tools/wardian/stills.mjs`. The colours of bismuth are an Airy thin-film sum, not a palette. |

`src/scripts/crystals.ts` is the page's only script: a few ticks a frame, painted at most 30 a second, nothing while the tray is off screen or the tab hidden. `tools/wardian/stills.mjs` makes the four stills (`src/wardian/art/`), which are what scripts-off and reduced-motion visitors see. Run it again after any change to the engine, the painter or a drawer (`node tools/wardian/stills.mjs`).

Tests: `tests/unit/wardian-crystals.test.ts` (the science, measured), `tests/e2e/wardian.spec.ts`.

## Adding a piece

Add an entry to `pieces.ts` and a page under `src/pages/wardian-case/<slug>/`; add it to `content/public-things.json` and `tests/e2e/pages.ts`. A new drawer of crystals is an entry in `MINERALS` plus a line in the page's `D` list.
