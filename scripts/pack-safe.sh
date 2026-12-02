#!/bin/bash --noprofile --norc
# Pack + install, safe for an iCloud-synced checkout: iCloud can offload ("dataless") files right
# after they are written, and ditto silently skips those. Pull everything back, pack, then verify.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/vendor-mediapipe.js >/dev/null
node scripts/export-static.js >/dev/null
fetch() {
  for _ in $(seq 1 20); do
    local left
    left=$(find src scripts -type f -flags +dataless 2>/dev/null | wc -l | tr -d ' ')
    [ "$left" = 0 ] && return 0
    brctl download src scripts >/dev/null 2>&1 || true
    find src scripts -type f -flags +dataless -print0 2>/dev/null | xargs -0 -n 20 -P 4 sh -c 'for f; do cat "$f" >/dev/null 2>&1; done' _
  done
  echo "iCloud still has offloaded files" >&2
  return 1
}
fetch
node scripts/pack-mac.js >/dev/null
P="dist/mac/Koveh Desk.app/Contents/Resources/app"
missing=0
while IFS= read -r f; do
  [ -f "$P/$f" ] || { echo "missing in bundle: $f" >&2; missing=1; }
done < <(find -L out src/gaze src/lib -type f -not -path "src/gaze/vendor/*"; echo src/main.js; echo src/preload.js; echo src/gaze-preload.js)
[ "$missing" = 0 ] || exit 1
pkill -TERM -f "Koveh Desk.app/Contents/MacOS/Koveh Desk" 2>/dev/null && sleep 2 || true
bash scripts/install-macos.sh
echo "bundle verified"
