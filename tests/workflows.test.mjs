// The CI workflow must check every workspace, not only the apex: jobs default
// to running in sites/apex, so these steps have to opt back out to the root.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ci = readFileSync(new URL("../.github/workflows/ci.yaml", import.meta.url), "utf8");

// The lines of the step that runs `command`, up to the next step.
function step(command) {
  const lines = ci.split("\n");
  const at = lines.findIndex((line) => line.trim().endsWith(`run: ${command}`));
  assert.notEqual(at, -1, `no step runs "${command}"`);
  let start = at;
  while (!lines[start].trimStart().startsWith("- ")) start--;
  let end = at + 1;
  while (end < lines.length && !lines[end].trimStart().startsWith("- ") && lines[end].trim() !== "") end++;
  return lines.slice(start, end).join("\n");
}

for (const command of ["npm run check", "npm run test:unit", "npm run test:tools"]) {
  test(`"${command}" runs at the root, for every workspace`, () => {
    assert.match(step(command), /working-directory: \.\s*$/m);
  });
}

test("the required checks keep their names", () => {
  for (const name of ["Static checks", "Browser tests", "Lighthouse"]) assert.ok(ci.includes(`name: "${name}"`), name);
});

// Each required check covers every site: the notebooks site's code is checked
// here, on its fixture notebooks, under the same three names.
// The browser tests are in parts that run at once ("browser" itself is only the check that waits for them), so what
// the tests below say of "the browser job" is said of all its parts together.
const BROWSER_PARTS = ["browser-apex", "browser-notebooks", "browser-blog", "browser-wiki", "browser-words"];
function job(id) {
  if (id === "browser") return BROWSER_PARTS.map(oneJob).join("\n");
  return oneJob(id);
}
function oneJob(id) {
  const lines = ci.split("\n");
  const start = lines.findIndex((line) => line === `  ${id}:`);
  assert.notEqual(start, -1, `no job ${id}`);
  let end = start + 1;
  while (end < lines.length && !/^  [a-z-]+:$/.test(lines[end])) end++;
  return lines.slice(start, end).join("\n");
}

for (const id of ["static", "browser", "lighthouse"]) {
  test(`the ${id} job runs for the apex and for the notebooks site`, () => {
    const text = job(id);
    assert.match(text, /working-directory: sites\/apex/);
    assert.match(text, /working-directory: sites\/notebooks/);
  });
}

