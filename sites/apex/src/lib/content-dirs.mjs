// @ts-check
import { resolve } from "node:path";

/** The wiki's pages and the blog's posts, which [[links]] here may name: the
 *  real folders, unless PAGES_DIR or POSTS_DIR names another. */
export function contentDirs() {
  return {
    wiki: resolve(process.env["PAGES_DIR"] || "../wiki/src/content/pages"),
    blog: resolve(process.env["POSTS_DIR"] || "../blog/src/content/posts"),
  };
}
