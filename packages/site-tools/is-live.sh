#!/usr/bin/env bash
# Says whether a site is live: prints "true" if the address answers 200, else
# "false" (a refusal, a redirect, an error, or no answer at all). Not being
# live is an answer, not a failure: the exit status is 0 either way.
#
#   is-live.sh https://wiki.bottomuplabs.ai/
#
# A host whose bucket is still empty answers 403. The deploy uses this to tell
# a site that has not launched (nothing is deployed until its first page) from
# one that has (it is deployed whatever it holds, so that unpublishing its last
# page takes the page down).
set -uo pipefail

url="${1:-}"
if [[ $# -ne 1 || ! $url =~ ^https?:// ]]; then
  echo "usage: is-live.sh <http(s) address>" >&2
  exit 2
fi

status=$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 20 --retry 2 "$url" 2>/dev/null) || status=000
if [[ $status == 200 ]]; then echo true; else echo false; fi
