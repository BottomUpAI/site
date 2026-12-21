// The live snapshot contract: the schema, the never-list, staleness, his day
// and the check CLI. The fixtures are shared with plan 2's Python gate, which
// reads each file's feed from its own `feed` and drops `$expect` the same way.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { FEEDS, type Feed, HOME_ZONE, SCHEMA, STALE_MINUTES, checkSnapshot, isStale, todayIn } from "../../src/live/check.ts";

const FIXTURES = fileURLToPath(new URL("./fixtures", import.meta.url));
const CLI = fileURLToPath(new URL("../../src/live/cli.ts", import.meta.url));
const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
const folder = (name: string) =>
  readdirSync(join(FIXTURES, name))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ name: f, value: read(join(FIXTURES, name, f)) }));
const good = (feed: Feed) => read(join(FIXTURES, "good", `${feed}.json`));
const feedOf = (value: Record<string, unknown>) => value["feed"] as Feed;

describe("fixtures", () => {
  test("every good fixture passes", () => {
    const files = folder("good");
    expect(files.map((f) => f.name)).toEqual(FEEDS.map((f) => `${f}.json`).sort());
    for (const { name, value } of files) expect(checkSnapshot(feedOf(value), value), name).toEqual([]);
  });

  test("every bad fixture fails with its $expect", () => {
    const files = folder("bad");
    expect(files.length).toBe(17);
    for (const { name, value } of files) {
      const { $expect, ...rest } = value;
      expect(typeof $expect, name).toBe("string");
      expect(FEEDS, name).toContain(feedOf(rest));
      const problems = checkSnapshot(feedOf(rest), rest);
      expect(problems.some((p) => p.includes($expect as string)), `${name}: ${problems.join(" | ")}`).toBe(true);
    }
  });
});

describe("the never-list", () => {
  const withSummary = (summary: string) => {
    const value = structuredClone(good("council")) as { today: { summary: string }[] };
    value.today[0]!.summary = summary;
    return value;
  };

  test("times like 14:05 and ISO date-times are not IPv6 or ports", () => {
    for (const s of ["Done by 14:05", "From 09:30 to 14:05:30", "Ran 2026-12-21T14:05:00Z", "Uses std::vec in Rust"])
      expect(checkSnapshot("council", withSummary(s)), s).toEqual([]);
    const systems = good("systems");
    expect(checkSnapshot("systems", systems)).toEqual([]);
    expect(JSON.stringify(systems)).toContain('"value":"2026-12-21T12:44:31Z"');
  });

  test("allowed hosts pass: https://bottomuplabs.ai/x, https://shipped.bitterbridge.net/y", () => {
    for (const url of ["https://bottomuplabs.ai/x", "https://shipped.bitterbridge.net/y"]) {
      const value = structuredClone(good("incidents")) as { items: { postmortem?: string }[] };
      value.items[0]!.postmortem = url;
      expect(checkSnapshot("incidents", value), url).toEqual([]);
      expect(checkSnapshot("council", withSummary(`Wrote it up at ${url}`)), url).toEqual([]);
    }
  });

  test("a host that only ends like an allowed one is refused", () => {
    expect(checkSnapshot("council", withSummary("See notbottomuplabs.ai for more"))).toEqual([
      'today.0.summary: names a host that is not allowed (never-list pattern "hostname")',
    ]);
  });

  test("extra words refuse a private term", () => {
    const value = withSummary("Restarted the Velaryon box");
    expect(checkSnapshot("council", value)).toEqual([]);
    expect(checkSnapshot("council", value, { words: ["velaryon"] })).toEqual(["today.0.summary: refused private term"]);
  });

  test("words are whole words, and $ and dr. match", () => {
    expect(checkSnapshot("council", withSummary("Fixed a lesson and a reason"))).toEqual([]);
    expect(checkSnapshot("council", withSummary("Saw Dr. Smith"))).toEqual(['today.0.summary: refused word "dr."']);
    expect(checkSnapshot("council", withSummary("Paid $5"))).toEqual(['today.0.summary: refused word "$"']);
  });

  test("forbidden keys match case-insensitively; only the top-level version is exempt", () => {
    const value = structuredClone(good("systems")) as { lights: Record<string, unknown>[] };
    value.lights[0]!["Version"] = "x";
    expect(checkSnapshot("systems", value)).toEqual(["lights.0.Version: unknown key", 'lights.0.Version: forbidden key "Version"']);
  });
});

