import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const script = fileURLToPath(new URL("../content-only.sh", import.meta.url));
const answer = (...files: string[]) => spawnSync(script, [], { input: files.join("\n") + "\n", encoding: "utf8" }).stdout.trim();

test("posts, pages, day records and the learning feed alone are content only", () => {
  expect(answer("sites/blog/src/content/posts/2026-12-09-x.md")).toBe("true");
  expect(answer("sites/apex/src/data/learning/feed.json", "sites/blog/src/content/days/2026-12-09.json")).toBe("true");
  expect(answer("sites/wiki/src/content/pages/maths.md", "sites/blog/src/content/days/2026-12-09.json", "sites/blog/src/content/posts/_template.md", "")).toBe("true");
});

test("anything else, or nothing, is not", () => {
  expect(answer()).toBe("false");
  expect(answer("sites/wiki/src/content/pages/maths.md", "README.md")).toBe("false");
  expect(answer("sites/wiki/src/content.config.ts")).toBe("false");
  expect(answer("sites/apex/src/content/pages/home.md")).toBe("false");
  expect(answer("sites/apex/src/data/learning/README.md")).toBe("false");
  expect(answer("sites/apex/src/data/learning/other.json")).toBe("false");
  expect(answer("sites/apex/src/content/learning/window.md")).toBe("false");
  expect(answer("sites/wiki/src/content/pages/picture.png")).toBe("false");
  expect(answer("sites/wiki/src/content/pages/sub/x.md")).toBe("false");
  expect(answer("sites/blog/tests/fixtures/posts/2026-01-01-long.md")).toBe("false");
  expect(answer("unknown")).toBe("false");
  expect(answer("too-many")).toBe("false");
});
