// The layout test's measuring and judging, shared by the four sites' tests/e2e/columns.spec.ts.
// Every page has one column (packages/ui tokens.css --page-*): the header, the page and the footer share a left line L; a reading
// block ends --measure from it, a wide block on the right line R. snapshot() runs in the browser and measures; faults() judges.

export const WIDTHS = [744, 820, 1024, 1180, 1366];

/** Blocks that stand off the column on purpose: one line each, and why. `skip` is what is not checked for it: all of it and what is
 *  inside it, only its right edge, or only the gaps in a row of its items. `bleed` also holds it to the window's two edges. `inset` is allowed for in snapshot(): what stands in a turn is judged from the rail. */
export const EXCEPTIONS = [
  { sel: ".scene", skip: "all", bleed: true, why: "home's painted stage: a full-bleed picture, its deck and wake centred on the stage" },
  { sel: ".wall", skip: "all", bleed: true, why: "the builds wall: a painted wall from edge to edge, its things centred on it (docs/builds-wall.md)" },
  { sel: ".op-stage", skip: "all", bleed: true, why: "a play of the opera house: its stage fills the window from edge to edge, its controls centred on it (src/opera/README.md)" },
  { sel: ".op-text", skip: "all", why: "a play of the opera house: main is full width there (for the stage), so the text carries the column's margins itself, as main does elsewhere" },
  { sel: "div.of", skip: "all", bleed: true, why: "the opera house's front: a full-bleed painted picture, its street (the hoarding of bills) centred under it (docs/opera.md)" },
  { sel: ".fb-table", skip: "all", bleed: true, why: "the Fog Bell: a printed sheet on its table, edge to edge, its columns set by the paper (src/paper/paper.css)" },
  { sel: ".fb-note", skip: "all", why: "the Fog Bell: main is full width there (for the sheet), so its one line of byline carries the column's margins itself, as the opera's .op-text does" },
  { sel: ".mast", skip: "all", why: "a journal's head: a painted strip that runs out into the page's margins on both sides, its name and the row of journals set on the column inside it (sites/blog/src/components/Mast.astro)" },
  { sel: ".hb-door", skip: "right", why: "the Heartbeat door is a link as wide as its words, so its focus ring is not the width of the page" },
  { sel: ".room-plate", skip: "right", why: "the door plate is a brass plaque as wide as its name" },
  { sel: ".rs-gh", skip: "right", why: "the model room's brass label for a group of studies is as wide as its words" },
  { sel: ".wc-tray", skip: "right", why: "the Wardian Case's tray is a square picture that takes what the drawers beside it leave" },
  { sel: ".wc-drawer", skip: "all", why: "the Wardian Case's drawers stand two abreast on a tablet, as drawers do" },
  { sel: ".skip-link, .vh", skip: "all", why: "not drawn" },
  { sel: ".tl", skip: "right", why: "a post's embedded timeline starts on the left line and runs wider than the prose, for its sixteen half-years" },
  { sel: ".turn:has(> .rail)", skip: "inset", why: "below 56rem a turn's rail stands on the line and what it says starts one rail-width in" },
  { sel: ".lanebox, .baxis", skip: "all", why: "a watch-bill lane stands beside its office's name, so it starts after the label" },
  { sel: ".dl-flags", skip: "rows", why: "the day line's flags stand at their dates, so the gaps between them are the data's" },
];

