// The council page in a real browser, under the production CSP: the snapshots
// fill every panel, and each way the house can fail leaves the page quiet (no
// console error, no stray text). The reader is in Tokyo and the clock is
// fixed, so New York's day is the one that counts.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { councilSnapshots, FIXTURE_NOW, serveCouncil } from "./live-fixtures";

const NOW = FIXTURE_NOW;
const LATER = new Date("2026-12-21T16:35:00Z");
const PANELS = ["c-now", "c-today", "c-offices", "c-queue", "c-incidents"];

test.use({ timezoneId: "Asia/Tokyo" });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    if (text === "Error with Permissions-Policy header: Unrecognized feature: 'interest-cohort'.") return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  page.on("securitypolicyviolation" as never, () => undefined);
  return errors;
}

async function open(page: Page, snaps = councilSnapshots(NOW), now = NOW): Promise<void> {
  await page.clock.setFixedTime(now);
  await serveCouncil(page, now, snaps);
  await page.goto("/council/", { waitUntil: "networkidle" });
}

const visiblePanels = (page: Page) => page.locator("section.panel:visible").evaluateAll((els) => els.map((e) => e.id));

/** Visible text in <main> that is not a label, a number, a date, a card, or a
 *  turn's own words (the list's summaries). Any other sentence is stray. The
 *  list of the agents' pages (.council-list) is skipped here and held to its own
 *  account by agentsList: its links are not readings, and it stays when no
 *  feed answers; a panel's text never sits inside it. */
const strayText = (page: Page) =>
  page.evaluate(() => {
    const words = new Set([
      "Council", "now", "today", "ET", "offices", "queue", "incidents", "total", "open", "held", "finished", "filed", "closed", "agents", "agent",
      "passed", "sent back, then passed", "session", "building", "reading", "loop", "the on-call engineer",
      "the Small Council", "the Castellan", "the Workshop", "the Citadel", "the Goldentooth Works", "the Garden", "the Library", "the Treasury", "the Night's Watch",
      "◆ THE WORKSHOP", "stale", "agents working now", "on now", "all together", "log", "closed in 90 days", "Actions a day", "Mo", "Tu", "We", "Th", "Fr", "Sa", "Su", "actions in 31 days", "Most", "filed, up", "finished, down", "postmortem", "not reported", "checks",
    ]);
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    const stray: string[] = [];
    for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
      const t = n.textContent!.trim();
      const p = n.parentElement!;
      if (t === "" || p.closest(".card, .vh, template, #c-asof, .tline, .council-list")) continue; // .tline: the agent's own words
      if (getComputedStyle(p).display === "none" || p.closest("[hidden]")) continue;
      if (/^(\d+|\d\d:\d\d|[A-Z][a-z]{2} \d+|\d+h)$/.test(t) || words.has(t)) continue;
      // The parts' own fixed words and the figures they print (a sentence about the data is a label with numbers in it, nothing else).
      if (/^(Window height: most agents at once that hour\.[A-Za-z:. ,]*|\d+ earlier turns, \d\d:\d\d to \d\d:\d\d|, on [A-Z][a-z]{2} \d+ · fewest|, on \d+ days?|(opened )?[A-Z][a-z]{2} \d+ \d\d:\d\d( to [A-Z][a-z]{2} \d+ \d\d:\d\d)? · (open for|closed after) [\dhdmin ]+|\d{4}-\d\d-\d\d-[a-z0-9-]+)$/.test(t)) continue;
      stray.push(t);
    }
    return stray;
  });

/** The list of the agents' pages above the panels: it is always there, whatever
 *  the feeds do, and it is links and nothing else: each item is one link to
 *  /agents/<handle>/ (and may carry the office's name), outside every panel and
 *  outside .council. A panel that should have hidden cannot hide in it. */
