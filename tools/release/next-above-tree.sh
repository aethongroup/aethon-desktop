#!/usr/bin/env bash
# Is the version a dispatch would publish above the version the tree already declares?
#
# Why this exists. web-drift computes the next version as "the newest PUBLISHED tag, plus one", and a
# published tag can be behind the tree. Measured 2026-12-18: ORION's versions document named
# orion-android-v0.5.2 while orion-android-src/app/build.gradle declared versionName 0.5.8, because
# 0.5.3, 0.5.4 and 0.5.7 were all drafts. The document was right and the pointer was stale. The
# dispatcher asked for 0.5.3, orion-android.yml's version-agreement gate refused it (run 50391930139,
# "this dispatch asks for versionName 0.5.3 but the tree says 0.5.8"), and the drift stayed open.
# Publishing the drafts to make the arithmetic work would put a lower version live than the tree, which
# is the lie that gate exists to stop - so the pointer is reported instead of obeyed.
#
# usage: next-above-tree.sh <build.gradle> <next-version>
# exit:  0 above      - the next version is greater than the tree's versionName; the tree's version is printed
#        4 not above  - equal to or below it; the tree's version is printed, so the caller can name both
#        3 could not run - the file is missing, or it declares no numeric versionName (LUCID's tree is
#                        stamped at build time and carries "0.0.0-stamped-at-build", which is not a version
#                        to compare against and must not be read as one)
#        2 usage
set -uo pipefail

G=${1:-}
NEXT=${2:-}
[ -n "$G" ] && [ -n "$NEXT" ] || { echo "usage: next-above-tree.sh <build.gradle> <next-version>" >&2; exit 2; }
[ -f "$G" ] || { echo "COULD-NOT-RUN: $G does not exist, so the tree's versionName was not read"; exit 3; }

VN=$(sed -n -E 's/.*versionName "([^"]+)".*/\1/p' "$G" | head -1)
printf '%s' "$VN" | grep -qE '^[0-9]+(\.[0-9]+)*$' || {
  echo "COULD-NOT-RUN: $G declares no numeric versionName (read: '${VN}'), so whether $NEXT is above the tree was not measured"
  exit 3
}

# sort -V orders 0.5.9 after 0.5.8 and 5.87.10 after 5.87.9; a plain string compare would not.
NEWER=$(printf '%s\n%s\n' "$NEXT" "$VN" | sort -V | tail -1)
if [ "$NEXT" = "$VN" ] || [ "$NEWER" != "$NEXT" ]; then
  echo "$VN"
  exit 4
fi
echo "$VN"
exit 0
