import { getEntry } from "astro:content";
import { plainLinks, readPages } from "@bottomuplabs/site-tools/wikilinks.mjs";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import { aboutEntries, type AboutText } from "./about-text";
import { contentDirs } from "./content-dirs.mjs";

// Said once per build, however many pages read About.
let warned = false;

export async function aboutSource(site: URL | undefined): Promise<AboutText> {
  const about = await getEntry("about", "about");
  const home = await getEntry("home", "home");
  if (!about || !home) throw new Error("src/content/pages/about.md or home.md is missing");
  if (about.data.timeline !== undefined && !warned) {
    warned = true;
    console.warn("about.md: the timeline: block is no longer read; the record is content/timeline/entries.json");
  }
  return {
    name: home.data.name,
    url: new URL("/about/", site).href,
    // [[Links]] as ordinary Markdown links, as the page shows them.
    body: plainLinks(about.body ?? "", readPages(contentDirs()), "apex"),
    timeline: aboutEntries(loadEntries()),
    resume: about.data.resume,
  };
}

// Served as text/plain so browsers show it instead of downloading it.
export const TEXT_HEADERS = { "Content-Type": "text/plain; charset=utf-8" };
