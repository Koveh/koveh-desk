#!/bin/bash --noprofile --norc
# Put the working tree into the installed app without packing (npm run pack needs a full
# node_modules/electron). Copies src/ and out/, signs the bundle so permissions keep, restarts Desk.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="${HOME}/Applications/Koveh Desk.app"
DEST="${APP}/Contents/Resources/app"
[[ -d "${DEST}" ]] || { echo "No ${DEST}" >&2; exit 1; }
node "${REPO}/scripts/export-static.js"
rsync -a --exclude '.DS_Store' "${REPO}/src/" "${DEST}/src/"
rsync -a --exclude '.DS_Store' "${REPO}/out/" "${DEST}/out/"
xattr -cr "${APP}"
codesign --force --deep --sign - "${APP}"
codesign --force --sign - -r='designated => identifier "com.koveh.desk"' "${APP}"
osascript -e 'quit app "Koveh Desk"' >/dev/null 2>&1 || true
for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -f "Koveh Desk.app/Contents/MacOS/Koveh Desk" >/dev/null || break; sleep 0.5; done
open -a "${APP}" --args --background
echo "Deployed and restarted: ${APP}"
