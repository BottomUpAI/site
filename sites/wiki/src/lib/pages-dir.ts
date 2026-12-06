import { resolve } from "node:path";

/** Where the pages are: src/content/pages, unless PAGES_DIR names another
 *  folder (the tests' fixtures: tests/fixtures/pages). */
export function pagesDir(): string {
  const named = process.env["PAGES_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/pages" : named);
}
