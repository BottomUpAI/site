import { expect, test } from "@playwright/test";
import { PRODUCTION_CSP } from "@bottomuplabs/site-tools/serve.mjs";

test("missing paths get the 404 page with status 404", async ({ request }) => {
  const res = await request.get("/nope/");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain("Page not found.");
});

test("a post without its trailing slash is served as the post", async ({ request }) => {
  const res = await request.get("/2026/01/03/plain");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("A plain fixture post");
});

test("days.json is served as JSON", async ({ request }) => {
  const res = await request.get("/days.json");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/json");
  expect(await res.json()).toHaveLength(3);
});

test("every response carries the production CSP", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toBe(PRODUCTION_CSP);
});
