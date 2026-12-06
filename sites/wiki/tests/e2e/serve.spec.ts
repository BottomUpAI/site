import { expect, test } from "@playwright/test";
import { PRODUCTION_CSP } from "@bottomuplabs/site-tools/serve.mjs";

test("missing paths get the 404 page with status 404", async ({ request }) => {
  const res = await request.get("/nope/");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain("Page not found.");
});

test("a page without its trailing slash is served as the page", async ({ request }) => {
  const res = await request.get("/short");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Short fixture page");
});

test("a link to a section lands on that section", async ({ page }) => {
  await page.goto("/long/", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Contents" }).getByRole("link", { name: "Third part" }).click();
  await expect(page).toHaveURL(/\/long\/#third-part$/);
  await expect(page.getByRole("heading", { name: "Third part" })).toBeInViewport();
});

test("every response carries the production CSP", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["content-security-policy"]).toBe(PRODUCTION_CSP);
});
