import { expect, test } from "@playwright/test";
import { PRODUCTION_CSP } from "@bottomuplabs/site-tools/serve.mjs";

test("missing paths get the 404 page with status 404", async ({ request }) => {
  const res = await request.get("/nope/");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain("Page not found.");
});

test("a notebook without its trailing slash is served as the notebook", async ({ request }) => {
  const res = await request.get("/basics/00-markdown");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Markdown, start to finish");
});

test("a notebook's images are served beside it, as images", async ({ request, page }) => {
  await page.goto("/basics/00-markdown/");
  const src = await page.locator("main img").first().getAttribute("src");
  expect(src).toMatch(/^\/basics\/00-markdown\/[0-9a-f]{16}\.png$/);
  const res = await request.get(src!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});

test("every response carries the production CSP", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toBe(PRODUCTION_CSP);
});
