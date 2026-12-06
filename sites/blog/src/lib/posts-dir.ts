import { resolve } from "node:path";

/** Where the posts are: src/content/posts, unless POSTS_DIR names another
 *  folder (the tests' fixtures: tests/fixtures/posts). */
export function postsDir(): string {
  const named = process.env["POSTS_DIR"];
  return resolve(named === undefined || named === "" ? "src/content/posts" : named);
}
