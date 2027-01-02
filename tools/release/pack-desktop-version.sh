#!/usr/bin/env bash
# pack-desktop-version.sh - the page comes from the served tree, the desktop number comes from this release.
#
# WHAT WAS WRONG. release-payload.yml materialises the commit the site was serving and packs from that worktree,
# so that the page a payload carries is the page people are being served. Its comment says the other half plainly:
# "the desktop is the half that must carry the number this release is". The code did not do that - the generator
# ran in the served worktree and read the served tree's own desk package, so on 2027-01-02 a 5.162.46 payload was
# packed with a 5.162.45 desktop in it, because the served commit predated the bump.
#
# And it cannot be corrected by deploying: version.json's source_commit is inside the build id, so a deploy whose
# only possible change is the carrier cannot move the id, and the carrier keeps the previous commit by design.
# That is a closed loop. This script is the split the comment describes, and it is the way out of it.
#
# It changes ONE field in ONE file - the desktop package inside the worktree the generator builds in - and touches
# nothing the page is made of.
#
# Usage: pack-desktop-version.sh --served-root DIR --desk-dir cortex/desk-src --want 5.162.46
# Exit:  0 the served tree's desk package carries the release's number; 1 refused; 3 could not look.
set -uo pipefail
SERVED=""; DESK=""; WANT=""
usage() { echo "usage: pack-desktop-version.sh --served-root DIR --desk-dir DIR --want VERSION"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --served-root) SERVED=${2:-}; shift 2 ;;
    --desk-dir) DESK=${2:-}; shift 2 ;;
    --want) WANT=${2:-}; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument $1"; usage; exit 1 ;;
  esac
done
[ -n "$SERVED" ] || { echo "FAIL: no --served-root, so there is no worktree to compare with"; usage; exit 1; }
[ -n "$DESK" ] || { echo "FAIL: no --desk-dir, so there is no desktop package to read"; usage; exit 1; }
[ -n "$WANT" ] || { echo "FAIL: no --want, so there is no release version to carry"; usage; exit 1; }
PKG="$SERVED/$DESK/package.json"
[ -d "$SERVED" ] || { echo "COULD-NOT-RUN: the served worktree $SERVED is not a directory, so the desktop number it would carry was not measured"; exit 3; }
[ -f "$PKG" ] || { echo "FAIL: the served tree carries no $DESK/package.json, so the desktop half of this payload has no number to correct"; exit 1; }
HAVE=$(jq -r '.version // empty' "$PKG" 2>/dev/null)
[ -n "$HAVE" ] || { echo "FAIL: $PKG names no version, so what the desktop half would carry was not measured"; exit 1; }
if [ "$HAVE" = "$WANT" ]; then
  echo "desktop number: the served tree's $DESK already says $WANT, the version this release is"
  exit 0
fi
# THE ONE WRITE. The page is the served tree's and stays the served tree's; this is the number beside it.
TMP=$(mktemp)
jq --arg v "$WANT" '.version = $v' "$PKG" > "$TMP" || { rm -f "$TMP"; echo "FAIL: $PKG could not be rewritten with $WANT"; exit 1; }
mv "$TMP" "$PKG"
AFTER=$(jq -r '.version // empty' "$PKG" 2>/dev/null)
if [ "$AFTER" != "$WANT" ]; then
  echo "FAIL: the served tree's $DESK said $HAVE and still says ${AFTER:-nothing} after the write, so this payload would carry a number that is not $WANT"
  exit 1
fi
echo "desktop number: the served tree's $DESK said $HAVE; this release is $WANT, so the desktop half carries $WANT while the page stays the served tree's"
exit 0
