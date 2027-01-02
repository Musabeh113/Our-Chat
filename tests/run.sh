#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v node >/dev/null 2>&1 || { echo "tests/run.sh: node is required"; exit 1; }
node tests/group-rules.js
node tests/rooms.js
node tests/photos.js
node tests/groups.js
node tests/addons.js
node tests/clear.js
node tests/find.js
node tests/media.js
node tests/phone.js
node tests/posts.js
node tests/gameposts.js
exec node tests/e2e.js "$@"
