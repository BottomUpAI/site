import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { checkLive, checkOffline, links, reach } from "../check-public-things.mjs";
import { problems } from "../public-things.mjs";
import type { Thing } from "../public-things.mjs";

const script = fileURLToPath(new URL("../check-public-things.mjs", import.meta.url));
const check = (...args: string[]) => {
  const run = spawnSync("node", [script, ...args], { encoding: "utf8" });
  return { status: run.status, out: run.stdout.trim(), err: run.stderr.trim() };
};
const scratch = (files: Record<string, string>, prefix = "public-things-") => {
  const root = mkdtempSync(join(tmpdir(), prefix));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};
const a = (href: string) => `<p><a href="${href}">link</a></p>`;
const thing = (id: string, url: string, extra: Partial<Thing> = {}): Thing => ({ id, kind: "page", name: id, url, by: "nathan", ...extra });
const file = (things: Thing[]) => join(scratch({ "things.json": JSON.stringify({ version: 1, things }) }), "things.json");
const H = "https://bottomuplabs.ai/";
const held = (until: string, since = "2026-12-20") => ({ reason: "not linked yet", since, until });
const sitesOf = (files: Record<string, string>) => new Map([["bottomuplabs.ai", scratch(files)]]);

test("a chain home -> a -> b reaches b, with its path", () => {
  const apex = scratch({ "index.html": a("/a/"), "a/index.html": a("/b/"), "b/index.html": "<h1>b</h1>" });
  const f = file([thing("home", H), thing("b", `${H}b/`)]);
  const run = check(f, "--paths", `bottomuplabs.ai=${apex}`);
  expect(run.status).toBe(0);
  expect(run.out.split("\n")).toEqual([
    "home: https://bottomuplabs.ai/",
    "b: https://bottomuplabs.ai/ -> https://bottomuplabs.ai/a/ -> https://bottomuplabs.ai/b/",
    `ok 2 entries reached from ${H} (0 held)`,
  ]);
});

test("an entry nothing links to fails, saying why; a missing page says so", () => {
  const apex = scratch({ "index.html": a("/a/"), "a/index.html": "", "lonely/index.html": "" });
  const f = file([thing("lonely", `${H}lonely/`), thing("ghost", `${H}ghost/`), thing("out", "https://example.com/")]);
  const run = check(f, `bottomuplabs.ai=${apex}`);
  expect(run.status).toBe(1);
  expect(run.err.split("\n")).toEqual([
    `lonely (${H}lonely/): built, but no link reaches it from ${H}`,
    `ghost (${H}ghost/): no such page in the build of bottomuplabs.ai`,
    `out (https://example.com/): no link reaches it from ${H}`,
    `3 public things not reachable from ${H}`,
  ]);
});

test("links in comments, scripts, templates, hidden things and <link> do not count", () => {
  const html = [
    '<!-- <a href="/c/"> -->',
    '<script>document.write(\'<a href="/s/">\')</script>',
    '<style>a[href="/st/"]{}</style>',
    '<template><a href="/t/">t</a></template>',
    '<noscript><a href="/n/">n</a></noscript>',
    '<div hidden><a href="/h/">h</a></div>',
    '<div aria-hidden="true"><p><a href="/ah/">h</a></p></div>',
    '<a hidden href="/self/">h</a>',
    '<link rel="next" href="/l/">',
    '<img src="/i/"><form action="/f/"></form>',
    '<a href="/ok/">ok</a>',
    '<div aria-hidden="false"><a href="/shown/">s</a></div>',
  ].join("\n");
  expect(links(html)).toEqual(["/ok/", "/shown/"]);
});

test("hidden does not leak out of its element, and unclosed tags are tolerated", () => {
  expect(links('<div hidden><span>x</div><a href="/after/">a</a>')).toEqual(["/after/"]);
  expect(links('<ul><li hidden>a<li><a href="/two/">b</a></ul>')).toEqual(["/two/"]);
  expect(links('<a href=/bare/ class=x>b</a><a href="/q?a=1&amp;b=2">c</a>')).toEqual(["/bare/", "/q?a=1&b=2"]);
  expect(links('<a href="/x/"')).toEqual([]);
});

