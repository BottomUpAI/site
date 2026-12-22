#!/usr/bin/env bash
# today: Nathan's line for the day on bottomuplabs.ai. He types it himself,
# usually as `! today "…"` in Claude Code. No agent runs this command; a
# PreToolUse hook (tools/authorship/today-guard.mjs) refuses any that tries.
#
#   today "a line"   save the day's line, exactly as typed plus a newline
#   today ""         delete the day's line
#   today            print the day's line, if there is one
#
# The line goes to sites/apex/src/content/pages/lines/YYYY-MM-DD.md in the
# checkout this script lives in (found through symlinks, so ~/.local/bin/today
# works), named for New York's date. It never commits: autopublish carries the
# file. For the tests only, TODAY_TEST=1 with TODAY_DATE=YYYY-MM-DD names
# another day; without TODAY_TEST=1, TODAY_DATE is ignored.
set -euo pipefail

refuse() {
  printf 'today: %s\n' "$1" >&2
  exit 1
}

# The script's real path, following symlinks one hop at a time (macOS's bash
# and readlink have no -f).
self="${BASH_SOURCE[0]}"
while [ -L "$self" ]; do
  target="$(readlink "$self")"
  case "$target" in
    /*) self="$target" ;;
    *) self="$(dirname "$self")/$target" ;;
  esac
done
root="$(git -C "$(dirname "$self")" rev-parse --show-toplevel 2>/dev/null)" || refuse "can't find the site checkout this script lives in"

if [ "${TODAY_TEST:-}" = "1" ] && [ -n "${TODAY_DATE:-}" ]; then
  date="$TODAY_DATE"
else
  date="$(TZ=America/New_York date +%F)"
fi
# A real calendar date only: BSD date rolls 2026-02-30 over to March and GNU
# date refuses it, so the round trip must give back the same text.
real=""
if [[ "$date" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  real="$(date -j -f %Y-%m-%d "$date" +%F 2>/dev/null || date -d "$date" +%F 2>/dev/null || true)"
fi
[ -n "$real" ] && [ "$real" = "$date" ] || refuse "\"$date\" is not a real date (YYYY-MM-DD)"

dir="$root/sites/apex/src/content/pages/lines"
file="$dir/$date.md"

if [ "$#" -eq 0 ]; then
  [ -f "$file" ] && cat "$file"
  exit 0
fi
[ "$#" -eq 1 ] || refuse "one line only: put it in quotes, today \"…\""

line="$1"
case "$line" in
  *$'\n'* | *$'\r'*) refuse "the line must be one line, with no line breaks" ;;
esac
branch="$(git -C "$root" symbolic-ref --short -q HEAD || true)"
[ "$branch" = "main" ] || refuse "the checkout at $root is on ${branch:-a detached HEAD}, not main"

if [ -z "$line" ]; then
  rm -f "$file"
  exit 0
fi
[[ "$line" =~ [^[:space:]] ]] || refuse "the line is empty; to delete the day's line, use today \"\""

mkdir -p "$dir"
tmp="$(mktemp "$dir/.today.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
printf '%s\n' "$line" >"$tmp"
chmod 644 "$tmp"
mv "$tmp" "$file"
trap - EXIT