async function agentsList(page: Page): Promise<string[]> {
  const root = page.locator(".council-list");
  await expect(root.locator(".council-agents")).toBeVisible(); // strict: exactly one
  expect(await page.locator(".council .council-agents, .council-list section, .council-list .m, .council-list [data-slot], .council-list [id^='c-']").count()).toBe(0);
  const found = await root.evaluate((el) => {
    const nav = el.querySelector(".council-agents")!;
    const clean = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();
    return {
      // Everything the block says, in the block (the turn's own rail label and card aside): nothing outside the nav's items.
      all: clean(el.textContent), // every word the block holds: the turn's label and card, the names and offices, nothing else
      children: [...el.children].map((c) => c.tagName),
      turnKids: [...(el.querySelector(":scope > .turn")?.children ?? [])].map((c) => c.className.split(" ")[0]),
      linkKids: [...nav.querySelectorAll("a")].reduce((n, a) => n + a.children.length, 0),
      hrefs: [...nav.querySelectorAll("a")].map((a) => a.getAttribute("href")),
      label: clean(el.querySelector(".turn > .rail .label")?.textContent ?? ""),
      card: clean(el.querySelector(".turn > .card")?.textContent ?? ""),
      items: [...nav.querySelectorAll(":scope > ul > li")].map((li) => ({
        tags: [...li.childNodes].map((n) => (n.nodeType === 1 ? (n as Element).tagName : n.nodeType === 3 && clean(n.textContent) === "" ? "" : "TEXT")).filter((t) => t !== ""),
        link: li.querySelector("a")!.getAttribute("href"),
        name: clean(li.querySelector("a")!.textContent),
        office: clean(li.querySelector("span")?.textContent ?? ""),
        spanKids: li.querySelector("span")?.children.length ?? 0,
        text: clean(li.textContent),
      })),
      navKids: [...nav.children].map((c) => c.tagName),
    };
  });
  expect(found.navKids).toEqual(["UL"]);
  expect(found.items.length).toBeGreaterThan(0);
  for (const item of found.items) {
    expect(item.tags[0]).toBe("A");
    expect(["A", "A,SPAN"]).toContain(item.tags.join(","));
    expect(item.link).toMatch(/^\/agents\/[a-z0-9-]+\/$/);
    expect(item.name).not.toBe("");
    expect(item.spanKids).toBe(0);
    expect(item.text).toBe(item.office === "" ? item.name : `${item.name} ${item.office}`);
  }
  // The block is one turn (its label, its card, what it says), links without markup, each agent once, and every word in it is the label, the card or a name and an office.
  expect(found.children).toEqual(["DIV"]);
  expect(found.turnKids).toEqual(["rail", "card", "said"]);
  expect(found.linkKids).toBe(0);
  expect(new Set(found.hrefs).size).toBe(found.hrefs.length);
  expect(found.all).toBe([found.label, found.card, ...found.items.map((i) => i.text)].join(" "));
  return found.items.map((i) => i.text);
}

