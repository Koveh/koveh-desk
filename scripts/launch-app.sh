#!/bin/bash --noprofile --norc
set -u
unset BASH_ENV

REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="${HOME}/Applications/Koveh Desk.app"
if [[ ! -d "${APP}" ]]; then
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
fi
if [[ ! -d "${APP}" ]]; then
  /usr/bin/osascript -e 'display dialog "Koveh Desk is not installed. In the repo run: npm run pack" buttons {"OK"} default button 1 with icon stop' >/dev/null 2>&1 || true
  exit 1
fi
exec /usr/bin/open -a "${APP}"
