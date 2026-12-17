#!/bin/bash --noprofile --norc
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
HOME_DIR="${HOME:-/Users/daniilkoveh}"
APP=""
for candidate in \
  "${REPO}/dist/Koveh Desk-darwin-arm64/Koveh Desk.app" \
  "${REPO}/dist/mac-arm64/Koveh Desk.app" \
  "${REPO}/dist/mac/Koveh Desk.app"
do
  if [[ -d "${candidate}" ]]; then
    APP="${candidate}"
    break
  fi
done

if [[ -z "${APP}" ]]; then
  printf '%s\n' "Packaged app not found under ${REPO}/dist" >&2
  exit 1
fi

mkdir -p "${HOME_DIR}/Applications"
DEST="${HOME_DIR}/Applications/Koveh Desk.app"
rm -rf "${DEST}"
ditto "${APP}" "${DEST}"

# Sign as com.koveh.desk, with a requirement on the id rather than the hash. An unsigned copy is
# "Electron" to macOS: Local Network (TV search) stays blocked whatever System Settings says, and
# Accessibility / Screen Recording reset on every update. See src/lib/selfsign.js.
xattr -cr "${DEST}"
codesign --force --deep --sign - "${DEST}"
codesign --force --sign - -r='designated => identifier "com.koveh.desk"' "${DEST}"

DESK="${HOME_DIR}/Desktop/Koveh Desk.app"
rm -rf "${DESK}"
ln -s "${DEST}" "${DESK}"

printf '%s\n' "Installed ${DEST}"
printf '%s\n' "Desktop symlink -> ${DEST}"