/** Run in the page. Everything is in CSS pixels. */
export function snapshot(exceptions) {
  const px = (v) => { const p = document.createElement("div"); p.style.cssText = `position:absolute;visibility:hidden;width:${v}`; document.body.append(p); const w = p.getBoundingClientRect().width; p.remove(); return w; };
  const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left + scrollX, r: b.right + scrollX, t: b.top + scrollY, b: b.bottom + scrollY }; };
  const nav = document.querySelector(".site-nav nav");
  if (!nav) throw new Error("columns: no .site-nav nav on this page: it is not a page of the chart-room look (LOOK=chart)");
  const ncs = getComputedStyle(nav), nb = box(nav);
  const out = { overflow: document.documentElement.scrollWidth - innerWidth, L: nb.l + parseFloat(ncs.paddingLeft), R: nb.r - parseFloat(ncs.paddingRight), measure: px("var(--measure)"), blocks: [], rows: [] };
  const cls = (e) => (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  // a bare tag is named by where it stands, so a message can be found: "a in li.post"
  const name = (e) => (e.matches("svg") && e.parentElement ? name(e.parentElement) + " > " : "") + e.tagName.toLowerCase() + (cls(e) || (e.parentElement && !e.matches("svg") ? " in " + e.parentElement.tagName.toLowerCase() + cls(e.parentElement) : ""));
  // what is let off for e: "all" (it, or something it stands in, is listed as skip all), or its own narrower exception ("right", "rows"), or ""
  const skipOf = (e) => { let own = ""; for (const x of exceptions) { if (x.skip === "inset") continue; if (x.skip === "all" && e.closest(x.sel)) return "all"; if (e.matches(x.sel)) own = x.skip; } return own; };
  const take = (e, role, depth, parent) => {
    const cs = getComputedStyle(e);
    if (cs.display === "none" || cs.display === "inline" || cs.display === "contents" || cs.visibility === "hidden" || cs.position === "absolute" || cs.position === "fixed") return null;
    const b = box(e);
    if (b.r - b.l < 40 || b.b - b.t < 12) return null;
    // a block that hangs its label in the margin (home's bands, a turn with a rail) is judged by the text it hangs beside
    const hang = e.matches(".band, .turn:has(> .rail)") ? Math.max(0, -parseFloat(cs.marginLeft)) : 0;
    // below 56rem a turn's rail stands on the line and what it says is one rail-width in (authorship.css): judged by the rail's line
    const insetSel = exceptions.find((x) => x.skip === "inset")?.sel;
    const turn = insetSel && e.parentElement?.closest(insetSel);
    const inset = turn && parseFloat(getComputedStyle(turn).marginLeft) >= 0 ? -parseFloat(getComputedStyle(turn).paddingLeft) : 0;
    // a drawn block has a border, a fill or a shadow: its edge is a line you see; a text block's edge is where its words begin
    const sides = ["Top", "Right", "Bottom", "Left"].filter((x) => parseFloat(cs["border" + x + "Width"]) > 0 && cs["border" + x + "Style"] !== "none").length;
    const drawn = e.matches("svg") || sides >= 2 || (cs.backgroundColor !== "rgba(0, 0, 0, 0)") || cs.boxShadow !== "none" || cs.backgroundImage !== "none";
    // a block that runs to its parent's inner edge is as wide as it was given; a shrink-wrapped one ends where its words do
    const pe = e.parentElement, pcs = getComputedStyle(pe), pb = box(pe);
    const fill = Math.abs(b.r - (pb.r - parseFloat(pcs.paddingRight) - parseFloat(pcs.borderRightWidth))) < 1.5;
    const i = out.blocks.push({ n: name(e), role, depth, parent, drawn, fill, skip: skipOf(e), l: b.l + hang + inset, r: b.r, t: b.t, b: b.b, el: e }) - 1;
    return i;
  };
  const kidsOf = (e) => [...e.children].flatMap((k) => (getComputedStyle(k).display === "contents" ? kidsOf(k) : [k]));
  const walk = (e, role, depth, parent) => { for (const k of kidsOf(e)) { if (/^(script|style|link|template|canvas|img|picture|br|hr)$/i.test(k.tagName)) continue; const i = take(k, role, depth, parent); if (i !== null && depth < 11 && out.blocks[i].skip !== "all" && !/^(table|ul|ol|svg)$/i.test(k.tagName)) walk(k, role, depth + 1, i); } };
  const main = document.querySelector("main");
  walk(main, "main", 1, -1);
  out.vw = innerWidth;
  out.bleeds = exceptions.filter((x) => x.bleed).flatMap((x) => [...document.querySelectorAll(x.sel)].map((e) => ({ n: name(e), l: box(e).l, r: box(e).r })));
  const foot = document.querySelector(".site-foot nav");
  if (foot) for (const c of foot.children) take(c, "foot", 1, -1);
  const home = nav.querySelector(".home"), list = nav.querySelector("ul");
  for (const [e, role] of [[home, "head-home"], [list, "head-list"]]) if (e) take(e, role, 1, -1);
  const links = list ? [...list.querySelectorAll("a")] : [];
  const hl = out.blocks.find((x) => x.role === "head-list");
  if (hl && links.length) { const a = links[0], z = links.at(-1); hl.l = box(a).l + parseFloat(getComputedStyle(a).paddingLeft); hl.r = box(z).r - parseFloat(getComputedStyle(z).paddingRight); }
  // rows of like items (same tag and class, same line): the gaps between neighbours must be equal
  const rowsIn = [main, foot, nav].filter(Boolean);
  for (const root of rowsIn) for (const p of [root, ...root.querySelectorAll("*")]) {
    if (p.closest("svg, table") || ["all", "rows"].includes(skipOf(p)) || getComputedStyle(p).display === "none") continue;
    if (!/flex|grid/.test(getComputedStyle(p).display)) continue;
    const kids = [...p.children].filter((k) => !/^(script|style)$/i.test(k.tagName) && getComputedStyle(k).display !== "none" && getComputedStyle(k).position !== "absolute");
    // runs of neighbours alike in tag and class on one line
    const runs = [];
    kids.forEach((k, idx) => {
      const bx = box(k); if (bx.r - bx.l < 8) return;
      const key = k.tagName + "." + (typeof k.className === "string" ? k.className : "") + "@" + Math.round(bx.t / 3);
      const last = runs.at(-1);
      if (last && last.key === key && last.idx === idx - 1) { last.gaps.push(bx.l - last.r); last.n++; last.r = bx.r; last.idx = idx; }
      else runs.push({ key, idx, r: bx.r, n: 1, gaps: [], at: Math.round(bx.t) });
    });
    for (const r of runs) if (r.n >= 3) out.rows.push({ n: name(p) + " > " + r.key.split("@")[0], gaps: r.gaps, at: r.at });
  }
  for (const b of out.blocks) delete b.el;
  return out;
}

