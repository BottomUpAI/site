import { defineConfig, devices } from "@playwright/test";

// One shared browser test for all four sites (words.spec.ts). It serves each site's built ./dist, so build the real
// sites first (production build of apex, blog, wiki; the notebooks site with real notebooks when NOTEBOOKS_DIR names them, else its fixtures), then
// `npm run test:words` from the repo root. The fixtures are not enough: they hid "MathAcadem/y".
const sites = [
  { name: "apex", port: 4331 },
  { name: "blog", port: 4332 },
  { name: "wiki", port: 4333 },
  { name: "notebooks", port: 4334 },
];

export default defineConfig({
  testDir: ".",
  reporter: process.env["CI"] ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 600_000,
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: sites.map((s) => ({
    command: "node ../../packages/site-tools/serve.mjs",
    cwd: `../../sites/${s.name}`,
    url: `http://localhost:${s.port}/`,
    reuseExistingServer: !process.env["CI"],
    env: { PORT: String(s.port) },
  })),
});
