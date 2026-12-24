#!/usr/bin/env bash
# Run once before every update is published. It moves the app to the next
# version in one go, so the "last update" line in Help always shows the real
# date and time of the update:
#   - APP_BUILD_VER and APP_BUILD_AT in js/core.js
#   - the ?v= mark of every file that changed (tools/marks.js): phones fetch
#     those files and keep using the copy they have of the others
#   - the cache name in sw.js (the installed app refreshes itself)
#   - addons/catalog.json, the list of add-ons (tools/addons.js)
# Usage: tools/bump.sh          (next version, time now)
#        tools/bump.sh --stamp  (same version, only refresh the time, right before merging)
set -euo pipefail
cd "$(dirname "$0")/.."
old=$(sed -n "s/^var APP_BUILD_VER='\([^']*\)';.*/\1/p" js/core.js)
n=$(( ${old##*-v} + 1 ))
day=$(TZ=Asia/Dubai date +%Y-%m-%d)
now=$(TZ=Asia/Dubai date +%Y-%m-%dT%H:%M:00+04:00)
new="$day-v$n"
node tools/addons.js
if [ "${1:-}" = "--stamp" ]; then
  sed -i "s/^var APP_BUILD_AT='[^']*';/var APP_BUILD_AT='$now';/" js/core.js
  node tools/marks.js
  echo "$old stamped $now"; exit 0
fi
sed -i "s/^var APP_BUILD_VER='[^']*';/var APP_BUILD_VER='$new';/" js/core.js
sed -i "s/^var APP_BUILD_AT='[^']*';/var APP_BUILD_AT='$now';/" js/core.js
sw=$(sed -n "s/.*ourchat-shell-.*-v\([0-9]*\)'.*/\1/p" sw.js)
sed -i "s/ourchat-shell-[0-9-]*-v$sw'/ourchat-shell-$day-v$(( sw + 1 ))'/" sw.js
node tools/marks.js
echo "$old -> $new ($now)"
