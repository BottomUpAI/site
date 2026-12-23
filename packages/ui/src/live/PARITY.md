# Parity rules for the live snapshot contract

`schema.json` and `rules.json` are checked by two validators: `check.ts` here, which runs in CI and on home, and the gate in plan 2, which is Python on the house server. Both validators must give the same pass or fail on every file in `tests/live/fixtures/`. The problem messages don't have to match word for word. These are the rules that the JSON files don't spell out. Each one is numbered, both validators implement all of them, and `check.ts` cites them as (P*n*).

1. **Fixtures.** Every fixture, good or bad, names its own feed in its top-level `feed`, and the runner takes the feed from there. A bad fixture's top-level `$expect` holds a substring of the expected problem. The runner removes `$expect` before it checks the file. A good fixture passes, and a bad one fails.
2. **Own keys only.** A key is known only if it is an own property of the schema's `properties`. In TypeScript that means `Object.hasOwn`, never `in` or a bare index. `constructor`, `toString`, `__proto__` and the other inherited names are unknown keys, like any other unknown key.
3. **Integers.**
   - A boolean is never an integer. In Python, `isinstance(True, int)` is true, so test for `bool` first.
   - A number written with a fraction or an exponent (`1.0`, `1e3`) is refused, even when its value is whole. Python refuses it because `json` reads it as a float. TypeScript reads the text, because `JSON.parse` can't tell `1.0` from `1` (`numberProblems`, `checkText`). Every number in every feed is an integer.
4. **Formats exempt from patterns, not from words.** A string that a `format` at its place in the schema accepts skips the `patterns`. That includes a format reached through `anyOf`. The `words` still apply to it.
5. **Raw and NFKC, both.** The never-list (patterns, words and private terms) reads each string twice: as written, and after Unicode NFKC normalization (`s.normalize("NFKC")` in JavaScript, `unicodedata.normalize("NFKC", s)` in Python). A string is refused if either form hits.
   - NFKC catches lookalikes. The Kelvin sign in `"\u212Aid"` reads as `K`, so the string is refused as "kid", and fullwidth digits read as ASCII digits.
   - The raw form catches what NFKC would hide. In `"wife\u0301"`, NFKC composes `e` and the combining accent into `é`, but the published text still shows "wife".
   - The schema's `maxLength` and `pattern` read the string as written.
   - Since P16 allows only ASCII and eight punctuation marks, this rule and P14 are backstops.
   - Node and Python may ship different Unicode versions. Where they differ on a string the fixtures cover, the fixtures settle it: the gate must give each fixture's result whatever its Unicode tables say. Every fixture is written in ASCII, with `\u` escapes for anything else.
6. **ASCII regexes.**
   - Every regex is compiled ASCII-only: JavaScript without the `u` flag, Python with `re.ASCII`. So `\w`, `\d` and `\b` are ASCII.
   - The `i` flag is `re.IGNORECASE`. Each matching pattern gets the `g` flag in JavaScript, and `finditer` in Python.
   - Patterns never use `$`, because Python's `$` also matches before a final `\n`. An end is written `(?![\s\S])`.
   - Schema `pattern`s are searched (`re.search`), as JSON Schema does. They don't use `\s` or `\w`. A URL's characters are `[!-~]`.
   - So `"éson"` is refused as "son", because `é` is not an ASCII word character.
7. **Words.**
   - A word is matched case-insensitively as a whole word. If the word starts with a word character, add `(?<!\w)` before it. If it ends with one, add `(?:e?s)?(?!\w)` after it, which allows a plural in `s` or `es` (kids, applications, appointments).
   - A word that starts or ends with something else gets no guard on that side. So `$` refuses any `$`, and `dr.` refuses "Dr. Smith" but not "addr.".
   - Private terms (`extra.words` here, `private-terms.txt` in plan 2) are matched the same way. They are reported without repeating the term.
8. **Excused hosts.** A match of the pattern named `hostname` counts only when its last label, in lower case, is in `tlds`, so `Node.js`, `nn.Linear` and `README.md` pass. A match that counts is still excused when the whole match is an allowed host. A match of the pattern named `url` is excused when its group 1 (the authority) is exactly an allowed host, so a port or user part is refused. No other pattern is ever excused, so an email at an allowed host is still refused. `*.x` in `allowedHosts` means any host ending in `.x`. Hosts are compared in lower case.
9. **Formats.** Python must match dates with `re.fullmatch` (or end the regex with `(?![\s\S])`), never `re.match` with `$`, because `$` also matches before a final `\n`. `date` is a real calendar `YYYY-MM-DD`, so `2026-02-30` fails. `date-time` is `YYYY-MM-DDTHH:MM:SS`, with an optional fraction of 1 to 9 digits, ending in `Z`, and it must be a real instant: hour under 24, minutes and seconds under 60, no leap second.
10. **The future.** Any `date-time` more than 5 minutes after the validator's clock is refused (`FUTURE_MINUTES`).
11. **Forbidden keys.** The names in `keys` are refused as key names anywhere, compared case-insensitively. The only exception is `version` at the top level.
12. **Nothing is echoed.** Problem lines land in logs and CI output, so they never repeat a value from the snapshot.
    - An enum problem lists the schema's own allowed values and leaves out the value given.
    - A key is named only when the schema knows it. An unknown key, forbidden or not, always appears as `(key #n)`, where n is its 0-based place among its object's keys after `$expect` is removed. Paths below it use the same form. A forbidden key is reported by its lower-case list name (`forbidden key "answer"`).
    - Bad JSON is reported as `not valid JSON`, without the parser's excerpt.
    - A private term is reported as `refused private term`.
