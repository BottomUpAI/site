# site

Source for [bottomuplabs.ai](https://bottomuplabs.ai): an [Astro](https://astro.build) static site.

The repo is an npm workspace with one lockfile at the root:

| Path | What it is |
|------|------------|
| `sites/apex/` | bottomuplabs.ai itself. |
| `sites/notebooks/` | notebooks.bottomuplabs.ai: every notebook listed in [BottomUpAI/notebooks](https://github.com/BottomUpAI/notebooks), built from a checkout of that repo (`NOTEBOOKS_DIR`). See below. |
| `packages/ui/` | The design every site shares: tokens, fonts, base styles, the base layout and navigation, `[[WRITE: …]]` markers, code highlighting, and `siteConfig({ site })` for a site's `astro.config.mjs`. |
| `packages/site-tools/` | Build and deploy tooling that works on `./dist` of whichever site it is run in: `deploy.sh`, `verify-deploy.sh`, `update-baselines.sh`, `check-placeholders.mjs`, `check-budgets.mjs` (budgets are each site's `budgets.json`) and `serve.mjs`, the local stand-in for CloudFront. |
| `scripts/compare-dist.mjs` | Says whether two builds are the same site apart from asset hashes and scoped-style ids. For changes that must not alter the output. |

The blog follows as a third site.

```sh
npm ci                 # at the root, once
npm run check          # type checks, every workspace
npm run test:unit      # unit tests, every workspace
npm run test:tools     # tests for scripts/

cd sites/apex
npm run dev            # local server
npm run build          # static build into dist/
npm run verify         # post-build checks on dist/
npm run test:e2e       # browser tests (visual baselines only match in CI's container)
```

## The notebooks site

`sites/notebooks/` is the code for notebooks.bottomuplabs.ai. The notebooks
themselves live in [BottomUpAI/notebooks](https://github.com/BottomUpAI/notebooks),
and a push there publishes: that repo's workflow checks out this one, builds
with `NOTEBOOKS_DIR` pointing at its own checkout, and deploys.

In that repo, a top-level folder with an `index.yaml` is a subject, and a
notebook listed there as `in-progress` or `complete` gets a page at
`/<subject>/<notebook>/`. Drafts and unlisted notebooks get none. The only
thing in a notebook that fails a build is a file that isn't nbformat 4;
anything else that can't be shown becomes a note on the page and a warning in
the build log.

```sh
cd sites/notebooks
npm run build                                   # from the fixture notebooks in tests/fixtures/
NOTEBOOKS_DIR=../../../notebooks npm run build  # from a real checkout
NOTEBOOKS_DIR=../../../notebooks npm run dev
npm run content -- ../../../notebooks           # what the build would publish, and any problem
```

CI here builds and tests the site from the fixtures only, so the checks and
screenshots change when the code does, not when a notebook does.
`tests/fixtures/make-fixtures.mjs` regenerates them.

`../../packages/site-tools/update-baselines.sh`, run in a site's directory,
re-renders that site's visual baselines for the current (pushed) PR branch in
CI's Playwright container and commits them.
