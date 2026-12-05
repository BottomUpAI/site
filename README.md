# site

Source for [bottomuplabs.ai](https://bottomuplabs.ai): an [Astro](https://astro.build) static site.

The repo is an npm workspace with one lockfile at the root:

| Path | What it is |
|------|------------|
| `sites/apex/` | bottomuplabs.ai itself. |
| `packages/ui/` | The design every site shares: tokens, fonts, base styles, the base layout and navigation, `[[WRITE: …]]` markers, code highlighting, and `siteConfig({ site })` for a site's `astro.config.mjs`. |
| `packages/site-tools/` | Build and deploy tooling that works on `./dist` of whichever site it is run in: `deploy.sh`, `verify-deploy.sh`, `check-placeholders.mjs`, `check-budgets.mjs` (budgets are each site's `budgets.json`) and `serve.mjs`, the local stand-in for CloudFront. |
| `scripts/compare-dist.mjs` | Says whether two builds are the same site apart from asset hashes and scoped-style ids. For changes that must not alter the output. |

Two more sites follow, beside the apex: the blog and the notebooks site.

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

## Notebooks

> Publishing is paused while notebooks move to their own site
> (notebooks.bottomuplabs.ai). The commands below are from before the move.

`/notebooks/<slug>/` pages are built from Jupyter notebooks copied in from
[BottomUpAI/notebooks](https://github.com/BottomUpAI/notebooks). Each lives in
`src/content/notebooks/<slug>/` with a `notebook.yaml` (description, source URL,
optional licence file). The notebook is shown as saved, outputs included, so run
it, then commit and push it in the notebooks repo. Then, from here:

```sh
npm run notebook -- ../notebooks/arena-preparation/einops-basics                 # slug einops-basics
npm run notebook -- ../notebooks/nes-and-interpretability/nes/00-meet-mario.ipynb  # slug nes-00-meet-mario
```

That copies the notebook in, builds, and opens (or updates) a PR on
`notebook/<slug>` with fresh visual baselines. The first time, it scaffolds
`notebook.yaml` and stops so you can replace the `[[WRITE: …]]` description;
run it again afterwards. The notebook's top-level folder in the notebooks repo
is its section on the Notebooks index; section titles are in
`src/content/notebook-groups.yaml`, and a new folder gets a `[[WRITE: …]]` title
there. Browser tests and Lighthouse pick up new notebook
pages on their own.

`npm run baselines` re-renders the visual baselines for the current (pushed) PR
branch in CI's Playwright container and commits them.
