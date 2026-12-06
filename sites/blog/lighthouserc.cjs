// Lighthouse CI, on the site built from the fixture posts.
const BASE = "http://localhost:4321";
const PATHS = ["/", "/2026/01/02/with-day-data/", "/2026/01/03/plain/", "/2026/01/01/long/", "/404.html"];

module.exports = {
  ci: {
    collect: {
      startServerCommand: "node ../../packages/site-tools/serve.mjs",
      startServerReadyPattern: "serving dist/",
      url: PATHS.map((path) => `${BASE}${path}`),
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
