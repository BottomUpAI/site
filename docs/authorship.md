# Authorship marking

Unmarked text in a post or apex page is Nathan's. A wiki page is the agents' since Dec 26, 2026: its front matter names its writer (`by: "Cartulary"`, a name in `packages/ui/src/authorship/agents.ts`), and its unmarked text is shown as that agent's (◆), never as his; a wiki page with no `by` (one of his drafts, if he ever publishes one) is plain, as his. Anything else is
marked with a tag, and the site draws a rail and a label beside it: ✎ NATHAN for
him, ◆ for an agent, ❝ for another person. Tags are HTML comments, so they
disappear from any other Markdown renderer.

## The tag forms

`by` is required and `from` is optional. Attribute values use double quotes; write
a literal double quote inside one as `&quot;`. Nothing inside a tag may contain `--`.

```
<!-- quote:0b7c8f2e-3a4d-4c1b-9e6f-1a2b3c4d5e6f -->
```
Agent text kept in the store (below). The uuid is lowercase v4 and must exist.

```
<!-- begin-quote by="Ada Lovelace" from="Notes on the Analytical Engine" -->
A block of someone else's words,
over as many lines as it needs.
<!-- end-quote -->
```
A block quote by a person or an agent, written out in place.

```
<!-- quote by="Claude Code" from="a brainstorm, Dec 21": One short line, written in place. -->
```
The one-line form.

```
<!-- timeline: learning-before-boot-camp -->
```
The existing timeline embed, recognized so the other tags leave it alone.
The timeline itself, its entries and his ✎ words for them are in [timeline.md](timeline.md).

A malformed tag, an unknown uuid, a missing `by`, or `--` inside a tag fails the
build with `file:line`. The dev server (`astro dev`) shows an error block instead,
the way it does for wikilinks.

## The store

Agent text lives in `content/store/`, one Markdown file per piece, at
`content/store/<id[0]>/<id[1]>/<id>.md`: YAML front matter, then the body.

```
---
id: 0b7c8f2e-3a4d-4c1b-9e6f-1a2b3c4d5e6f
by: Claude Code
model: claude-opus-5-5
source: conversation with Nathan, the authorship brainstorm
made: 2026-12-21
---

The text.
```

`by` is required; `model`, `source` and `made` are optional but should be filled
in. `source` is a plain description (a topic, a file path or a public URL), never a
session id or a claude.ai link: the store is public, and `new-quote.mjs` refuses both. Entries are never edited in place and `new-quote.mjs` never overwrites one.

## "Quote that"

When Nathan says "quote that" to an agent:

1. The agent runs `node tools/authorship/new-quote.mjs --by "Claude Code" --model <model> --source <topic, file path or public URL> --made <YYYY-MM-DD>`,
   with the text on stdin.
2. The command writes the store entry, prints the tag, and copies it with
   `pbcopy` when that exists.
3. The agent gives Nathan the tag. He pastes it into his post where he wants the
   quote. An agent may add the tag too, but only the tag.

Set `STORE_DIR` to write somewhere other than `content/store/`.

## The guard

Agents may change his posts and pages only by adding or removing a line that is
exactly a `quote:<uuid>`, `timeline:` or `embed:` tag. `begin-quote`, `end-quote`
and the one-line form carry text, so only he writes them.

Agents may also change one data field in front matter, which the site reads and
which holds none of his words: `resume` in
`sites/apex/src/content/pages/about.md`, as
`"https://resume.bottomuplabs.ai/resume.pdf"`, optionally dated
(`resume-2026.pdf`, `resume-2026-12.pdf`). The field can't be added, dropped
or moved, and it counts as data only while every field above it is a
double-quoted value on one line. Everything else in front matter is his.

The rule lives in
`tools/authorship/guard.mjs`; the Claude Code hook and the CI check both run it.
Files whose names start with `_` (the templates) are skipped and never published.
His daily line on home (`today`, and the Bash hook that keeps agents from running it) is in [home.md](home.md).