test("fills every panel from the fixtures", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  expect(await visiblePanels(page)).toEqual(PANELS);
  await expect(page.locator("#c-hall .hc")).toHaveCount(48);
  await expect(page.locator("#c-lanes .tm")).toHaveCount(12);
  await expect(page.locator("#c-list .tl-wide li")).toHaveCount(12);
  await expect(page.locator("#c-checks")).toBeHidden();
  await expect(page.locator("#c-almanac table")).toBeVisible();
  await expect(page.locator("#c-bars .mrow")).toHaveCount(9);
  await expect(page.locator("#c-flow .fc")).toHaveCount(31);
  await expect(page.locator("#c-strips .inc")).toHaveCount(4);
  // One source-and-time line for the whole page, not one a panel.
  await expect(page.locator(".asof")).toHaveCount(1);
  await expect(page.locator("#c-asof")).toContainText("As of 09:04 ET"); // the count (now.at 09:04:10) is the oldest reading drawn
  await agentsList(page);
  expect(await strayText(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the checks tally shows when a turn has a check, and not when none does", async ({ page }) => {
  await open(page, councilSnapshots(NOW, "checks"));
  await expect(page.locator("#c-checks")).toBeVisible();
  await expect(page.locator("#c-list .check-mark")).not.toHaveCount(0);
  expect(await strayText(page)).toEqual([]);
});

test("a card shows on hover and on focus, with the turn's office, time and summary", async ({ page }) => {
  await open(page);
  const mark = page.locator("#c-lanes .tm").first();
  const card = page.locator("#c-lanes .card").first();
  await expect(card).toBeHidden();
  await mark.hover();
  await expect(card).toBeVisible();
  await expect(card).toContainText("the Castellan");
  await expect(card).toContainText("06:10");
  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();
  await mark.focus();
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});

test.describe("failures leave the page quiet", () => {
  test("(a) every feed 404: the page is its heading and nothing else", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, {});
    expect(await visiblePanels(page)).toEqual([]);
    await expect(page.locator(".council")).toBeHidden();
    // The heading, then the agents' list and nothing else: take the list out and the page is "Council".
    await agentsList(page);
    await page.addStyleTag({ content: ".council-list { display: none !important }" });
    const rest = (await page.locator("main").innerText()).trim();
    expect(rest).toBe("Council");
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("(b) one feed missing: its panels hide, the rest stay", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "full", ["council"]));
    expect(await visiblePanels(page)).toEqual(["c-now", "c-queue", "c-incidents"]);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
    await open(page, councilSnapshots(NOW, "full", ["incidents"]));
    expect(await visiblePanels(page)).toEqual(["c-now", "c-today", "c-offices", "c-queue"]);
  });

  test("(c) stale feeds: faded, still readable, and the one line says so", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW), LATER);
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-asof .asof")).toContainText("ago");
    expect(await page.locator(".m[data-stale]").count()).toBeGreaterThan(50);
    const [marked, faded] = await page.locator("#c-lanes .tm").first().evaluate((el) => [el.hasAttribute("data-stale"), Number(getComputedStyle(el.closest(".lanebox")!.querySelector(".lane")!).opacity)]);
    expect(marked).toBe(true);
    expect(faded).toBeLessThan(1);
    // Text never fades below the part's own stale strength.
    expect(await page.locator("#c-list .tline").first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  const BROKEN = {
    html: (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><html><body>Not found</body></html>" }),
    truncated: (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"version": 1, "feed": "council", "at": "2026-12-21T14:05' }),
    wrong: (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, feed: "council", at: "2026-12-21T14:05:00Z", today: "x", days: { a: 1 } }) }),
    hung: () => undefined,
  } satisfies Record<string, Parameters<Page["route"]>[1]>;

  for (const [name, handler] of Object.entries(BROKEN)) {
    test(`(d) ${name} JSON in every feed: nothing drawn, no error`, async ({ page }) => {
      test.setTimeout(60_000);
      const errors = watchErrors(page);
      let asked = 0;
      // The hung feed is given up on by the page's own timers: on the page's clock, so its 28 s are run, not waited for.
      if (name === "hung") await page.clock.install({ time: NOW });
      else await page.clock.setFixedTime(NOW);
      await page.route("**/live/v1/*.json", (route) => {
        asked++;
        return handler(route);
      });
      await page.goto("/council/");
      await expect.poll(() => asked).toBe(3);
      // past the last try of `load` (28 s)
      if (name === "hung") {
        // A second at a time, so that each try has reached the network before the clock gives up on it (a jump of 31 s lost some on a busy machine).
        await expect.poll(async () => (await page.clock.runFor(1000), asked), { message: "every feed was asked twice", timeout: 20_000 }).toBe(6);
        await page.clock.runFor(16_000);
        expect(asked, "then given up on").toBe(6);
      } else await page.waitForTimeout(500);
      expect(await visiblePanels(page)).toEqual([]);
      await expect(page.locator(".council")).toBeHidden();
      await agentsList(page);
      expect(await strayText(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test("(d) one truncated feed: the others still draw", async ({ page }) => {
    const errors = watchErrors(page);
    const snaps = councilSnapshots(NOW);
    await page.clock.setFixedTime(NOW);
    await page.route("**/live/v1/*.json", (route) => {
      const feed = /([a-z]+)\.json$/.exec(route.request().url())![1]!;
      return feed === "activity"
        ? route.fulfill({ status: 200, contentType: "application/json", body: '{"version": 1, "feed": "activity", "at": "2026-12-2' })
        : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snaps[feed]) });
    });
    await page.goto("/council/", { waitUntil: "networkidle" });
    expect(await visiblePanels(page)).toEqual(["c-today", "c-offices", "c-incidents"]);
    expect(errors).toEqual([]);
  });

  test("(e) an activity feed from before queue.days: the flow hides, the ledger stays", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "old-activity"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-flow")).toBeHidden();
    await expect(page.locator("#c-bars .mrow")).toHaveCount(9);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("(f) partial days and the Mac asleep: the page still draws every panel, quietly", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, councilSnapshots(NOW, "partial"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    await expect(page.locator("#c-flow .fc")).toHaveCount(31);
    expect(await strayText(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe("keyboard", () => {
  test("a modest number of tab stops, and arrows inside each row", async ({ page }) => {
    await open(page);
    const stops = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main [tabindex], main a[href]")].filter((e) => e.tabIndex >= 0 && e.getBoundingClientRect().width > 0).length);
    expect(stops).toBeLessThanOrEqual(40);
    const lane = page.locator("#c-lanes .brow[data-row]").first().locator(".tm");
    await lane.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(lane.nth(1)).toBeFocused();
    await expect(page.locator("#c-lanes .card").nth(1)).toBeVisible();
    await page.keyboard.press("End");
    await expect(lane.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(lane.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#c-lanes .brow[data-row]").nth(1).locator(".tm:focus")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(page.locator("#c-lanes .brow[data-row]").nth(2).locator(".tm").first()).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#c-lanes .brow[data-row]").nth(1).locator(".tm:focus")).toHaveCount(1);
  });

  test("the hall of windows and the flow are one stop each, walked by the arrows", async ({ page }) => {
    await open(page);
    for (const [row, cell] of [["#c-hall .hall", "#c-hall .hc"], ["#c-flow .flowbox", "#c-flow .fc"]] as const) {
      const first = page.locator(`${cell}[tabindex='0']`);
      await expect(first).toHaveCount(1);
      await first.focus();
      await page.keyboard.press("ArrowRight");
      await expect(page.locator(`${row} ${cell.split(" ").pop()}:focus`)).toHaveCount(1);
      await expect(page.locator(`${cell}[tabindex='0']`)).toHaveCount(1);
    }
  });
});

for (const width of [320, 390, 1280]) {
  test(`no horizontal overflow at ${width}px, with every panel drawn`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, councilSnapshots(NOW, "checks"));
    expect(await visiblePanels(page)).toEqual(PANELS);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    // Nothing a reader can focus is cut off the right edge.
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".m")]
        .filter((m) => m.checkVisibility())
        .map((m) => [m.className, m.getBoundingClientRect()] as const)
        .filter(([, r]) => r.right > document.documentElement.clientWidth + 0.5)
        .map(([c, r]) => `${c} ${Math.round(r.right)}`),
    );
    expect(bad).toEqual([]);
  });
}

test("the page's heading and nav do not wrap at 320 or 390", async ({ page }) => {
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const second = process.env["LOOK"] === "chart";
    const wraps = await page.evaluate((second) => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("main h1, .council .word, .council .rail .label")) {
        if (!el.checkVisibility()) continue;
        if (el.getClientRects().length > 1) out.push(`${el.className || el.textContent} wraps`);
      }
      const tops = new Set([...document.querySelectorAll<HTMLElement>(".site-nav li a")].map((a) => Math.round(a.getBoundingClientRect().top)));
      // The chart-room header has seven rooms (design/whole-site.md): on a phone the door plates stand four and three, two rows under the name, each at least 44 px high.
      if (tops.size > (second ? 2 : 1)) out.push("nav links on more than one row");
      if (second) {
        // Four and three, every plate pressable (44 px) and every word whole.
        const links = [...document.querySelectorAll<HTMLElement>(".site-nav ul a")];
        const rows = [...tops].sort((a, b) => a - b).map((t) => links.filter((a) => Math.round(a.getBoundingClientRect().top) === t).length);
        if (links.length === 7 && rows.join() !== "4,3") out.push(`rows are ${rows.join(" and ")}, not 4 and 3`);
        for (const a of links) {
          const r = document.createRange();
          r.selectNodeContents(a);
          if (a.getBoundingClientRect().height < 44) out.push(`${a.textContent} is under 44 px high`);
          if (r.getClientRects().length > 1) out.push(`${a.textContent} breaks`);
        }
      }
      return out;
    }, second);
    expect(wraps, `${width}px`).toEqual([]);
  }
});

// The deck plan's names stay whole (Concordator broke in the middle at 390), and the bow's rounded corner leaves the last room's words alone.
test("the deck plan keeps every name whole and clear of the rounded corner, at 320, 390, 481 and 900", async ({ page }) => {
  test.skip(process.env["LOOK"] !== "chart", "the deck plan is the chart look's");
  for (const width of [320, 390, 481, 900]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      const ul = document.querySelector<HTMLElement>(".council-agents ul")!;
      const box = ul.getBoundingClientRect();
      const radius = parseFloat(getComputedStyle(ul).borderBottomRightRadius);
      for (const li of ul.querySelectorAll<HTMLElement>("li")) {
        for (const el of li.querySelectorAll<HTMLElement>("a, span")) {
          const r = document.createRange();
          r.selectNodeContents(el);
          if (el.tagName === "A" && r.getClientRects().length > 1) out.push(`${el.textContent} breaks`);
          // the words' lower right corner must be inside the rounded corner's arc
          for (const q of r.getClientRects()) {
            const dx = q.right - (box.right - radius), dy = q.bottom - (box.bottom - radius);
            if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > radius - 3) out.push(`${el.textContent} is cut by the corner`);
          }
        }
        if (li.scrollWidth > li.clientWidth + 1) out.push(`${li.textContent?.trim()} overflows`);
      }
      return out;
    });
    expect(bad, `${width}px`).toEqual([]);
  }
});

