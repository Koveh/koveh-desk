#!/bin/bash
# Install or update Koveh Desk from the latest GitHub release:
#   curl -fsSL https://raw.githubusercontent.com/Koveh/koveh-desk/main/scripts/install.sh | bash
set -euo pipefail

URL="https://github.com/Koveh/koveh-desk/releases/latest/download/Koveh-Desk-mac-arm64.zip"
if [[ "$(uname -s)" != "Darwin" ]]; then echo "Koveh Desk runs on macOS only." >&2; exit 1; fi
if [[ "$(uname -m)" != "arm64" ]]; then echo "This build is for Apple silicon Macs (M1 and later)." >&2; exit 1; fi

DEST="/Applications"
[[ -w "$DEST" ]] || DEST="$HOME/Applications"
mkdir -p "$DEST"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Downloading Koveh Desk…"
curl -fL --progress-bar "$URL" -o "$TMP/desk.zip"
ditto -x -k "$TMP/desk.zip" "$TMP"

pkill -x "Koveh Desk" 2>/dev/null || true
sleep 1
rm -rf "$DEST/Koveh Desk.app"
ditto "$TMP/Koveh Desk.app" "$DEST/Koveh Desk.app"
# Not notarized: drop the download flag so macOS opens it without the "can't be checked" stop.
xattr -dr com.apple.quarantine "$DEST/Koveh Desk.app" 2>/dev/null || true

echo "Installed: $DEST/Koveh Desk.app"
open "$DEST/Koveh Desk.app"
