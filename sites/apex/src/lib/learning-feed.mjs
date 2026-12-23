// Where the learning window's feed is, and whether this build has one.
//
// The real feed is src/data/learning/feed.json, copied in by the boot-camp
// tooling (tools/public_record.py publish) and committed by autopublish. A
// build without it has no learning window at all: no pages, no header link.
// LEARNING_FEED names another file instead: the tests' synthetic fixture
// (tests/fixtures/learning/feed.json, through `npm run build:fixtures`) or a
// local preview. A file it names must exist, so a mistyped path fails loudly
// rather than quietly building no window.
//
// Plain JavaScript so astro.config.mjs can import it too.
import { existsSync } from "node:fs";
import { resolve } from "node:path";

export const REAL_FEED = "src/data/learning/feed.json";
export const FIXTURE_FEED = "tests/fixtures/learning/feed.json";

/** @returns {string} */
export function feedPath() {
  const named = process.env["LEARNING_FEED"];
  if (named === undefined || named === "") return resolve(REAL_FEED);
  const path = resolve(named);
  if (!existsSync(path)) throw new Error(`LEARNING_FEED names ${named}, which does not exist`);
  return path;
}

/** Whether this build has a learning window. @returns {boolean} */
export function hasFeed() {
  return existsSync(feedPath());
}