describe("the schema", () => {
  test("uses only the subset both validators implement", () => {
    const allowed = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "pattern", "maxLength", "maxItems", "minimum", "format", "anyOf"]);
    const walk = (node: Record<string, unknown>, path: string): void => {
      for (const [key, v] of Object.entries(node)) {
        expect(allowed.has(key), `${path}.${key}`).toBe(true);
        if (key === "type" && v === "object") expect(node["additionalProperties"], path).toBe(false);
        if (key === "format") expect(["date", "date-time"]).toContain(v);
        if (key === "pattern") expect(v as string, path).not.toMatch(/(?<!\\)\$/);
      }
      if (node["properties"]) for (const [k, sub] of Object.entries(node["properties"] as object)) walk(sub, `${path}.${k}`);
      if (node["items"]) walk(node["items"] as Record<string, unknown>, `${path}[]`);
      for (const sub of (node["anyOf"] as Record<string, unknown>[] | undefined) ?? []) walk(sub, `${path}|`);
    };
    expect(Object.keys(SCHEMA).sort()).toEqual([...FEEDS].sort());
    for (const feed of FEEDS) walk(SCHEMA[feed] as Record<string, unknown>, feed);
  });

  test("a date-time must be a real UTC instant ending in Z", () => {
    for (const at of ["2026-12-21T14:05:00+00:00", "2026-12-21T24:00:00Z", "2026-12-21 14:05:00Z"]) {
      const value = { ...good("today"), at };
      expect(checkSnapshot("today", value), at).toEqual(["at: not a real date-time"]);
    }
  });

  test("an unknown feed is refused", () => {
    expect(checkSnapshot("weather" as Feed, {})).toEqual(['(top): unknown feed "weather"']);
  });
});

describe("time", () => {
  test("isStale at 19 and 21 minutes", () => {
    const now = new Date("2026-12-21T14:30:00Z");
    expect(STALE_MINUTES).toBe(20);
    expect(isStale("2026-12-21T14:11:00Z", now)).toBe(false);
    expect(isStale("2026-12-21T14:09:00Z", now)).toBe(true);
    expect(isStale("not a time", now)).toBe(true);
  });

  test("todayIn New York at 04:30Z is yesterday", () => {
    expect(HOME_ZONE).toBe("America/New_York");
    expect(todayIn(HOME_ZONE, new Date("2026-12-21T04:30:00Z"))).toBe("2026-12-20");
    expect(todayIn("UTC", new Date("2026-12-21T04:30:00Z"))).toBe("2026-12-21");
  });
});

describe("the CLI", () => {
  test("check exits 0 on good/today.json", () => {
    const result = cli("check", "today", join(FIXTURES, "good", "today.json"));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  test("exits 1 naming the problem on bad/ip-in-title.json", () => {
    // The bad fixture still carries its $expect key, so the CLI reports that too.
    const result = cli("check", "today", join(FIXTURES, "bad", "ip-in-title.json"));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("items.2.title: looks like ipv4");
  });

  test("checks several files and names each problem's file", () => {
    const result = cli("check", "council", join(FIXTURES, "good", "council.json"), join(FIXTURES, "bad", "bad-office.json"));
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/bad-office\.json: today\.0\.by: must be one of/);
    expect(result.stderr).not.toContain("good/council.json");
  });

  test("usage errors exit 2", () => {
    expect(cli("check").status).toBe(2);
    expect(cli("check", "weather", join(FIXTURES, "good", "today.json")).status).toBe(2);
  });
});