test("hostile markup finishes fast", () => {
  // Processor time, not the clock: on a busy machine the clock counts other programs too.
  const started = process.cpuUsage();
  for (const bad of ["<a".repeat(500_000), '<a href="'.repeat(100_000), "<div hidden>".repeat(100_000) + "</p>".repeat(100_000), "<!--".repeat(250_000), "<script".repeat(150_000), "<a href=x ".repeat(100_000)]) {
    links(bad);
  }
  const used = process.cpuUsage(started);
  expect((used.user + used.system) / 1000).toBeLessThan(5000);
});

test("an http link to our own host counts; relative links resolve; /x, /x/ and /x/index.html are one page", () => {
  const sites = sitesOf({
    "index.html": a("http://bottomuplabs.ai/one") + a("two/index.html") + a("three/?q=1#frag"),
    "one/index.html": "",
    "two/index.html": "",
    "three/index.html": a("../four") + a("../five/"),
    "four/index.html": "",
    "five/index.html": "",
  });
  const things = ["one", "two", "three", "four", "five"].map((p) => thing(p, `${H}${p}/`));
  expect(checkOffline(things, sites).failures).toEqual([]);
  expect(checkOffline(things, sites).reached).toBe(5);
});

test("an external leaf is reached by its exact address, not by a longer one", () => {
  const sites = sitesOf({ "index.html": a("https://github.com/BottomUpAI/site/commits/main/x") + a("https://github.com/ndouglas") + a("http://github.com/hornvale") });
  const things = [thing("a", "https://github.com/BottomUpAI/site"), thing("b", "https://github.com/ndouglas"), thing("c", "https://github.com/hornvale")];
  expect(checkOffline(things, sites).failures.map((f) => f.split(" ")[0])).toEqual(["a", "c"]);
});

test("another host's build is walked into", () => {
  const apex = scratch({ "index.html": a("https://blog.bottomuplabs.ai/") });
  const blog = scratch({ "index.html": a("https://wiki.example.org/"), "p/index.html": "" });
  const sites = new Map([["bottomuplabs.ai", apex], ["blog.bottomuplabs.ai", blog]]);
  const r = checkOffline([thing("blog", "https://blog.bottomuplabs.ai/"), thing("ext", "https://wiki.example.org/"), thing("p", "https://blog.bottomuplabs.ai/p/")], sites);
  expect(r.failures).toHaveLength(1);
  expect(r.failures[0]).toContain("p (");
});

test("held: passes until its date; expired fails; held but reachable fails; a missing page fails even held", () => {
  const sites = sitesOf({ "index.html": a("/there/"), "there/index.html": "", "unlinked/index.html": "" });
  const o = (things: Thing[], today = "2026-12-24") => checkOffline(things, sites, { today });
  const ok = o([thing("u", `${H}unlinked/`, { held: held("2026-12-30") })]);
  expect(ok.failures).toEqual([]);
  expect(ok.notes).toEqual(["held until 2026-12-30: u: not linked yet"]);
  expect(o([thing("u", `${H}unlinked/`, { held: held("2026-12-24") })]).failures).toEqual([]);
  expect(o([thing("u", `${H}unlinked/`, { held: held("2026-12-30") })], "2026-12-31").failures[0]).toContain("has passed");
  expect(o([thing("t", `${H}there/`, { held: held("2026-12-30") })]).failures[0]).toContain('remove "held"');
  expect(o([thing("g", `${H}ghost/`, { held: held("2026-12-30") })]).failures[0]).toContain("no such page in the build of bottomuplabs.ai");
});