// The apex's front page shows his line, the grid of days and the timeline's
// rows, and About the timeline. Its browser tests and Lighthouse build with
// the blog's fixture days, the apex's fixture timeline and lines and a fixed
// month, so they change only with the code; the static job builds it as it is
// deployed, from the real days, timeline and lines.
test("the apex's browser tests and Lighthouse run on the fixture days, timeline and lines", () => {
  for (const id of ["browser", "lighthouse"]) {
    assert.match(job(id), /- run: npm ci\n(\s+#.*\n)*\s+- run: npm run build:fixtures\n/, `${id}: no fixture build of the apex`);
    assert.ok(!/- run: npm run build\n/.test(job(id)), `${id}: builds the apex from the real days`);
  }
  // The static job builds the apex as it is deployed, so a [[WRITE: …]] marker fails it.
  assert.match(job("static"), /- run: npm run build:production\n/);
  const scripts = JSON.parse(readFileSync(new URL("../sites/apex/package.json", import.meta.url), "utf8")).scripts;
  assert.equal(
    scripts["build:fixtures"],
    "LOOK=chart PAPER_DIR=${PAPER_DIR:-tests/fixtures/paper} COUNCIL_PAGE=1 AGENT_PAGES=1 PUBLIC_THINGS=${PUBLIC_THINGS:-tests/fixtures/public-things.json} LEARNING_FEED=tests/fixtures/learning/feed.json APEX_PAGES_DIR=tests/fixtures/pages TIMELINE_DIR=tests/fixtures/timeline HIS_TIMELINE_DIR=tests/fixtures/timeline/his DAYS_DIR=../blog/tests/fixtures/days JOURNALS_DIR=../blog/tests/fixtures/journals HOME_MONTH=2026-12 astro build && cp tests/fixtures/builds/*.jpg dist/builds/",
  );
  // The production build reads only the published feed: a LEARNING_FEED left in the environment is cleared.
  assert.match(scripts["build:production"], /^LOOK=chart LEARNING_FEED= COUNCIL_PAGE=1 AGENT_PAGES=1 astro build && /);
});

test("the notebooks site is built from its fixtures in CI, never from a checkout of the notebooks repo", () => {
  assert.ok(!ci.includes("NOTEBOOKS_DIR"));
});

// The blog: its tests, screenshots and Lighthouse runs use fixture posts, so
// they change only with the code. The real posts are built and checked too.
for (const id of ["static", "browser", "lighthouse"]) {
  test(`the ${id} job runs for the blog`, () => {
    assert.match(job(id), /working-directory: sites\/blog/);
  });
}

test("the blog's browser tests and Lighthouse run on the fixture posts", () => {
  for (const id of ["browser", "lighthouse"]) {
    const text = job(id);
    assert.match(text, /run: npm run build:fixtures\n\s+working-directory: sites\/blog/, `${id}: no fixture build`);
    assert.ok(!/run: npm run build\n\s+working-directory: sites\/blog/.test(text), `${id}: builds the real posts`);
  }
});

test("the static job builds the real posts, verifies them and checks their links, including links to the other sites", () => {
  const text = job("static");
  // With the placeholder gate: a [[WRITE: …]] marker left in a post fails the
  // pull request, not only the deploy after it is merged.
  assert.match(text, /run: npm run build:production\n\s+working-directory: sites\/blog/);
  assert.match(text, /run: npm run verify\n\s+working-directory: sites\/blog/);
  assert.match(text, /--offline --root-dir \$\{\{ github\.workspace \}\}\/sites\/blog\/dist sites\/blog\/dist/);
  const online = text.split("\n").find((line) => line.includes("sites/blog/dist") && line.includes("lychee.toml") && !line.includes("--offline"));
  assert.ok(online, "no online link check for the blog");
  // Only the notebooks site is checked live: it is built from another repo.
  assert.match(online, /--include '\^https:\/\/notebooks\\\.bottomuplabs\\\.ai\/'/);
  // lychee's --include only overrides excludes: without excluding everything
  // else it checks every link, the blog's own not-yet-deployed pages included.
  assert.match(online, /--exclude '\.\*' --include/);
});

// The wiki: as the blog. Its fixture pages carry stated dates, so only the
// builds of the real pages need the repository's history.
for (const id of ["static", "browser", "lighthouse"]) {
  test(`the ${id} job runs for the wiki`, () => {
    assert.match(job(id), /working-directory: sites\/wiki/);
  });
}

test("the wiki's browser tests and Lighthouse run on the fixture pages", () => {
  for (const id of ["browser", "lighthouse"]) {
    const text = job(id);
    assert.match(text, /run: npm run build:fixtures\n\s+working-directory: sites\/wiki/, `${id}: no fixture build`);
    assert.ok(!/run: npm run build\n\s+working-directory: sites\/wiki/.test(text), `${id}: builds the real pages`);
  }
});

test("the static job builds the real pages with the repository's history, verifies them and checks their links", () => {
  const text = job("static");
  // A page's last-revised date is read from git: a shallow clone would lie.
  assert.match(text, /uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n\s+with:\n\s+fetch-depth: 0/);
  assert.match(text, /run: npm run build:production\n\s+working-directory: sites\/wiki/);
  assert.match(text, /run: npm run verify\n\s+working-directory: sites\/wiki/);
  assert.match(text, /--offline --root-dir \$\{\{ github\.workspace \}\}\/sites\/wiki\/dist sites\/wiki\/dist/);
  const online = text.split("\n").find((line) => line.includes("sites/wiki/dist") && line.includes("lychee.toml") && !line.includes("--offline"));
  assert.ok(online, "no online link check for the wiki");
  assert.match(online, /--exclude '\.\*' --include '\^https:\/\/notebooks\\\.bottomuplabs\\\.ai\/'/);
});

test("the link check itself is tried on the wiki's fixture pages, which link to each other's sections", () => {
  const text = job("static");
  const fixtures = text.indexOf("run: npm run build:fixtures\n        working-directory: sites/wiki");
  assert.notEqual(fixtures, -1, "the static job does not build the wiki's fixtures");
  // After every check of the real pages: this build replaces theirs.
  for (const real of ["check-cross-links.mjs", "Check the wiki's links to the notebooks site", "Check internal links (wiki)\n"]) {
    const at = text.indexOf(real);
    assert.ok(at !== -1 && at < fixtures, `"${real}" must come before the fixture build`);
  }
  assert.match(text.slice(fixtures), /name: Check internal links \(wiki, fixture pages\)\n[\s\S]*--config sites\/wiki\/lychee\.toml --offline --root-dir \$\{\{ github\.workspace \}\}\/sites\/wiki\/dist sites\/wiki\/dist/);
});

test("links between the apex, the blog and the wiki are checked against this commit's builds, after all three", () => {
  const text = job("static");
  const cross = text.indexOf("run: node packages/site-tools/check-cross-links.mjs bottomuplabs.ai=sites/apex/dist blog.bottomuplabs.ai=sites/blog/dist wiki.bottomuplabs.ai=sites/wiki/dist");
  assert.notEqual(cross, -1, "no cross-site link check");
  assert.match(text.slice(cross, cross + 220), /working-directory: \.\s*$/m);
  for (const build of [/- run: npm run build:production\n/, /run: npm run build:production\n\s+working-directory: sites\/blog/, /run: npm run build:production\n\s+working-directory: sites\/wiki/]) {
    const at = text.search(build);
    assert.ok(at !== -1 && at < cross, `${build} must come before the cross-site check`);
  }
  // No site's links to another are fetched from the live apex, blog or wiki.
  assert.ok(!/--include '[^']*\(notebooks/.test(text));
});

const deployJobs = (() => {
  const text = readFileSync(new URL("../.github/workflows/deploy.yaml", import.meta.url), "utf8");
  const lines = text.split("\n");
  const jobs = {};
  let current = null;
  for (const line of lines.slice(lines.indexOf("jobs:") + 1)) {
    const header = /^  ([a-z-]+):$/.exec(line);
    if (header) current = header[1];
    else if (current) jobs[current] = `${jobs[current] ?? ""}${line}\n`;
  }
  return jobs;
})();

test("the blog deploys in its own two jobs, independent of the apex's", () => {
  assert.deepEqual(Object.keys(deployJobs), ["build", "deploy", "build-blog", "deploy-blog", "build-notebooks", "deploy-notebooks", "build-wiki", "deploy-wiki"]);
  assert.match(deployJobs["deploy"], /needs: \[build\]/);
  assert.match(deployJobs["deploy-blog"], /needs: \[build-blog\]/);
  assert.ok(!/needs:/.test(deployJobs["build"]) && !/needs:/.test(deployJobs["build-blog"]));
});

test("with no published post the blog jobs do nothing, and say so", () => {
  const build = deployJobs["build-blog"];
  assert.match(build, /count-posts\.mjs sites\/blog\/src\/content\/posts/);
  // Every step between the count and the final tally is conditional on there being a post.
  const steps = build.split(/\n      - /).slice(1);
  const from = steps.findIndex((step) => step.includes("id: count")) + 1;
  const to = steps.findIndex((step) => step.includes("id: built"));
  assert.ok(to - from >= 3);
  for (const step of steps.slice(from, to)) {
    assert.ok(step.includes("if: ${{ (steps.count.outputs.posts != '0' || steps.live.outputs.live == 'true')"), step.split("\n")[0]);
  }
});

// The count before the build reads front matter by itself and can be wrong
// (`draft: True`). What decides a deploy is what the build actually produced.
test("the blog is deployed only if the build produced a post's page", () => {
  const build = deployJobs["build-blog"];
  const steps = build.split(/\n      - /).slice(1);
  const built = steps.find((step) => step.includes("id: built"));
  assert.match(built, /if: \$\{\{ always\(\) \}\}|if: \$\{\{ !cancelled\(\) \}\}/);
  assert.match(built, /sites\/blog\/dist/);
  const upload = steps.find((step) => step.includes("upload-artifact"));
  assert.ok(upload.includes("if: ${{ steps.built.outputs.deploy == 'true' }}"));
  assert.ok(steps.indexOf(upload) > steps.indexOf(built));
  // Fail closed: only the word "true" deploys.
  assert.ok(build.includes("deploy: ${{ steps.built.outputs.deploy }}"));
  assert.ok(deployJobs["deploy-blog"].includes("if: ${{ needs.build-blog.outputs.deploy == 'true' }}"));
});

// Once a site is live, unpublishing its last post or page must take that page
// down: so a live site is built and deployed whatever it holds. Before its
// first post it is not live, and nothing is deployed.
for (const [id, host, things, dist] of [
  ["blog", "blog.bottomuplabs.ai", "posts", "sites/blog/dist"],
  ["wiki", "wiki.bottomuplabs.ai", "pages", "sites/wiki/dist"],
]) {
  test(`a live ${id} is deployed even with nothing published; one that is not live is not`, () => {
    const build = deployJobs[`build-${id}`];
    const steps = build.split(/\n      - /).slice(1);
    const live = steps.find((step) => step.includes("id: live"));
    assert.ok(live, "no step asks whether the site is live");
    assert.ok(live.includes(`echo "live=$(packages/site-tools/is-live.sh https://${host}/)" >>"$GITHUB_OUTPUT"`));
    assert.ok(steps.indexOf(live) < steps.findIndex((step) => step.includes("npm ci")));
    const built = steps.find((step) => step.includes("id: built"));
    assert.ok(built.includes("LIVE: ${{ steps.live.outputs.live }}"));
    // Something published; or live, and the build is there to replace it.
    assert.ok(built.includes(`if [[ $${things} != 0 ]]; then`));
    assert.ok(built.includes(`elif [[ $LIVE == true && -f ${dist}/index.html ]]; then`));
    assert.ok(built.includes(`echo "deploy=$deploy" >>"$GITHUB_OUTPUT"`));
    // A failed build deploys nothing: the deploy job needs this one to succeed.
    assert.ok(deployJobs[`deploy-${id}`].includes(`needs: [build-${id}]`));
    assert.ok(!/always\(\)|!cancelled\(\)|failure\(\)/.test(deployJobs[`deploy-${id}`]));
  });
}

test("the blog deploy uses the blog's own role, bucket and address, no environment, and no package code", () => {
  const text = deployJobs["deploy-blog"];
  assert.match(text, /role-to-assume: \$\{\{ vars\.BLOG_DEPLOY_ROLE \}\}/);
  assert.match(text, /SITE_BUCKET: \$\{\{ vars\.BLOG_BUCKET \}\}/);
  assert.match(text, /SITE_DISTRIBUTION_ID: \$\{\{ vars\.BLOG_DISTRIBUTION_ID \}\}/);
  assert.match(text, /SITE_URL: https:\/\/blog\.bottomuplabs\.ai\s*$/m);
  assert.match(text, /VERIFY_PAGES: "\/"/);
  assert.match(text, /VERIFY_STYLED_PAGE: \//);
  assert.match(text, /VERIFY_WWW: "false"/);
  assert.ok(!/environment:/.test(text));
  assert.ok(!/\bnpm\b|\bnpx\b/.test(text.replace(/#.*$/gm, "")));
  assert.ok(!/BLOG_/.test(deployJobs["deploy"]) && !/vars\.SITE_/.test(text));
});

// The notebooks site is published from two repos: a push to the notebooks repo
// (its own workflow), and a merge here, since this repo holds its code.
test("a merge here republishes the notebooks site, from the notebooks repo's main, independent of the other sites", () => {
  const build = deployJobs["build-notebooks"];
  const deploy = deployJobs["deploy-notebooks"];
  assert.ok(!/needs:/.test(build));
  assert.match(deploy, /needs: \[build-notebooks\]/);
  assert.match(build, /repository: BottomUpAI\/notebooks\n\s+ref: main\n\s+path: content\n\s+fetch-depth: 0/);
  assert.match(build, /check-content\.mjs "\$GITHUB_WORKSPACE\/content"/);
  assert.match(build, /NOTEBOOKS_DIR: \$\{\{ github\.workspace \}\}\/content/);
  // The half-hourly check in the notebooks repo reads this to see what is live.
  assert.match(build, /git rev-parse HEAD >sites\/notebooks\/dist\/site-version\.txt/);
  assert.ok(!/id-token/.test(build));
});

test("the notebooks deploy uses the notebooks role, bucket and address, no environment, and no package code", () => {
  const text = deployJobs["deploy-notebooks"];
  assert.match(text, /role-to-assume: \$\{\{ vars\.NOTEBOOKS_DEPLOY_ROLE \}\}/);
  assert.match(text, /SITE_BUCKET: \$\{\{ vars\.NOTEBOOKS_BUCKET \}\}/);
  assert.match(text, /SITE_DISTRIBUTION_ID: \$\{\{ vars\.NOTEBOOKS_DISTRIBUTION_ID \}\}/);
  assert.match(text, /SITE_URL: https:\/\/notebooks\.bottomuplabs\.ai\s*$/m);
  assert.match(text, /VERIFY_PAGES: "\/ \/all\/"/);
  assert.match(text, /VERIFY_STYLED_PAGE: \/all\//);
  assert.match(text, /VERIFY_WWW: "false"/);
  assert.ok(!/environment:/.test(text));
  assert.ok(!/\bnpm\b|\bnpx\b/.test(text.replace(/#.*$/gm, "")));
  assert.ok(!/NOTEBOOKS_/.test(deployJobs["deploy"]) && !/NOTEBOOKS_/.test(deployJobs["deploy-blog"]));
  // The notebooks themselves are never checked out where the role can be assumed.
  assert.ok(!/BottomUpAI\/notebooks/.test(text));
});

// The wiki: as the blog, held until Nathan's first page exists.
test("the wiki deploys in its own two jobs, which nothing else waits for", () => {
  assert.ok(!/needs:/.test(deployJobs["build-wiki"]));
  assert.match(deployJobs["deploy-wiki"], /needs: \[build-wiki\]/);
  for (const [id, text] of Object.entries(deployJobs)) {
    if (id !== "deploy-wiki") assert.ok(!/needs:.*wiki/.test(text), `${id} waits for the wiki`);
  }
});

test("the wiki is built with the repository's history and the placeholder gate", () => {
  const build = deployJobs["build-wiki"];
  assert.match(build, /uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n\s+with:\n\s+fetch-depth: 0/);
  assert.match(build, /run: npm run build:production\n\s+working-directory: sites\/wiki/);
  assert.ok(!/id-token/.test(build));
});

test("the wiki is deployed only if the build produced a page, and says so when it did not", () => {
  const build = deployJobs["build-wiki"];
  assert.ok(build.includes("deploy: ${{ steps.built.outputs.deploy }}"));
  const built = build.slice(build.indexOf("id: built"));
  // Counted from what was built (a draft builds no page), even if a step before failed.
  assert.match(built, /if: \$\{\{ !cancelled\(\) \}\}/);
  assert.match(built, /find sites\/wiki\/dist -mindepth 2 -maxdepth 2 -name index\.html -path 'sites\/wiki\/dist\/\[a-z0-9\]\*\/index\.html'/);
  assert.match(built, /::notice::The wiki has no published page, so it is not deployed\./);
  assert.ok(build.includes("name: Upload build\n        if: ${{ steps.built.outputs.deploy == 'true' }}"));
  assert.ok(deployJobs["deploy-wiki"].includes("if: ${{ needs.build-wiki.outputs.deploy == 'true' }}"));
});

test("the wiki deploy uses the wiki's own role, bucket and address, no environment, and no package code", () => {
  const text = deployJobs["deploy-wiki"];
  assert.match(text, /role-to-assume: \$\{\{ vars\.WIKI_DEPLOY_ROLE \}\}/);
  assert.match(text, /SITE_BUCKET: \$\{\{ vars\.WIKI_BUCKET \}\}/);
  assert.match(text, /SITE_DISTRIBUTION_ID: \$\{\{ vars\.WIKI_DISTRIBUTION_ID \}\}/);
  assert.match(text, /SITE_URL: https:\/\/wiki\.bottomuplabs\.ai\s*$/m);
  assert.match(text, /VERIFY_PAGES: "\/"/);
  assert.match(text, /VERIFY_STYLED_PAGE: \/\s*$/m);
  assert.match(text, /VERIFY_WWW: "false"/);
  assert.match(text, /name: dist-wiki/);
  assert.ok(!/environment:/.test(text));
  assert.ok(!/\bnpm\b|\bnpx\b/.test(text.replace(/#.*$/gm, "")));
  for (const id of ["deploy", "deploy-blog", "deploy-notebooks"]) assert.ok(!/WIKI_/.test(deployJobs[id]), id);
});

test("the blog's production build is the one with the placeholder gate", () => {
  assert.match(deployJobs["build-blog"], /run: npm run build:production/);
});

const deploy = readFileSync(new URL("../.github/workflows/deploy.yaml", import.meta.url), "utf8");
test("the apex deploy says which site its bucket serves, so another site's build is refused", () => {
  assert.match(deploy, /SITE_URL: https:\/\/bottomuplabs\.ai\s*$/m);
});

const baselines = readFileSync(new URL("../.github/workflows/visual-baselines.yaml", import.meta.url), "utf8");
test("baselines are rendered for one named site at a time", () => {
  assert.match(baselines, /options:\s*\n\s*- apex\s*\n\s*- notebooks\s*\n\s*- blog\s*\n\s*- wiki\s*\n/);
  // The blog's and the wiki's screenshots are of their fixtures, not Nathan's writing,
  // and the apex's have the blog's fixture days in the grid. Only the notebooks
  // site's plain build is already its fixtures.
  assert.match(baselines, /run: npm run \$\{\{ inputs\.site == 'notebooks' && 'build' \|\| 'build:fixtures' \}\}/);
  assert.ok(baselines.includes("working-directory: sites/${{ inputs.site }}"));
});

// External links rot without any change here, so they are checked on a
// schedule: for every site whose words are in this repo.
test("the weekly check of external links covers the apex, the blog and the wiki", () => {
  const weekly = readFileSync(new URL("../.github/workflows/links-external.yaml", import.meta.url), "utf8");
  assert.match(weekly, /site: \[apex, blog, wiki\]/);
  // One site's dead link must not hide another's.
  assert.match(weekly, /fail-fast: false/);
  // The wiki's build reads its dates from the repository's history.
  assert.match(weekly, /uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n\s+with:\n\s+fetch-depth: 0/);
  assert.match(weekly, /run: npm run build\n\s+working-directory: sites\/\$\{\{ matrix\.site \}\}/);
  const args = weekly.split("\n").find((line) => line.trim().startsWith("args:"));
  assert.ok(args.includes("--config sites/${{ matrix.site }}/lychee.toml --root-dir ${{ github.workspace }}/sites/${{ matrix.site }}/dist"));
  assert.ok(args.endsWith(" sites/${{ matrix.site }}/dist"));
  // Links to the sites built here are checked against each commit's builds
  // (check-cross-links), and a site that is not live yet must not fail this.
  const own = /--exclude '([^']+)'/.exec(args)?.[1];
  assert.ok(own, "the sites built here are not excluded");
  for (const url of ["https://bottomuplabs.ai/", "https://bottomuplabs.ai", "https://blog.bottomuplabs.ai/2026/", "https://wiki.bottomuplabs.ai/404.html"]) {
    assert.match(url, new RegExp(own), url);
  }
  for (const url of ["https://notebooks.bottomuplabs.ai/", "https://bottomuplabs.ai.example/", "https://example.com/?u=https://bottomuplabs.ai/"]) {
    assert.doesNotMatch(url, new RegExp(own), url);
  }
  assert.ok(!weekly.includes("--offline"));
});

test("the wiki's quick count of pages leaves out the template", () => {
  assert.ok(deployJobs["build-wiki"].includes("find sites/wiki/src/content/pages -maxdepth 1 -type f -name '*.md' ! -name '_*' | wc -l"));
});

// A post or page is started by copying _template.md, not by a script.
test("there is no script for starting a post or a page", () => {
  for (const site of ["blog", "wiki"]) {
    const scripts = JSON.parse(readFileSync(new URL(`../sites/${site}/package.json`, import.meta.url), "utf8")).scripts;
    assert.ok(!("post" in scripts) && !("page" in scripts), site);
  }
});

// A change that is only posts, pages and day records skips the two jobs that
// run on fixtures. Everything about that is arranged to fail towards running.
test("the fixture-only jobs are skipped for a content-only change, and for nothing else", () => {
  for (const id of [...BROWSER_PARTS, "lighthouse"]) {
    const text = oneJob(id);
    assert.match(text, /needs: \[scope\]/, id);
    // always(): a scope job that fails must not skip these.
    assert.ok(text.includes("if: ${{ always() && needs.scope.outputs.content_only != 'true' }}"), id);
  }
  // The required check is skipped under the same condition, and no other: the parts are not skipped without it, nor it without them.
  assert.ok(oneJob("browser").includes("if: ${{ always() && needs.scope.outputs.content_only != 'true' }}"));
  // The static checks build the real pages: they wait for nothing and are never skipped.
  assert.ok(!/^    (needs|if):/m.test(job("static")));
  const scope = job("scope");
  assert.ok(scope.includes("packages/site-tools/content-only.sh"));
  assert.ok(scope.includes("|| files=unknown"));
  assert.ok(scope.includes('>= 300 then "too-many"'));
});

test("the deploy needs the static checks to pass, and the other two to pass or be skipped", () => {
  const text = job("deploy");
  assert.match(text, /needs: \[static, browser, lighthouse\]/);
  assert.ok(text.includes("github.event_name == 'push' && github.ref == 'refs/heads/main'"));
  assert.ok(text.includes("needs.static.result == 'success'"));
  for (const id of ["browser", "lighthouse"]) assert.ok(text.includes(`(needs.${id}.result == 'success' || needs.${id}.result == 'skipped')`), id);
});

// PR previews (preview.yaml): public, so fixtures only, and the preview role
// never reachable from code the pull request installs or builds.
const preview = readFileSync(new URL("../.github/workflows/preview.yaml", import.meta.url), "utf8");

function previewJob(id) {
  const lines = preview.split("\n");
  const start = lines.findIndex((line) => line === `  ${id}:`);
  assert.notEqual(start, -1, `no preview job ${id}`);
  let end = start + 1;
  while (end < lines.length && !/^  [a-z-]+:$/.test(lines[end])) end++;
  return lines.slice(start, end).join("\n");
}

test("previews run only on pull_request, never pull_request_target", () => {
  assert.match(preview, /^on:\n  pull_request:\n/m);
  assert.ok(!preview.includes("pull_request_target"));
  assert.match(preview, /^permissions:\n  contents: read\n/m);
});

test("the preview build has no credentials and builds from fixtures only", () => {
  const text = previewJob("build");
  assert.ok(!text.includes("id-token"), "the build job must not get an OIDC token");
  assert.ok(!text.includes("assume-iam-role"));
  assert.match(text, /persist-credentials: false/);
  assert.ok(!/run: npm run build(:production)?\n\s+working-directory: sites\/(apex|blog|wiki)\b/.test(text), "a real-content build");
  for (const site of ["apex", "blog", "wiki"]) {
    assert.match(text, new RegExp(`run: npm run build:fixtures\\n\\s+working-directory: sites/${site}\\n`), site);
  }
  assert.ok(!text.includes("NOTEBOOKS_DIR"));
});

test("a preview's links between sites are moved before upload, and checked once served", () => {
  const build = previewJob("build");
  const rewrite = build.indexOf("run: |\n          node packages/site-tools/preview-origins.mjs preview");
  assert.notEqual(rewrite, -1, "no rewrite step");
  assert.ok(build.indexOf('cp -R "sites/$site/dist"') < rewrite && rewrite < build.indexOf("upload-artifact"));
  for (const [host, label] of [["", ""], ["blog.", "-blog"], ["wiki.", "-wiki"], ["notebooks.", "-notebooks"]]) {
    assert.ok(build.includes(`"${host}bottomuplabs.ai=https://pr-$PR${label}.preview.bottomuplabs.ai"`), `${host || "apex"} has no preview origin`);
  }
  assert.match(previewJob("deploy"), /name: Check the preview's links stay in the preview/);
});

/** The links check's script, run as Actions runs it, against the pages CloudFront serves in turn. */
function checkLinks(...pages) {
  const step = previewJob("deploy").split("- name: Check the preview's links stay in the preview\n")[1];
  const script = step
    .split("run: |\n")[1]
    .split(/\n(?= {0,8}\S)/)[0]
    .replace(/^ {10}/gm, "");
  const dir = mkdtempSync(join(tmpdir(), "links-check-"));
  pages.forEach((page, i) => writeFileSync(join(dir, `page${i + 1}`), page));
  // The last page is served from then on.
  const curl = `#!/bin/sh\necho x >> "${dir}/calls"\nn=$(($(wc -l < "${dir}/calls")))\n[ $n -gt ${pages.length} ] && n=${pages.length}\ncat "${dir}/page$n"\n`;
  writeFileSync(join(dir, "curl"), curl, { mode: 0o755 });
  writeFileSync(join(dir, "sleep"), "#!/bin/sh\n", { mode: 0o755 });
  const result = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    env: { PATH: `${dir}:${process.env.PATH}`, PR: "7" },
    encoding: "utf8",
  });
  const calls = readFileSync(join(dir, "calls"), "utf8").split("\n").length - 1;
  rmSync(dir, { recursive: true, force: true });
  return { code: result.status, out: result.stdout + result.stderr, calls };
}

const MOVED = '<a href="https://pr-7-blog.preview.bottomuplabs.ai/">blog</a>\n';
const STALE = '<a href="https://blog.bottomuplabs.ai/">blog</a>\n';

test("the links check waits out a page CloudFront hasn't replaced yet", () => {
  for (const old of [STALE, "", MOVED + '<a href="https://wiki.bottomuplabs.ai/">wiki</a>\n']) {
    const result = checkLinks(old, old, MOVED);
    assert.equal(result.code, 0, result.out);
    assert.equal(result.calls, 3, "stops once the page is right");
  }
});

test("the links check still fails a preview that stays wrong, naming what is wrong", () => {
  const missing = checkLinks("<p>nothing</p>\n");
  assert.equal(missing.code, 1, missing.out);
  assert.match(missing.out, /doesn't link to the blog preview/);
  assert.equal(missing.calls, 6);
  const production = checkLinks(MOVED + STALE);
  assert.equal(production.code, 1, production.out);
  assert.match(production.out, /still links to production/);
  assert.ok(production.out.includes('href="https://blog.bottomuplabs.ai/"'), "the offending link is shown");
});

test("the production deploy never rewrites links", () => {
  assert.ok(!readFileSync(new URL("../.github/workflows/deploy.yaml", import.meta.url), "utf8").includes("preview-origins"));
});

test("the jobs that assume the preview role check out and install nothing", () => {
  for (const id of ["deploy", "remove"]) {
    const text = previewJob(id);
    assert.match(text, /role-to-assume: \$\{\{ vars\.PREVIEW_DEPLOY_ROLE \}\}/);
    assert.ok(!text.includes("actions/checkout"), `${id} checks out code`);
    assert.ok(!/\bnpm\b|\bnode\b|\bnpx\b/.test(text), `${id} runs package code`);
  }
});

test("fork and Dependabot pull requests get no preview", () => {
  for (const id of ["build", "deploy", "remove"]) {
    const text = previewJob(id);
    assert.match(text, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/, id);
    assert.match(text, /github\.event\.pull_request\.user\.login != 'dependabot\[bot\]'/, id);
  }
  assert.match(previewJob("deploy"), /needs: \[build\]/);
});

test("a cleanup deletes only a pull request that is still closed", () => {
  const text = previewJob("remove");
  assert.match(text, /state=\$\(gh api "repos\/\$GITHUB_REPOSITORY\/pulls\/\$PR" --jq \.state\)\n/);
  for (const name of ["Assume IAM Role", "Delete", "Say so on the pull request"]) {
    assert.match(text, new RegExp(`name: ${name}\\n\\s+if: \\$\\{\\{ steps\\.state\\.outputs\\.state == 'closed' \\}\\}`), name);
  }
});

// Everything public of ours is linked from the home page: checked against this
// commit's builds, last in the static job, when each dist is the one it wants.
test("the static job checks that everything public is linked from home, after the apex is rebuilt from fixtures", () => {
  const text = job("static");
  const check = text.indexOf("check-public-things.mjs content/public-things.json --held-expiry warn bottomuplabs.ai=sites/apex/dist blog.bottomuplabs.ai=sites/blog/dist wiki.bottomuplabs.ai=sites/wiki/dist notebooks.bottomuplabs.ai=sites/notebooks/dist");
  assert.notEqual(check, -1);
  const apexFixtures = text.indexOf("- name: Build the apex from its fixtures\n        run: npm run build:fixtures\n        env:\n          PUBLIC_THINGS: ${{ github.workspace }}/content/public-things.json\n");
  assert.ok(apexFixtures !== -1 && apexFixtures < check, "the apex is not rebuilt from fixtures before the check");
  // Every other build of a dist, and every check that wants the production apex, comes first.
  assert.ok(apexFixtures > text.indexOf("run: npm run build:fixtures\n        working-directory: sites/wiki"));
  assert.ok(apexFixtures > text.lastIndexOf("sites/apex/lychee.toml"));
  assert.match(text.slice(check), /working-directory: \.\s*$/m);
});

test("the live check of public addresses runs alone in CI, nothing deploys after it, and daily", () => {
  const text = job("public-things-live");
  assert.match(text, /check-public-things\.mjs content\/public-things\.json --live --skip-own-site/);
  assert.match(text, /check-public-things\.mjs content\/public-things\.json --expiry-only/);
  assert.match(text, /timeout-minutes:/);
  assert.ok(!/needs:/.test(text));
  assert.ok(!/needs:.*public-things-live/.test(ci.replace(text, "")));
  const daily = readFileSync(new URL("../.github/workflows/public-things.yaml", import.meta.url), "utf8");
  assert.match(daily, /cron: "15 9 \* \* \*"/);
  assert.match(daily, /workflow_dispatch:/);
  assert.match(daily, /check-public-things\.mjs content\/public-things\.json --live/);
  assert.match(daily, /--expiry-only/);
  assert.match(daily, /uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+/);
});

// The look (design/whole-site.md) is one build switch, and what CI tests, previews, photographs and deploys is what goes live:
// every build of every site has it on. To turn the look off, revert the commit that put LOOK=chart here.
test("every build of every site has LOOK=chart on", () => {
  for (const site of ["apex", "blog", "wiki", "notebooks"]) {
    const scripts = JSON.parse(readFileSync(new URL(`../sites/${site}/package.json`, import.meta.url), "utf8")).scripts;
    for (const name of Object.keys(scripts).filter((n) => /^build(:|$)/.test(n))) assert.match(scripts[name], /^LOOK=chart /, `${site} ${name}`);
  }
});

// The browser tests in parts, and the one check that waits for them.
test("'Browser tests' is one job, and waits for every part", () => {
  assert.equal(ci.split('name: "Browser tests"').length, 2, "two jobs have the required check's name");
  const parts = ci.split("\n").filter((line) => /^  browser-[\w-]+:$/.test(line)).map((line) => line.trim().slice(0, -1));
  assert.deepEqual(parts, BROWSER_PARTS);
  const needs = /needs: \[([^\]]+)\]/.exec(oneJob("browser"))[1].split(", ");
  assert.deepEqual(needs, ["scope", ...BROWSER_PARTS]);
  // always(): a part that fails must reach the verdict, not skip it.
  assert.match(oneJob("browser"), /if: \$\{\{ always\(\) && /);
});

/** The required check's script, run as Actions runs it, with each part's result. */
function verdict(results) {
  const step = oneJob("browser").split("- name: Every part passed\n")[1];
  const script = step.split("run: |\n")[1].replace(/^ {10}/gm, "");
  const env = Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v]));
  return spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" }).status;
}
// The results the check reads, by the name each is given in its env block: one for every part it waits for, and no other.
const RESULTS = [...oneJob("browser").matchAll(/^ {10}([A-Z]+): \$\{\{ needs\.(browser-[\w-]+)\.result \}\}$/gm)].map((m) => [m[1], m[2]]);
const PASSED = Object.fromEntries(RESULTS.map(([name]) => [name, "success"]));

test("the required check passes only if every part succeeded: a failed, cancelled, skipped or missing part fails it", () => {
  assert.deepEqual(RESULTS.map(([, part]) => part), BROWSER_PARTS, "a part is not read by the check");
  assert.ok(oneJob("browser").includes(`for part in ${Object.keys(PASSED).join(" ")}; do`), "the loop does not read them all");
  assert.equal(verdict(PASSED), 0);
  for (const part of Object.keys(PASSED)) {
    for (const result of ["failure", "cancelled", "skipped", ""]) assert.equal(verdict({ ...PASSED, [part]: result }), 1, `${part} ${result || "(no result)"}`);
  }
});

test("the browser parts add no permission, secret or unpinned action", () => {
  assert.equal(ci.split("\npermissions:").length, 2, "the workflow's one permissions block");
  for (const id of [...BROWSER_PARTS, "browser"]) {
    const text = oneJob(id);
    assert.ok(!/permissions:|secrets\./.test(text), id);
    for (const [, action] of text.matchAll(/uses: (\S+)/g)) assert.match(action, /^[\w-]+\/[\w-]+@[0-9a-f]{40}$/, `${id}: ${action}`);
  }
});

// The apex's spec files are dealt out to the shards by shard.mjs. Run as the workflow runs it, the shards together
// must list exactly the tests the whole suite lists: none dropped, none twice.
const apex = oneJob("browser-apex");
const SHARDS = JSON.parse(/shard: (\[[\d, ]+\])/.exec(apex)[1]);
const apexDir = new URL("../sites/apex/", import.meta.url).pathname;

function listed(script, env) {
  const run = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], { cwd: apexDir, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 1 << 28 });
  assert.equal(run.status, 0, run.stderr);
  const json = JSON.parse(run.stdout.slice(run.stdout.indexOf("\n{") + 1 || run.stdout.indexOf("{")));
  const ids = [];
  const walk = (suite, path) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests) ids.push(`[${t.projectName}] ${[...path, spec.title].join(" › ")} (${spec.file}:${spec.line})`);
    for (const child of suite.suites ?? []) walk(child, [...path, child.title]);
  };
  for (const top of json.suites) walk(top, [top.file]);
  return ids.sort();
}

test("the apex's shards together run every test of the whole suite, each once", () => {
  assert.deepEqual(SHARDS, SHARDS.map((_, i) => i + 1));
  assert.match(apex, /SHARDS: \$\{\{ strategy\.job-total \}\}/, "the shard count is the matrix's, not a second number");
  const step = apex.split("- name: Browser tests (this shard's spec files)\n")[1].split("run: |\n")[1].split(/\n {8}env:/)[0].replace(/^ {10}/gm, "");
  assert.ok(step.includes("npx playwright test $files"));
  const list = step.replace("npx playwright test $files", "npx playwright test --list --reporter=json $files");
  const whole = listed("npx playwright test --list --reporter=json", {});
  assert.ok(whole.length > 1000);
  const union = SHARDS.flatMap((shard) => listed(list, { SHARD: String(shard), SHARDS: String(SHARDS.length) }));
  assert.equal(union.length, whole.length, "a test was dropped or run twice");
  assert.deepEqual(union.sort(), whole);
});

test("the shards are balanced by the seconds their spec files took: new tests count too", async () => {
  const { listFiles, split, weigh } = await import("../packages/site-tools/shard.mjs");
  const timings = JSON.parse(readFileSync(new URL("../sites/apex/tests/e2e/timings.json", import.meta.url), "utf8"));
  const run = spawnSync("npx", ["playwright", "test", "--list", "--reporter=json"], { cwd: apexDir, encoding: "utf8", maxBuffer: 1 << 28 });
  const weights = weigh(listFiles(() => run.stdout), timings);
  const seconds = split(weights, SHARDS.length).map((shard) => shard.seconds);
  const mean = seconds.reduce((a, b) => a + b) / seconds.length;
  // Fails when added tests have thrown the split off: `cd sites/apex`, run the whole suite once with
  // `PLAYWRIGHT_JSON_OUTPUT_NAME=/tmp/r.json npx playwright test --reporter=json`, then `node ../../packages/site-tools/shard.mjs --update /tmp/r.json`.
  assert.ok(Math.max(...seconds) <= 1.1 * mean, `the heaviest shard is expected to take ${Math.max(...seconds).toFixed(0)} s, the mean ${mean.toFixed(0)} s: refresh tests/e2e/timings.json`);
});
