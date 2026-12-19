#!/usr/bin/env bash
# Says whether a change touches nothing but Nathan's writing and day records.
#
#   printf '%s\n' <changed files> | content-only.sh
#
# Prints "true" if there is at least one file and every one is a post, a wiki
# page, a day record or the learning feed; otherwise "false". CI uses it to skip the browser
# tests and Lighthouse, which run on fixtures and so cannot change with these
# files. Anything it does not recognise, an empty list included, is "false":
# when in doubt, everything runs.
set -euo pipefail

seen=false
while IFS= read -r file; do
  [[ -n $file ]] || continue
  seen=true
  case $file in
    sites/blog/src/content/posts/*/* | sites/wiki/src/content/pages/*/* | sites/blog/src/content/days/*/*) echo false; exit 0 ;;
    sites/blog/src/content/posts/*.md | sites/wiki/src/content/pages/*.md | sites/blog/src/content/days/*.json) ;;
    sites/apex/src/data/learning/feed.json) ;;
    *) echo false; exit 0 ;;
  esac
done
$seen && echo true || echo false
