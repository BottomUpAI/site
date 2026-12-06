# site

Source for [bottomuplabs.ai](https://bottomuplabs.ai): an [Astro](https://astro.build) static site.

The repo is an npm workspace with one lockfile at the root:

| Path | What it is |
|------|------------|
| `sites/apex/` | bottomuplabs.ai itself. |
| `sites/notebooks/` | notebooks.bottomuplabs.ai: every notebook listed in [BottomUpAI/notebooks](https://github.com/BottomUpAI/notebooks), built from a checkout of that repo (`NOTEBOOKS_DIR`). See below. |
| `sites/blog/` | blog.bottomuplabs.ai: Nathan's posts, each optionally with a JSON file of that day's data beside it. Not live until its first post. See below. |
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

## The blog

`sites/blog/` is blog.bottomuplabs.ai. A post is a Markdown file in
`sites/blog/src/content/posts/` named `YYYY-MM-DD-slug.md`; its address is
`/YYYY/MM/DD/slug/`. Front matter: `title`, `date` (the same date as the file
name), and optionally `description` and `draft: true`. A draft shows in
`npm run dev` and is left out of every build.

```sh
cd sites/blog
npm run post -- first-day        # creates today's post, with [[WRITE: …]] placeholders
npm run dev                      # write it; drafts and placeholders are visible here
```

Publishing is a pull request like any other. The deploy fails while a
`[[WRITE: …]]` marker remains anywhere in a post, and does nothing at all while
there is no published post.

**Day data.** A post may have a JSON file beside it with the same name
(`2026-12-05-first-day.json`), written by the boot-camp tooling, never by hand.
The build checks it against the schema in `src/lib/day.ts` (an unknown field is
an error) and shows it under the post as a "Day record": data, set apart from
the prose. Every published day is also at `/days.json`. A JSON file with no
post, or whose date differs from its file name, fails the build.

Tests, screenshots and Lighthouse run on the fixture posts in
`tests/fixtures/posts/` (`npm run build:fixtures`), so they change when the
code does, not with each post.

## The notebooks site

`sites/notebooks/` is the code for notebooks.bottomuplabs.ai. The notebooks
themselves live in [BottomUpAI/notebooks](https://github.com/BottomUpAI/notebooks),
and a push there publishes: that repo's workflow checks out this one, builds
with `NOTEBOOKS_DIR` pointing at its own checkout, and deploys.
A merge here publishes too: this repo's deploy workflow builds the notebooks
site from that repo's `main` and deploys it, so a change to the code is live
without waiting for the next notebook.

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
