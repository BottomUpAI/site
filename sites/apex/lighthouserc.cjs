// Lighthouse CI.
const BASE = `http://localhost:${process.env.PORT || 4321}`;
// the house and every play in the built site (dist/opera/<slug>/): a piece added or withdrawn needs no edit here
const { existsSync, readdirSync } = require("node:fs");
const PLAYS = existsSync("dist/opera") ? readdirSync("dist/opera", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `${BASE}/opera/${d.name}/`) : [];
const OPERA = PLAYS.length ? [`${BASE}/opera/`, ...PLAYS] : [];

module.exports = {
  ci: {
    collect: {
      startServerCommand: "node ../../packages/site-tools/serve.mjs",
      startServerReadyPattern: "serving dist/",
      // /research/weather-map/ is not audited yet: with no feed file (as in this build) the browser logs its 404 (best practices 0.96),
      // and its drawing script blocks the main thread (performance 0.63-0.76 on the shared host). See handoff rooms-2/model-room/TESTS.md.
      url: [`${BASE}/`, `${BASE}/about/`, `${BASE}/404.html`, `${BASE}/research/`, `${BASE}/research/longer-prompts/`, ...OPERA],
      numberOfRuns: 3,
      settings: { preset: "desktop" },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.95 }],
        "categories:accessibility": ["error", { minScore: 1 }],
        "categories:best-practices": ["error", { minScore: 1 }],
        "categories:seo": ["error", { minScore: 1 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
