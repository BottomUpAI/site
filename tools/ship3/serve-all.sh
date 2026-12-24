#!/bin/sh
# usage: serve-all.sh <site-repo-root or a copy of the four dist dirs>  (starts four servers, prints pids)
ROOT=${1:?root}
for s in "apex 4431" "blog 4432" "wiki 4433" "notebooks 4434"; do set -- $s
  ( cd $ROOT/sites/$1 && PORT=$2 nice node ../../packages/site-tools/serve.mjs >/dev/null 2>&1 & echo $! )
done
