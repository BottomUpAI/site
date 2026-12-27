# The Wardian Case (`/wardian-case/`)

A place for things that grow, drawn live in the visitor's browser. It holds two pieces so far, `/wardian-case/crystals/` and `/wardian-case/slime-mould/`; the home draws only what `sites/apex/src/wardian/pieces.ts` lists, and its other drawers are paint. The link is in the footer map ("Watch") on every host, and all three pages are in `content/public-things.json`.

## The crystals

Four drawers, drawn on the graphics chip (WebGL2, float render targets; nothing is fetched, every shader is a string in the source). Snow and copper are also computed there; bismuth (a cluster) and quartz are small models on the processor that the chip only draws. `sites/apex/src/wardian/`:

| File | What it is |
|---|---|
| `gl.ts` | One context, full-screen passes, 32-bit float targets (without `EXT_color_buffer_float` the page keeps the painter), thin read-backs. |
| `live.ts` | The pacing for all drawers: a governor that scales ticks a frame to the device (about 50 frames a second is the aim), a line that has a specimen take about 45 seconds whatever the device, nothing while off screen, a finished crystal costing nothing, then a fade and a quiet next. |
| `snow.ts` | Gravner and Griffeath's lattice map (diffusion, freezing, attachment, melting; rho, beta, alpha, theta, kappa, mu, gamma), hexagonal lattice of 576 x 576, a hexagonal room. Masses are multiples of 2^-21 so sums are exact and the six arms are bit-for-bit alike. `snow-ref.ts` is the same arithmetic on the processor, for the tests. |
| `bismuth-model.ts` | Bismuth, on the processor: a cluster of 1 to 24 hopper crystals (skewed cubes, 87.6 degrees between the axes), each six height fields (solid on solid, 20 to 48 cells a side, the layer in progress kept as a fraction). Every flaw has a cause here: a field of the bath (every crystal and its image in the floor is a 1/r sink; as tuned it is saturated, so it only slows every edge alike, a known defect, see the study), crystals started at different times and at a seed's own angles (some twinned), pairs of screw dislocations as step sources, a layer that stops where it would run into another crystal, a melt level that falls (a cell that meets the air stops growing and oxidises by the parabolic law, cooling as fast as its shelter and the draught allow). The seed picks all of it. |
| `bismuth-film.ts` | The colour of the oxide film on bismuth from the Airy sum (both polarisations, 31 wavelengths, Hagemann's n and k for the metal, Bi2O3's index, the eye's colour-matching functions): a table of thickness against angle that the shader reads. |
| `hopper.ts` | The Specimen and its shader: the cells in one float atlas (shelved), each crystal's box clipped and marched, a bisection, a soft normal, the film's reflectance times a studio, what the reflected ray meets in the crystal, a crust floor of tilted grains, soft shadows, a backdrop and lamp the seed picks. |
| `quartz.ts` | Quartz: 37 candidate planes with a speed each; the body is the intersection of the half-spaces, the faces advance by jumps, polygons are clipped on the processor (which faces survive), and the picture is a ray tracer: refraction with a spread of indices, total internal reflection, growth lines on the prism faces. |
| `dendrite.ts` | Copper: the phase-field dendrite model (phase and temperature, four-fold anisotropy, a little noise), 768 x 768; the lever is added to the driving term over the whole bath. |
| `flat.ts`, `engine.ts`, `minerals.ts`, `paint.ts` | The first round's painter and its CPU engine (cells, quasi-static diffusion): the fallback when there is no WebGL2, no float targets, or no graphics chip (a software renderer managed 4 frames in 5 seconds; `?wctest` skips that check, for the tests). |

`src/scripts/crystals.ts` is the page's only script and chooses live or flat. Texture memory is about 10 MB at most (snow 576 x 576 x 16 B x 2; copper 768 x 768 x 8 B x 2; bismuth's atlas is 144 x 2048 x 8 B, 2.4 MB).

