# The Wardian Case (`/wardian-case/`)

A place for things that grow, drawn live in the visitor's browser. It holds one piece so far, `/wardian-case/crystals/`; the home draws only what `sites/apex/src/wardian/pieces.ts` lists, and its other drawers are paint. The link is in the footer map ("Watch") on every host, and both pages are in `content/public-things.json`.

## The crystals

Three drawers, three programs, all on the graphics chip (WebGL2, float render targets; nothing is fetched, every shader is a string in the source). `sites/apex/src/wardian/`:

| File | What it is |
|---|---|
| `gl.ts` | One context, full-screen passes, float targets (32-bit where `EXT_color_buffer_float` is there, 16-bit otherwise), thin read-backs. |
| `live.ts` | The pacing for all drawers: a governor that scales ticks a frame to the device (about 50 frames a second is the aim), a line that has a specimen take about 45 seconds whatever the device, nothing while off screen, a finished crystal costing nothing, then a fade and a quiet next. |
| `snow.ts` | Gravner and Griffeath's lattice map (diffusion, freezing, attachment, melting; rho, beta, alpha, theta, kappa, mu, gamma), hexagonal lattice of 576 x 576, a hexagonal room. Masses are multiples of 2^-21 so sums are exact and the six arms are bit-for-bit alike. `snow-ref.ts` is the same arithmetic on the processor, for the tests. |
| `solid.ts` | Bismuth: a cubic lattice of 80 x 80 x 80 held as an atlas of layers, a diffusing solute, a fill rate by how many of a cell's six neighbours are crystal. Every cell that freezes keeps its tick, which is the age the oxide's colour is taken from. Drawn by ray-marching the filled fraction, lit. `solid-ref.ts` is the same arithmetic on the processor. |
| `dendrite.ts` | Copper: the phase-field dendrite model (phase and temperature, four-fold anisotropy, a little noise), 512 x 512; the picture is turned 45 degrees because the arms grow along the lattice's diagonals. |
| `flat.ts`, `engine.ts`, `minerals.ts`, `paint.ts` | The first round's painter and its CPU engine (cells, quasi-static diffusion): the fallback when there is no WebGL2 or no float targets. |

`src/scripts/crystals.ts` is the page's only script and chooses live or flat. Memory for textures is about 20 MB at most (snow 576 x 576 x 16 B x 2, bismuth 720 x 720 x (8 + 8 + 2) B, copper 512 x 512 x 8 B x 2).

`?wctest` on the page exposes `window.__wc` (drive the chip by hand, read fields back) and accepts `n`, `L`, `k1`, `k2`, `B`, `Q`, `noise`, `seedR` for small trial lattices; `&hold` stops the clock. `tools/wardian/grow.mjs <drawer> [--stills] [--shots dir] [--frames dir]` uses it to grow a crystal in a browser tick by tick (on a machine with no graphics chip, with the browser's software renderer: slow, the same numbers) and make the stills and pictures. The stills (`src/wardian/art/`) are what scripts-off and reduced-motion visitors see.

Tests: `tests/unit/wardian-live.test.ts` (snow's six arms on the field, the lever, bismuth's hopper on the processor version), `tests/e2e/wardian-physics.spec.ts` (the shaders against the processor versions; copper's four arms on the field), `tests/e2e/wardian.spec.ts` (the page), `tests/unit/wardian-crystals.test.ts` (the first round's engine, now the fallback).

A drawer of quartz was tried and left out (see `PR.md`).

## Adding a piece

Add an entry to `pieces.ts` and a page under `src/pages/wardian-case/<slug>/`; add it to `content/public-things.json` and `tests/e2e/pages.ts`. A new crystal drawer is a Specimen in `live.ts`'s `MAKE` plus an entry in the page's `D` list.