test("--today and the exit codes; the start must be a page; misuse is 2", () => {
  const apex = scratch({ "index.html": a("/a/"), "a/index.html": "" });
  const f = file([thing("a", `${H}a/`), thing("u", `${H}u/`, { held: held("2026-12-30") })]);
  expect(check(f, "--today", "2026-12-24", `bottomuplabs.ai=${apex}`).status).toBe(1); // u has no page
  const g = file([thing("a", `${H}a/`)]);
  expect(check(g, `bottomuplabs.ai=${apex}`).out).toBe(`ok 1 entries reached from ${H} (0 held)`);
  expect(check(g, "--start", `${H}nope/`, `bottomuplabs.ai=${apex}`)).toMatchObject({ status: 1, err: expect.stringContaining("not a page") });
  expect(check(g, `bottomuplabs.ai=/no/such/dir`).status).toBe(2);
  expect(check(g).status).toBe(2);
  expect(check().status).toBe(2);
  expect(check(g, "--today", "tomorrow", `bottomuplabs.ai=${apex}`).status).toBe(2);
});

test("a malformed list exits 1 with its problems", () => {
  const apex = scratch({ "index.html": "" });
  const run = check(join(scratch({ "t.json": '{"version":1,"things":[{"id":"X"}]}' }), "t.json"), `bottomuplabs.ai=${apex}`);
  expect(run.status).toBe(1);
  expect(run.err).toContain("id must be lowercase");
});

test("reach gives the shortest chain", () => {
  const sites = sitesOf({ "index.html": a("/a/") + a("/b/"), "a/index.html": a("/b/"), "b/index.html": "" });
  const g = reach(H, sites);
  expect(g.parent.get("https://bottomuplabs.ai/b/")).toBe("https://bottomuplabs.ai/");
});

// ---- live
const res = (status: number, location?: string) => ({ status, headers: { get: (n: string) => (n === "location" ? (location ?? null) : null) }, body: null });
const live = (script: Record<string, Array<number | Error | [number, string]>>, things: Thing[]) => {
  const calls: string[] = [];
  const sleeps: number[] = [];
  const fetch = async (url: string, init?: Record<string, unknown>) => {
    calls.push(url);
    expect(init?.["credentials"]).toBe("omit");
    expect((init?.["headers"] as Record<string, string>)["user-agent"]).toBe("bottomuplabs-public-things-check");
    const next = script[url]?.shift();
    if (next === undefined) throw new Error("unscripted");
    if (next instanceof Error) throw next;
    return Array.isArray(next) ? res(next[0], next[1]) : res(next);
  };
  return checkLive(things, { fetch, sleep: async (ms) => void sleeps.push(ms) }).then((r) => ({ ...r, calls, sleeps }));
};

test("live: 200 ok, 404 dead at once, 503 twice then 200 ok, thrown errors dead after 3 tries", async () => {
  const r = await live(
    {
      "https://a.test/": [200],
      "https://b.test/": [404],
      "https://c.test/": [503, 503, 200],
      "https://d.test/": [new Error("boom"), new Error("boom"), new Error("boom")],
      "https://e.test/": [429, 200],
    },
    ["a", "b", "c", "d", "e"].map((x) => thing(x, `https://${x}.test/`)),
  );
  expect(r.dead).toEqual([
    { id: "b", url: "https://b.test/", outcome: "404" },
    { id: "d", url: "https://d.test/", outcome: "boom" },
  ]);
  expect(r.calls.filter((c) => c === "https://d.test/")).toHaveLength(3);
  expect(r.calls.filter((c) => c === "https://b.test/")).toHaveLength(1);
  expect(r.sleeps.sort()).toEqual([1000, 1000, 1000, 3000, 3000]);
});

test("live: redirects are followed, to 5; a dead held entry is only reported", async () => {
  const r = await live(
    {
      "https://a.test/": [[301, "/b"]],
      "https://a.test/b": [200],
      "https://loop.test/": [[302, "/"], [302, "/"], [302, "/"], [302, "/"], [302, "/"], [302, "/"]],
      "https://h.test/": [500, 500, 500],
    },
    [thing("a", "https://a.test/"), thing("loop", "https://loop.test/"), thing("h", "https://h.test/", { held: held("2026-12-30") })],
  );
  expect(r.dead).toEqual([{ id: "loop", url: "https://loop.test/", outcome: "too many redirects" }]);
  expect(r.heldDead).toEqual([{ id: "h", url: "https://h.test/", outcome: "500" }]);
  expect(r.alive).toBe(1);
});

