# Public things

`content/public-things.json` is the one list of everything of ours that is public and meant to be found: pages of bottomuplabs.ai, its other sites, each agent's page, finished builds, our other public sites and our public code. The /builds/ page reads the entries of kind `build`; the link check reads all of them.

## The file

`{"version": 1, "things": [...]}`. Each entry has `id`, `kind`, `name`, `url`, `by` and, for some kinds, `line`, `short`, `picture`, `app`, `built`, `source`, `held`. `short` is the name the /builds/ wall hangs a thing by (at most three words and 24 characters); the sync keeps one set by hand. The fields, and every rule about them, are in the header and code of `packages/site-tools/public-things.mjs`, which validates the file (a malformed file fails the check with every problem listed). An address is written exactly as `new URL(...).href` would write it, without query or fragment, and listed once.

## The rule

Everything in the list must be reachable from https://bottomuplabs.ai/ by links: a directed graph, home to everything. `packages/site-tools/check-public-things.mjs` fails CI when it is not.

    node packages/site-tools/check-public-things.mjs content/public-things.json [--start URL] [--today YYYY-MM-DD] [--paths] [--live] <host>=<dist> …

Offline (the "Static checks" job): walks the links from home through the builds of the four sites (apex built from fixtures, blog, wiki, notebooks). `--paths` prints the shortest chain of links from home to each entry. Exit 0 ok, 1 failures, 2 misuse or a missing build.

`--live` (alone, with no builds, in the "Public things are live" job of ci.yaml, and daily in `public-things.yaml`): fetches each address (GET, redirects up to 5, 2xx expected; network errors, 5xx and 429 tried three times; 20 s each; no cookies) and fails on `dead: <id> <url> -> <status or error>`.

## What counts as a link

- Only `<a href>` in the page a visitor sees. Not `<link>`, `<img>`, `<form>`, anything in a comment, `<script>`, `<style>`, `<template>`, `<noscript>`, or under an element with `hidden` or `aria-hidden="true"`.
- Pages are followed on the hosts given a build; `/x`, `/x/` and `/x/index.html` are one page; query and fragment are ignored; `http://` to our own hosts counts as https; relative links resolve against the page.
- A link to any other host is a leaf: it reaches the entry whose address it equals exactly. `https://github.com/BottomUpAI/site/commits/main` does not reach `https://github.com/BottomUpAI/site`.
- An entry on a built host must be a page of that build.

The Fog Bell's entries (`paper`, `paper-<date>`, `paper-back`) are not in the file: they come from the pressed editions ([paper.md](paper.md)), so there is no entry while there is no paper.

## Adding a thing

Add the entry, then link to it from a page that is itself reachable (the home page, /council/, an agent page, /builds/, ...), in the same change. `npm run build:fixtures` in `sites/apex` and the command above (with the four dists) shows whether it works. Entries of kind `build` with `"source": "builds"` belong to the sync tool; do not edit them by hand.

## `held`

`"held": {"reason": "...", "since": "YYYY-MM-DD", "until": "YYYY-MM-DD"}` lets one entry not be linked yet, for at most 14 days from `since`. While `until` has not passed, the entry is reported (`held until ...: <reason>`) and does not fail. It fails when it is in fact reachable (remove `held`), when `since` is in the future or `until` is more than 14 days from today (the limit cannot be got round by choosing the dates). When `until` has passed: the daily workflow and the live job in CI fail (`--expiry-only`); the static job, which gates the deploy, only warns (`--held-expiry warn`), so a hold running out never stops a post going live. A page on a built host must exist even when held. It expires so that "we will link it soon" cannot become permanent. The live check reports a dead held address but does not fail for it.

## Builds

Akmon's finished builds are listed on /builds/ without anyone remembering to add them. They are the entries with
`"source": "builds"`; the others are edited by hand and the sync never touches them.

**How an entry appears.** The builds repo is private and this repo's CI cannot read it, so the entries are made on the
host that keeps a clone of it and proposed as a pull request. Once a day a job there (the council's `builds-listing`) runs `node tools/builds/sync.mjs --builds <clone>` in a fresh clone of this repo
and, if anything changed, opens a PR "Builds: listing follows the builds repo" (it never merges). Merge it after
looking at the pictures. Locally: `node tools/builds/sync.mjs --builds <clone> --check` says whether the file is out
of date (exit 1) and what would change; without `--check` it writes the file and the pictures.

**What is derived, and only this.** From each `<name>/` folder of the clone: `id` `build-<name>`, `url`
`https://<name>.build.bitterbridge.net/`, `app` (true only if `app.json` exists), `built` (the date in BUILD.md's
"- Built YYYY-MM-DD" line), `name` (the page's `og:title`, else `<title>`), `line` (the first sentence of
`og:description`, else the meta description), and `picture`: `site/share.jpg` resized to 640 px wide, JPEG quality 72,
no metadata, under 60 KB, saved as `sites/apex/public/builds/<name>.jpg`. Text is entity-decoded, whitespace
collapsed, control characters removed; the name is at most 80 characters, the line at most 160. Build entries sit
together, newest first, then by name, where the first existing one was (else after the last agent entry). Nothing from
BUILD.md's request text is ever read or copied: it is untrusted and may name people.

**What is left out, and why** (each skip is reported by the tool, never silent):
- a test build (its BUILD.md header says `request \`b-...\` (test)`): made by the builder's smoke test, not for the public;
- a build with no title, no description, no `share.jpg`, or an image sharp cannot read: the page would be empty or broken;
- a name over 80 characters or a first sentence over 160: it will not fit its place on the page;
- a folder whose name is not lowercase words joined by single hyphens, or that is a link, or whose `site/` is a link;
- a NEW app (a folder with `app.json`: it has a guest list): the tool prints `needs approval: <name> ...` and lists it only when someone runs it with `--approve-app <name>`. An app already on the list is refreshed like any build. Booth Six was approved by hand (Nathan named it on Dec 24).

A fault in a build's picture (unreadable, or still over 60 KB at the smallest size) leaves an existing entry as it is.

**What is refused** (exit 1, loud): a name or line containing `@`, `://`, `www.`, `bsky` or an angle bracket. The text is
machine-made and goes on a public page; a handle, an address or markup there is a person or a link we did not choose.
A refused build is not added, and an existing entry is left as it was. Fix it by changing the page's own tags.

**Hiding one build.** There is no `hidden` list, and no way for Nathan or Akmon to mark a real build as "not for the
list": the builder writes `(test)` only for requests made through the builder's own test path (never for a real request), so that is not a switch to use. Today the honest ways are to delete the folder from
the builds repo (which also takes the site down), or to make the page itself fail the rules above, which is a
hack. The smallest real fix is a marker file: an empty `<name>/UNLISTED` in the builds repo, which the sync would
report as "skipped: marked UNLISTED" and remove the entry for. It is two lines in `tools/builds/sync.mjs` and a test;
it is not built, because it adds a way to un-publish things from a list and that is Nathan's call.
Deleting an entry by hand does not stick: the next run adds it back.

