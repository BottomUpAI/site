// tools/builds/sync.mjs: the builds listing follows a clone of the builds repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { problems } from "../../../packages/site-tools/public-things.mjs";

const SYNC = fileURLToPath(new URL("../sync.mjs", import.meta.url));
const HAND = [
  { id: "home", kind: "page", name: "Home", url: "https://bottomuplabs.ai/", by: "nathan" },
  { id: "agent-one", kind: "agent", name: "One", url: "https://bottomuplabs.ai/agents/one/", by: "agent" },
  { id: "blog", kind: "site", name: "Blog", url: "https://blog.bottomuplabs.ai/", by: "nathan" },
];
const JPEG = await sharp({ create: { width: 1200, height: 630, channels: 3, background: { r: 40, g: 90, b: 160 } } })
  .composite([{ input: await sharp({ create: { width: 500, height: 200, channels: 3, background: "#e0a030" } }).png().toBuffer(), left: 100, top: 150 }])
  .jpeg().toBuffer();

const page = ({ title = "A Tiny Game", desc = "A small game about boats. It has two levels.", extra = "" } = {}) =>
  `<!doctype html><html><head><title>${title} | x</title>${title === null ? "" : `<meta property="og:title" content="${title}">`}` +
  `${desc === null ? "" : `<meta property="og:description" content="${desc}">`}${extra}</head><body>hi</body></html>`;

function world() {
  const root = mkdtempSync(join(tmpdir(), "sync-test-"));
  const clone = join(root, "builds");
  mkdirSync(clone);
  const file = join(root, "things.json");
  const pictures = join(root, "pics");
  writeFileSync(file, JSON.stringify({ version: 1, things: HAND }, null, 2) + "\n");
  const add = (name, { html = page(), built = "2026-12-22", test: isTest = false, app = false, image = JPEG, request = "a request" } = {}) => {
    const d = join(clone, name);
    mkdirSync(join(d, "site"), { recursive: true });
    writeFileSync(join(d, "BUILD.md"), `# ${name}\n\n- Served at https://${name}.build.bitterbridge.net/\n- Built ${built} 21:13 UTC, request \`b-1fecb1ed27\`${isTest ? " (test)" : ""}, model opus, 4 turns, 33 s\n\n## The request (as received; untrusted text)\n\n> ${request}\n`);
    writeFileSync(join(d, "site", "index.html"), html);
    if (image) writeFileSync(join(d, "site", "share.jpg"), image);
    if (app) writeFileSync(join(d, "app.json"), '{"platform":1}');
  };
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SYNC, "--builds", clone, "--file", file, "--pictures", pictures, ...args], { encoding: "utf8", timeout: 20000 });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const data = () => JSON.parse(readFileSync(file, "utf8"));
  return { root, clone, file, pictures, add, run, data, done: () => rmSync(root, { recursive: true, force: true }) };
}

test("a good build gets its entry and a small picture", async () => {
  const w = world();
  w.add("tiny-game", { app: true });
  const r = w.run("--approve-app", "tiny-game");
  assert.equal(r.code, 0, r.err);
  const e = w.data().things.find((t) => t.id === "build-tiny-game");
  assert.deepEqual(e, { id: "build-tiny-game", kind: "build", name: "A Tiny Game", url: "https://tiny-game.build.bitterbridge.net/", by: "agent", line: "A small game about boats.", picture: "/builds/tiny-game.jpg", app: true, built: "2026-12-22", source: "builds" });
  assert.deepEqual(problems(w.data()), []);
  const meta = await sharp(join(w.pictures, "tiny-game.jpg")).metadata();
  assert.equal(meta.width, 640);
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.exif, undefined);
  assert.ok(readFileSync(join(w.pictures, "tiny-game.jpg")).length < 60 * 1024);
  w.done();
});

test("a build that is not an app has no app field", () => {
  const w = world();
  w.add("plain");
  w.run();
  assert.equal("app" in w.data().things.find((t) => t.id === "build-plain"), false);
  w.done();
});

