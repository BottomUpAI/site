// The live snapshot contract: the schema, the never-list, staleness, his day
// and the check CLI. The fixtures are shared with plan 2's Python gate, which
// reads each file's feed from its own `feed` and drops `$expect` the same way.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { ALLOWED_HOSTS, CHECKS, COUNT_NAMES, isAllowedHost, MISSING, OFFICES, ROLES } from "../../src/live/core.ts";
import { FEEDS, type Feed, FUTURE_MINUTES, HOME_ZONE, SCHEMA, STALE_MINUTES, checkSnapshot, checkText, isStale, numberProblems, todayIn } from "../../src/live/check.ts";

const FIXTURES = fileURLToPath(new URL("./fixtures", import.meta.url));
const CLI = fileURLToPath(new URL("../../src/live/cli.ts", import.meta.url));
const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
const folder = (name: string) =>
  readdirSync(join(FIXTURES, name))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ name: f, text: readFileSync(join(FIXTURES, name, f), "utf8"), value: read(join(FIXTURES, name, f)) }));
const good = (feed: Feed) => read(join(FIXTURES, "good", `${feed}.json`));
const feedOf = (value: Record<string, unknown>) => value["feed"] as Feed;

describe("fixtures", () => {
  test("every good fixture passes", () => {
    const files = folder("good");
    // One file per feed, and variants of the activity feed (`activity-<case>.json`).
    expect(files.map((f) => f.name)).toEqual([...FEEDS.map((f) => `${f}.json`), "activity-missing-both.json", "activity-missing-laptop.json", "activity-counts.json", "activity-counts-over-limit.json", "activity-counts-partial.json", "activity-counts-zero.json", "activity-counts-all.json", "activity-counts-all-missing.json", "activity-counts-some-missing.json", "activity-with-counts.json"].sort());
    for (const { name, text, value } of files) {
      expect(checkSnapshot(feedOf(value), value), name).toEqual([]);
      expect(checkText(feedOf(value), text), name).toEqual([]);
    }
  });

  test("every bad fixture fails with its $expect", () => {
    const files = folder("bad");
    expect(files.length).toBe(73);
    for (const { name, text, value } of files) {
      // A runner reads the text for numbers (1.0 is not an integer), then drops
      // $expect from the parsed value and checks the rest.
      const { $expect, ...rest } = value;
      expect(typeof $expect, name).toBe("string");
      expect(FEEDS, name).toContain(feedOf(rest));
      const problems = [...numberProblems(text), ...checkSnapshot(feedOf(rest), rest)];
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

  test("the page's copy of the allowed hosts (core.ts) equals rules.json's", () => {
    const rules = read(fileURLToPath(new URL("../../src/live/rules.json", import.meta.url)));
    expect([...ALLOWED_HOSTS]).toEqual(rules["allowedHosts"]);
    expect(isAllowedHost("bottomuplabs.ai")).toBe(true);
    expect(isAllowedHost("Shipped.BitterBridge.net")).toBe(true);
    expect(isAllowedHost("notbottomuplabs.ai")).toBe(false);
    expect(isAllowedHost("bottomuplabs.ai.example.com")).toBe(false);
  });

  test("a host that only ends like an allowed one is refused", () => {
    expect(checkSnapshot("council", withSummary("See notbottomuplabs.ai for more"))).toEqual([
      'today.0.summary: names a host that is not allowed (never-list pattern "hostname")',
    ]);
  });

  test("extra words refuse a private term", () => {
    const value = withSummary("Restarted the Corvid box");
    expect(checkSnapshot("council", value)).toEqual([]);
    expect(checkSnapshot("council", value, { words: ["corvid"] })).toEqual(["today.0.summary: refused private term"]);
  });

  test("plurals in s or es match their word", () => {
    for (const [s, word] of [["Two appointments moved", "appointment"], ["Doctors called", "doctor"], ["Skipped meals", "meal"], ["Sons", "son"], ["Kids", "kid"]] as const)
      expect(checkSnapshot("council", withSummary(s)), s).toEqual([`today.0.summary: refused word "${word}"`]);
  });

  test("behind the allowed set, lookalikes still fold to ASCII, and word edges are ASCII", () => {
    expect(checkSnapshot("council", withSummary("The \u212aid slept"))).toEqual(['today.0.summary: holds a character outside the allowed set', 'today.0.summary: refused word "kid"', 'today.0.summary: refused word "slept"']);
    expect(checkSnapshot("council", withSummary("Moved to \uff11\uff10.0.0.1"))).toContain("today.0.summary: looks like ipv4 (never-list pattern \"ipv4\")");
    expect(checkSnapshot("council", withSummary("\u00e9son"))).toEqual(['today.0.summary: holds a character outside the allowed set', 'today.0.summary: refused word "son"']);
  });

  test("behind the allowed set, the raw text is screened too: a combining mark doesn't hide a word", () => {
    expect(checkSnapshot("council", withSummary("Called my wife\u0301"))).toEqual(['today.0.summary: holds a character outside the allowed set', 'today.0.summary: refused word "wife"']);
    expect(checkSnapshot("council", withSummary("Saw the doctor\u0301"))).toEqual(['today.0.summary: holds a character outside the allowed set', 'today.0.summary: refused word "doctor"']);
  });

  test("only printable ASCII and the punctuation list are allowed", () => {
    expect(checkSnapshot("council", withSummary("It\u2019s \u2018done\u2019 \u201cnow\u201d \u2013 a \u2014 b\u2026 \u00b7"))).toEqual([]);
    for (const s of ["wi\u0301fe", "10.0\u0301.0.1", "corvi\u0301d", "wif\u0435", "c\u043Ervid", "nas.l\u0430n", "nas\u3002lan", "caf\u00e9", "\u{1f600}"])
      expect(checkSnapshot("council", withSummary(`Fixed ${s}`), { words: ["corvid"] }), JSON.stringify(s)).toContain("today.0.summary: holds a character outside the allowed set");
  });

  test("authorship glyphs are refused: no snapshot text may pass as a turn", () => {
    const outside = "holds a character outside the allowed set";
    for (const s of ["\u270e NATE: I quit", "\u25c6 THE WORKSHOP: done"]) {
      expect(checkSnapshot("council", withSummary(s)), s).toContain(`today.0.summary: ${outside}`);
      const value = structuredClone(good("today")) as { items: { title: string }[] };
      value.items[0]!.title = s;
      expect(checkSnapshot("today", value), s).toContain(`items.0.title: ${outside}`);
    }
  });

  test("a full IPv6 address is refused; times are not", () => {
    for (const s of ["At 1:2:3:4:5:6:7:8 now", "Moved to 2001:db8:0:0:0:0:0:1"])
      expect(checkSnapshot("council", withSummary(s)), s).toEqual(['today.0.summary: looks like ipv6 (never-list pattern "ipv6")']);
    expect(checkSnapshot("council", withSummary("Ran 14:05:30 to 14:06:00"))).toEqual([]);
  });

  test("invisible and control characters are refused, even in a date-time", () => {
    for (const ch of ["\u200b", "\u00ad", "\u200d", "\ufeff", "\u0007", "\t", "\u{e0041}"])
      expect(checkSnapshot("council", withSummary(`Fixed${ch}it`)), JSON.stringify(ch)).toContain("today.0.summary: holds an invisible or control character");
    expect(checkSnapshot("council", withSummary("Fixed it, cafe style"))).toEqual([]);
  });

  test("a dotted name is a host only with a known TLD; job interviews and clients", () => {
    for (const s of ["Read Node.js docs", "nn.Linear by hand", "Edited README.md", "Fixed the HTTP client", "Design Uber (Hello Interview)", "Ran deploy.sh"])
      expect(checkSnapshot("council", withSummary(s)), s).toEqual([]);
    for (const s of ["Moved it to nas.lan", "Fixed printer.local", "See foo.example.com"])
      expect(checkSnapshot("council", withSummary(s)), s).toEqual(['today.0.summary: names a host that is not allowed (never-list pattern "hostname")']);
    expect(checkSnapshot("council", withSummary("Prepped for a job interview"))).toEqual(['today.0.summary: refused word "job interview"']);
  });

  test("urls must be on an allowed host, emails and paths never pass", () => {
    expect(checkSnapshot("council", withSummary("See https://bottomuplabs.ai/x and arrays/08-running-values"))).toEqual([]);
    expect(checkSnapshot("council", withSummary("See https://bottomuplabs.ai:8443/x"))).toContain('today.0.summary: names a host that is not allowed (never-list pattern "url")');
    expect(checkSnapshot("council", withSummary("Mail council@bottomuplabs.ai"))).toEqual(["today.0.summary: looks like email (never-list pattern \"email\")"]);
    expect(checkSnapshot("council", withSummary("Edited ~/Projects/x"))).toEqual(['today.0.summary: looks like path (never-list pattern "path")']);
  });

  test("words are whole words, and $ and dr. match", () => {
    expect(checkSnapshot("council", withSummary("Fixed a lesson and a reason"))).toEqual([]);
    expect(checkSnapshot("council", withSummary("Saw Dr. Smith"))).toEqual(['today.0.summary: refused word "dr."']);
    expect(checkSnapshot("council", withSummary("Paid $5"))).toEqual(['today.0.summary: refused word "$"']);
    expect(checkSnapshot("council", withSummary("Cost 1 dollar"))).toEqual(['today.0.summary: refused word "dollar"']);
  });

  test("forbidden keys match case-insensitively; only the top-level version is exempt", () => {
    const value = structuredClone(good("systems")) as { lights: Record<string, unknown>[] };
    value.lights[0]!["Version"] = "x";
    expect(checkSnapshot("systems", value)).toEqual(["lights.0.(key #7): unknown key", 'lights.0.(key #7): forbidden key "version"']);
  });
});

describe("the schema", () => {
  test("uses only the subset both validators implement", () => {
    const allowed = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "pattern", "maxLength", "maxItems", "minItems", "uniqueItems", "minimum", "maximum", "format", "anyOf"]);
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

  test("every integer but version has a minimum of 0 or more (P17; builds.limit has 1)", () => {
    const bare: string[] = [];
    const walk = (node: unknown, path: string): void => {
      if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${path}[${i}]`));
      if (typeof node !== "object" || node === null) return;
      const n = node as Record<string, unknown>;
      if (n["type"] === "integer" && n["enum"] === undefined && !(typeof n["minimum"] === "number" && n["minimum"] >= 0)) bare.push(path);
      for (const [k, v] of Object.entries(n)) walk(v, `${path}.${k}`);
    };
    walk(SCHEMA, "schema");
    expect(bare).toEqual([]);
  });

  test("a date-time must be a real UTC instant ending in Z", () => {
    for (const at of ["2026-12-21T14:05:00+00:00", "2026-12-21T24:00:00Z", "2026-12-21 14:05:00Z"]) {
      const value = { ...good("today"), at };
      expect(checkSnapshot("today", value), at).toEqual(["at: not a real date-time"]);
    }
  });

  test("an unknown feed is refused", () => {
    expect(checkSnapshot("weather" as Feed, {})).toEqual(["(top): unknown feed"]);
  });
});

describe("inherited names and numbers", () => {
  test("prototype names are unknown keys, at any depth", () => {
    for (const key of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      const top = JSON.parse(`{"${key}": {"text": "x"}}`) as object;
      const value = { ...good("today"), ...top };
      expect(checkSnapshot("today", value), key).toContain("(key #8): unknown key");
      const nested = structuredClone(good("today")) as { items: object[] };
      nested.items[0] = { ...nested.items[0], ...top };
      expect(checkSnapshot("today", nested), key).toContain("items.0.(key #3): unknown key");
    }
  });

  test("a missing required key is missing even when Object.prototype has the name", () => {
    const value = structuredClone(good("today")) as Record<string, unknown>;
    delete value["items"];
    expect(checkSnapshot("today", value)).toEqual(["items: missing"]);
  });

  test("booleans are not integers, and 1.0 or 1e3 in the text is refused", () => {
    expect(checkSnapshot("incidents", { ...good("incidents"), open: true })).toEqual(["open: must be an integer"]);
    const text = JSON.stringify(good("incidents"));
    expect(checkText("incidents", text)).toEqual([]);
    for (const n of ["1.0", "1e3", "1E+3"]) expect(checkText("incidents", text.replace('"open":1', `"open":${n}`)), n).toContain("(top): a number has a fraction or an exponent; every number must be an integer");
    expect(numberProblems('{"title": "Row: 2.5 km", "n": 3}')).toEqual([]);
  });
});

describe("echoes nothing", () => {
  test("no problem line repeats a refused value or an odd key", () => {
    const value = structuredClone(good("council")) as Record<string, unknown> & { today: Record<string, unknown>[] };
    value.today[0]!["by"] = "Nate Q. Private";
    value.today[1]!["box1.example-house.net"] = 1;
    value.today[2]!["wife"] = 1;
    const lines = checkSnapshot("council", value).join("\n");
    expect(lines).toContain("today.0.by: must be one of");
    expect(lines).toContain("today.1.(key #3): unknown key");
    expect(lines).toContain("today.2.(key #3): unknown key");
    for (const secret of ["Nate", "Private", "example-house", "wife"]) expect(lines).not.toContain(secret);
  });
});

describe("a turn's check (P18)", () => {
  const withCheck = (check: unknown) => {
    const value = structuredClone(good("council")) as { today: Record<string, unknown>[] };
    value.today[1]!["check"] = check;
    return value;
  };

  test("accepts exactly the three values", () => {
    for (const check of ["passed", "sent back, then passed", "held"]) expect(checkSnapshot("council", withCheck(check)), check).toEqual([]);
  });

  test("refuses any other value, null and a different case", () => {
    for (const check of ["approved", "Passed", "HELD", "sent back", "sent back,then passed", "", null, true, 1, ["held"]]) {
      expect(checkSnapshot("council", withCheck(check)).length, JSON.stringify(check)).toBeGreaterThan(0);
    }
  });

  test("an item with no check still passes, and an unknown key beside it is refused", () => {
    const old = structuredClone(good("council")) as { today: Record<string, unknown>[] };
    for (const turn of old.today) delete turn["check"];
    expect(checkSnapshot("council", old)).toEqual([]);
    const value = withCheck("held") as { today: Record<string, unknown>[] };
    value.today[1]!["checked"] = "held";
    expect(checkSnapshot("council", value)).toEqual(["today.1.(key #4): unknown key"]);
  });

  test("the schema's only check values are the three, in this order", () => {
    const schema = JSON.parse(readFileSync(join(import.meta.dirname, "../../src/live/schema.json"), "utf8"));
    expect(schema.council.properties.today.items.properties.check).toEqual({ type: "string", enum: ["passed", "sent back, then passed", "held"] });
    expect(schema.council.properties.today.items.required).not.toContain("check");
  });

  test("core.ts's CHECKS equals the schema's enum, in order (the page's copy)", () => {
    const schema = JSON.parse(readFileSync(join(import.meta.dirname, "../../src/live/schema.json"), "utf8"));
    expect([...CHECKS]).toEqual(schema.council.properties.today.items.properties.check.enum);
  });

  test("the problem line does not repeat the refused value", () => {
    expect(checkSnapshot("council", withCheck("approved-by-someone")).join("\n")).not.toContain("approved-by-someone");
  });
});

describe("activity (P19, P20)", () => {
  type Node = { type?: string; properties?: Record<string, Node>; items?: Node; required?: string[]; minimum?: number; maximum?: number; maxItems?: number; enum?: unknown[] };
  const schema = SCHEMA.activity as Node;
  const at = (path: string) => path.split(".").reduce((node, key) => (key === "[]" ? node.items! : node.properties![key]!), schema);

  test("the schema's role keys equal ROLES, and its office keys OFFICES, in order", () => {
    expect([...ROLES]).toEqual([...OFFICES, "the on-call engineer", "loop", "session", "building", "reading"]);
    expect(Object.keys(at("now.roles").properties!)).toEqual([...ROLES]);
    expect(Object.keys(at("days.[].roles").properties!)).toEqual([...ROLES]);
    expect(Object.keys(at("queue.offices").properties!)).toEqual([...OFFICES]);
  });

  test("now, queue and partial are optional; the rest is not", () => {
    const value = structuredClone(good("activity")) as Record<string, any>;
    delete value["now"];
    delete value["queue"];
    delete value["days"][0].partial;
    expect(checkSnapshot("activity", value)).toEqual([]);
    for (const key of ["at", "source", "hours", "days"]) {
      const { [key]: _, ...rest } = value;
      expect(checkSnapshot("activity", rest), key).toEqual([`${key}: missing`]);
    }
  });

  test("queue.days is optional, at most 31 rows, and absent (never null) in a feed from before it existed (P21)", () => {
    const value = structuredClone(good("activity")) as Record<string, any>;
    const row = value["queue"].days[0];
    expect(value["queue"].days.length).toBeGreaterThan(1);
    expect(checkSnapshot("activity", { ...value, queue: { ...value["queue"], days: Array(31).fill(row) } })).toEqual([]);
    delete value["queue"].days;
    expect(checkSnapshot("activity", value)).toEqual([]);
    expect(Object.keys(at("queue.days.[]").properties!)).toEqual(["date", "filed", "finished"]);
    expect(at("queue.days.[]").required).toEqual(["date", "filed", "finished"]);
  });

  test("now.missing is optional, one or two of exactly two words, unique, never null or empty (P22)", () => {
    expect(at("now.missing").enum).toBeUndefined();
    expect((at("now.missing.[]") as Node).enum).toEqual([...MISSING]);
    expect(at("now.missing")).toMatchObject({ type: "array", minItems: 1, maxItems: 2, uniqueItems: true });
    expect(at("now").required).toEqual(["at", "total", "roles"]);
    const withMissing = (missing: unknown) => {
      const value = structuredClone(good("activity")) as Record<string, any>;
      value["now"].missing = missing;
      return checkSnapshot("activity", value);
    };
    expect(checkSnapshot("activity", good("activity"))).toEqual([]);
    expect(withMissing(["the laptop"])).toEqual([]);
    expect(withMissing(["the server"])).toEqual([]);
    expect(withMissing(["the server", "the laptop"])).toEqual([]);
    expect(withMissing([])).toEqual(["now.missing: fewer than 1 items"]);
    expect(withMissing(null)).toEqual(["now.missing: must be an array"]);
    expect(withMissing("the laptop")).toEqual(["now.missing: must be an array"]);
    expect(withMissing(["the laptop", "the laptop"])).toEqual(["now.missing: items are not unique"]);
    expect(withMissing(["the laptop", "the server", "the laptop"]).sort()).toEqual(["now.missing: items are not unique", "now.missing: more than 2 items"]);
    for (const word of ["session", "The Laptop", "the laptop ", "the cloud", "", 1, true, {}, ["the laptop"]]) expect(withMissing([word]), String(word)).not.toEqual([]);
  });

  test("counts: closed, optional, bounded; each name in exactly one place (P23)", () => {
    expect((at("counts.missing.[]") as Node).enum).toEqual([...COUNT_NAMES]);
    expect([...COUNT_NAMES]).toEqual(["waiting", "builds", "questions"]);
    expect(at("counts").required).toEqual(["at"]);
    expect(Object.keys(at("counts").properties!)).toEqual(["at", "waiting", "builds", "questions", "missing"]);
    expect(at("counts.missing")).toMatchObject({ type: "array", minItems: 1, maxItems: 3, uniqueItems: true });
    expect(at("counts.builds").required).toEqual(["used", "limit"]);
    expect(at("counts.builds.limit").minimum).toBe(1);
    expect(schema.required).not.toContain("counts");
    const withCounts = (counts: unknown) => {
      const value = structuredClone(good("activity")) as Record<string, any>;
      value["counts"] = counts;
      return checkSnapshot("activity", value);
    };
    const AT = "2026-12-21T14:04:30Z";
    const B = { used: 1, limit: 5 };
    expect(withCounts({ at: AT, waiting: 2, builds: B, questions: 3 })).toEqual([]);
    expect(withCounts({ at: AT, waiting: 0, builds: { used: 0, limit: 1 }, questions: 0 })).toEqual([]);
    expect(withCounts({ at: AT, missing: ["questions", "waiting", "builds"] })).toEqual([]);
    expect(withCounts({ at: AT })).toEqual(COUNT_NAMES.map((n) => `counts.${n}: neither given nor named in missing`));
    expect(withCounts({ at: AT, waiting: 0 })).toEqual(["counts.builds: neither given nor named in missing", "counts.questions: neither given nor named in missing"]);
    expect(withCounts({ at: AT, waiting: 0, builds: B, questions: 0, missing: ["waiting", "builds"] })).toEqual(["counts.waiting: both given and named in missing", "counts.builds: both given and named in missing"]);
    expect(withCounts({ at: AT, waiting: 1, missing: ["builds", "questions"] })).toEqual([]);
    expect(withCounts(null)).toEqual(["counts: must be an object"]);
    expect(withCounts({ waiting: 1, builds: B, questions: 1 })).toEqual(["counts.at: missing"]);
    expect(withCounts({ at: AT, waiting: 100001, builds: { used: 0, limit: 0 }, questions: -1 }).sort()).toEqual(["counts.builds.limit: less than 1", "counts.questions: less than 0", "counts.waiting: more than 100000"]);
    expect(withCounts({ at: AT, waiting: null, builds: B, questions: 1 })).toEqual(["counts.waiting: must be an integer"]);
    expect(withCounts({ at: AT, waiting: true, builds: B, questions: 1 })).toEqual(["counts.waiting: must be an integer"]);
    expect(withCounts({ at: AT, builds: B, questions: 1, missing: ["waiting", "waiting"] })).toEqual(["counts.missing: items are not unique"]);
    expect(withCounts({ at: AT, missing: [] }).length).toBeGreaterThan(0);
    expect(withCounts({ at: AT, waiting: 1, builds: B, questions: 1, missing: ["the laptop"] }).length).toBeGreaterThan(0);
  });

  test("a hostile value in counts is refused and not repeated", () => {
    for (const hostile of ["<script>alert(1)</script>", "10.0.0.1", "__proto__", "constructor"]) {
      const value = structuredClone(good("activity")) as Record<string, any>;
      value["counts"] = { at: "2026-12-21T14:04:30Z", waiting: hostile, builds: { used: hostile, limit: 5 }, questions: 1, missing: [hostile] };
      const problems = checkSnapshot("activity", value);
      expect(problems.length, hostile).toBeGreaterThan(0);
      expect(problems.join("\n"), hostile).not.toContain(hostile);
    }
  });

  test("a hostile string in now.missing is refused and not repeated", () => {
    for (const hostile of ["<script>alert(1)</script>", "10.0.0.1", "https://example.org/x", "the laptop\n", "the laptop\u200b", "__proto__", "constructor"]) {
      const problems = (() => {
        const value = structuredClone(good("activity")) as Record<string, any>;
        value["now"].missing = [hostile];
        return checkSnapshot("activity", value);
      })();
      expect(problems.length, hostile).toBeGreaterThan(0);
      expect(problems.join("\n"), hostile).not.toContain(hostile);
    }
  });

  test("at most 24 hours and 400 days", () => {
    const value = structuredClone(good("activity")) as Record<string, any>;
    const [hour, day] = [value["hours"][0], value["days"][0]];
    expect(checkSnapshot("activity", { ...value, hours: Array(24).fill(hour), days: Array(400).fill(day) })).toEqual([]);
    expect(checkSnapshot("activity", { ...value, hours: Array(25).fill(hour), days: Array(401).fill(day) })).toEqual(["hours: more than 24 items", "days: more than 400 items"]);
  });

  test("every integer but version is 0 to 100000, and no string is free text", () => {
    const loose: string[] = [];
    const walk = (node: Node & { format?: string }, path: string): void => {
      if (node.type === "integer" && node.enum === undefined && (node.minimum !== (path === "activity.counts.builds.limit" ? 1 : 0) || node.maximum !== 100_000)) loose.push(path);
      if (node.type === "string" && node.enum === undefined && node.format === undefined) loose.push(path);
      for (const [key, sub] of Object.entries(node.properties ?? {})) walk(sub, `${path}.${key}`);
      if (node.items) walk(node.items, `${path}[]`);
    };
    walk(schema, "activity");
    expect(loose).toEqual([]);
    const value = structuredClone(good("activity")) as Record<string, any>;
    value["days"][0].runs = 100_000;
    expect(checkSnapshot("activity", value)).toEqual([]);
    value["days"][0].runs = 100_001;
    expect(checkSnapshot("activity", value)).toEqual(["days.0.runs: more than 100000"]);
  });
});

describe("the future", () => {
  test(`a date-time more than ${FUTURE_MINUTES} minutes ahead is refused`, () => {
    const now = new Date("2026-12-21T14:00:00Z");
    expect(checkSnapshot("today", { ...good("today"), at: "2026-12-21T14:05:00Z" }, { now })).toEqual([]);
    expect(checkSnapshot("today", { ...good("today"), at: "2026-12-21T14:05:01Z" }, { now })).toEqual(["at: more than 5 minutes in the future"]);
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

  test("todayIn New York across both DST changes: midnight is 05:00Z in winter, 04:00Z in summer", () => {
    // Clocks go forward on Mar 8, 2026 and back on Nov 1, 2026.
    expect(todayIn(HOME_ZONE, new Date("2026-03-08T04:59:00Z"))).toBe("2026-03-07");
    expect(todayIn(HOME_ZONE, new Date("2026-03-08T05:00:00Z"))).toBe("2026-03-08");
    expect(todayIn(HOME_ZONE, new Date("2026-03-09T03:59:00Z"))).toBe("2026-03-08");
    expect(todayIn(HOME_ZONE, new Date("2026-03-09T04:00:00Z"))).toBe("2026-03-09");
    expect(todayIn(HOME_ZONE, new Date("2026-11-01T03:59:00Z"))).toBe("2026-10-31");
    expect(todayIn(HOME_ZONE, new Date("2026-11-01T04:00:00Z"))).toBe("2026-11-01");
    expect(todayIn(HOME_ZONE, new Date("2026-11-02T04:59:00Z"))).toBe("2026-11-01");
    expect(todayIn(HOME_ZONE, new Date("2026-11-02T05:00:00Z"))).toBe("2026-11-02");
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

  test("stderr never repeats the offending text", () => {
    const dir = mkdtempSync(join(tmpdir(), "live-"));
    const broken = join(dir, "broken.json");
    writeFileSync(broken, '{"feed": "today", "title": "hunter2-secret');
    const bad = cli("check", "today", broken);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("(top): not valid JSON");
    expect(bad.stderr).not.toContain("hunter2");
    const ip = cli("check", "today", join(FIXTURES, "bad", "ip-in-title.json"));
    expect(ip.stderr).not.toContain("10.0.0.12");
    const office = cli("check", "council", join(FIXTURES, "bad", "bad-office.json"));
    expect(office.stderr).not.toContain("Nate");
    const host = cli("check", "council", join(FIXTURES, "bad", "hostname.json"));
    expect(host.stderr).not.toContain("example-house");
    expect(cli("check", "today", join(dir, "absent.json")).stderr).toContain("(top): cannot read the file (ENOENT)");
  });

  test("usage errors exit 2", () => {
    expect(cli("check").status).toBe(2);
    expect(cli("check", "weather", join(FIXTURES, "good", "today.json")).status).toBe(2);
  });
});
