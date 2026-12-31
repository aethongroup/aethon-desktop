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
# THE HEALTHY STATE IS next == tree, AND THIS USED TO REFUSE IT. A product is bumped and then cut: the published
# pointer is one behind and the tree carries the next number, which is exactly what a cut needs. Measured
# 2026-12-22 on PRISM: 1.0.154 was published, the tree was bumped to 1.0.155, and this script answered "not above
# the tree" - the one state that means everything is ready to cut - so every bump needed a hand action, and a hand
# action that recurs is a step somebody eventually skips.
#
# So the answer is three-way, and the two refusals stay distinct because they send a reader to two different fixes:
#
#   next == tree  ready      - dispatch. The tree carries the number the cut would publish.
#   next <  tree  behind     - refuse: the published pointer is behind the tree. Publish or catch up the pointer.
#   next >  tree  not bumped - refuse: the tree has not been bumped to the next version, so a cut would ask for a
#                              number the tree does not carry, and the cut's own version gate would refuse it.
#
# usage: next-above-tree.sh <build.gradle> <next-version>
# exit:  0 ready      - the next version is the tree's own versionName; the tree's version is printed
#        4 behind     - the next version is BELOW the tree's versionName; the tree's version is printed
#        5 not bumped - the next version is ABOVE the tree's versionName; the tree's version is printed
#        3 could not run - the file is missing, or its versionName is not a number this reader can use, and the
#                        sentence says which of the two it is. LUCID's tree carries "0.0.0-stamped-at-build", a
#                        placeholder, which is not a version to compare against. CORTEX's carries
#                        `versionName productVersion.version`, a value computed at build time: that is a real
#                        version this script has no way to resolve, and reporting it as "no numeric versionName"
#                        tells a reader the product has no version when what is true is that this reader cannot
#                        read the one it has.
#        2 usage
set -uo pipefail

# ---- the three branches, each from its own fixture ---------------------------------------------------------
if [ "${1:-}" = "--self-test" ]; then
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  mk() { printf 'android {\n  defaultConfig {\n    versionCode 1\n    versionName "%s"\n  }\n}\n' "$2" > "$ST/$1.gradle"; }
  mk at 1.0.155
  mk stamped 0.0.0-stamped-at-build
  # CORTEX's shape: a versionName that is an expression, not a literal. Written the way build.gradle writes it,
  # with no quotes, so a reader that only looks for a quoted number sees nothing at all.
  printf 'android {\n  defaultConfig {\n    versionCode 1\n    versionName productVersion.version\n  }\n}\n' > "$ST/derived.gradle"
  bad=0; n=0
  row() { # <name> <want rc> <must appear> <gradle> <next>
    n=$((n+1)); local out rc=0
    out=$(bash "$0" "$ST/$4.gradle" "$5" 2>&1) || rc=$?
    if [ "$rc" -ne "$2" ]; then echo "SELF-TEST FAIL: $1 - exited $rc, wanted $2: $out"; bad=$((bad+1)); return 0; fi
    case "$out" in *"$3"*) echo "PASS self-test: $1 (exit $rc)" ;; *) echo "SELF-TEST FAIL: $1 - never said '$3': $out"; bad=$((bad+1)) ;; esac
  }
  row "next equal to the tree is ready to cut" 0 "ready: next 1.0.155 is the tree's own versionName" at 1.0.155
  row "next below the tree is the pointer being behind" 4 "behind: next 1.0.154 is below the tree's versionName 1.0.155" at 1.0.154
  row "next above the tree is the tree not being bumped" 5 "not bumped: next 1.0.156 is above the tree's versionName 1.0.155" at 1.0.156
  row "a stamped tree is a placeholder, not a version" 3 "is the placeholder" stamped 1.0.155
  row "a computed versionName is this reader's limit, not the product's missing version" 3 "this reader cannot evaluate" derived 1.0.155
  row "and it does not claim the tree has no version" 3 "not a fact about the product" derived 1.0.155
  printf 'x\n' > "$ST/none.gradle"
  row "a missing file is could-not-run, not a verdict" 3 "does not exist" none2 1.0.0
  # The caption is a count, not a literal: it has to be able to disagree with itself on a run where a case failed.
  echo "self-test: $((n-bad))/$n cases passed - each branch answers from its own fixture, and the two refusals say different things"
  if [ "$bad" -ne 0 ]; then exit 1; fi
  exit 0
fi

G=${1:-}
NEXT=${2:-}
[ -n "$G" ] && [ -n "$NEXT" ] || { echo "usage: next-above-tree.sh <build.gradle> <next-version>" >&2; exit 2; }
[ -f "$G" ] || { echo "COULD-NOT-RUN: $G does not exist, so the tree's versionName was not read"; exit 3; }

VN=$(sed -n -E 's/.*versionName "([^"]+)".*/\1/p' "$G" | head -1)
if [ -z "$VN" ]; then
  # TWO THINGS LOOK IDENTICAL TO A READER THAT ONLY LOOKS FOR A QUOTED NUMBER, AND THEY ARE NOT THE SAME.
  # A file that declares no versionName at all, and a file whose versionName is an expression the shell cannot
  # evaluate, both leave VN empty. The first is a fact about the tree; the second is a fact about this script, and
  # saying "declares no numeric versionName" about CORTEX's `versionName productVersion.version` sends the reader
  # to fix a product that is not broken.
  RAW=$(grep -E '^[[:space:]]*versionName[[:space:]]' "$G" | head -1 | sed -E 's/^[[:space:]]+//')
  if [ -n "$RAW" ]; then
    echo "COULD-NOT-RUN: $G computes its versionName ('${RAW}'), a value this reader cannot evaluate, so whether $NEXT is above the tree was not measured. That is this reader's limit, not a fact about the product: the product declares a version, and comparing it needs a reader that can resolve the expression."
    exit 3
  fi
  echo "COULD-NOT-RUN: $G declares no versionName at all, so whether $NEXT is above the tree was not measured"
  exit 3
fi
printf '%s' "$VN" | grep -qE '^[0-9]+(\.[0-9]+)*$' || {
  echo "COULD-NOT-RUN: $G declares versionName '${VN}', which is the placeholder its build stamps at cut time and not a version to compare against, so whether $NEXT is above the tree was not measured"
  exit 3
}

# sort -V orders 0.5.9 after 0.5.8 and 5.87.10 after 5.87.9; a plain string compare would not.
NEWER=$(printf '%s\n%s\n' "$NEXT" "$VN" | sort -V | tail -1)
if [ "$NEXT" = "$VN" ]; then
  echo "$VN"
  echo "ready: next $NEXT is the tree's own versionName, so the tree carries the number a cut would publish"
  exit 0
fi
if [ "$NEWER" != "$NEXT" ]; then
  echo "$VN"
  echo "behind: next $NEXT is below the tree's versionName $VN, so the published pointer is behind the tree and a cut at $NEXT would put a lower version live than the tree"
  exit 4
fi
echo "$VN"
echo "not bumped: next $NEXT is above the tree's versionName $VN, so the tree has not been bumped to the next version and a cut at $NEXT would ask for a number the tree does not carry"
exit 5