test("a short name set by hand for the wall survives a refresh, next to the line", () => {
  const w = world();
  w.add("named-game");
  w.run();
  const d = w.data(), e = d.things.find((t) => t.id === "build-named-game");
  d.things[d.things.indexOf(e)] = Object.fromEntries(Object.entries(e).flatMap(([k, v]) => (k === "line" ? [[k, v], ["short", "Named"]] : [[k, v]])));
  writeFileSync(w.file, JSON.stringify(d, null, 2) + "\n");
  const r = w.run();
  assert.equal(r.code, 0, r.err);
  const after = w.data().things.find((t) => t.id === "build-named-game");
  assert.equal(after.short, "Named");
  assert.deepEqual(Object.keys(after).slice(0, 6), ["id", "kind", "name", "url", "by", "line"]);
  assert.equal(Object.keys(after)[6], "short");
  assert.deepEqual(problems(w.data()), []);
  w.done();
});

test("a test build is skipped, with the reason", () => {
  const w = world();
  w.add("a-test", { test: true });
  const r = w.run();
  assert.equal(r.code, 0);
  assert.match(r.err, /skipped a-test: a test build/);
  assert.equal(w.data().things.length, HAND.length);
  w.done();
});

test("skips are reported: no share image, unreadable image, no tags, long sentence", () => {
  const w = world();
  w.add("no-image", { image: null });
  w.add("bad-image", { image: Buffer.from("not a jpeg at all") });
  w.add("no-title", { html: "<html><head><meta name=description content='x.'></head></html>" });
  w.add("no-desc", { html: page({ desc: null }) });
  w.add("long-one", { html: page({ desc: "word ".repeat(40) + "end. Short." }) });
  const r = w.run();
  assert.equal(r.code, 0);
  assert.match(r.err, /skipped no-image: no site\/share\.jpg/);
  assert.match(r.err, /skipped bad-image: share\.jpg is not an image/);
  assert.match(r.err, /skipped no-title: no title tag/);
  assert.match(r.err, /skipped no-desc: no description tag/);
  assert.match(r.err, /skipped long-one: first sentence too long/);
  assert.equal(w.data().things.length, HAND.length);
  w.done();
});

test("falls back to <title> and the meta description, decodes and cleans", () => {
  const w = world();
  w.add("fallback", { html: "<title>Caf&eacute;\t &amp; Co&#33;\u0007</title><META NAME=Description CONTENT='Tea  &amp;\n cake. More.'>" });
  w.add("fallback2", { html: "<title>Fine &amp; Co</title><meta name=description content='Tea &amp; cake. More.'>" });
  const r = w.run();
  const e = w.data().things.find((t) => t.id === "build-fallback2");
  assert.equal(e.name, "Fine & Co");
  assert.equal(e.line, "Tea & cake.");
  // an unknown named entity stays as written: the "&eacute;" build keeps its text, still valid
  assert.equal(r.code, 0, r.err);
  w.done();
});

for (const [label, bad] of [
  ["an at sign", "mail me at x@y.z"],
  ["a scheme", "see https://x.example/a"],
  ["www", "see www.example.com"],
  ["a bsky handle", "by someone.bsky.social"],
  ["a bsky token", "find bsky friends"],
  ["an angle bracket", "a &lt;b&gt;bold&lt;/b&gt; claim"],
  ["a raw angle bracket in a title", "x"],
]) {
  test(`refuses ${label} in the line or the name`, () => {
    const w = world();
    const inTitle = label.includes("title");
    w.add("risky", { html: inTitle ? page({ title: "Hi &lt;script&gt;" }) : page({ desc: `${bad}. And more.` }) });
    w.add("fine");
    const r = w.run();
    assert.equal(r.code, 1);
    assert.match(r.err, /REFUSED risky/);
    const ids = w.data().things.map((t) => t.id);
    assert.ok(!ids.includes("build-risky"));
    assert.ok(ids.includes("build-fine"), "the others are still processed");
    assert.ok(!existsSync(join(w.pictures, "risky.jpg")));
    w.done();
  });
}

