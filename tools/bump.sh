#!/usr/bin/env bash
# Run once before every update is published. It moves the app to the next
# version in one go, so the "last update" line in Help always shows the real
# date and time of the update:
#   - APP_BUILD_VER and APP_BUILD_AT in js/core.js
#   - the ?v= on every script in index.html (phones fetch the new files)
#   - the cache name in sw.js (the installed app refreshes itself)
# Usage: tools/bump.sh          (next version, time now)
#        tools/bump.sh --stamp  (same version, only refresh the time, right before merging)
set -euo pipefail
cd "$(dirname "$0")/.."
old=$(sed -n "s/^var APP_BUILD_VER='\([^']*\)';.*/\1/p" js/core.js)
n=$(( ${old##*-v} + 1 ))
day=$(TZ=Asia/Dubai date +%Y-%m-%d)
now=$(TZ=Asia/Dubai date +%Y-%m-%dT%H:%M:00+04:00)
new="$day-v$n"
if [ "${1:-}" = "--stamp" ]; then
  sed -i "s/^var APP_BUILD_AT='[^']*';/var APP_BUILD_AT='$now';/" js/core.js
  echo "$old stamped $now"; exit 0
fi
sed -i "s/^var APP_BUILD_VER='[^']*';/var APP_BUILD_VER='$new';/" js/core.js
sed -i "s/^var APP_BUILD_AT='[^']*';/var APP_BUILD_AT='$now';/" js/core.js
sed -i "s/?v=$old/?v=$new/g" index.html
sw=$(sed -n "s/.*ourchat-shell-.*-v\([0-9]*\)'.*/\1/p" sw.js)
sed -i "s/ourchat-shell-[0-9-]*-v$sw'/ourchat-shell-$day-v$(( sw + 1 ))'/" sw.js
echo "$old -> $new ($now)"
