import { type Page, expect, test } from "@playwright/test";

// Built with the fixture timeline (npm run build:fixtures): six entries, one
// of them (fixture-span) with his words.

const cardOf = async (page: Page, dot: ReturnType<Page["locator"]>) => page.locator(`[id="${await dot.getAttribute("aria-describedby")}"]`);

/** A token's resolved color, as the browser writes colors. */
const token = (page: Page, name: string) =>
  page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

test("card shows on hover", async ({ page }) => {
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  const dot = page.locator(".dot").first();
  const card = await cardOf(page, dot);
  await expect(card).toBeHidden();
  await dot.hover();
  await expect(card).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();
});

test("card shows on focus (Tab reaches every dot)", async ({ page }) => {
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  const dots = await page.locator(".dot").evaluateAll((all) => all.map((d) => d.getAttribute("aria-describedby")));
  expect(dots).toHaveLength(6);
  const reached = new Set<string>();
  for (let i = 0; i < 40 && reached.size < dots.length; i++) {
    await page.keyboard.press("Tab");
    const card = await page.evaluate(() => document.activeElement?.closest(".dot")?.getAttribute("aria-describedby") ?? null);
    if (card === null) continue;
    reached.add(card);
    await expect(page.locator(`[id="${card}"]`)).toBeVisible();
  }
  expect([...reached].sort()).toEqual([...dots].sort());
});

test("every card is the agent's; only his words in the ✎ card use the me voice token", async ({ page }) => {
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  const ids = await page.locator(".dot").evaluateAll((all) => all.map((d) => d.getAttribute("aria-describedby")!));
  const hisId = await page.locator('.card:has([data-voice="me"])').getAttribute("id");
  await expect(page.locator('.card:has([data-voice="me"])')).toHaveCount(1);
  const his = page.locator(`.dot[aria-describedby="${hisId}"]`);
  const agent = page.locator(`.dot[aria-describedby="${ids.find((id) => id !== hisId)}"]`);
  const meText = await token(page, "--color-voice-me-text");
  const me = await token(page, "--color-voice-me");
  const agentText = await token(page, "--color-voice-agent-text");
  const agentEdge = await token(page, "--color-voice-agent");
  expect(meText).not.toBe(agentText);

  // The ✎ fixture (fixture-span): the card, its title, tags and sources are
  // the Workshop's; only the words block is his.
  await his.hover();
  const hisCard = await cardOf(page, his);
  await expect(hisCard.locator(".label")).toHaveText("◆ THE WORKSHOP");
  await expect(hisCard.locator(".label")).toHaveCSS("color", agentText);
  await expect(hisCard).toHaveCSS("border-left-color", agentEdge);
  const words = hisCard.locator('.words[data-voice="me"]');
  await expect(words.locator(".by")).toHaveText("✎ NATHAN");
  await expect(words.locator(".by")).toHaveCSS("color", meText);
  await expect(words).toHaveCSS("border-left-color", me);
  for (const part of [".title", ".tags", ".source"]) await expect(hisCard.locator(`[data-voice="me"] ${part}`)).toHaveCount(0);

  await agent.hover();
  const agentCard = await cardOf(page, agent);
  await expect(agentCard.locator(".label")).toHaveText(/^◆ /);
  await expect(agentCard.locator(".label")).toHaveCSS("color", agentText);
  await expect(agentCard).toHaveCSS("border-left-color", agentEdge);

  // The dots themselves are one color whatever the voice.
  await page.mouse.move(0, 0);
  const colors = await page.locator(".dot").evaluateAll((all) => [...new Set(all.map((d) => getComputedStyle(d).backgroundColor))]);
  expect(colors).toHaveLength(1);
});

test("nothing shows as text until a dot is hovered or focused", async ({ page }) => {
  await page.goto("/timeline/", { waitUntil: "networkidle" });
  // innerText counts the page's title, the one word on it.
  // (with LOOK=chart the rings and the month letters sit above the grid; their words are held in rings.spec.ts)
  const text = await page.locator("main").evaluate((main) => {
    const c = main.cloneNode(true) as HTMLElement;
    c.querySelectorAll(".rg, .rg-months").forEach((e) => e.remove());
    document.body.append(c);
    const t = c.innerText.trim();
    c.remove();
    return t;
  });
  expect(text).toBe("Timeline");
  // the title is shown, as on every page (it was for screen readers only until the tablet pass)
  await expect(page.locator("main h1")).toBeVisible();
});
