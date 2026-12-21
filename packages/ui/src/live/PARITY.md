# Parity rules for the live snapshot contract

`schema.json` and `rules.json` are checked by two validators: `check.ts` here, which runs in CI and on home, and the gate in plan 2, which is Python on the house server. Both validators must give the same pass or fail on every file in `tests/live/fixtures/`. The problem messages don't have to match word for word. These are the rules that the JSON files don't spell out. Each one is numbered, both validators implement all of them, and `check.ts` cites them as (P*n*).

1. **Fixtures.** Every fixture, good or bad, names its own feed in its top-level `feed`, and the runner takes the feed from there. A bad fixture's top-level `$expect` holds a substring of the expected problem. The runner removes `$expect` before it checks the file. A good fixture passes, and a bad one fails.
2. **Own keys only.** A key is known only if it is an own property of the schema's `properties`. In TypeScript that means `Object.hasOwn`, never `in` or a bare index. `constructor`, `toString`, `__proto__` and the other inherited names are unknown keys, like any other unknown key.
3. **Integers.**
   - A boolean is never an integer. In Python, `isinstance(True, int)` is true, so test for `bool` first.
   - A number written with a fraction or an exponent (`1.0`, `1e3`) is refused, even when its value is whole. Python refuses it because `json` reads it as a float. TypeScript reads the text, because `JSON.parse` can't tell `1.0` from `1` (`numberProblems`, `checkText`). Every number in every feed is an integer.
4. **Formats exempt from patterns, not from words.** A string that a `format` at its place in the schema accepts skips the `patterns`. That includes a format reached through `anyOf`. The `words` still apply to it.
5. **NFKC first.** The never-list (patterns, words and private terms) reads each string after Unicode NFKC normalization. JavaScript does this with `s.normalize("NFKC")`, and Python with `unicodedata.normalize("NFKC", s)`. The Kelvin sign in `"\u212Aid"` reads as `K`, so the string is refused as "kid". Fullwidth digits read as ASCII digits. The schema's `maxLength` and `pattern` read the string as written.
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
8. **Excused hosts.** A match of the pattern named `hostname` is excused when the whole match is an allowed host. A match of the pattern named `url` is excused when its group 1 (the authority) is exactly an allowed host, so a port or user part is refused. No other pattern is ever excused, so an email at an allowed host is still refused. `*.x` in `allowedHosts` means any host ending in `.x`. Hosts are compared in lower case.
9. **Formats.** `date` is a real calendar `YYYY-MM-DD`, so `2026-02-30` fails. `date-time` is `YYYY-MM-DDTHH:MM:SS`, with an optional fraction of 1 to 9 digits, ending in `Z`, and it must be a real instant: hour under 24, minutes and seconds under 60, no leap second.
10. **The future.** Any `date-time` more than 5 minutes after the validator's clock is refused (`FUTURE_MINUTES`).
11. **Forbidden keys.** The names in `keys` are refused as key names anywhere, compared case-insensitively. The only exception is `version` at the top level.
12. **Nothing is echoed.** Problem lines land in logs and CI output, so they never repeat a value from the snapshot.
    - An enum problem lists the schema's own allowed values and leaves out the value given.
    - An unknown key is named only when it matches `^[A-Za-z_][\w-]{0,40}$` and the never-list doesn't refuse it. Otherwise it appears as `(key #n)`, where n is its 0-based place among its object's keys.
    - Bad JSON is reported as `not valid JSON`, without the parser's excerpt.
    - A private term is reported as `refused private term`.
13. **Ordering.** `council.days` is written oldest first. No validator checks this, because the subset can't express it, so the writer must sort the days.
