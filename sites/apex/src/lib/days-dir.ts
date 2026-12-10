import { resolve } from "node:path";

/** Where the day records are: the blog's folder (sites/blog/src/content/days),
 *  which is the one copy, unless DAYS_DIR names another (the tests' fixtures:
 *  the blog's, sites/blog/tests/fixtures/days). */
export function daysDir(): string {
  const named = process.env["DAYS_DIR"];
  return resolve(named === undefined || named === "" ? "../blog/src/content/days" : named);
}