13. **Ordering.** `council.days` is written oldest first. No validator checks this, because the subset can't express it, so the writer must sort the days.
14. **No invisible characters.** A string that holds any code point in `invisible` in `rules.json` is refused, wherever it is, including in date-times and enum values. The ranges are inclusive and written in hex. They are the control characters (Cc) and the Default_Ignorable_Code_Point property:

    ```
    0000–001F  007F–009F  00AD  034F  061C  115F–1160  17B4–17B5  180B–180F
    200B–200F  202A–202E  2060–206F  3164  FE00–FE0F  FEFF  FFA0  FFF0–FFF8
    1BCA0–1BCA3  1D173–1D17A  E0000–E0FFF
    ```

    Checked on Dec 21, 2026: these ranges match `/\p{Default_Ignorable_Code_Point}|\p{Cc}/u` in Node 26 exactly, over every code point. Python's `unicodedata` has no such property, so the gate reads the ranges from `rules.json`. The check uses the raw string, as written.
15. **TLD list.** `tlds` in `rules.json` is the list rule 8 uses. Real house names that would escape it (a bare name, or a private suffix) belong in plan 2's private terms.
16. **Allowed characters (the first screening rule).** Every string in a snapshot may contain only the code points in `allowed` in `rules.json`. The ranges are inclusive hex.
    - The ranges are printable ASCII (U+0020–U+007E) plus eight marks: ’ ‘ “ ” – — … · (U+2019 U+2018 U+201C U+201D U+2013 U+2014 U+2026 U+00B7).
    - The authorship glyphs ✎ and ◆ are left out on purpose, so no snapshot text can pass as a turn ("✎ NATE: …"). Home draws them itself.
    - Any other code point refuses the string, with `holds a character outside the allowed set`. That covers combining marks inside a word (`wi\u0301fe`, `10.0\u0301.0.1`), homoglyphs (`wif\u0435`, `nas.l\u0430n`), ideographic stops (`nas\u3002lan`), accents and emoji.
    - The check reads the raw string and comes before the rest of the never-list, which still runs as a backstop (P5, P14).
    - Keys need no such check: an unknown key fails the schema.
17. **No negative numbers.** Every integer in `schema.json` except the top-level `version` (fixed by its `enum`) carries `"minimum": 0`: counts, card readings, light values and `of`, spark samples and the office tallies are never negative. A test in `check.test.ts` walks the schema and fails on an integer without it, and `bad/negative-count.json` holds one fixture.
18. **A turn's `check`.** An item of `council.today` may have a `check`, a string that is exactly one of `passed`, `sent back, then passed` or `held`. It is optional, so an item without it is valid and a feed from before it existed still passes. It is never `null`, never another string and never a different case. The schema's `enum` and `type` state all of this and no extra rule is needed: both validators refuse a value that isn't one of the three, as P12 describes (the problem line lists the allowed values and leaves out the one given). The values are plain ASCII, so P16 allows them. `good/council.json` has an item of each value and two without, and `bad/check-other-value.json`, `bad/check-null.json` and `bad/check-unknown-key.json` hold the refusals.
19. **`maximum`.** An integer in `schema.json` may carry `maximum`. A greater value is refused with `more than <maximum>`, as `minimum` refuses with `less than`. Only `activity` uses it: every integer there but `version` is 0 to 100000, so no epoch time or id can pass as a count. `bad/activity-over-limit.json` holds one fixture.
20. **`activity` has no free text.** Its strings are date-times, dates and fixed names, and its objects are closed.
    - The keys of `now.roles` and `days.roles` are `ROLES` in `core.ts`, and those of `queue.offices` are `OFFICES`. An unknown role is an unknown key (P2, P12). A test compares the schema with both lists.
    - `now`, `queue` and a day's `partial` are optional: absent, never `null`. `now` is absent when no source reported (see 22), and `queue` when the queue couldn't be read. A reading that is only old keeps its own `at`.
    - `hours` (at most 24) and `days` (at most 400) are written oldest first, with an entry for every hour and day known, zeros included. No validator checks this, as in P13. Home draws only the entries given, so a missing one is never shown as zero.
21. **`activity.queue.days`.** `queue` may carry `days`, an array of at most 31 closed objects `{date, filed, finished}`: a real date (P9) and two integers, 0 to 100000 (P17, P19), all three required. It is counts only, with no text, and it is optional: absent, never `null`, so an activity feed from before it existed still passes. It is written oldest first and ends with today's New York day, with a row for every day known, zeros included. No validator checks the order or the end (as in P13 and P20); the page draws only the rows given. `good/activity.json` and `bad/queue-days-{bad-date,negative,extra-key,32-rows,null}.json` hold the cases.
22. **`activity.now.missing`.** `now` may carry `missing`, an array of one or two unique strings, each exactly `the laptop` or `the server`. It names the sources that did not report: the laptop is the Mac's transcript report, old or absent; the server is the publisher's own readings, which could not be taken. `total` and `roles` count only what reported, so a silent source is never counted as 0 and a page must not draw it as "no agents working". It is optional: absent means every source reported, never `null`, never an empty array (a validator refuses both), never another word (and no role word). `now` itself stays absent when no source reported. `now.at` is the publisher's own clock: the time of the freshest reading, not the Mac's. The schema's `minItems`, `maxItems`, `uniqueItems` and `enum` state all of this; a validator that lacks `minItems` or `uniqueItems` must add them, as the one in `check.ts` does. A test compares the enum with `MISSING` in `core.ts`. `good/activity-missing-laptop.json`, `good/activity-missing-both.json` and `bad/activity-missing-{empty,duplicate,unknown,role,not-array,null}.json` hold the cases.
