// Lighthouse CI.
const BASE = `http://localhost:${process.env.PORT || 4321}`;

module.exports = {
  ci: {
    collect: {
      startServerCommand: "node ../../packages/site-tools/serve.mjs",
      startServerReadyPattern: "serving dist/",
      url: [`${BASE}/`, `${BASE}/about/`, `${BASE}/404.html`, `${BASE}/research/`, `${BASE}/research/longer-prompts/`, `${BASE}/research/weather-map/`],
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
