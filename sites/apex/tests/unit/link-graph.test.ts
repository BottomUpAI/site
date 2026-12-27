// The links that make everything reachable from home: the council page lists every agent, every agent's page
// links back to it, /builds/ lists the builds of the list of public things, and home has one way in to /builds/.
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterEach, expect, test, vi } from "vitest";
import { loadDays } from "@bottomuplabs/ui/days";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import Home from "../../src/components/Home.astro";
import { latestJournal } from "../../src/lib/latest-journal";
import { loadBuilds } from "../../src/lib/public-things";

const JOURNALS = fileURLToPath(new URL("../../../blog/tests/fixtures/journals", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

afterEach(() => vi.unstubAllEnvs());

async function home(): Promise<Document> {
  const { days, index } = loadDays(DAYS);
  const html = await (await AstroContainer.create()).renderToString(Home, {
    props: { name: "Nathan Douglas", latest: latestJournal(JOURNALS), days, index, entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }), month: "2026-12" },
  });
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
}

test("home's builds band: its word is the one link to /builds/, and its line names the builds, marked ◆", async () => {
  const names = loadBuilds().map((b) => b.name);
  expect(names.length).toBeGreaterThan(0);
  const doc = await home();
  const band = doc.querySelector('.band[data-band="builds"]')!;
  const word = band.querySelector(":scope > a.band-word")!;
  expect(word.getAttribute("href")).toBe("/builds/");
  expect(word.textContent).toBe("builds");
  expect(band.querySelector(".builds-line .mark")?.textContent).toBe("◆");
  expect(band.querySelector(".builds-line")?.textContent).toContain(names[0]);
  expect(doc.querySelectorAll('a[href="/builds/"]')).toHaveLength(1);
});

test("every build entry has what the page draws: its own address, a picture file and one line", () => {
  for (const b of loadBuilds()) {
    expect(b.url).toMatch(/^https:\/\/[a-z0-9-]+\.build\.bitterbridge\.net\/$/);
    expect(b.picture).toBe(`/builds/${b.url.split(".")[0]!.slice("https://".length)}.jpg`);
    expect(b.line!.length).toBeGreaterThan(0);
  }
});
