// Home's script asks for the five feeds and draws them even when its other setup throws: the order the old script had (roving first) left every slot empty then.
// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  vi.doUnmock("../../src/scripts/roving.ts");
});

test("a setup step that throws does not keep the feeds from being asked for and drawn", async () => {
  const asked: string[] = [];
  const drawn: string[] = [];
  vi.doMock("../../src/scripts/roving.ts", () => ({ enableRoving: () => { throw new Error("setup failed"); }, watchRoving: () => undefined }));
  const real = await vi.importActual<typeof import("../../src/scripts/render")>("../../src/scripts/render");
  vi.doMock("../../src/scripts/render.ts", () => ({
    ...real,
    load: async (feed: string) => (asked.push(feed), { feed }),
    RENDER: Object.fromEntries(Object.keys(real.RENDER).map((f) => [f, () => drawn.push(f)])),
  }));
  vi.stubGlobal("__CHART__", false);
  // The throw surfaces as an unhandled error on the module; the feeds must have been asked for and drawn anyway.
  await import("../../src/scripts/live.ts").catch(() => undefined);
  await new Promise((r) => setTimeout(r, 20));
  expect(asked.sort()).toEqual(["activity", "council", "incidents", "systems", "today"]);
  expect(drawn.sort()).toEqual(["activity", "council", "incidents", "systems", "today"]);
});
