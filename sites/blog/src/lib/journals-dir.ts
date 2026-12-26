import { resolve } from "node:path";

/** Where the journals are: src/content/journals, unless JOURNALS_DIR names another folder (the tests' fixtures: tests/fixtures/journals). */
export function journalsDir(): string {
  const named = process.env["JOURNALS_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/journals" : named);
}
