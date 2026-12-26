// The weather map reading the files the house's publisher put at live/v1/weather/, through a local stand-in for S3 and CloudFront
// (infra/live/s3_standin.py in the council's repository; infra/live/together.sh starts it, runs the real publisher into it, and sets
// WEATHER_STANDIN to its address and WEATHER_AGE_H to the age in hours the files were made with). The page is served by the real
// server with the production CSP; only the answer to /live/v1/weather/* comes from the stand-in. Skipped without WEATHER_STANDIN.
import { expect, test } from "@playwright/test";
import { FEED } from "../../src/research/weather-map/feed";

const standin = process.env["WEATHER_STANDIN"];
const age = Number(process.env["WEATHER_AGE_H"] ?? "1");
const PATH = "/research/weather-map/";

test.skip(!standin, "WEATHER_STANDIN is not set: run infra/live/together.sh in the council's repository");

test(`files ${age} h old, as the publisher put them: drawn from FEED, said honestly, no CSP violation, nothing asked outside this site`, async ({ page, baseURL }) => {
  const violations: string[] = [], outside: string[] = [], served: Record<string, { cache: string | null; type: string | null }> = {};
  page.on("console", (m) => { if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text()); });
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.log(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`)));
  page.on("request", (r) => { if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.route(`**${FEED}*`, async (route) => {
    const name = new URL(route.request().url()).pathname.slice(FEED.length);
    const res = await fetch(`${standin}${FEED}${name}`);
    served[name] = { cache: res.headers.get("cache-control"), type: res.headers.get("content-type") };
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  expect(violations).toEqual([]);
  expect(outside).toEqual([]);
  expect(served["today.json"]).toEqual({ cache: "public, max-age=300", type: "application/json" });
  expect(served["feed-status.json"]).toEqual({ cache: "public, max-age=300", type: "application/json" });
  const line = (await page.locator(".wm .leaf text.fresh").first().textContent()) ?? "";
  expect(line).not.toContain("a saved day");               // it is the feed's sheet, not the saved one
  expect(line).toMatch(/^(\u261e )?Observations to /);
  const stale = await page.locator(".wm").getAttribute("data-stale");
  if (age < 10) {
    expect(line).toMatch(/last read (under an hour|\d+ h) ago/);
    expect(stale).toBe("0");
  } else {
    expect(stale).toBe("1");
    expect(line.startsWith("\u261e ")).toBe(true);           // the red hand
    if (age >= 48) expect(line).toContain(`last read ${Math.floor(age / 24)} days ago; the feed has stopped, and this sheet is old.`);
    else expect(line).not.toContain("has stopped");
  }
  expect(((await page.locator("#cap").textContent()) ?? "")).toContain("Observations to"); // the phone's pinned caption says it too
});

test("no file at the stand-in: the saved day, said to be saved, no error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`**${FEED}*`, (route) => route.fulfill({ status: 404, body: "not found" }));
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.locator(".wm .leaf text.fresh").first()).toContainText("a saved day");
  expect(errors).toEqual([]);
});

test("a failed status read after the sheet: said so; a newer read than the sheet: the page asks for a reload", async ({ page }) => {
  let status: Record<string, unknown> = {};
  await page.route(`**${FEED}*`, async (route) => {
    const name = new URL(route.request().url()).pathname.slice(FEED.length);
    const res = await fetch(`${standin}${FEED}${name}`);
    const body = name === "feed-status.json" ? JSON.stringify({ ...(await res.json() as object), ...status }) : Buffer.from(await res.arrayBuffer());
    await route.fulfill({ status: res.status, contentType: "application/json", body });
  });
  const soon = new Date(Date.now() + 5 * 60e3).toISOString();
  status = { ok: false, reason: "timeout", checkedAt: soon };
  await page.goto(PATH, { waitUntil: "networkidle" });
  await expect(page.locator(".wm")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await expect(page.locator("#cap")).toContainText("the last reading failed", { timeout: 10_000 });
  status = { ok: true, checkedAt: soon, lastGoodAt: soon };
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#cap")).toContainText("a newer sheet has been read since; reload the page", { timeout: 10_000 });
});
