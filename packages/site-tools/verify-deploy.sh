#!/usr/bin/env bash
# Checks that a site is serving exactly what was just built into ./dist.
# Prints "ok <check>" per passing check; exits non-zero on the first failure.
# Run it in the site's directory.
#
#   verify-deploy.sh                                  # the apex, live
#   SITE_URL=https://… verify-deploy.sh               # another site (see below)
#   ORIGIN=http://localhost:4321 verify-deploy.sh     # serve.mjs
#
# What differs between sites, each defaulting to the apex's:
#   VERIFY_PAGES        paths that must return 200         (default "/ /about/ /about")
#   VERIFY_STYLED_PAGE  a page whose stylesheets and fonts
#                       are followed and must all load     (default /about)
#   VERIFY_WWW          whether www.<site> must redirect
#                       to the site: true or false         (default true)
set -euo pipefail

PRODUCTION="${SITE_URL:-https://bottomuplabs.ai}"
PRODUCTION="${PRODUCTION%/}"
ORIGIN="${ORIGIN:-$PRODUCTION}"
ORIGIN="${ORIGIN%/}"
PAGES="${VERIFY_PAGES:-/ /about/ /about}"
STYLED="${VERIFY_STYLED_PAGE:-/about}"
WWW="${VERIFY_WWW:-true}"
[[ $WWW == true || $WWW == false ]] || { echo "verify-deploy: VERIFY_WWW must be true or false" >&2; exit 2; }
# "about" for /about, "all" for /all/, "home" for /.
styled_name=$(sed 's#^/##; s#/$##; s#/#-#g' <<<"$STYLED")
styled_name="${styled_name:-home}"

fail() {
  echo "FAIL $1: $2"
  exit 1
}

ok() {
  echo "ok $1"
}

fetch() {
  curl -sS --max-time 20 "$1"
}

status() {
  curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$1"
}

sha() {
  shasum -a 256 | cut -d' ' -f1
}

for path in $PAGES; do
  code=$(status "$ORIGIN$path")
  [[ $code == 200 ]] || fail "status $path" "$code"
  ok "status $path"
done

# The live home page is byte for byte the one in dist/.
[[ $(fetch "$ORIGIN/" | sha) == $(sha <dist/index.html) ]] || fail home-matches-build "live / differs from dist/index.html"
ok home-matches-build

# Every stylesheet the styled page links, and every font those stylesheets
# use, must load. (The apex's is /about with no slash, which CloudFront rewrites.)
stylesheets=$(fetch "$ORIGIN$STYLED" | grep -o '<link rel="stylesheet" href="[^"]*"' | sed 's/.*href="//; s/"$//' || true)
[[ -n $stylesheets ]] || fail "$styled_name-stylesheets" "no stylesheets linked from $STYLED"
fonts=""
for css in $stylesheets; do
  [[ $css == /* ]] || fail "$styled_name-stylesheets" "href not root-absolute: '$css'"
  [[ $(status "$ORIGIN$css") == 200 ]] || fail "$styled_name-stylesheets" "$css not served"
  fonts+=" $(fetch "$ORIGIN$css" | grep -o 'url([^)]*\.woff2)' | sed 's/^url(//; s/)$//; s/"//g' || true)"
done
ok "$styled_name-stylesheets"
[[ -n ${fonts// /} ]] || fail "$styled_name-fonts" "no fonts referenced by $STYLED's stylesheets"
for font in $fonts; do
  [[ $(status "$ORIGIN$font") == 200 ]] || fail "$styled_name-fonts" "$font not served"
done
ok "$styled_name-fonts"

# Missing pages are a real 404 with the built 404 page.
code=$(status "$ORIGIN/definitely-missing/")
[[ $code == 404 ]] || fail not-found "status $code"
[[ $(fetch "$ORIGIN/definitely-missing/" | sha) == $(sha <dist/404.html) ]] || fail not-found "body differs from dist/404.html"
ok not-found

# Every security header the browser tests run under (serve.mjs) is the
# one actually being sent.
live=$(curl -sS --max-time 20 -o /dev/null -D - "$ORIGIN/" | tr -d '\r')
while IFS=$'\t' read -r name expected; do
  got=$(awk -F': ' -v n="$name" 'tolower($1) == n { sub(/^[^:]*: /, ""); print; exit }' <<<"$live")
  [[ $got == "$expected" ]] || fail "header $name" "got '$got', expected '$expected'"
  ok "header $name"
done < <(node "$(dirname "$0")/security-headers.mjs")

# www redirects to the site, keeping path and query (production only, and only
# for a site that has a www name). The path is the last page that ends in "/".
if [[ $WWW == true && $ORIGIN == "$PRODUCTION" ]]; then
  www_path=/
  for path in $PAGES; do
    [[ $path == */ ]] && www_path=$path
  done
  location=$(curl -sS --max-time 20 -o /dev/null -w '%{redirect_url}' "${PRODUCTION/:\/\//://www.}$www_path?x=1")
  [[ $location == "$PRODUCTION$www_path?x=1" ]] || fail www-redirect "redirect_url '$location'"
  ok www-redirect
fi
