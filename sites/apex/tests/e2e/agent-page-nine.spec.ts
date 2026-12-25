// The nine other agents' pages in a real browser, under the production CSP: each is its own hero object, its own words,
// only the blocks it can truly show, and the one fold of what is not live yet. With every feed down every reading is
// "not reported"; fixtures fill only what has a source; each way the house fails leaves the page quiet and honest.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { liveNine } from "../../src/lib/agent-pages.mjs";
import { councilSnapshots, FIXTURE_NOW, snapshots } from "./live-fixtures";
import { worstContrast } from "./gradient-contrast";

type Agent = { handle: string; name: string; voice: string | null; hero: { caption: string | null; instrument: string | null }; instruments: { id: string; metric: string }[]; notLive: { name: string }[]; arrives: string[] };
const AGENTS = (JSON.parse(readFileSync(new URL("../../src/data/agents/agents.json", import.meta.url), "utf8")) as { agents: Agent[] }).agents;
const agentOf = (h: string) => AGENTS.find((a) => a.handle === h)!;
const NOW = FIXTURE_NOW;
type Snaps = Record<string, unknown>;
// the fixtures' forge-mirror light is hours old (it is a stale-reading fixture): make it fresh for the tests that want it drawn
const fresh = (now = NOW): Snaps => {
  const s = { ...councilSnapshots(now), systems: snapshots(now).systems } as Snaps;
  for (const l of (s["systems"] as { lights: { id: string; at: string }[] }).lights) l.at = new Date(now.getTime() - 5 * 60_000).toISOString();
  return s;
};

async function serve(page: Page, snaps: Snaps): Promise<void> {
  await page.route("**/live/v1/*.json", (route) => {
    const feed = /\/live\/v1\/([a-z]+)\.json$/.exec(new URL(route.request().url()).pathname)?.[1] ?? "";
    const snap = snaps[feed];
    return snap === undefined ? route.fulfill({ status: 404 }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snap) });
  });
}
async function open(page: Page, handle: string, snaps: Snaps = fresh(), now = NOW): Promise<void> {
  await page.clock.setFixedTime(now);
  await serve(page, snaps);
  await page.goto(`/agents/${handle}/`, { waitUntil: "networkidle" });
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("Failed to load resource") || text.startsWith("net::ERR_ABORTED")) return;
    if (text === "Error with Permissions-Policy header: Unrecognized feature: 'interest-cohort'.") return;
    errors.push(`console.${msg.type()}: ${text}`);
  });
  return errors;
}
const blockInstruments = (handle: string) => agentOf(handle)!.instruments.filter((i) => i.id !== agentOf(handle)!.hero.instrument);

