#!/usr/bin/env bash
# Starts a post: creates src/content/posts/<date>-<slug>.md with its front
# matter and placeholders for Nathan to replace. Writes none of the post.
#
#   npm run post -- <slug> [YYYY-MM-DD]     (the date defaults to today)
#
# The post's address will be /YYYY/MM/DD/<slug>/. Refuses a slug that isn't
# lowercase letters, digits and hyphens, a date that isn't one, and a post that
# already exists.
set -euo pipefail

cd "$(dirname "$0")/.."
slug=${1:-}
date=${2:-$(date +%Y-%m-%d)}

[[ -n $slug ]] || { echo "usage: npm run post -- <slug> [YYYY-MM-DD]" >&2; exit 2; }
[[ $slug =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "new-post: the slug must be lowercase letters, digits and hyphens: $slug" >&2; exit 1; }
[[ $date =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "new-post: the date must look like 2026-12-05: $date" >&2; exit 1; }

file="${POSTS_DIR:-src/content/posts}/$date-$slug.md"
[[ ! -e $file ]] || { echo "new-post: $file already exists" >&2; exit 1; }

mkdir -p "$(dirname "$file")"
cat >"$file" <<POST
---
title: "[[WRITE: title]]"
date: $date
---

[[WRITE: the post]]
POST
echo "$file"
