#!/bin/sh
# usage: with-servers.sh <site repo root> <command...>   starts the four servers, runs the command, stops them.
ROOT=$1; shift
PIDS=$("$ROOT/tools/ship3/serve-all.sh" "$ROOT")
sleep 2
"$@"; RC=$?
kill $PIDS 2>/dev/null
exit $RC