const TOL = 1.5;
/** The faults in one snapshot, as short sentences. */
export function faults(s) {
  const f = [];
  const R_READ = s.L + s.measure;
  for (const b of s.bleeds) if (Math.abs(b.l) > TOL || Math.abs(b.r - s.vw) > TOL) f.push(`${b.n} should run edge to edge but runs ${Math.round(b.l)} to ${Math.round(b.r)} in a ${s.vw}px window`);
  if (s.overflow > 0) f.push(`the page is ${Math.round(s.overflow)}px wider than the window`);
  for (const b of s.blocks) {
    if (b.skip === "all") continue;
    if (b.role === "main" && b.depth === 1) {
      if (Math.abs(b.l - s.L) > TOL) f.push(`${b.n} starts at ${Math.round(b.l)}, the column's left line is ${Math.round(s.L)}`);
      if (b.skip === "" && Math.abs(b.r - R_READ) > TOL && Math.abs(b.r - s.R) > TOL) f.push(`${b.n} ends at ${Math.round(b.r)}, on neither the reading line ${Math.round(R_READ)} nor the right line ${Math.round(s.R)}`);
    }
    if (b.role === "foot" && b === s.blocks.find((x) => x.role === "foot") && Math.abs(b.l - s.L) > TOL) f.push(`the footer's first column starts at ${Math.round(b.l)}, not ${Math.round(s.L)}`);
    if (b.role === "head-home" && Math.abs(b.l - s.L) > TOL) f.push(`the brand starts at ${Math.round(b.l)}, not ${Math.round(s.L)}`);
    if (b.role === "head-list" && Math.abs(b.r - s.R) > TOL && Math.abs(b.l - s.L) > TOL) f.push(`the room list is on neither line: ${Math.round(b.l)} to ${Math.round(b.r)}, the lines are ${Math.round(s.L)} and ${Math.round(s.R)}`);
  }
  // what a block sits in: the nearest drawn block around it (-1: the page). Text inside a plate is inset from the plate's edge on purpose, so
  // only blocks in the same container are compared.
  const holder = (i) => { for (let k = s.blocks[i].parent; k >= 0; k = s.blocks[k].parent) if (s.blocks[k].drawn) return k; return -1; };
  // a plate, strip or picture that stands on the page itself (not inside another plate) and is wide enough to matter is on the column
  for (let i = 0; i < s.blocks.length; i++) {
    const b = s.blocks[i];
    if (b.skip === "all" || b.role !== "main" || b.depth < 2 || !b.drawn || b.r - b.l < 300 || holder(i) !== -1) continue;
    if (Math.abs(b.l - s.L) > TOL) f.push(`${b.n} starts at ${Math.round(b.l)}, not on the left line ${Math.round(s.L)}`);
    if (b.skip === "" && Math.abs(b.r - R_READ) > TOL && Math.abs(b.r - s.R) > TOL) f.push(`${b.n} ends at ${Math.round(b.r)}, on neither the reading line ${Math.round(R_READ)} nor the right line ${Math.round(s.R)}`);
  }
  // near misses: two edges of unrelated blocks one to twelve pixels apart on the same side read as one line that slipped
  const related = (i, j) => { for (let k = j; k >= 0; k = s.blocks[k].parent) if (k === i) return true; return false; };
  const live = s.blocks.map((b, i) => [b, i]).filter(([b]) => b.skip !== "all" && b.depth <= 3);
  const seen = new Set();
  for (const side of ["l", "r"]) for (let x = 0; x < live.length; x++) for (let y = x + 1; y < live.length; y++) {
    const [a, i] = live[x], [c, j] = live[y];
    const d = Math.abs(a[side] - c[side]);
    if (d < TOL || d > 12 || related(i, j) || related(j, i)) continue;
    // blocks, not items: a legend's words or a header's links are not lines to keep; and one beside the other is not a stack
    if (a.r - a.l < 160 || c.r - c.l < 160 || a.role.startsWith("head") || c.role.startsWith("head") || (a.t < c.b && c.t < a.b) || (side === "r" && !(a.fill && c.fill)) || a.drawn !== c.drawn || a.depth !== c.depth || holder(i) !== holder(j)) continue;
    const key = `${side}:${a.n}|${c.n}`; if (seen.has(key)) continue; seen.add(key);
    f.push(`near miss: ${a.n} and ${c.n} ${side === "l" ? "start" : "end"} ${Math.round(d * 10) / 10}px apart (${Math.round(a[side])} and ${Math.round(c[side])})`);
  }
  for (const r of s.rows) {
    const lo = Math.min(...r.gaps), hi = Math.max(...r.gaps);
    if (hi - lo > TOL) f.push(`uneven gaps in ${r.n} at y=${r.at}: ${r.gaps.map((g) => Math.round(g * 10) / 10).join(", ")}`);
  }
  return f;
}
