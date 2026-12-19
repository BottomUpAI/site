#!/usr/bin/env bash
# Installs the launchd agent that runs autopublish.sh in this repo every five
# minutes. Run it again after moving the repo or changing how git or gh is
# installed.
#
#   tools/autopublish/install.sh
#   AUTOPUBLISH_PUSH=/path/to/push tools/autopublish/install.sh
#
# With AUTOPUBLISH_PUSH set, the agent passes a problem that lasts three hours
# to that command (autopublish.sh, Settings).
#
# To stop it: tools/autopublish/uninstall.sh
set -euo pipefail

LABEL=ai.bottomuplabs.site-autopublish
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
target="$HOME/Library/LaunchAgents/$LABEL.plist"

for tool in git gh; do
  command -v "$tool" >/dev/null || { echo "install: $tool is not on PATH" >&2; exit 1; }
done
gh auth status >/dev/null 2>&1 || { echo "install: gh is not signed in (gh auth login)" >&2; exit 1; }
# launchd starts with almost no PATH: give the agent where git and gh are now,
# and node, which checks a wiki page's [[links]] before it is sent.
path="$(dirname "$(command -v gh)"):$(dirname "$(command -v git)"):/usr/bin:/bin"
if command -v node >/dev/null; then path="$(dirname "$(command -v node)"):$path"; fi

mkdir -p "$(dirname "$target")"
sed -e "s#@REPO@#$repo#g" -e "s#@PATH@#$path#g" "$here/$LABEL.plist" >"$target"
if [[ -n ${AUTOPUBLISH_PUSH:-} ]]; then
  plutil -insert EnvironmentVariables.AUTOPUBLISH_PUSH -string "$AUTOPUBLISH_PUSH" "$target"
fi

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$target"
echo "installed: $target"
echo "it runs every 5 minutes; what it did is in ~/Library/Logs/site-autopublish.log"