for (const handle of liveNine()) {
  const agent = agentOf(handle)!;
  const blocks = blockInstruments(handle);
  test.describe(handle, () => {
    test("the shell: the masthead, its own words, the hero not reported, the fold", async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, handle, {});
      await expect(page.locator("h1")).toHaveText(agent.name);
      if (agent.voice !== null) {
        await expect(page.locator(".mast-voice .said")).toHaveText(agent.voice);
        await expect(page.locator(".mast-voice .label")).toHaveText(`◆ ${agent.name.toUpperCase()}`);
      } else await expect(page.locator(".mast-voice")).toHaveCount(0);
      await expect(page.locator(".stage-cap")).toHaveText(agent.hero.caption ?? "");
      await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
      await expect(page.locator(".hero-word")).toHaveText("not reported");
      await expect(page.locator(".hero-fig")).toHaveCount(0);
      await expect(page.locator(".hero-word")).toHaveText("not reported");
      // no block shows a figure while every feed is down
      expect(await page.locator("#agent-page [data-part][data-state]").evaluateAll((els) => els.map((e) => e.getAttribute("data-state")))).not.toContain("ok");
      const fold = page.locator(".notlive");
      if (agent.notLive.length + agent.arrives.length > 0) {
        // plain text, open: a heading and a list, never a disclosure
        await expect(fold.locator("h2")).toHaveText("What is not live yet");
        for (const n of agent.notLive) await expect(fold).toContainText(n.name);
        expect(await fold.textContent()).not.toMatch(/needs-yes|needs-collector|collector/i);
      } else await expect(fold).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    if (blocks.length > 0) {
      test("good feeds fill the blocks it has, with one source-and-time line", async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, handle);
        expect(await page.locator("#agent-page .book [data-part][data-state]").evaluateAll((els) => els.map((e) => e.getAttribute("data-state")))).not.toContain("missing");
        await expect(page.locator("#ap-asof .asof")).toHaveCount(1);
        await expect(page.locator("#ap-asof")).toContainText("As of ");
        await expect(page.locator(".part .src, .part .stamp, .reading")).toHaveCount(0);
        // the hero stays what the data says: no reading, so no figure
        if (!agent.hero.instrument) await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
        expect(errors).toEqual([]);
      });

      test("a late feed fades and says its age; a missing feed leaves only its own blocks not reported, never a zero", async ({ page }) => {
        await open(page, handle, fresh(NOW), new Date("2026-12-21T16:35:00Z"));
        expect(await page.locator("#agent-page .book [data-part][data-state]").evaluateAll((els) => els.map((e) => e.getAttribute("data-state")))).not.toContain("ok");
        await expect(page.locator("#ap-asof")).toContainText("ago");
        const snaps = fresh();
        delete snaps["activity"];
        await open(page, handle, snaps);
        if (blocks.some((i) => i.metric === "activity.queue")) {
          await expect(page.locator(".p-manifest")).toHaveAttribute("data-state", "missing");
          await expect(page.locator(".p-manifest")).not.toContainText(/\b0\b/);
        }
        await expect(page.locator(".p-almanac")).toHaveAttribute("data-state", "ok");
      });

      test("hostile feed text never draws", async ({ page }) => {
        const errors = watchErrors(page);
        const snaps = fresh();
        for (const t of (snaps["council"] as { today: { summary: string }[] }).today) t.summary = "<img src=x onerror=alert(1)> <script>x</script>";
        for (const l of (snaps["systems"] as { lights: { value: unknown }[] }).lights) l.value = "<b>x</b>";
        await open(page, handle, snaps);
        await expect(page.locator("#agent-page img[src='x'], #agent-page script")).toHaveCount(0);
        expect(errors).toEqual([]);
      });
    }

    test("reduced motion: nothing moves", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, handle);
      const moving = await page.locator("#agent-page *").evaluateAll((els) =>
        els.filter((e) => { const c = getComputedStyle(e); return (c.animationName !== "none" && parseFloat(c.animationDuration) > 0) || parseFloat(c.transitionDuration) > 0; }).length);
      expect(moving).toBe(0);
    });

    test("forced colors: the page still reads", async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await open(page, handle);
      for (const sel of ["h1", ".hero-svg", ".hero-word", ".mast-voice .said"]) if ((await page.locator(sel).count()) > 0) await expect(page.locator(sel).first()).toBeVisible();
      // not reported still draws: the hero in its missing state, its word, and the label plate with its text. (Forced colours
      // leave the svg's author colours as they are, so comparing those colours here would hold whatever the mode does.)
      await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
      await expect(page.locator(".hero-word")).toHaveText("not reported");
      const plate = await page.locator(".hero-svg .h-plate").evaluate((e) => { const c = getComputedStyle(e); return { fill: c.fill, w: (e as SVGGraphicsElement).getBBox().width }; });
      expect(plate.w).toBeGreaterThan(0);
      expect(plate.fill).not.toBe("none");
      const ink = await page.locator(".hero-svg .h-platetext").evaluate((e) => ({ text: e.textContent ?? "" }));
      expect(ink.text.trim().length).toBeGreaterThan(0);
      // evenhand's empty bank is hatched: the hatch pattern is there
      if (handle === "evenhand") expect(await page.locator(".hero-svg pattern .h-hatch").count()).toBeGreaterThan(0);
    });

    test("no sideways scroll on a phone, light or dark", async ({ page }) => {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          await open(page, handle);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width} ${scheme}`).toBe(true);
        }
      }
    });

    test("below the wide layout the picture is a centred 22rem column, its reading under it, at every width", async ({ page }) => {
      for (const width of [390, 600, 767]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, handle);
        const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
        const [stage, art, read] = [await box(".stage-nine"), await box(".hero-art"), await box(".hero-read")];
        const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
        const room = await page.locator(".stage-nine").evaluate((e) => { const c = getComputedStyle(e); return e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); });
        expect(art.width, `${width}: the art fills its column`).toBeCloseTo(Math.min(22 * rem, room), 0);
        expect(Math.abs(art.x + art.width / 2 - (stage.x + stage.width / 2)), `${width}: the art is centred`).toBeLessThan(2);
        expect(Math.abs(read.x - art.x), `${width}: the reading lines up under the art`).toBeLessThan(2);
        expect(read.width, `${width}: the reading is no wider than the art`).toBeLessThanOrEqual(art.width + 1);
      }
    });

    test("no accessibility violations, with the readings and without, light and dark", async ({ page }) => {
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const snaps of [fresh(), {}]) {
          await open(page, handle, snaps);
          const results = await new AxeBuilder({ page }).analyze();
          expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        }
      }
    });

    test("stray words: the page says only what its data says", async ({ page }) => {
      await open(page, handle, {});
      const text = await page.locator("#agent-page").innerText();
      expect(text).not.toMatch(/needs-yes|needs-collector|\bmock\b|made up|sample/i);
      expect(text).not.toMatch(/\b[1-9]\d* of \d+\b/);
    });
  });
}

// Evenhand's hero is the one reading among the nine that arrives: the questions count, from `activity.counts`
// (panels/CONTRACT-counts.md). Until the feed carries it, it is "not reported", never 0.
if (liveNine().includes("evenhand")) {
  const withCounts = (counts: unknown, now = NOW): Snaps => {
    const s = fresh(now);
    // every count is given or named in `missing`, once (the contract's rule 23)
    const given = counts as Record<string, unknown> | null;
    const missing = given && typeof given === "object" && !Array.isArray(given) ? ["waiting", "builds", "questions"].filter((n) => !(n in given)) : [];
    (s["activity"] as Record<string, unknown>)["counts"] = missing.length && given && !Array.isArray(given) && typeof given === "object" ? { ...given, missing } : counts;
    return s;
  };
  const at = new Date(NOW.getTime() - 5 * 60_000).toISOString();
  test.describe("evenhand's questions count", () => {
    test("absent from the feed: not reported, no digit", async ({ page }) => {
      await open(page, "evenhand");
      await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
      await expect(page.locator(".hero-fig")).toHaveCount(0);
      await expect(page.locator(".hero-word")).toHaveText("not reported");
      await expect(page.locator("#ap-asof")).toHaveText("No reading yet.");
    });
    test("a fresh count draws, with no 'of' and one line naming where it came from", async ({ page }) => {
      const errors = watchErrors(page);
      await open(page, "evenhand", withCounts({ at, questions: 3 }));
      await expect(page.locator(".hero")).toHaveAttribute("data-state", "ok");
      await expect(page.locator(".hero-fig")).toHaveText(/^3/);
      await expect(page.locator(".hero-of")).toHaveCount(0);
      await expect(page.locator(".hero-svg")).toHaveAttribute("aria-label", "3 reached him this week.");
      await expect(page.locator(".notlive")).toHaveCount(0); // the one line it had is gone, and the fold with it
      await expect(page.locator(".hero-word")).toContainText("reached him");
      await expect(page.locator("#ap-asof .asof")).toHaveCount(1);
      expect(errors).toEqual([]);
    });
    test("a true zero draws as 0 only in a fresh block", async ({ page }) => {
      await open(page, "evenhand", withCounts({ at, questions: 0 }));
      await expect(page.locator(".hero-fig")).toHaveText(/^0/);
      await open(page, "evenhand", withCounts({ at: "2026-12-21T10:00:00Z", questions: 0 }));
      await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
    });
    test("hostile values are not reported", async ({ page }) => {
      for (const counts of [{ at, questions: -1 }, { at, questions: 1.5 }, { at, questions: "3" }, { at, questions: 1e9 }, { questions: 3 }, { at: "x", questions: 3 }, "3", [3]]) {
        await open(page, "evenhand", withCounts(counts));
        await expect(page.locator(".hero"), JSON.stringify(counts)).toHaveAttribute("data-state", "missing");
      }
    });
  });
}

// Hindcast: every reading is an ask today, so the page is the picture, its words and the fold: no blocks, no source line, nothing fetched.
if (liveNine().includes("hindcast")) {
  test("hindcast: a picture, its words and the fold only; the dusk is setting, never a reading", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/live/v1/")) requests.push(r.url()); });
    await open(page, "hindcast");
    await expect(page.locator(".book, #ap-asof, .part")).toHaveCount(0);
    await expect(page.locator(".hero")).toHaveAttribute("data-state", "missing");
    await expect(page.locator(".notlive li")).toHaveCount(5, { timeout: 1000 }).catch(() => undefined);
    expect(await page.locator(".notlive li").count()).toBe(5);
    expect(requests).toEqual([]);
    // the stage is the dark setting in both schemes, a ground of gradients axe does not measure: the caption and the
    // word on it reach 4.5:1 at every point of the ground the browser computed (tests/unit/hindcast-dusk.test.ts runs
    // the same arithmetic on the declared css: 7.4:1 ink, 5.5:1 caption at worst, light)
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const bg = await page.locator(".stage-nine").evaluate((e) => getComputedStyle(e).backgroundImage);
      for (const sel of [".stage-cap", ".hero-word"]) {
        const fg = await page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
        const w = worstContrast(bg, fg);
        expect(w.ratio, `${scheme} ${sel} (${fg}) worst at ${w.at}% on ${w.ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
}

test("tickwright's day tape: 288 ticks (one every five minutes), twelve hour labels, nothing lit; no other page has it", async ({ page }) => {
  test.skip(process.env["LOOK"] !== "chart", "the tape is part of the chart look");
  await page.goto("/agents/tickwright/");
  const tape = page.locator(".tape svg");
  await expect(tape).toHaveAttribute("aria-label", /288 ticks/);
  expect(((await tape.locator("path").getAttribute("d")) ?? "").split("M").length - 1).toBe(288);
  await expect(tape.locator("text")).toHaveCount(12);
  await page.goto("/agents/isobath/");
  await expect(page.locator(".tape")).toHaveCount(0);
});
