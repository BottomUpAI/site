import { defineConfig, devices } from "@playwright/test";

// The specs read the look from here: the builds they test are LOOK=chart (package.json). `LOOK= npx playwright test` tests an off build.
process.env["LOOK"] ??= "chart";

const SAFARI = /(sweep|cards|live-retry)\.spec\.ts/;
const REST = /builds-rest\.spec\.ts/;   // also runs in the iPhone project: Safari is where a repaint at rest costs most
// A WebKit that is not Playwright's own (no root: the WPE build); unset in CI.
const WEBKIT = process.env["WEBKIT_EXECUTABLE_PATH"] ? { launchOptions: { executablePath: process.env["WEBKIT_EXECUTABLE_PATH"] } } : {};
const TOUCH = /touch|every card|retry/;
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
    // The longer limit is for the first page a WebKit draws: with no graphics chip, the painted stage takes it most of a minute.
    { name: "webkit-iphone", timeout: 90_000, testMatch: [SAFARI, REST], grep: TOUCH, use: { ...devices["iPhone 13"], ...WEBKIT } },
    { name: "webkit-ipad", timeout: 90_000, testMatch: SAFARI, grep: TOUCH, use: { ...devices["iPad (gen 7)"] } },
  ],
  webServer: {
    command: "node ../../packages/site-tools/serve.mjs",
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env["CI"],
    env: { PORT: String(PORT) },
  },
});
