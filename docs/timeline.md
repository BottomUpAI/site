# The timeline

One list of dated, tagged entries is the record of finished work. The apex
site shows all of it at `/timeline/`, About lists its `ai-safety` entries,
`/timeline.json` serves it to the résumé and other readers, and blog posts
embed named views of it.

## Files

| Path | What it is |
|---|---|
| `content/timeline/entries.json` | Every public entry, oldest first. Data, not guarded: agents change it by PR. |
| `content/timeline/views/<name>.json` | Named views for blog embeds (`<!-- timeline: <name> -->`). |
| `sites/apex/src/content/pages/timeline/<id>.md` | His own words for an entry (✎). His only: the authorship guard covers the folder. |
| `packages/ui/src/timeline/schema.ts` | The shapes: entries, files, views and dates, and `formatDate`. |
| `packages/ui/src/timeline/load.ts` | Reading: `loadEntries`, `loadView`, `loadPrivate`, `halfYearGrid`. |
| `packages/ui/src/timeline/scale.ts` | Placing entries on the calendar: `yearRows`, `monthCounts`, `yearCounts`, `cardText`. |
| `packages/ui/src/timeline/cli.ts` | The checker agents and boot-camp run. |
| `sites/apex/src/pages/timeline/index.astro`, `sites/apex/src/components/TimelineGrid.astro`, `packages/ui/src/styles/timeline.css` | The `/timeline/` page. |

`TIMELINE_DIR` and `HIS_TIMELINE_DIR` point the loader at other folders (the
apex `build:fixtures` script uses them).

## An entry

```json
{
  "id": "a-stable-slug",
  "date": { "year": 2026, "month": 10, "day": 16 },
  "end": { "year": 2026, "month": 11 },
  "kind": "course",
  "title": "The title, kept short",
  "href": "https://example.org/the-thing",
  "description": "What it was, in the compiling agent's words.",
  "author": "Claude",
  "source": [{ "name": "owner/repo", "detail": "README and git log" }],
  "tags": ["ai-safety", "learning"]
}
```

- `id` is a kebab-case slug and never changes once chosen: his ✎ files,
  boot-camp's `check_record.py` and the résumé key on it.
- `date` (and the optional `end`) carry their own precision: a year, a month or
  a day. `"approx": true` marks a date the source gives only roughly; it shows
  as "about". Nothing is shown more precisely than the file states it.
- `kind` is one of `KINDS` in `schema.ts`. `href` is https only.
- `author` must be an agent (`voiceOf` in `packages/ui/src/authorship/agents.ts`).
  A person's name fails the check: every description in this file is an
  agent's words.
- `source` says where the entry came from. It is shown as text, never linked.
- Entries are sorted by start date, and ids are unique.

## Tags

`ai-safety`, `day-job`, `infra`, `learning`, `research` (`TAGS` in
`schema.ts`). Adding one is a one-line PR there. About shows the `ai-safety`
entries; views select by tag.

## Views

A view (`content/timeline/views/<name>.json`) has a title, a `note` saying who
compiled the entries and from what, eras by year, and `select`: the tags it
takes and an optional `through` date. A post embeds it with
`<!-- timeline: <name> -->`.

## His words (✎)

His file `sites/apex/src/content/pages/timeline/<id>.md` replaces the entry's
description wherever it is shown, and only those words are marked his (✎ NATHAN,
`data-voice="me"`): on `/timeline/`, on About and its copies, in
`/timeline.json` (`"voice": "me"` and `words`) and in blog embeds. The entry
itself stays the compiling agent's: its date, title, tags and sources are the
agent's words, so the About row and the `/timeline/` card keep ◆ and the
agent's name and edge, and his words sit inside as a block with their own
✎ NATHAN label and green edge. In `/about.md` and `/about.txt` the ✎ comes after
the title, right before his words: `- 2026-09: Title - ✎ his words`. Only he
writes these files; agents cannot create or change them (the guard's
`GUARDED` list and autopublish's `CONTENT`). A file named `_…` is a template
and is skipped; a file whose name is no public entry's id fails the build.

Likewise a ✎ description inside a blog embed renders as his (`data-voice="me"`),
though the embed as a whole sits in the ◆ turn "Compiled by Claude": his words
are shown as his wherever they appear, and nothing else is.

## Private entries

Private entries live only in boot-camp, in `record/timeline-private.json`,
with `"visibility": "private"` on each. They never enter this repo: the build
fails on any private entry in `entries.json`. Boot-camp checks its file with
`cli.ts check <file> --private --against content/timeline/entries.json`.

## The `/timeline/` page

Unlabeled apart from its title, in the look of the days page's squares: a row a year, newest
first and each fainter with age; a lead cell for entries dated only to the
year, then twelve months. Each entry is a square where it starts, a link when
it has `href`. Hovering, focusing or tapping a square shows its card: ◆ and the
agent that compiled it, the date, the title, the words (his marked ✎ NATHAN in
their own block), the tags and the sources. Squares are one color whatever the voice; voice shows only in the
card. No years, months or key are visible; the page's `<h1>`, "Timeline", is its title, set as on every page (it was screen-reader only until the tablet pass, Dec 25: a page with no title was one of what he saw on the iPad).

Every entry is a square and its card in the page's HTML, about 0.65 KB each
(markup, ids and the date and title in the square's name are about 0.4 KB;
the card's text the rest). The page's HTML budget (`sites/apex/budgets.json`)
allows 6 KB for the page and 0.7 KB an entry, 200 KB: room for about 275
entries, with the page's total (fonts and CSS included) at 380 KB, about the
front page's. When the timeline nears that, raise the budget by 0.7 KB an
entry, or slim the card's markup first.

## How an agent adds an entry

1. Add the entry to `content/timeline/entries.json` in date order, with
   `author` set to itself, a new permanent `id`, at least one tag, and a
   `source`. Write no words for him.
2. Run `node packages/ui/src/timeline/cli.ts check content/timeline/entries.json`;
   it must pass.
3. Open a PR. He can claim the entry later by writing its ✎ file.
