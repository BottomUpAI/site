// The Fog Bell as markup: an edition (the newsroom's JSON, src/paper/editions/) made into the sheet. A port of the preview's renderer
// (small-council, infra/newsroom/render.py): same markup and class names, with paper.css the same look. Everything in the edition is escaped.
// No script, no animation. Pure: the page gives it the cuts' addresses, so the tests can too.
//
// His words appear in one place, his block (see gate.mjs): exactly as the newsroom's proof passed them, or the paper's own line that he could not be reached, or nothing.
// His picture is shown only if the build has the file (cuts/sailor.webp); without it the block is the same, without the face.
import masthead from "./masthead.json";
import { PORTRAIT_ALT } from "./gate.mjs";

export interface CutFile { src: string; w: number; h: number }
export type Cuts = Record<string, CutFile>;
interface Link { label: string; url: string }
interface Him { scene?: string; answer?: string; parts?: string[]; question?: string; date?: string; unreached?: string }
interface Item {
  id: string; kind: "news" | "town"; slot?: string; cut?: string; size?: string; kicker?: string; headline?: string; deck?: string; head?: string; form?: string; by?: string;
  body: string[]; agent_quotes?: { agent: string; text: string }[]; links?: Link[]; him?: Him | null; decks?: string[];
}
export interface Edition { no: number; date: string; price?: string; articles: Item[]; town?: Item[]; order: string[] }

/** The ellipsis between the runs of one answer (thin spaces), as the newsroom's proof writes it. */
export const ELLIPSIS = "\u2009\u2026\u2009";
const MONTHS = "January February March April May June July August September October November December".split(" ");
const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const NARROW = new Set(["ledger", "hydra", "fingerpost"]);
const BIG = new Set(["ship", "hydra", "wall", "hint", "forecast", "ledger", "fingerpost", "lead"]);

/** What each cut shows, for a reader who cannot see it. */
export const ALT: Record<string, string> = {
  lead: "A lamp-keeper in the glass lantern room at the end of the jetty, pressing a great brass snuffer down over the flame that lights him, with a ship's masts in the fog beyond",
  wall: "A clerk with a lantern, scratching his head before a wall of bare planks lit only in a circle, with a shelf of books in the dark beside him",
  hint: "A man in a nightcap in an attic turning over an hourglass, surrounded by a dozen more, with a blank placard hung across the window",
  ledger: "A tall thin clerk on a high stool, slipping two coins into a stack beside a ledger taller than himself, a cat watching",
  fingerpost: "A traveler in a tricorn hat scratching his head at a finger-post at a muddy fork, the post carved with two keyholes",
  hydra: "A four-necked serpent of painted boards winding down a narrow stair, four comic heads, a lantern above and rooks on the roofs",
  ship: "A three-masted ship coming in past the stone jetty with its lamp and its bell, a man in a rowing boat going out to her",
  sailor: PORTRAIT_ALT,
  dipper: "A long-handled metal dipper", spectacles: "A pair of round spectacles", rope: "A coil of thick rope", lamp: "An oil lamp with a glass chimney",
  almanac: "A closed almanack with a ribbon", barometer: "A wall barometer", quill: "A quill pen in an inkpot", barrel: "A small wooden barrel",
  manicule: "A pointing hand with a ruffled cuff", key: "A large old iron key", hat: "A tricorn hat", anchor: "A ship's anchor",
  bell: "A small hand bell", fish: "A fish", boot: "A sea boot", chest: "A small sea chest with a padlock",
};

