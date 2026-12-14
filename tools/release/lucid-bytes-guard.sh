#!/usr/bin/env bash
# The site's bytes may not move under a version that did not.
#
# 14 Dec: 409d3812d changed the web tree and the deploy served the new bytes while the label stayed
# 1.10.36. The APK chain could not finish from there. A payload re-cut at 1.10.36 was refused by its own
# guard - an installed phone compares versions, so a second payload under 1.10.36 would never arrive -
# and the fix had to wait for a version bump nobody had made. The site is what a payload is packed
# against, so the site's edge is where the rule has to hold: new bytes need a new version, and the commit
# that forgets is refused here instead of stranding a chain two steps later.
#
# The comparison is by build id, which is a hash of the web tree's own bytes, so a commit anywhere else
# in the repo cannot move it and cannot trip this. A label-only move (version up, bytes identical) is
# allowed: that is a release being named, not content changing under a name.
#
#   bash tools/release/lucid-bytes-guard.sh                 # production site, lucid-web tree
#   LUCID_SITE=http://127.0.0.1:8099 bash tools/release/lucid-bytes-guard.sh
#
# Exit: 0 the bytes and the version agree with the site, or the bytes did not move
#       1 the bytes move and the version does not
#       3 nothing could be read, so nothing was compared
set -uo pipefail

SITE="${LUCID_SITE:-https://lucid-aethon.pages.dev}"
TREE="${LUCID_TREE:-lucid-web}"
PREVIEW="${PREVIEW:-0}"

if [ "$PREVIEW" = "1" ]; then
  echo "NOT CHECKED (preview): a preview deploys beside production under its own alias, so it is not held to the production version"
  exit 0
fi

served_json=$(curl -sS --max-time 20 "$SITE/version.json" 2>/dev/null || true)
SERVED_VERSION=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('version') or '')
except Exception: print('')" 2>/dev/null)
SERVED_BUILD=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('build') or '')
except Exception: print('')" 2>/dev/null)

# A version.json from before the build field existed still names its build in the service worker, which is
# the carrier the id is actually read out of. Read it there rather than calling the site unreadable.
if [ -z "$SERVED_BUILD" ]; then
  SERVED_BUILD=$(python3 tools/release/build-id.py lucid "$SITE/sw.js" 2>/dev/null | tail -1)
fi

TREE_VERSION=$(python3 -c "import json
try: print(json.load(open('$TREE/version.json')).get('version') or '')
except Exception: print('')" 2>/dev/null)
TREE_BUILD=$(python3 tools/release/build-id.py lucid --from-tree "$TREE" 2>/dev/null | tail -1)

if [ -z "$SERVED_BUILD" ] || [ -z "$TREE_BUILD" ] || [ -z "$SERVED_VERSION" ] || [ -z "$TREE_VERSION" ]; then
  echo "COULD-NOT-RUN: the site said version '${SERVED_VERSION:-<none>}' build '${SERVED_BUILD:-<none>}', this tree says version '${TREE_VERSION:-<none>}' build '${TREE_BUILD:-<none>}'. Not every value was read, so nothing was compared."
  exit 3
fi

if [ "$TREE_BUILD" = "$SERVED_BUILD" ]; then
  echo "this tree is the bytes the site already serves ($TREE_BUILD, $TREE_VERSION); nothing moves"
  exit 0
fi

if [ "$TREE_VERSION" != "$SERVED_VERSION" ]; then
  echo "the bytes move and the version moves with them: $SERVED_BUILD/$SERVED_VERSION -> $TREE_BUILD/$TREE_VERSION"
  exit 0
fi

echo "FAIL: this tree's bytes are $TREE_BUILD and the site already serves $SERVED_BUILD, and both are labelled $TREE_VERSION. An installed app compares versions, so the payload cut at $TREE_VERSION would be refused and this release would reach nobody. Bump lucid-web/version.json and lucid-desk-src/package.json, re-stamp, then deploy."
exit 1