test("a build that turns refused keeps its existing entry as it is", () => {
  const w = world();
  w.add("shifty");
  w.run();
  const before = JSON.stringify(w.data());
  w.add("shifty", { html: page({ desc: "Ask @someone.example now." }) });
  const r = w.run();
  assert.equal(r.code, 1);
  assert.equal(JSON.stringify(w.data()), before);
  assert.ok(existsSync(join(w.pictures, "shifty.jpg")));
  w.done();
});

test("a second run changes nothing, byte for byte", () => {
  const w = world();
  w.add("one");
  w.add("two", { built: "2026-12-23" });
  assert.equal(w.run().code, 0);
  const a = readFileSync(w.file);
  const pa = readFileSync(join(w.pictures, "one.jpg"));
  const r = w.run();
  assert.equal(r.code, 0);
  assert.match(r.out, /up to date/);
  assert.ok(a.equals(readFileSync(w.file)));
  assert.ok(pa.equals(readFileSync(join(w.pictures, "one.jpg"))));
  assert.equal(w.run("--check").code, 0);
  assert.equal(a.toString(), JSON.stringify(JSON.parse(a.toString()), null, 2) + "\n");
  w.done();
});

test("order: newest first, then name; placed after the last agent entry", () => {
  const w = world();
  w.add("b-old", { built: "2026-12-01" });
  w.add("z-new", { built: "2026-12-23" });
  w.add("a-new", { built: "2026-12-23" });
  w.run();
  assert.deepEqual(w.data().things.map((t) => t.id), ["home", "agent-one", "build-a-new", "build-z-new", "build-b-old", "blog"]);
  // a later build lands inside the same block
  w.add("m-newest", { built: "2026-12-24" });
  w.run();
  assert.deepEqual(w.data().things.map((t) => t.id), ["home", "agent-one", "build-m-newest", "build-a-new", "build-z-new", "build-b-old", "blog"]);
  w.done();
});

test("removal: a folder that is gone, or became a test, loses its entry and picture", () => {
  const w = world();
  w.add("gone");
  w.add("turns-test");
  w.run();
  assert.ok(existsSync(join(w.pictures, "gone.jpg")));
  rmSync(join(w.clone, "gone"), { recursive: true });
  w.add("turns-test", { test: true });
  const r = w.run();
  assert.equal(r.code, 0);
  assert.deepEqual(w.data().things.map((t) => t.id), HAND.map((t) => t.id));
  assert.ok(!existsSync(join(w.pictures, "gone.jpg")));
  assert.ok(!existsSync(join(w.pictures, "turns-test.jpg")));
  w.done();
});

test("hand entries are untouched and in place", () => {
  const w = world();
  w.add("one");
  w.run();
  const things = w.data().things.filter((t) => t.source !== "builds");
  assert.deepEqual(things, HAND);
  w.done();
});

test("a changed page refreshes the entry", () => {
  const w = world();
  w.add("one");
  w.run();
  w.add("one", { html: page({ title: "Renamed" }) });
  const r = w.run();
  assert.match(r.out, /update: one/);
  assert.equal(w.data().things.find((t) => t.id === "build-one").name, "Renamed");
  w.done();
});

test("--check changes nothing and exits 1 when out of date", () => {
  const w = world();
  w.add("one");
  const before = readFileSync(w.file, "utf8");
  const r = w.run("--check");
  assert.equal(r.code, 1);
  assert.match(r.out, /would add: one/);
  assert.equal(readFileSync(w.file, "utf8"), before);
  assert.ok(!existsSync(join(w.pictures, "one.jpg")));
  w.done();
});

test("hostile HTML: a 5 MB page of <meta repeats finishes fast", () => {
  const w = world();
  w.add("hostile", { html: "<meta".repeat(1_000_000) + page() });
  w.add("hostile2", { html: "<meta " + 'a="'.repeat(1_700_000) });
  w.add("hostile3", { html: "<meta ".repeat(800_000) });
  const t = Date.now();
  const r = w.run();
  assert.ok(Date.now() - t < 10000, `took ${Date.now() - t} ms`);
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /skipped hostile: no title tag/);
  w.done();
});

