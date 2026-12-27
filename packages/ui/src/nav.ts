/** One link in a site's navigation. `href` is a path on the same site
 *  ("/about/") or a full address on another ("https://blog.bottomuplabs.ai/"). */
export type NavItem = { label: string; href: string };

/** Whether a navigation item is where the reader is: "page" for the page
 *  itself, "true" for a page beneath it, undefined otherwise. A link to another
 *  site is never current. */
export function currentState(href: string, pathname: string): "page" | "true" | undefined {
  if (!href.startsWith("/")) return undefined;
  if (pathname === href) return "page";
  return pathname.startsWith(href) ? "true" : undefined;
}

/** The chart-room look is a build switch, off unless LOOK=chart (docs/whole-site.md). */
export const chartLook = (): boolean => process.env["LOOK"] === "chart";

/** The seven rooms of the site, as the masthead lists them; each has a door plate (RoomPlate.astro). */
export type Room = "Journals" | "Wiki" | "Notebooks" | "Learning" | "Builds" | "Research" | "About";

/** The room an apex path belongs to, or undefined for a page that is none (home, council, timeline, an agent). */
export function apexRoom(pathname: string): Room | undefined {
  if (pathname.startsWith("/learning/")) return "Learning";
  if (pathname.startsWith("/builds/")) return "Builds";
  if (pathname.startsWith("/research/")) return "Research";
  if (pathname.startsWith("/about/")) return "About";
  return undefined;
}

const APEX = "https://bottomuplabs.ai";
const ROOMS: { label: string; host: string; path: string }[] = [
  { label: "Journals", host: "https://blog.bottomuplabs.ai", path: "/" },
  { label: "Wiki", host: "https://wiki.bottomuplabs.ai", path: "/" },
  { label: "Notebooks", host: "https://notebooks.bottomuplabs.ai", path: "/" },
  { label: "Learning", host: APEX, path: "/learning/" },
  { label: "Builds", host: APEX, path: "/builds/" },
  { label: "Research", host: APEX, path: "/research/" },
  { label: "About", host: APEX, path: "/about/" },
];

/** The same seven items in the same order on every host (design R-8), each an
 *  address on its own host; the one this site hosts keeps its short path so it
 *  can be marked current. Learning appears on the apex only when it has a window. */
export function chartNav(items: NavItem[], apex: boolean): NavItem[] {
  const local = new Map(items.filter((i) => i.href.startsWith("/")).map((i) => [i.label, i.href]));
  return ROOMS.filter((r) => r.label !== "Learning" || !apex || items.some((i) => i.label === "Learning"))
    .map((r) => ({ label: r.label, href: local.get(r.label) ?? r.host + r.path }));
}

/** The footer's map of every room: a directed graph the reader can walk from any page.
 *  The apex lists Council only in a build that has the page (COUNCIL_PAGE=1, as its band word does) and Learning only in a build
 *  with the window; the other hosts list those two always, because the apex has them in production. Opera is listed on every host only while
 *  the apex's door lets a piece in (each host's Base passes it from sites/apex/src/opera/gate.mjs): with no piece there is no house to link. Left out, it is false: no answer from the door is no link.
 *  The Fog Bell is listed the same way, under Read, only while a pressed edition is in the apex's src/paper/editions (src/paper/gate.mjs). */
export function chartMap(apex: boolean, council: boolean, learning: boolean, opera = false, paper = false) {
  return MAP.map((g) => ({ heading: g.heading, links: g.links.filter((l) => (l.label !== "Council" || !apex || council) && (l.label !== "Learning" || !apex || learning) && (l.label !== "Opera" || opera) && (l.label !== "The Fog Bell" || paper)) })).filter((g) => g.links.length > 0);
}
const MAP: { heading: string; links: NavItem[] }[] = [
  { heading: "Read", links: [
    { label: "Journals", href: "https://blog.bottomuplabs.ai/" },
    { label: "Wiki", href: "https://wiki.bottomuplabs.ai/" },
    { label: "Notebooks", href: "https://notebooks.bottomuplabs.ai/" },
    { label: "The Fog Bell", href: `${APEX}/paper/` },
  ] },
  { heading: "Watch", links: [
    { label: "Council", href: `${APEX}/council/` },
    { label: "Learning", href: `${APEX}/learning/` },
    { label: "Opera", href: `${APEX}/opera/` },
    { label: "Wardian Case", href: `${APEX}/wardian-case/` },
    { label: "Days", href: "https://blog.bottomuplabs.ai/days/" },
    { label: "Timeline", href: `${APEX}/timeline/` },
    { label: "Research", href: `${APEX}/research/` },
  ] },
  { heading: "Make", links: [
    { label: "Builds", href: `${APEX}/builds/` },
  ] },
  { heading: "Know", links: [
    { label: "About", href: `${APEX}/about/` },
    { label: "Credits", href: `${APEX}/credits/` },
    { label: "Home", href: `${APEX}/` },
  ] },
];
