#!/bin/bash --noprofile --norc
set -u
unset BASH_ENV

export HOME="${HOME:-/Users/daniilkoveh}"
APP="${HOME}/Applications/Koveh Desk.app"
if [[ ! -d "${APP}" ]]; then
  APP="/Users/daniilkoveh/Documents/GitHub/koveh-desk/dist/Koveh Desk-darwin-arm64/Koveh Desk.app"
fi
if [[ ! -d "${APP}" ]]; then
  APP="/Users/daniilkoveh/Documents/GitHub/koveh-desk/dist/mac-arm64/Koveh Desk.app"
fi
if [[ ! -d "${APP}" ]]; then
  APP="/Users/daniilkoveh/Documents/GitHub/koveh-desk/dist/mac/Koveh Desk.app"
fi
if [[ ! -d "${APP}" ]]; then
  /usr/bin/osascript -e 'display dialog "Koveh Desk is not installed. In the repo run: npm run pack" buttons {"OK"} default button 1 with icon stop' >/dev/null 2>&1 || true
  exit 1
fi
exec /usr/bin/open -a "${APP}"
