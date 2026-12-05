import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { expect, test } from "vitest";
import SiteNav from "../src/SiteNav.astro";

const home = { label: "Nathan Douglas", href: "https://bottomuplabs.ai/" };
const items = [
  { label: "Notebooks", href: "/notebooks/" },
  { label: "About", href: "/about/" },
  { label: "Blog", href: "https://blog.bottomuplabs.ai/" },
];

async function nav(pathname: string): Promise<Document> {
  const container = await AstroContainer.create();
  const html = await container.renderToString(SiteNav, {
    props: { items, home },
    request: new Request(`https://bottomuplabs.ai${pathname}`),
  });
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

const link = (doc: Document, label: string) =>
  [...doc.querySelectorAll("a")].find((a) => a.textContent?.trim() === label) as HTMLAnchorElement;

test("the home link's text and address come from `home`", async () => {
  const doc = await nav("/");
  const a = doc.querySelector("a.home") as HTMLAnchorElement;
  expect(a.textContent?.trim()).toBe("Nathan Douglas");
  expect(a.getAttribute("href")).toBe("https://bottomuplabs.ai/");
});

test("items appear in order with their addresses", async () => {
  const doc = await nav("/");
  const links = [...doc.querySelectorAll("ul a")].map((a) => [a.textContent?.trim(), a.getAttribute("href")]);
  expect(links).toEqual(items.map((item) => [item.label, item.href]));
});

test("the item for the page being shown is marked as the current page", async () => {
  const doc = await nav("/about/");
  expect(link(doc, "About").getAttribute("aria-current")).toBe("page");
  expect(link(doc, "Notebooks").getAttribute("aria-current")).toBeNull();
});

test("the item a page sits under is marked current, but not as the page", async () => {
  const doc = await nav("/notebooks/einops-basics/");
  expect(link(doc, "Notebooks").getAttribute("aria-current")).toBe("true");
});

test("a link to another site is never current", async () => {
  for (const pathname of ["/", "/about/", "/https://blog.bottomuplabs.ai/"]) {
    expect(link(await nav(pathname), "Blog").getAttribute("aria-current")).toBeNull();
  }
});

test("a site whose only pages are at the root marks nothing current on a deeper page", async () => {
  const container = await AstroContainer.create();
  const html = await container.renderToString(SiteNav, {
    props: { items: [{ label: "All", href: "/all/" }], home },
    request: new Request("https://notebooks.bottomuplabs.ai/nes/00-meet-mario/"),
  });
  expect(html).not.toContain("aria-current");
});
