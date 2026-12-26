# The shelf's bindings

`src/styles/shelf.css` is written by `gen_css.py` from `shelf.tpl.css` (structure, case, plank, marks) and the tables in the script.
Edit those two, run the command in the script's docstring, commit all three.

A design (a row of `DESIGNS`) is data: cloth and grain, the lettering piece and the shape of it (`SHAPES`), and which tools it uses:
a centre tool (`CENTRE`), four corner pieces (`CORNER`), an all-over small tool (`ALLOVER`), a roll along the bands (`ROLL`), a tool at each
end of the title (`ENDS`), and, for a few, a ground of coloured onlays (`fill`) or one design for the whole height (`full`, `vine`).
Tools are small svg tiles drawn once in three passes (a shadow, a light, the gold), so they look stamped in.
Six designs differ in structure: Shaders (waves run the whole height), Rays (full gilt), Arrays (mosaic of onlays), CNNs (strapwork),
Tensors (restrained, on marbled paper), ARENA (a vine). The eight stock ones follow the same standard.

`lib/shelf.ts` (`designOf`) says which design a subject has. `src/styles/art/` holds three small painted sheets (marbled paper, timber
across and down); `art/README.md` has their prompts. Heights: 232 px at step 1, 16 px more a step (`gen_css.py` `sizes_css` and `linesOf`
in `lib/shelf.ts` move together).
