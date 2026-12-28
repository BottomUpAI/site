// Which picture a page gets. `cardFor({ host, path, name, nameAt })` says what to draw (a spec for compose.mjs), what to call it (`key`:
// pages with the same key share one file) and the picture's alt words. It looks at the host and the first parts of the path; anything it
// does not know gets its section's picture with the page's own name, so a new page is never without one.
//
// The newspaper (/paper/ on the apex, not built yet): a page there gets the "paper" kind below, the rooms' damask and the music stand with the
// page's own name (from its <h1>, else its og:title), one file per name. To draw them otherwise, change KINDS.paper: nothing else moves.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const APEX = "sites/apex/src/";
const HERE = "packages/site-tools/share/art/";
const dirFiles = (d) => { try { return readdirSync(fileURLToPath(new URL(`../../../${HERE}${d}`, import.meta.url))).sort(); } catch { return []; } };
const STUDIES_PAINTED = new Set(dirFiles("studies").map((f) => f.replace(/\.webp$/, "")));
const BINDINGS = dirFiles("bindings").map((f) => f.replace(/\.webp$/, ""));

const A = {
  skyNight: `${APEX}stage/art/sky-night-l.webp`, skyDusk: `${APEX}stage/art/sky-dusk-l.webp`, moon: `${APEX}stage/art/moon-l.webp`,
  ship: `${APEX}stage/art/ship-l.webp`, town: `${APEX}opera/house/front/town.webp`, sign: `${APEX}stage/art/sign-l.webp`,
  damask: `${APEX}rooms/art/paper.webp`, stand: `${APEX}rooms/art/stand.webp`,
  facade: `${APEX}opera/house/front/facade.webp`, lamp: `${APEX}opera/house/front/lamp.webp`,
  valance: `${APEX}opera/engine/art/valance.webp`, footlights: `${APEX}opera/engine/art/footlights.webp`,
  woodframe: `${APEX}wall/art/case.webp`, map: `${APEX}research/weather-map/still.webp`,
  brass: "sites/wiki/src/assets/plates/brass.webp", engine: "sites/wiki/src/assets/plates/engine.webp",
  timber: "sites/notebooks/src/styles/art/timber.webp", marble: "sites/notebooks/src/styles/art/marble.webp",
  still: (k) => `${APEX}wardian/art/still-${k}.webp`, build: (k) => `${APEX}../public/builds/${k}.jpg`,
  emblem: (h) => `sites/blog/src/assets/agents/${h}.webp`, poster: (p) => `${APEX}opera/pieces/${p}/poster-wide.webp`,
  study: (s) => `${HERE}studies/${s}.webp`, binding: (b) => `${HERE}bindings/${b}.webp`,
  plates: ["ship", "moon", "engine", "brass", "stand"].map((p) => `sites/wiki/src/assets/plates/${p}.webp`),
};
const NINE = ["collator", "concordator", "detent", "evenhand", "halfrung", "hindcast", "isobath", "lintel", "sightline", "stet", "tickwright"];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "page";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const NAME = { x: 64, y: 340, maxW: 540 };
const harbor = (y = 660) => ({ file: A.town, x: 0, y, w: 1200, anchor: "bl" });
const kind = (spec) => spec;

/** Spines standing on a shelf at the right of a card: `main` (a binding name) tall in the middle, its neighbours either side. */
function spines(main, pool, { cx = 900, base = 600, h = 440, mainH = 540 } = {}) {
  const others = pool.filter((b) => b !== main).slice(0, 4);
  const row = main ? [...others.slice(0, 2), main, ...others.slice(2, 4)] : pool.slice(0, 5);
  let x = cx - row.length * 44;
  return row.map((b) => {
    const big = b === main;
    const w = Math.round((big ? mainH : h) * 0.192) + 10;
    const l = { file: A.binding(b), x: x + w / 2, y: base, h: big ? mainH : h, anchor: "cb", ...(big ? {} : { tint: { brightness: 0.62 } }) };
    x += w;
    return l;
  });
}
const bindingsOf = (subject) => BINDINGS.filter((b) => b.startsWith(`${subject}__`));

