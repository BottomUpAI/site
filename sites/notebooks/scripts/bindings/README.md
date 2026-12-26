# The shelf's bindings

`src/styles/shelf.css` is written by `gen_css.py` from `shelf.tpl.css` (structure, case, plank, marks) and the design table in the script
(each subject's cloth or leather, grain, tool and gilt). Edit those two, run the command in the script's docstring, commit all three.
`lib/shelf.ts` (`designOf`) says which design a subject has: six by name, any other by a hash of its id among the eight further ones.
`src/styles/art/` holds three small painted sheets (marbled paper, timber across and down); `art/README.md` has their prompts and steps.