const e = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
/** The paper's own words, set with printer's quotation marks. Nathan's answers never pass through here: they are printed as he typed them. */
export const set = (s: unknown): string => e(String(s).replace(/(^|[\s(\[\u2014-])"/g, "$1\u201c").replace(/"/g, "\u201d").replace(/(^|[\s(\[\u201c\u2014])'/g, "$1\u2018").replace(/'/g, "\u2019"));
const day = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00Z");
export const longDate = (iso: string) => { const d = day(iso); return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
export const shortDate = (iso: string) => { const d = day(iso); return `${MONTHS[d.getUTCMonth()]!.slice(0, 3)}. ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };

function mastheadSvg(): string {
  const { w, h, asc, d } = masthead;
  const pad = 60;
  return `<svg class="flag" viewBox="${-pad} ${-asc - pad} ${w + 2 * pad} ${h + 2 * pad}" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    `<defs><pattern id="mh" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="9" stroke="var(--ink)" stroke-width="3"/></pattern>` +
    `<pattern id="mv" width="7" height="7" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="7" stroke="var(--ochre)" stroke-width="2.4"/></pattern></defs>` +
    `<g transform="translate(15,15)"><path d="${d}" fill="url(#mh)" stroke="var(--ink)" stroke-width="3"/></g>` +
    `<g transform="translate(9,9)"><path d="${d}" fill="url(#mv)" stroke="var(--ochre)" stroke-width="3"/></g>` +
    `<path d="${d}" fill="var(--ink)" stroke="var(--ink)" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="var(--paper)" stroke-width="1.6" opacity="0.55"/></svg>`;
}

const FLEURON = '<svg class="fleuron" viewBox="0 0 120 16" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="var(--ink)" stroke-width="0.9" stroke-linecap="round">' +
  '<path d="M2,8 H44 M76,8 H118"/><path d="M60,2 C54,2 52,8 60,8 C68,8 66,14 60,14 M60,2 C66,2 68,8 60,8 C52,8 54,14 60,14" stroke-width="1"/>' +
  '<path d="M48,8 l-4,-3 m4,3 l-4,3 M72,8 l4,-3 m-4,3 l4,3"/><circle cx="60" cy="8" r="1.4" fill="var(--ink)"/></svg>';

/** Hands out each cut once: a picture that appears twice in a paper is refused. */
class Press {
  used = new Set<string>();
  constructor(readonly files: Cuts) {}
  has(name: string) { return name in this.files; }
  cut(name: string, cls = ""): string {
    if (this.used.has(name)) throw new Error(`the cut ${JSON.stringify(name)} is used twice`);
    const f = this.files[name], alt = ALT[name];
    if (!f || alt === undefined) throw new Error(`no cut called ${JSON.stringify(name)}`);
    this.used.add(name);
    return `<img class="${e(("cut " + cls).trim())}" src="${e(f.src)}" width="${f.w}" height="${f.h}" alt="${e(alt)}" decoding="async">`;
  }
}

/** An agent's words: a pull quotation between rules, signed. */
const agentQuote = (q: { agent: string; text: string }) =>
  `<blockquote class="fb-pull" data-voice="agent"><p class="fb-said">${e(q.text)}</p><footer>${e(q.agent[0]!.toUpperCase() + q.agent.slice(1))}</footer></blockquote>`;

/** Nathan's words, printed as an interview with Nathan Douglas, called Squint, who holds the town's lease (his idea, Dec 27; one name, his own): the character is invented, the answer never is. The foot says so. */
function himBlock(him: Him, press: Press): string {
  const plate = press.has("sailor") && !press.used.has("sailor") ? `<figure class="plate">${press.cut("sailor", "fill")}<figcaption>Mr. Nathan Douglas, “Squint”<i>from the life</i></figcaption></figure>` : "";
  const scene = him.scene ? `<p class="ask-scene">${set(him.scene)}</p>` : "";
  const wrap = (words: string) => `<section class="fb-ask" data-voice="me">${plate}<div class="words"><p class="ask-head">Mr. Douglas Is Asked</p>${scene}${words}</div></section>`;
  if (him.answer !== undefined) {
    const said = (him.parts ?? []).map(e).join(`<span class="fb-cutmark">${e(ELLIPSIS)}</span>`);
    return wrap(`<p class="ask-q"><b>Q.</b> ${set(him.question)}</p><p class="ask-a"><b>A.</b> <span class="fb-said">${said}</span></p>` +
      `<p class="ask-by">N. Douglas, to our reporter, <time datetime="${e(him.date)}">${e(shortDate(him.date!).replace(/, \d{4}$/, "").replace(" ", "\u00a0"))}</time></p>`);
  }
  if (him.unreached !== undefined) return wrap('<p class="ask-a"><i>Could not be found before press.</i></p>');
  return "";
}

function news(a: Item, press: Press): string {
  const slot = a.slot ?? "main";
  const links = (a.links ?? []).map((l) => `<a href="${e(l.url)}">${set(l.label)}</a>`).join("");
  const quotes = (a.agent_quotes ?? []).map(agentQuote).join("");
  const him = a.him ? himBlock(a.him, press) : "";
  const kicker = a.kicker ? `<p class="kicker">${set(a.kicker)}</p>` : "";
  // stacked decks, as the papers of the time set them: a short rule between each
  const deck = (a.decks ?? (a.deck ? [a.deck] : [])).map((d) => `<p class="deck">${set(d)}</p>`).join("");
  const head = `<div class="head">${kicker}<h2>${set(a.headline)}</h2>${deck}</div>`;
  const more = links ? `<p class="more">${links}</p>` : "";
  const cutbox = a.cut ? `<figure class="cutbox">${press.cut(a.cut, NARROW.has(a.cut) ? "narrow" : "fill")}</figure>` : "";
  if (slot === "lead") {
    const body = a.body.map((p) => `<p>${set(p)}</p>`).join("");
    return `<article id="a-${e(a.id)}" class="lead">${head}<div class="lbody">${cutbox}${body}${quotes}${him}${more}</div></article>`;
  }
  const cls = ({ brief: "story brief", correction: "story corr" } as Record<string, string>)[slot] ?? "story";
  // the picture sits after the first paragraph, as in a printed column
  const [first = "", ...rest] = a.body;
  return `<article id="a-${e(a.id)}" class="${cls}">${head}<p>${set(first)}</p>${cutbox}${rest.map((p) => `<p>${set(p)}</p>`).join("")}${quotes}${him}${more}</article>`;
}

function town(t: Item, press: Press): string {
  const form = t.form!;
  const c = t.cut;
  const pic = c ? press.cut(c, t.size || (BIG.has(c) ? "fill" : "tiny")) : "";
  const kicker = t.kicker ? `<p class="kicker">${set(t.kicker)}</p>` : "";
  const rows = ["ships", "tides", "weather"].includes(form);
  const paras = t.body.map((p) => (rows && p.includes("|") ? `<p class="row"><b>${e(p.split("|", 1)[0]!.trim())}</b><span>${set(p.slice(p.indexOf("|") + 1).trim())}</span></p>` : `<p>${set(p).replaceAll(" / ", "<br>")}</p>`)).join("");
  const by = t.by ? `<p class="by">${set(t.by)}</p>` : "";
  const top = form === "advert" || form === "theatre" ? `${pic}${kicker}<h3>${set(t.head)}</h3>` : `${kicker}<h3>${set(t.head)}</h3>${pic}`;
  return `<div class="town t-${e(form)}" data-kind="town" data-fiction="true">${top}${paras}${by}</div>`;
}

const NOTE = "The news is drawn from the agents' own journals, and what is quoted is quoted as it was written. What is set under the town's own heads, the advertisements, " +
  "notices, tides, letters, gossip and persons, is the town's invention and no one's report. So is the town's Nathan Douglas; the answers are the real one's own, word for word.";

/** The sheet's inside: masthead, lead, the columns, the foot. `back` is the link to the back numbers, if the build has any. */
export function paperHtml(ed: Edition, files: Cuts, back?: string): string {
  const press = new Press(files);
  const items = new Map([...ed.articles, ...(ed.town ?? [])].map((x) => [x.id, x]));
  const lead = ed.articles.find((a) => a.slot === "lead");
  const leadHtml = lead ? news(lead, press) : "";
  const rest = ed.order.map((i) => items.get(i)!).filter((x) => x !== lead).map((x) => (x.kind === "town" ? town(x, press) : news(x, press))).join("");
  const price = (ed.price ?? "One Penny").replace(/\s+/g, " ");
  const mast = `<header class="mast"><div class="ears"><div class="ear l">${press.cut("lamp")}<b>No. ${e(ed.no)}</b>${e(price)}</div>` +
    `<div><h1><span class="vh">The Fog Bell</span>${mastheadSvg()}</h1><p class="motto">Rung when the air is thick</p></div>` +
    `<div class="ear r">${press.cut("bell")}<b>W. Rudd</b>Customs Row</div></div>` +
    `<div class="dateline"><span>Vol. I · No. ${e(ed.no)}</span><span>${e(longDate(ed.date))}</span><span>Quillon Mole</span></div></header>`;
  const foot = `${FLEURON}<footer class="colophon">The Fog Bell · Quillon Mole${back ? ` · <a href="${e(back)}">Back numbers</a>` : ""}<i>${set(NOTE)}</i></footer>`;
  return `${mast}${leadHtml}<div class="paper">${rest}</div>${foot}`;
}
