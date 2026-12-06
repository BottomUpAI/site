#!/usr/bin/env bash
# Starts a page: creates src/content/pages/<slug>.md with its front matter and
# placeholders for Nathan to replace. Writes none of the page.
#
#   npm run page -- <slug>
#
# The page's address will be /<slug>/, whatever its title becomes. Refuses a
# slug that isn't lowercase letters, digits and hyphens, one the site uses
# itself, and a page that already exists.
set -euo pipefail

cd "$(dirname "$0")/.."
slug=${1:-}

[[ -n $slug ]] || { echo "usage: npm run page -- <slug>" >&2; exit 2; }
[[ $slug =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "new-page: the slug must be lowercase letters, digits and hyphens: $slug" >&2; exit 1; }
[[ $slug != 404 ]] || { echo "new-page: this name is used by the site: $slug" >&2; exit 1; }

file="${PAGES_DIR:-src/content/pages}/$slug.md"
[[ ! -e $file ]] || { echo "new-page: $file already exists" >&2; exit 1; }

mkdir -p "$(dirname "$file")"
cat >"$file" <<PAGE
---
title: "[[WRITE: title]]"
---

[[WRITE: the page]]
PAGE
echo "$file"
