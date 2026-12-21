// One-time migration (Part 2 of the redesign): the blog's timeline JSON and
// about.md's `timeline:` block become content/timeline/entries.json and the
// view the blog post embeds. Committed with its output, then deleted.
//
//   node tools/timeline/migrate.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OLD = join(root, "sites/blog/src/content/timelines/learning-before-boot-camp.json");
const ABOUT = join(root, "sites/apex/src/content/pages/about.md");
const OUT = join(root, "content/timeline");

const old = JSON.parse(readFileSync(OLD, "utf8"));
const about = parse(readFileSync(ABOUT, "utf8").split(/^---$/m)[1]).timeline;

// Ids, hand-checked: a kebab slug of the title, at most five words.
const BLOG_IDS = {
  "Azymus, a Rust roguelike": "azymus-rust-roguelike",
  "French Anki decks": "french-anki-decks",
  "Downdelving and Whitegrove": "downdelving-and-whitegrove",
  "Deepdown, an NES game": "deepdown-nes-game",
  CryptoPals: "cryptopals",
  "Greenstone, an NES emulator": "greenstone-nes-emulator",
  "CodeCrafters: Build your own Redis": "codecrafters-redis",
  "Catlike Coding's Unity tutorials": "catlike-coding-unity-tutorials",
  "Earliest Anki review on record": "earliest-anki-review",
  "The Ray Tracer Challenge": "ray-tracer-challenge",
  "A professional development vault": "professional-development-vault",
  Prolog: "prolog",
  "Goldentooth, a Raspberry Pi cluster": "goldentooth-raspberry-pi-cluster",
  "A professional development tracker": "professional-development-tracker",
  Hork: "hork",
  "Crafting Interpreters": "crafting-interpreters",
  "99 Bottles of OOP": "99-bottles-of-oop",
  "Five Lines of Code": "five-lines-of-code",
  "Clojure, then Clork": "clojure-then-clork",
  Distillation: "distillation",
  "Anki, restarted": "anki-restarted",
  "Grokking Machine Learning": "grokking-machine-learning",
  "Goals and reading lists": "goals-and-reading-lists",
  "MathAcademy begins": "mathacademy-begins",
  Dunstonbury: "dunstonbury",
  "Chemistry cards": "chemistry-cards",
  Bitwit: "bitwit",
  Arborhedron: "arborhedron",
  "MathAcademy pauses": "mathacademy-pauses",
  "Bitwit adopts FSRS": "bitwit-adopts-fsrs",
  "Bitwit's philosophy and a review of its cards": "bitwit-philosophy-and-card-review",
  "Lean, through combinator calculus": "lean-combinator-calculus",
  "Blog posts on goals": "blog-posts-on-goals",
  "A blog for reading notes": "blog-for-reading-notes",
  "Hand-written cards for Designing Data-Intensive Applications": "ddia-cards",
  "MathAcademy placement exams, retaken": "mathacademy-placement-retaken",
  "LeetCode, renewed": "leetcode-renewed",
  "Pimsleur French, Level Four": "pimsleur-french-level-four",
  "MathAcademy, steady again": "mathacademy-steady-again",
  "A flashcards pipeline": "flashcards-pipeline",
  NeetCode: "neetcode",
  "System design cards": "system-design-cards",
  "A handwritten method for algorithm problems": "algorithm-problem-method",
  "First research notebooks": "first-research-notebooks",
  "ml-mad-science": "ml-mad-science",
  "BlueDot AGI Strategy": "bluedot-agi-strategy",
  "Boot camp begins": "boot-camp-begins",
};

// The About entries: id, kind, tags and the commit that added each to about.md.
const ABOUT_META = {
  "Did You Get the Roof Checked? Missing-Fact Probes for LLM Decision Briefings": ["apart-epistemics-sprint", "project", "6c62946"],
  "Is This MNIST? Training Choices Steer What LLM Weight Readers Conclude": ["swarm-weight-reading", "project", "b2235d7"],
  "BlueDot Impact: Technical AI Safety": ["bluedot-technical-ai-safety", "course", "f1707d1"],
  "A Legal Warning Can Prevent an LLM Cartel, but Not Break One": ["apart-collusion-sprint", "project", "f1707d1"],
  "BlueDot Impact: AGI Strategy": ["bluedot-agi-strategy", "course", "f1707d1"],
};
const TAGS = { project: ["ai-safety", "research"], course: ["ai-safety", "learning"] };

const sortKey = (d) => `${d.year}-${String(d.month ?? 0).padStart(2, "0")}-${String(d.day ?? 0).padStart(2, "0")}`;
const point = (s) => {
  const [year, month, day] = s.split("-").map(Number);
  return { year, ...(month && { month }), ...(day && { day }) };
};

const entries = old.entries.map(({ era, tags, title, ...rest }) => {
  const id = BLOG_IDS[title];
  if (id === undefined) throw new Error(`no id for blog entry "${title}"`);
  return { id, date: rest.date, ...(rest.end && { end: rest.end }), kind: rest.kind, title, description: rest.description, author: "Claude", source: rest.source, tags: ["learning"] };
});

for (const a of about) {
  const meta = ABOUT_META[a.title];
  if (meta === undefined) throw new Error(`no id for About entry "${a.title}"`);
  const [id, kind, commit] = meta;
  const source = { name: "BottomUpAI/site", detail: `about.md timeline, commit ${commit}` };
  const existing = entries.find((e) => e.id === id);
  const entry = {
    id,
    date: point(a.date),
    kind,
    title: a.title,
    ...(a.href && { href: a.href }),
    description: a.detail,
    author: "Claude",
    source: [...(existing?.source ?? []), source],
    tags: TAGS[kind],
  };
  if (existing) entries[entries.indexOf(existing)] = entry;
  else entries.push(entry);
}

// Stable: entries on the same day keep the blog's order.
entries.sort((a, b) => (sortKey(a.date) < sortKey(b.date) ? -1 : sortKey(a.date) > sortKey(b.date) ? 1 : 0));
const ids = new Set(entries.map((e) => e.id));
if (ids.size !== entries.length) throw new Error("duplicate ids");

const view = { title: old.title, note: old.note, eras: old.eras, select: { tags: ["learning"], through: "2026-10-21" } };

mkdirSync(join(OUT, "views"), { recursive: true });
writeFileSync(join(OUT, "entries.json"), `${JSON.stringify({ entries }, null, 2)}\n`);
writeFileSync(join(OUT, "views", "learning-before-boot-camp.json"), `${JSON.stringify(view, null, 2)}\n`);
console.log(`wrote ${entries.length} entries and the view learning-before-boot-camp`);