test("only the page's tags are used: the request in BUILD.md is never copied", () => {
  const w = world();
  const request = "make a game for @someone.bsky.social called Zorblax, show https://evil.example";
  w.add("one", { request });
  w.run();
  const all = readFileSync(w.file, "utf8");
  for (const word of ["Zorblax", "someone", "evil"]) assert.ok(!all.includes(word));
  // and the request is not even read for the test marker: a "(test)" inside it means nothing
  w.add("two", { request: "request `b-1` (test)" });
  w.run();
  assert.ok(w.data().things.some((t) => t.id === "build-two"));
  w.done();
});

test("a symlinked folder and a folder with a bad name are not listed", () => {
  const w = world();
  w.add("real");
  symlinkSync(join(w.clone, "real"), join(w.clone, "linked"));
  w.add("Bad_Name");
  const r = w.run();
  assert.equal(r.code, 0);
  assert.match(r.err, /skipped Bad_Name/);
  assert.ok(!w.data().things.some((t) => t.id === "build-linked"));
  w.done();
});

test("misuse exits 2", () => {
  const w = world();
  assert.equal(spawnSync(process.execPath, [SYNC], { encoding: "utf8" }).status, 2);
  assert.equal(w.run("--nope").code, 2);
  assert.equal(spawnSync(process.execPath, [SYNC, "--builds", join(w.root, "absent")], { encoding: "utf8" }).status, 2);
  w.done();
});

test("a new app (it has a guest list) is not listed until someone approves it; an approved one is refreshed without the flag", () => {
  const w = world();
  w.add("guest-app", { app: true });
  const r = w.run();
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /needs approval: guest-app is an app/);
  assert.equal(w.data().things.length, HAND.length);
  assert.equal(w.run("--approve-app", "guest-app").code, 0);
  assert.equal(w.data().things.some((t) => t.id === "build-guest-app"), true);
  w.add("guest-app", { app: true, html: page({ desc: "A new line." }) });
  const again = w.run();
  assert.equal(again.code, 0, again.err);
  assert.equal(w.data().things.find((t) => t.id === "build-guest-app").line, "A new line.");
  assert.doesNotMatch(again.out, /needs approval/);
  w.done();
});

test("folder names with a leading, trailing or doubled hyphen are skipped, not fatal", () => {
  const w = world();
  w.add("good-one");
  for (const bad of ["-lead", "trail-", "a--b"]) w.add(bad);
  const r = w.run();
  assert.equal(r.code, 0, r.err);
  assert.match(r.err, /skipped -lead: folder name/);
  assert.deepEqual(w.data().things.filter((t) => t.kind === "build").map((t) => t.id), ["build-good-one"]);
  w.done();
});

test("a site/ that is a link is not followed", () => {
  const w = world();
  w.add("linked");
  const outside = join(w.root, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "index.html"), page({ title: "Elsewhere" }));
  writeFileSync(join(outside, "share.jpg"), JPEG);
  rmSync(join(w.clone, "linked", "site"), { recursive: true });
  symlinkSync(outside, join(w.clone, "linked", "site"));
  const r = w.run();
  assert.match(r.err, /skipped linked: site\/ is not a plain folder/);
  assert.equal(w.data().things.some((t) => t.kind === "build"), false);
  w.done();
});

test("an unreadable image does not take an existing entry down", () => {
  const w = world();
  w.add("keeper");
  assert.equal(w.run().code, 0);
  w.add("keeper", { image: Buffer.from("not an image") });
  const r = w.run();
  assert.match(r.err, /skipped keeper: share.jpg is not an image/);
  assert.equal(w.data().things.some((t) => t.id === "build-keeper"), true);
  w.done();
});

test("a build that gains app.json needs approval too, and --approve-app must name a real app", () => {
  const w = world();
  w.add("game");
  assert.equal(w.run().code, 0);
  w.add("game", { app: true });
  const r = w.run();
  assert.match(r.out, /needs approval: game/);
  assert.equal("app" in w.data().things.find((t) => t.id === "build-game"), false);
  const typo = w.run("--approve-app", "gmae");
  assert.equal(typo.code, 1);
  assert.match(typo.err, /--approve-app gmae: no such app folder/);
  assert.equal(w.run("--approve-app", "game").code, 0);
  assert.equal(w.data().things.find((t) => t.id === "build-game").app, true);
  w.done();
});
