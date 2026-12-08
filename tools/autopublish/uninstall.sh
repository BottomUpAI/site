#!/usr/bin/env bash
# Stops and removes the launchd agent install.sh set up. Changes nothing else.
set -euo pipefail

LABEL=ai.bottomuplabs.site-autopublish
target="$HOME/Library/LaunchAgents/$LABEL.plist"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
rm -f "$target"
echo "removed: $target"
