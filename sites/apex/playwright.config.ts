import { defineConfig, devices } from "@playwright/test";

// The specs read the look from here: the builds they test are LOOK=chart (package.json). `LOOK= npx playwright test` tests an off build.
process.env["LOOK"] ??= "chart";

const SAFARI = /(sweep|cards)\.spec\.ts/;
const TOUCH = /touch|every card/;
const PORT = Number(process.env["PORT"] ?? 4321);

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env["CI"],
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  // Baselines are rendered in the Playwright container (see the CI workflow), so
  // the platform suffix is left out: one set of images, one environment.
  snapshotPathTemplate: "tests/e2e/__screenshots__/{arg}{ext}",
  use: {
    baseURL: `http://localhost:${PORT}`,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Safari's engine as an iPhone and an iPad (no picture baselines): the sweep (sweep.spec.ts), where a tap opens a card and a tap
    // elsewhere closes it, and the card tests' own tap tests. The hover tests set a desktop window and stay in Chromium.
    { name: "webkit-iphone", testMatch: SAFARI, grep: TOUCH, use: { ...devices["iPhone 13"] } },
    { name: "webkit-ipad", testMatch: SAFARI, grep: TOUCH, use: { ...devices["iPad (gen 7)"] } },
  ],
  webServer: {
    command: "node ../../packages/site-tools/serve.mjs",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env["CI"],
    env: { PORT: String(PORT) },
  },
});