`?wctest` on the page exposes `window.__wc` (drive the chip by hand, read fields back) and accepts `L` (a smaller lattice) and, for copper, `noise`; `&hold` stops the clock. `tools/wardian/grow.mjs <drawer> [--stills] [--shots dir] [--frames dir]` (and, for bismuth by seed, `tools/wardian/bismuth.mjs`, with `compare.mjs` for the numbers against photographs and `blind.mjs` for the blind look) uses it to grow a crystal in a browser tick by tick (on a machine with no graphics chip, with the browser's software renderer: slow, the same numbers; snow is grown on the processor by `snow-ref.ts` and handed over) and make the stills and pictures. The stills (`src/wardian/art/`) are what scripts-off and reduced-motion visitors see.

Tests: `tests/unit/wardian-live.test.ts` (snow's six arms on the field, the lever), `tests/unit/bismuth.test.ts` (each of bismuth's flaws against its cause, and the film), `tests/unit/wardian-solids.test.ts` (quartz's surviving faces), `tests/e2e/wardian-physics.spec.ts` (snow's shader against the processor version; copper's arms on the axes, whole, and the lever as a cause), `tests/e2e/wardian.spec.ts` (the page), `tests/unit/wardian-crystals.test.ts` (the first round's engine, now the fallback).

## The slime mould

Jones's agent model (Artificial Life 16, 2010; restated in Natural Computing 10, 2011), run **on the processor** and painted on the chip. `sites/apex/src/wardian/`:

| File | What it is |
|---|---|
| `mould.ts` | The model: about 5,100 walkers on a round dish of 384 x 384 cells, one to a cell. Each reads the trail at three points 9 cells ahead (22.5 degrees either side), turns 45 degrees toward the stronger (or at random if the middle is the weaker), steps one cell if it is free (else a new heading and no trail) and leaves 5; the trail is then spread by a 3 x 3 mean and loses a tenth. Flakes add 12 a step to a disc 3 cells wide. The lamp (ours) lights a disc: walkers read lit cells as lower, deposit less there, and trail in it fades faster. The sensor angle rises from 22.5 to 45 degrees as steps since the last change (a flake moved, the lamp, a start) go from 1,500 to 3,500: Jones raised it by hand when a web had formed; here a change sends it foraging again. Seeded (mulberry32); `pathLength` measures the shortest way along trail between two flakes, for the tests. |
| `mould-flakes.ts` | Where a flake may lie (150 cells from the centre, so the glass's edge is the page's to scroll), the spot for "Put down a flake", names for places. |
| `mould-draw.ts` | Two painters of one picture: a fragment shader (the trail goes up each frame as an 8-bit texture, so no float targets are needed: this drawer works where the crystals' chip does not), and, with no graphics chip, the colours worked out on a 2D canvas. |

`src/scripts/slime-mould.ts` is the page's script: the pacing is the crystals' (governor on lattice steps a frame, the picture's size scaled when frames are slow, nothing off screen or hidden, rest after four minutes untouched), flakes are buttons over the canvas (drag, arrow keys, Delete), a tap on the agar puts one down, and the tray says `touch-action: pan-y` so a vertical swipe scrolls the page (only a flake itself takes the finger). Why the processor and not the chip: at 5 percent of 100,000 cells there are about 5,000 walkers, a few milliseconds a step; the walkers are testable as they run, and the page needs no float textures.

`?wctest` exposes `window.__wm` (`seed(n)`, `step(n)`, `draw()`, `lamp(v)`); `&hold` stops the clock; `&painter` forces the 2D painter. `tools/wardian/mould.mjs [--stills] [--shots dir]` grows it in a browser and writes `src/wardian/art/still-mould.webp`, `wall-mould.webp` and the pictures.

Where ours differ from Jones's: 5 percent of the dish and not 15 (tried once, at 15 percent with his minimising pair of 45 degrees from one flake: a sheet that shrank to a lump and reached no other flake; the ramifying pair at 15 was not tried), a round dish, a deposit of 5 and a loss of a tenth that are ours (his are in the 2010 text, which was not readable), flakes, light.

Tests: `tests/unit/wardian-mould.test.ts` (walkers conserved over four seeds, the left-alone web ends with under 85 percent of its widest trail over three seeds and still joins every flake, and kept foraging by being disturbed it keeps its loops; the seed reaches the randomness; flake, flake-move and lamp each a cause; `pathLength` itself; flake geometry). A bowed trail between two flakes did **not** straighten in this model, in any setting tried (see the PR); the test that would have said so was replaced by the one that measures what the model does, `tests/e2e/slime-mould.spec.ts` (the page).

## Adding a piece

Add an entry to `pieces.ts` and a page under `src/pages/wardian-case/<slug>/`; add it to `content/public-things.json` and `tests/e2e/pages.ts`. A new crystal drawer is a Specimen in `live.ts`'s `MAKE` plus an entry in the page's `D` list.