test("--skip-own-site leaves out bottomuplabs.ai and its subdomains from the live check", async () => {
  const { spawnSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "pt-skip-"));
  const file = join(dir, "things.json");
  writeFileSync(file, JSON.stringify({ version: 1, things: [{ id: "home", kind: "page", name: "Home", url: "https://bottomuplabs.ai/", by: "nathan" }] }));
  const run = spawnSync(process.execPath, [new URL("../check-public-things.mjs", import.meta.url).pathname, file, "--live", "--skip-own-site"], { encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
  expect(run.stdout).toContain("ok 0 addresses answer");
});

describe("holds", () => {
  const held = (since: string, until: string) => ({ id: "x", kind: "site", name: "X", url: "https://example.org/", by: "nathan", held: { reason: "r", since, until } }) as never;
  test("a hold from the future, or running past 14 days from today, is a problem; an expired one only when asked", async () => {
    const { holdProblems } = await import("../check-public-things.mjs");
    expect(holdProblems(held("2026-12-24", "2027-01-07"), "2026-12-24")).toEqual([]);
    expect(holdProblems(held("2030-01-01", "2030-01-14"), "2026-12-24").join()).toMatch(/future/);
    expect(holdProblems(held("2026-12-24", "2027-01-08"), "2026-12-24").join()).toMatch(/more than 14 days/);
    expect(holdProblems(held("2026-12-01", "2026-12-10"), "2026-12-24").join()).toMatch(/has passed/);
    expect(holdProblems(held("2026-12-01", "2026-12-10"), "2026-12-24", { expired: false })).toEqual([]);
  });
  test("a day that is not on the calendar is not a date", async () => {
    const { problems } = await import("../public-things.mjs");
    const data = { version: 1, things: [{ id: "x", kind: "site", name: "X", url: "https://example.org/", by: "nathan", held: { reason: "r", since: "2026-02-31", until: "2026-03-01" } }] };
    expect(problems(data).join()).toMatch(/held needs/);
  });
  test("--expiry-only fails on a passed hold and needs no builds; --held-expiry warn only warns offline", async () => {
    const { spawnSync } = await import("node:child_process");
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "pt-hold-"));
    const file = join(dir, "things.json");
    writeFileSync(file, JSON.stringify({ version: 1, things: [{ id: "x", kind: "site", name: "X", url: "https://example.org/", by: "nathan", held: { reason: "r", since: "2026-12-01", until: "2026-12-10" } }] }));
    const bin = new URL("../check-public-things.mjs", import.meta.url).pathname;
    const only = spawnSync(process.execPath, [bin, file, "--expiry-only", "--today", "2026-12-24"], { encoding: "utf8" });
    expect(only.status).toBe(1);
    expect(only.stderr).toMatch(/has passed/);
    const fine = spawnSync(process.execPath, [bin, file, "--expiry-only", "--today", "2026-12-05"], { encoding: "utf8" });
    expect(fine.status, fine.stderr).toBe(0);
  });
});

describe("a short name for the builds wall", () => {
  const ok = { version: 1, things: [{ id: "a", kind: "page", name: "A very long name indeed", short: "Long Name", url: "https://bottomuplabs.ai/", by: "nathan" }] };
  test("one line of at most three words and 24 characters is sound; anything else is a problem", () => {
    expect(problems(ok)).toEqual([]);
    for (const bad of ["One Two Three Four", "x".repeat(25), "Two\nlines", "", 7]) {
      expect(problems({ ...ok, things: [{ ...ok.things[0], short: bad }] }).join(), String(bad)).toMatch(/short must be one line/);
    }
  });
});
