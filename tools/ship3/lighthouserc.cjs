// Lighthouse CI.
const BASE = "http://localhost:4435";

module.exports = {
  ci: {
    collect: {
      startServerCommand: "PORT=4435 node ../../tools/ship3/hullserve.mjs",
      startServerReadyPattern: "serving dist/",
      url: [`${BASE}/`, `${BASE}/about/`, `${BASE}/council/`, `${BASE}/agents/akmon/`],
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
