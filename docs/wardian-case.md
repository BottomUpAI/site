# The Wardian Case (`/wardian-case/`)

A place for things that grow, drawn live in the visitor's browser. It holds one piece so far, `/wardian-case/crystals/`; the home draws only what `sites/apex/src/wardian/pieces.ts` lists, and its other drawers are paint. The link is in the footer map ("Watch") on every host, and both pages are in `content/public-things.json`.

## The crystals

Four drawers, drawn on the graphics chip (WebGL2, float render targets; nothing is fetched, every shader is a string in the source). Snow and copper are also computed there; bismuth and quartz are small models on the processor that the chip only draws. `sites/apex/src/wardian/`:

| File | What it is |
|---|---|
| `gl.ts` | One context, full-screen passes, 32-bit float targets (without `EXT_color_buffer_float` the page keeps the painter), thin read-backs. |
| `live.ts` | The pacing for all drawers: a governor that scales ticks a frame to the device (about 50 frames a second is the aim), a line that has a specimen take about 45 seconds whatever the device, nothing while off screen, a finished crystal costing nothing, then a fade and a quiet next. |
| `snow.ts` | Gravner and Griffeath's lattice map (diffusion, freezing, attachment, melting; rho, beta, alpha, theta, kappa, mu, gamma), hexagonal lattice of 576 x 576, a hexagonal room. Masses are multiples of 2^-21 so sums are exact and the six arms are bit-for-bit alike. `snow-ref.ts` is the same arithmetic on the processor, for the tests. |
| `hopper.ts` | Bismuth: six faces, each a 64 x 64 field of layer heights. A cell beside a step fills at k2 c, a flat terrace does not grow, the solute spreads sideways, is used up where layers are laid and is held at the bath's richness along the face's edge; the edge cells of the cube lay a layer every 1/(ke sigma) ticks, all alike. The crystal is the cube cut by the six height fields, ray-marched; colour from the age of each layer's start. |
| `quartz.ts` | Quartz: 37 candidate planes with a speed each; the body is the intersection of the half-spaces, the faces advance by jumps, polygons are clipped on the processor (which faces survive), and the picture is a ray tracer: refraction with a spread of indices, total internal reflection, growth lines on the prism faces. |
| `dendrite.ts` | Copper: the phase-field dendrite model (phase and temperature, four-fold anisotropy, a little noise), 768 x 768; the lever is added to the driving term over the whole bath. |
| `flat.ts`, `engine.ts`, `minerals.ts`, `paint.ts` | The first round's painter and its CPU engine (cells, quasi-static diffusion): the fallback when there is no WebGL2, no float targets, or no graphics chip (a software renderer managed 4 frames in 5 seconds; `?wctest` skips that check, for the tests). |

`src/scripts/crystals.ts` is the page's only script and chooses live or flat. Texture memory is about 10 MB at most (snow 576 x 576 x 16 B x 2; copper 768 x 768 x 8 B x 2; bismuth's atlas is 192 x 128 x 8 B).

`?wctest` on the page exposes `window.__wc` (drive the chip by hand, read fields back) and accepts `L` (a smaller lattice) and, for copper, `noise`; `&hold` stops the clock. `tools/wardian/grow.mjs <drawer> [--stills] [--shots dir] [--frames dir]` uses it to grow a crystal in a browser tick by tick (on a machine with no graphics chip, with the browser's software renderer: slow, the same numbers; snow is grown on the processor by `snow-ref.ts` and handed over) and make the stills and pictures. The stills (`src/wardian/art/`) are what scripts-off and reduced-motion visitors see.

Tests: `tests/unit/wardian-live.test.ts` (snow's six arms on the field, the lever), `tests/unit/wardian-solids.test.ts` (bismuth's stairs, hollow and shared rim; quartz's surviving faces), `tests/e2e/wardian-physics.spec.ts` (snow's shader against the processor version; copper's arms on the axes, whole, and the lever as a cause), `tests/e2e/wardian.spec.ts` (the page), `tests/unit/wardian-crystals.test.ts` (the first round's engine, now the fallback).

## Adding a piece

Add an entry to `pieces.ts` and a page under `src/pages/wardian-case/<slug>/`; add it to `content/public-things.json` and `tests/e2e/pages.ts`. A new crystal drawer is a Specimen in `live.ts`'s `MAKE` plus an entry in the page's `D` list.
