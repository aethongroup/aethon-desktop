#!/usr/bin/env bash
# A GUARD, NOT A REPAIR: no committed icon in any product may carry the moment it was generated.
#
# WHY. Every one of these products generates its icons into a tracked res directory and then refuses, in
# its own cut, a build whose icons differ from the commit (tools/release/icon-tree-clean.sh). That refusal
# compares BYTES, so a committed icon that carries a tIME or date:* chunk can never match a later build of
# the same commit - the file is stamped with the moment it was written. Measured 2026-12-30: nur's
# committed set was taken from run 52625409411's own artifact and every one of its 45 PNGs carries
# IHDR cHRM bKGD tIME tEXt tEXt tEXt IDAT IEND, while eon's, ident's, lucid's and orion's 30-file sets
# carry none.
#
# So this scan reads every product's committed icon tree and refuses a stamped file by name, in hygiene,
# before a cut ever gets to compare it. It does NOT rewrite anything: the fix for a stamped tree is to
# regenerate it on the pinned runner and commit those bytes, which is a cut's job, not a check's. A tree
# this scan refuses is a tree whose next build will fail its own icon gate for a reason that has nothing
# to do with the icon.
#
# EXIT: 0 every product's committed icons are clean; 1 a tree carries a stamped file (named); 3 a tree in
# the list is missing or the check could not look - never reported as a pass.
#
# usage: icon-tree-timestamps.sh [<repo root>]
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=${1:-$(cd "$here/../.." && pwd)}
canon="$root/tools/release/png-canonical.sh"
[ -f "$canon" ] || { echo "COULD-NOT-RUN: $canon is not in this checkout, so no tree was measured"; exit 3; }

# The five products whose cut runs tools/release/icon-tree-clean.sh. Named rather than discovered, so a
# product that loses its tree fails here and a sixth that gains one has to be added deliberately.
trees="
eon:eon-android-src/android/app/src/main/res
ident:android/sentrix/res
lucid:lucid-android-src/android/app/src/main/res
nur:nur-android-src/app/src/main/res
orion:orion-android-src/app/src/main/res
"

worst=0
for row in $trees; do
  product=${row%%:*}; dir="$root/${row#*:}"
  if [ ! -d "$dir" ]; then
    echo "COULD-NOT-RUN: $product's icon tree is not at ${row#*:}, so whether its committed icons are clean was not measured"
    [ "$worst" = 0 ] && worst=3
    continue
  fi
  mapfile -t files < <(find "$dir" -name '*.png' | sort)
  if [ "${#files[@]}" = 0 ]; then
    echo "COULD-NOT-RUN: $product's icon tree holds no PNG, so there was nothing to check"
    [ "$worst" = 0 ] && worst=3
    continue
  fi
  out=$(bash "$canon" --check "${files[@]}" 2>&1); rc=$?
  case "$rc" in
    0) echo "ok   $product: ${#files[@]} committed icon file(s), none carries a generation timestamp" ;;
    1) echo "FAIL: $product's committed icons carry a generation timestamp, so its next build cannot match them:"
       printf '%s\n' "$out" | grep '^FAIL' | head -5
       worst=1 ;;
    *) echo "COULD-NOT-RUN: the check exited $rc on $product's tree, so nothing is claimed about it"
       [ "$worst" = 0 ] && worst=3 ;;
  esac
done

if [ "$worst" = 0 ]; then echo "PASS: every product's committed icon tree is clean of generation timestamps"; fi
exit "$worst"