const K = {
  home: () => kind({ bg: A.skyDusk, scrim: "none", layers: [
    { file: A.moon, x: 1010, y: 130, h: 190, anchor: "cm", opacity: 0.9 }, harbor(640), { file: A.ship, x: 150, y: 520, w: 380, anchor: "cm" },
    { file: A.sign, x: 600, y: 255, w: 1020, anchor: "cm" }],
    alt: "The painted sign Bottom-Up Labs over a harbor town at dusk, a tall ship and the moon." }),
  section: (name, obj, alt, kicker = "Bottom-Up Labs", maxW = NAME.maxW) => kind({ bg: A.skyNight, kicker, name: { text: name, ...NAME, maxW }, layers: [harbor(), ...obj], alt }),
  agent: (name, handle) => K.section(name, [{ file: A.moon, x: 420, y: 90, h: 120, anchor: "cm", opacity: 0.55 },
    NINE.includes(handle) ? { file: A.emblem(handle), x: 960, y: 315, h: 480, anchor: "cm" }
      : handle === "postern" ? { file: A.lamp, x: 960, y: 650, h: 600, anchor: "cb" }
      : handle === "rook" ? { file: A.ship, x: 920, y: 330, h: 360, anchor: "cm" } : { file: A.brass, x: 940, y: 330, h: 150, anchor: "cm" }],
    `${name}, set large in gold on a night sky over the harbor, with ${NINE.includes(handle) ? "its painted emblem card" : handle === "postern" ? "a gas lamp" : handle === "rook" ? "a tall ship" : "a brass plate"}.`, "Agent", 480),
  paper: (name, kicker, obj = [{ file: A.stand, x: 940, y: 330, h: 560, anchor: "cm" }], alt) => kind({ bg: A.damask, kicker, name: { text: name, ...NAME }, layers: obj, alt: alt ?? `${name}, in gold on a dark damask wall, beside a painted music stand.` }),
  shelf: (name, kicker, row, alt) => kind({ bg: A.timber, kicker, name: { text: name, ...NAME }, layers: row, scrim: "left", alt }),
};