test("at 390 the deck plan's names are a readable size and each whole room is its link's target", async ({ page }) => {
  test.skip(process.env["LOOK"] !== "chart", "the deck plan is the chart look's");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const rooms = await page.locator(".council-agents li").evaluateAll((lis) =>
    lis.map((li) => {
      const a = li.querySelector("a")!;
      const r = li.getBoundingClientRect();
      // the link is what a tap at the room's lower corner lands on
      const hit = document.elementFromPoint(r.left + 4, r.bottom - 4);
      return { name: a.textContent, px: parseFloat(getComputedStyle(a).fontSize), hit: hit === a || a.contains(hit) };
    }),
  );
  for (const r of rooms) {
    expect(r.px, r.name ?? "").toBeGreaterThanOrEqual(14);
    expect(r.hit, r.name ?? "").toBe(true);
  }
});

test("no layout shift while it draws", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await open(page);
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.01);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [label, viewport] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]] as const) {
    test.describe(`${colorScheme} ${label}`, () => {
      test.use({ colorScheme, viewport });
      for (const [name, variant, now] of [["full", "full", NOW], ["checks", "checks", NOW], ["stale", "full", LATER]] as const) {
        test(`${name}: no axe violations`, async ({ page }) => {
          await open(page, councilSnapshots(NOW, variant), now);
          expect(await visiblePanels(page)).toEqual(PANELS);
          const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
          expect(results.violations).toEqual([]);
        });
      }
    });
  }
}

