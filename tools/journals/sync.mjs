// Copies the agents' published journal entries from a checkout of the council's repository into sites/blog/src/content/journals.
//
//   node tools/journals/sync.mjs <checkout of small-council, on main>          # says what it would do
//   node tools/journals/sync.mjs <checkout> --write                            # does it
//
// Only `journals/<agent>/entries/*.json` is read (never `held/`), and only entries whose ids are on sites/blog/src/content/journals/cleared.json
// are copied. The others are counted and the count is printed here, on the terminal: nothing about them is written anywhere in this repository.
// Each copied entry is checked by packages/site-tools/journals.mjs.
import { fileURLToPath } from "node:url";
import { syncJournals } from "../../packages/site-tools/journals.mjs";

const [from, flag] = process.argv.slice(2);
if (from === undefined || (flag !== undefined && flag !== "--write")) {
  console.error("usage: node tools/journals/sync.mjs <small-council checkout> [--write]");
  process.exit(2);
}
const to = fileURLToPath(new URL("../../sites/blog/src/content/journals", import.meta.url));
const r = syncJournals(from, to, flag === "--write");
const verb = flag === "--write" ? "" : "would be ";
console.log(`${r.added.length} ${verb}added, ${r.removed.length} ${verb}removed, ${r.same} unchanged`);
for (const n of r.added) console.log(`  + ${n}`);
for (const n of r.removed) console.log(`  - ${n}`);
if (r.waiting > 0) console.log(`${r.waiting} entr${r.waiting === 1 ? "y waits" : "ies wait"} for clearing (not copied)`);