export function cardFor({ host, path, name, nameAt = () => "" }) {
  const n = name || "Bottom-Up Labs";
  const [a, b, c] = path.split("/").filter(Boolean);
  const h = host.replace(/^www\./, "");
  const out = (key, spec) => ({ key, ...spec });
  const dflt = () => out(`page-${slug(path)}`, K.section(n, [{ file: A.moon, x: 930, y: 290, h: 330, anchor: "cm" }], `${n}, set large in gold on a night sky over the harbor, with the moon.`));

  if (h === "bottomuplabs.ai") {
    if (!a) return out("home", K.home());
    if (a === "agents" && b) return out(`agent-${b}`, K.agent(n, b));
    if (a === "agents") return out("agents", K.section(n, [{ file: A.ship, x: 880, y: 330, w: 520, anchor: "cm" }], `${n}, in gold on a night sky over the harbor, with a tall ship.`));
    if (a === "opera" && b) return out(`play-${b}`, kind({ bg: A.poster(b), kicker: "The Opera House", name: { text: n, ...NAME, maxW: 520 },
      layers: [{ file: A.valance, x: 0, y: 0, w: 1200 }, { file: A.footlights, x: 0, y: 640, w: 1200, anchor: "bl" }],
      alt: `${n}: the painted set of the play, under a valance and over the footlights; the name in gold.` }));
    if (a === "opera") return out("opera", K.section("The Opera House", [{ file: A.facade, x: 940, y: 600, w: 480, anchor: "cb" }, { file: A.lamp, x: 1150, y: 640, h: 460, anchor: "cb" }], "The opera house, a painted theatre front with a lamp, on a night harbor; its name in gold."));
    if (a === "research" && b === "weather-map") return out("study-weather-map", K.section(n, [{ file: A.map, x: 930, y: 320, w: 420, h: 300, anchor: "cm", cover: true }, { file: A.woodframe, x: 930, y: 320, w: 540, anchor: "cm" }], `${n}: the weather map, a paper chart of the continent with red stations, in a wooden frame.`, "Research"));
    if (a === "research" && b) {
      if (!STUDIES_PAINTED.has(b)) return dflt();
      return out(`study-${b}`, K.section(n, [{ file: A.study(b), x: 925, y: 320, w: 500, anchor: "cm" }], `${n}: the study's little model stage, a framed theatre with red curtains and its apparatus on the boards.`, "Research", 500));
    }
    if (a === "research") return out("research", K.section("Research", [{ file: A.study("wrong-note"), x: 900, y: 320, w: 520, anchor: "cm" }], "Research, in gold on a night sky; a framed model stage with red curtains.", "Bottom-Up Labs"));
    if (a === "wardian-case" && b === "crystals") return out("crystals", kind({ bg: A.skyNight, kicker: "The Wardian Case", name: { text: n, x: 64, y: 190, maxW: 1000 },
      layers: [harbor(), ...["bismuth", "copper", "quartz", "snow", "mould"].map((k, i) => ({ file: A.still(k), x: 24 + i * 232, y: 650, w: 220, anchor: "bl" }))],
      alt: "The drawers of the Wardian Case, a bismuth cube, a copper dendrite, a quartz, a snowflake and a slime mould, each on its own dark ground, under the name in gold." }));
    if (a === "wardian-case") return out("wardian", K.section(n, [{ file: A.still("copper"), x: 930, y: 330, w: 420, anchor: "cm" }], "The Wardian Case: a copper crystal growing, drawn in light on a deep blue ground."));
    if (a === "builds") return out("builds", K.section(n, ["booth-six", "long-supper", "relay-night-shift", "sky-played"].map((k, i) => ({ file: A.build(k), x: 640 + (i % 2) * 280, y: 130 + Math.floor(i / 2) * 190, w: 260, anchor: "tl" })), "Four builds hung on the wall: Booth Six, The Long Supper, Relay Night Shift, The Sky, Played.", "Bottom-Up Labs", 480));
    if (a === "learning") {
      const subject = b ? nameAt(`/learning/${b}/`) || (b === "card" ? "Cards" : n) : "Learning";
      const bs = bindingsOf(b ?? "");
      return out(`learning-${b ?? "index"}`, K.paper(subject, "Learning", spines(bs[0] ?? null, bs.length > 1 ? bs : BINDINGS), `${subject}, in gold on a dark damask wall, beside a row of painted notebook bindings.`));
    }
    if (a === "paper") return out(`paper-${slug(path)}`, K.paper(n, "The Paper"));
    if (["credits", "about", "council", "timeline"].includes(a)) return out(a, K.section(n, [{ file: { credits: A.stand, about: A.moon, council: A.ship, timeline: A.moon }[a], x: 920, y: 300, h: a === "credits" ? 500 : 340, anchor: "cm" }], `${n}, in gold on a night sky over the harbor.`));
    return dflt();
  }
  if (h === "blog.bottomuplabs.ai") {
    if (!a) return out("journals", K.section("Journals", NINE.map((k, i) => ({ file: A.emblem(k), x: 640 + (i % 3) * 180, y: 90 + Math.floor(i / 3) * 175, h: 165, anchor: "tl" })), "Journals, in gold on a night sky over the harbor, beside the nine painted emblem cards of the agents.", "Bottom-Up Labs", 480));
    if (NINE.includes(a) || a === "postern") return out(`journal-${a}`, { ...K.agent(n.replace(/['’]s journal$/, ""), a), kicker: "Journal" });
    if (/^\d{4}$/.test(a) && c && path.split("/").filter(Boolean).length > 3) return out(`post-${slug(path)}`, K.section(n, [{ file: A.moon, x: 930, y: 290, h: 330, anchor: "cm" }], `${n}, in gold on a night sky over the harbor, with the moon.`, "Blog", 520));
    if (a === "days" || /^\d{4}$/.test(a)) {
      const [y, m] = a === "days" ? [] : [a, b];
      const nm = m ? `${MONTHS[+m - 1] ?? m} ${y}` : n;
      return out(m ? `days-${y}-${m}` : "days", K.section(nm, [{ file: A.moon, x: 930, y: 290, h: 330, anchor: "cm" }], `${nm}, in gold on a night sky over the harbor, with the moon.`, "Days", 520));
    }
    return dflt();
  }
  if (h === "wiki.bottomuplabs.ai") {
    if (!a) return out("wiki", K.section("The Wiki", [{ file: A.plates[0], x: 920, y: 320, h: 380, anchor: "cm" }], "The Wiki, in gold on a night sky over the harbor, with a tall ship."));
    const p = A.plates[hash(a) % A.plates.length];
    const wn = n === "Moved" ? a.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : n;
    const big = p.endsWith("brass.webp") || p.endsWith("engine.webp") ? { w: 470 } : { h: 440 };
    return out(`wiki-${slug(a)}`, K.paper(wn, "Wiki", [{ file: p, x: 930, y: 320, ...big, anchor: "cm" }], `${wn}, in gold on a dark damask wall, beside a painted plate.`));
  }
  if (h === "notebooks.bottomuplabs.ai") {
    if (!a || a === "all") return out("notebooks", K.shelf("Notebooks", "Bottom-Up Labs", spines(null, BINDINGS.filter((_, i) => i % 2 === 0), { cx: 900 }), "Notebooks, in gold on a timber shelf, beside a row of bound notebooks."));
    if (a && !b) {
      const bs = bindingsOf(a);
      return out(`subject-${a}`, K.shelf(n, "Notebooks", spines(bs[0] ?? null, bs.length > 1 ? bs : BINDINGS), `${n}, in gold on a timber shelf, beside the painted bindings of its notebooks.`));
    }
    const own = `${a}__${b}`;
    const main = BINDINGS.includes(own) ? own : null;  // no binding painted for it: no book is raised
    return out(`notebook-${slug(a + "-" + b)}`, K.shelf(n, "Notebook", spines(main, bindingsOf(a).length > 2 ? bindingsOf(a) : BINDINGS), `${n}, in gold on a timber shelf, beside ${main ? "its painted binding" : "a row of bound notebooks"}.`));
  }
  return dflt();
}
export { A, NINE, hash, slug };
