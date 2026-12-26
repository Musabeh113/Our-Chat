#!/usr/bin/env bash
# The last step before a change goes into main, for whoever made it. Run it on the branch of the change, with everything committed:
#   1. takes in what was merged into main since. The lines that the tools write are never a conflict (tools/merge-made.js). It only stops
#      when the same code was changed in both: put that together by hand, commit, and run this again
#   2. makes the translations again, and gives the update its version (tools/bump.sh)
#   3. checks it (tools/check.js), and commits
# If something else is merged before this one, run it again.
set -euo pipefail
cd "$(dirname "$0")/.."
branch=$(git branch --show-current)
if [ -z "$branch" ] || [ "$branch" = main ]; then echo "ready.sh: this is for the branch of a change, not for main"; exit 1; fi
if [ -n "$(git status --porcelain)" ]; then echo "ready.sh: commit your changes first"; exit 1; fi
git fetch -q origin main

how=$(mktemp); step=merge
# When it stops after the merge, what the tools wrote is put back, so nothing is left half done
trap 'rm -f "$how"; if [ $step = write ]; then git checkout -q -- .; fi' EXIT
printf '%s merge=made\n' index.html js/core.js sw.js 'js/i18n-*.js' addons/catalog.json > "$how"
printf '%s merge=union\n' 'tools/i18n/*.tsv' >> "$how"
if ! git -c core.attributesFile="$how" -c merge.made.name=made -c merge.made.driver='node tools/merge-made.js %O %A %B %P' merge -q --no-edit origin/main; then
  echo "ready.sh: changed here and in main, in the same place:"; git diff --name-only --diff-filter=U | sed 's/^/  /'
  exit 1
fi

step=write
ver() { sed -n "s/^var APP_BUILD_VER='.*-v\([0-9]*\)';.*/\1/p"; }
if [ -n "$(node tools/check.js --app)" ]; then
  node tools/i18n/build.js > /dev/null
  if [ "$(ver < js/core.js)" -gt "$(git show origin/main:js/core.js | ver)" ]; then tools/bump.sh --stamp; else tools/bump.sh; fi
fi
node tools/check.js
git diff --quiet || git commit -qam "v$(ver < js/core.js)"
step=done
if [ -n "$(node tools/check.js --app)" ]; then echo "ready.sh: $branch can be merged, as v$(ver < js/core.js)"; else echo "ready.sh: $branch can be merged. The app did not change, so it needs no version"; fi
