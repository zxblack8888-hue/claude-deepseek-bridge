#!/bin/zsh
set -euo pipefail

SERVICE_ID="com.codex.claude-deepseek-model-proxy"
PLIST_PATH="${HOME}/Library/LaunchAgents/${SERVICE_ID}.plist"

if launchctl print "gui/${UID}/${SERVICE_ID}" >/dev/null 2>&1; then
  launchctl bootout "gui/${UID}/${SERVICE_ID}" || true
fi

rm -f "${PLIST_PATH}"

echo "Uninstalled ${SERVICE_ID}"