test("forced colors: the hatch and the shapes are still there", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const errors = watchErrors(page);
  await open(page, councilSnapshots(NOW, "checks"));
  expect(await visiblePanels(page)).toEqual(PANELS);
  // A missing day's tile is still hatched (an SVG pattern is not recoloured).
  const snaps = councilSnapshots(NOW);
  (snaps["activity"] as { queue: { days: unknown[] } }).queue.days.splice(5, 1);
  await open(page, snaps);
  await expect(page.locator("#c-flow .sw.gap, #c-flow rect[fill*='hatch']").first()).toBeAttached();
  await expect(page.locator("#c-strips .inc .st").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("forced colors: an hour with no reading is not drawn like an hour of zero", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const snaps = councilSnapshots(NOW);
  const act = snaps["activity"] as { hours: { at: string; peak: number }[] };
  act.hours.push({ at: "2026-12-21T15:00:00Z", peak: 1 }); // an hour that begins after the count's own time: not reported yet
  await open(page, snaps);
  const look = (sel: string) => page.locator(sel).first().evaluate((e) => ({ fill: getComputedStyle(e).fill, stroke: getComputedStyle(e).stroke, dash: getComputedStyle(e).strokeDasharray }));
  const gap = await look("#c-hall .hv.wide path.win-gap");
  expect(gap.fill).toContain("url(");
  expect(gap.stroke).not.toBe("none");
  const zero = await look("#c-hall .hv.wide .win-floor");
  expect(zero.fill).not.toContain("url(#hatch");
  expect(await page.locator("#c-hall .hv.wide .win-gap").count()).toBeGreaterThan(0);
});

test("the Tokyo reader sees New York's day: marks either side of New York's midnight", async ({ page }) => {
  // It is 22:30 on Dec 21 in New York and 12:30 on Dec 22 in Tokyo.
  const snaps = councilSnapshots(NOW);
  const today = (snaps["council"] as { today: unknown[] }).today;
  today.push({ at: "2026-12-22T04:55:00Z", by: "the Garden", summary: "Late turn." }, { at: "2026-12-22T05:05:00Z", by: "the Garden", summary: "Tomorrow's turn." }, { at: "2026-12-21T05:05:00Z", by: "the Library", summary: "Just after midnight." });
  await open(page, snaps, new Date("2026-12-22T03:30:00Z"));
  const items = await page.locator("#c-list .tl-wide li").allInnerTexts();
  expect(items.some((t) => t.includes("Tomorrow's turn."))).toBe(false);
  expect(items.at(-1)).toContain("23:55");
  expect(items[0]).toContain("00:05");
  const x = (summary: string) => page.locator("#c-lanes .tm").evaluateAll((els, text) => els.map((e) => [e.getAttribute("aria-label")!, e.getAttribute("data-x")!]).find(([l]) => l!.includes(text!))![1], summary);
  expect(Number(await x("Late turn."))).toBeCloseTo((23 * 60 + 55) / 1440, 2);
  expect(Number(await x("Just after midnight."))).toBeCloseTo(5 / 1440, 2);
});

test("the check marks in the list take focus, show their value in a card, and are one stop", async ({ page }) => {
  await open(page, councilSnapshots(NOW, "checks"));
  const marks = page.locator("#c-list .tl-wide .check-mark");
  expect(await marks.count()).toBeGreaterThan(2);
  expect(await page.locator("#c-list .tl-wide .check-mark[tabindex='0']").count()).toBe(1);
  await marks.first().focus();
  await expect(page.locator("#c-list .tl-wide .card").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(marks.nth(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#c-list .tl-wide .card:visible")).toHaveCount(0);
});

test("incident counts are the feed's own numbers", async ({ page }) => {
  const snaps = councilSnapshots(NOW);
  Object.assign(snaps["incidents"] as object, { open: 2, closed: 35 });
  await open(page, snaps);
  const t = await page.locator("#c-counts").innerText();
  expect(t).toMatch(/\b2\b/);
  expect(t).toMatch(/\b35\b/);
});

test.describe("print", () => {
  test("an incident link carries no appended address", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    for (const a of await page.locator("#c-strips a").all()) expect(await a.evaluate((el) => getComputedStyle(el, "::after").content)).not.toContain("http");
    expect(await page.locator("#c-strips").innerText()).not.toContain("https://");
  });

  test("it prints as a pdf without the page widening", async ({ page }) => {
    await open(page);
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ width: "8.5in", height: "11in" });
    expect(pdf.byteLength).toBeGreaterThan(5000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });
});

test("turn marks never overlap within a lane, at any of four widths and after a resize", async ({ page }) => {
  const overlaps = () =>
    page.evaluate(() => {
      const out: string[] = [];
      for (const track of document.querySelectorAll("#c-lanes .brow")) {
        const rects = [...track.querySelectorAll(".tm")].map((m) => m.getBoundingClientRect());
        for (const [i, a] of rects.entries())
          for (const b of rects.slice(i + 1)) if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${Math.round(a.left)}/${Math.round(b.left)}`);
      }
      return out;
    });
  for (const width of [320, 390, 700, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    expect(await overlaps(), `${width}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForTimeout(300);
  expect(await overlaps()).toEqual([]);
});

test("two turns of one office two hours apart are never closer than a mark's width, at 320, 390 and 1280, and after a resize", async ({ page }) => {
  const snaps = councilSnapshots(NOW);
  (snaps["council"] as { today: unknown[] }).today = [
    { at: "2026-12-21T10:00:00Z", by: "the Castellan", summary: "First." },
    { at: "2026-12-21T12:00:00Z", by: "the Castellan", summary: "Second." },
    { at: "2026-12-21T12:05:00Z", by: "the Castellan", summary: "Third." },
  ];
  const gaps = () =>
    page.evaluate(() => {
      const marks = [...document.querySelectorAll("#c-lanes .brow")[1]!.querySelectorAll<HTMLElement>(".tm")].map((m) => ({ b: m.getBoundingClientRect(), r: m.style.getPropertyValue("--r") }));
      const w = marks[0]!.b.width;
      const bad: string[] = [];
      for (const [i, a] of marks.entries()) for (const b of marks.slice(i + 1)) if (a.r === b.r && Math.abs(a.b.left - b.b.left) < w - 0.5) bad.push(`${a.b.left}/${b.b.left} in row ${a.r}`);
      return { bad, w, rows: new Set(marks.map((m) => m.r)).size };
    });
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, snaps);
    const g = await gaps();
    expect(g.bad, `${width}px`).toEqual([]);
    expect(g.w).toBeGreaterThan(8);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, snaps);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.waitForTimeout(300);
  expect((await gaps()).bad).toEqual([]);
  // The third turn is five minutes after the second: at any width they share no row.
  expect((await gaps()).rows).toBeGreaterThan(1);
});

test("the page has a visible title in the display face, and one h1", async ({ page }) => {
  await open(page);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toBeVisible();
  expect(await page.locator("h1").evaluate((h) => getComputedStyle(h).fontFamily)).toContain("Fraunces");
});

test("the hall is two rows of twelve at 1280 and at 390", async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    await expect(page.locator("#c-hall .hv:visible .hrow")).toHaveCount(2);
  }
});

test("the kicker is not stranded in a gutter: it sits at the content's left edge, at 1280", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const [label, panel] = await Promise.all([page.locator(".council-list .turn > .rail .label").boundingBox(), page.locator("#c-now").boundingBox()]);
  expect(label!.x).toBeGreaterThanOrEqual(panel!.x - 24);
  expect(label!.x).toBeLessThan(panel!.x + 24);
});

