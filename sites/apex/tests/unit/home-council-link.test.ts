// The word `council` in home's band is the link to /council/ once the page is
// on (rulings R-3), and plain, hidden text while it is off. The header gets no
// Council link in either case.
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { afterEach, expect, test, vi } from "vitest";
import { loadDays } from "@bottomuplabs/ui/days";
import { loadEntries } from "@bottomuplabs/ui/timeline/load";
import Home from "../../src/components/Home.astro";
import { latestJournal } from "../../src/lib/latest-journal";

const JOURNALS = fileURLToPath(new URL("../../../blog/tests/fixtures/journals", import.meta.url));
const TIMELINE = fileURLToPath(new URL("../fixtures/timeline", import.meta.url));
const DAYS = fileURLToPath(new URL("../../../blog/tests/fixtures/days", import.meta.url));

afterEach(() => vi.unstubAllEnvs());

async function render(): Promise<Document> {
  const { days, index } = loadDays(DAYS);
  const html = await (await AstroContainer.create()).renderToString(Home, {
    props: { name: "Nathan Douglas", latest: latestJournal(JOURNALS), days, index, entries: loadEntries({ dir: TIMELINE, his: `${TIMELINE}/his` }), month: "2026-12" },
  });
  const window = new Window();
  window.document.body.innerHTML = `<main>${html}</main>`;
  return window.document as unknown as Document;
}

// The builds band's word is the one other link (to /builds/); this file is about the council's.
const words = (doc: Document) => [...doc.querySelectorAll("main > .band:not([data-band=\"builds\"]) > .band-word")];

test("with the page on, the council band's word is a link named council, and no other word is", async () => {
  vi.stubEnv("COUNCIL_PAGE", "1");
  const doc = await render();
  const links = words(doc).filter((w) => w.tagName === "A");
  expect(links).toHaveLength(1);
  const link = links[0]!;
  expect(link.textContent).toBe("council");
  expect(link.getAttribute("href")).toBe("/council/");
  expect(link.hasAttribute("aria-hidden")).toBe(false);
  expect(link.parentElement!.getAttribute("data-band")).toBe("council");
  expect(link.className).toBe("band-word");
  // The others stay decorative text, hidden from screen readers.
  for (const w of words(doc).filter((x) => x !== link)) {
    expect(w.tagName).toBe("SPAN");
    expect(w.getAttribute("aria-hidden")).toBe("true");
  }
  // Still the word before the band's body, as the layout expects.
  expect(link.nextElementSibling?.className).toBe("band-body");
});

test("with the switch off or empty the word is plain text and nothing links to /council/", async () => {
  for (const value of [undefined, "", "0", "true"]) {
    if (value === undefined) delete process.env["COUNCIL_PAGE"];
    else vi.stubEnv("COUNCIL_PAGE", value);
    const doc = await render();
    expect(words(doc).every((w) => w.tagName === "SPAN" && w.getAttribute("aria-hidden") === "true"), String(value)).toBe(true);
    expect(doc.body.innerHTML, String(value)).not.toMatch(/href="\/council/);
  }
});
