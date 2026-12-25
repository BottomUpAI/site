#!/bin/sh
# usage: serve-all.sh <site repo root>  (four servers on 4431-4434, serving each site's dist; prints pids)
# hullserve.mjs is a copy of packages/site-tools/serve.mjs under another name: other runs `pkill -f serve.mjs`.
ROOT=${1:?root}
for s in "apex 4431" "blog 4432" "wiki 4433" "notebooks 4434"; do set -- $s
  ( cd $ROOT/sites/$1 && PORT=$2 setsid nice node $ROOT/tools/ship3/hullserve.mjs >/dev/null 2>&1 & echo $! )
done
