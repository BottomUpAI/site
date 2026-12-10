import { resolve } from "node:path";

/** Where the day records are: src/content/days, unless DAYS_DIR names another
 *  folder (the tests' fixtures: tests/fixtures/days). */
export function daysDir(): string {
  const named = process.env["DAYS_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/days" : named);
}