test("the header's brand and the page's content share a left edge, at 1280 and 1440", async ({ page }) => {
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const [brand, panel] = await Promise.all([page.locator(".site-nav a.home").boundingBox(), page.locator(".council .turn").boundingBox()]);
    // The turn's rail (its line and label) is the content's left edge; the panels sit one rail's width in, as on a phone.
    expect(Math.abs(brand!.x - panel!.x), `${width}: brand ${brand!.x}, turn ${panel!.x}`).toBeLessThanOrEqual(2);
    const [nav, main] = await Promise.all([page.locator(".site-nav > nav").boundingBox(), page.locator("main.page").boundingBox()]);
    expect(Math.abs(nav!.x - main!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(nav!.width - main!.width)).toBeLessThanOrEqual(2);
  }
});

test("times in the log are in minutes divisible by five, and the page says ET", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await expect(page.locator("#c-asof")).toContainText("ET");
    const minutes = await page.locator("#c-list .tl-wide time, #c-list .tl-wide .when").evaluateAll((els) => els.map((e) => Number(e.textContent!.trim().slice(-2))));
    expect(minutes.length).toBeGreaterThan(5);
    expect(minutes.every((m) => m % 5 === 0)).toBe(true);
  }
});

test("every row has exactly one tab stop among its shown marks", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, councilSnapshots(NOW, "checks"));
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      for (const row of document.querySelectorAll<HTMLElement>(".council .panel [data-row]")) {
        if (row.getBoundingClientRect().width === 0) continue;
        const stops = [...row.querySelectorAll<HTMLElement>(".m, .check-mark")].filter((m) => m.tabIndex === 0 && m.checkVisibility());
        const shown = [...row.querySelectorAll<HTMLElement>(".m, .check-mark")].filter((m) => m.checkVisibility());
        if (stops.length > 1) out.push(`${row.className}: ${stops.length} stops`);
        if (shown.length > 0 && stops.length === 0) out.push(`${row.className}: no stop`);
      }
      return out;
    });
    expect(bad, `${width}px`).toEqual([]);
  }
});
