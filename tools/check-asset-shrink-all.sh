#!/usr/bin/env bash
# Every product tree in this repository, checked for a placeholder where artwork used to be.
#
# One guard, one loop: the trees are the top-level directories that hold tracked assets, found from git
# rather than listed here, so a new product tree is covered the day it lands. A tree with no asset is
# skipped with its reason printed - it is not a failure, and it is not a pass either.
set -uo pipefail
cd "$(dirname "$0")/.."
here="$(pwd)"
node "$here/tools/check-asset-shrink.mjs" --fixtures || exit 1
bad=0
for d in $(git ls-files | cut -d/ -f1 | sort -u); do
  [ -d "$d" ] || continue
  node "$here/tools/check-asset-shrink.mjs" --root "$d"
  rc=$?
  case "$rc" in
    0) : ;;
    3) echo "  skipped: $d holds no tracked asset" ;;
    *) bad=$((bad+1)) ;;
  esac
done
if [ "$bad" -gt 0 ]; then
  echo "FAIL: $bad tree(s) carry a placeholder where artwork used to be; each file is named above"
  exit 1
fi
echo "every product tree: no placeholder where artwork used to be"
