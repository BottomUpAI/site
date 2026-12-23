#!/usr/bin/env bash
# Uploads ./dist to a site's bucket and invalidates CloudFront.
#
#   SITE_URL=https://… SITE_BUCKET=… SITE_DISTRIBUTION_ID=… deploy.sh [--dryrun]
#   (run in the site's directory)
#
# SITE_URL is the address the bucket serves. The upload deletes whatever isn't
# in dist/, so a build of a different site must never reach this bucket: the
# address dist/ was built for (its home page's canonical link) has to match.
#
# Two passes, because the files differ in how long they may be cached:
#   1. _astro/ holds content-hashed assets: cache for a year, never revalidate.
#   2. Everything else (HTML, favicon, …) must revalidate on every request, and
#      files no longer in dist/ are deleted.
# live/ holds the dashboard's snapshots, written by the house's publisher (plan
# 2's writer owns that prefix), never by a build. Every deleting sync excludes
# it, so a deploy can't blank the dashboard.
# --dryrun lists what would change and stops before the invalidation.
set -euo pipefail

: "${SITE_BUCKET:?SITE_BUCKET is required}"
: "${SITE_DISTRIBUTION_ID:?SITE_DISTRIBUTION_ID is required}"
: "${SITE_URL:?SITE_URL is required}"

dryrun=()
if [[ ${1:-} == --dryrun ]]; then
  dryrun=(--dryrun)
fi

[[ -f dist/index.html && -f dist/404.html ]] || { echo "deploy: dist/ is not a complete build" >&2; exit 1; }

host() {
  sed -E 's#^[a-z]+://##; s#[/?\#].*$##' <<<"$1"
}
canonical=$(grep -oE '<link[^>]*rel="canonical"[^>]*>' dist/index.html | grep -oE 'href="[^"]*"' | head -n 1 | sed 's/^href="//; s/"$//' || true)
[[ -n $canonical ]] || { echo "deploy: dist/index.html has no canonical address" >&2; exit 1; }
[[ $(host "$canonical") == "$(host "$SITE_URL")" ]] || {
  echo "deploy: dist/ is a build of $(host "$canonical"), not $(host "$SITE_URL")" >&2
  exit 1
}

# ${dryrun[@]+…} expands to nothing for an empty array; plain "${dryrun[@]}"
# is an unbound-variable error under set -u in bash 3.2 (macOS).
aws s3 sync dist "s3://$SITE_BUCKET" ${dryrun[@]+"${dryrun[@]}"} \
  --exclude "*" --include "_astro/*" \
  --cache-control "public, max-age=31536000, immutable"

aws s3 sync dist "s3://$SITE_BUCKET" ${dryrun[@]+"${dryrun[@]}"} \
  --exclude "_astro/*" --exclude "*.txt" --exclude "*.md" --delete \
  --exclude "live/*" \
  --cache-control "public, max-age=0, must-revalidate"

# Text exports (/about.md and /about.txt), as text/plain so browsers show them
# instead of downloading, with a charset (S3's guess has none, which garbles UTF-8).
aws s3 sync dist "s3://$SITE_BUCKET" ${dryrun[@]+"${dryrun[@]}"} \
  --exclude "*" --include "*.txt" --include "*.md" --delete \
  --exclude "live/*" \
  --content-type "text/plain; charset=utf-8" \
  --cache-control "public, max-age=0, must-revalidate"

if [[ ${#dryrun[@]} -gt 0 ]]; then
  echo "dry run: no invalidation"
  exit 0
fi

id=$(aws cloudfront create-invalidation --distribution-id "$SITE_DISTRIBUTION_ID" --paths "/*" \
  --query Invalidation.Id --output text)
echo "invalidation $id"
aws cloudfront wait invalidation-completed --distribution-id "$SITE_DISTRIBUTION_ID" --id "$id"
