#!/bin/bash
# receipt-kind.sh <tag>
#
# WHICH DOCUMENT IS THIS RELEASE'S RECEIPT? A desktop, android or web release's tag appears in the download page's own
# versions.json, so the page is its witness. A payload tag never appears there - the page carries product release tags only,
# and a payload's consumer is the desktop release that names it - so a wait on the page for a payload tag can only ever
# expire. Run 52072425188 did exactly that: forty-five minutes, then "FAIL: ... the page still does not name
# lucid-payload-v1.10.177-v0d42f76 after 45 minutes, so this release reached nobody", which was accurate about the document
# and wrong about the world. A check that cannot pass is not a strict check, it is a broken one.
#
#   receipt-kind.sh lucid-desktop-v1.10.179            -> page
#   receipt-kind.sh lucid-payload-v1.10.179-v9e35431   -> payload
#
# Prints one word and exits 0. A tag it cannot classify is COULD-NOT-RUN (exit 3): guessing which witness to use is how a
# release gets a receipt it never earned.
set -u
# ITS OWN CASES, BOTH WAYS. A classifier that only ever answered "page" would have produced exactly the failure this file
# exists to stop, and one that only ever answered "payload" would drop the page check for every release that does reach the
# page. So both sides are planted here, plus the tag neither knows.
if [ "${1:-}" = "--self-test" ]; then
  bad=0; n=0
  for pair in "lucid-desktop-v1.10.179:page" "lucid-payload-v1.10.179-v9e35431:payload" \
              "lucid-android-v1.10.167:page" "lucid-web-v1.10.168-709d86f-s01f1743:page" \
              "prism-web-v98cb3ca:page" "forge-payload-v1.0.59:payload"; do
    n=$((n + 1))
    got=$(bash "$0" "${pair%%:*}")
    want="${pair##*:}"
    if [ "$got" = "$want" ]; then echo "PASS: ${pair%%:*} -> $got"; else echo "FAIL: ${pair%%:*} -> $got, wanted $want"; bad=$((bad + 1)); fi
  done
  n=$((n + 1))
  bash "$0" "not-a-release" >/dev/null 2>&1; rc=$?
  # gate-exit-bypass: declared 2026-12-30 - this is a self-test asserting that a child exited 3, which is the opposite of a bypass - re-judge when the rule tells a self-test assertion from a bypass, and then this declaration is deleted rather than re-judged
  if [ "$rc" -eq 3 ]; then echo "PASS: a tag that names neither a release nor a payload is COULD-NOT-RUN"; else echo "FAIL: an unclassifiable tag exited $rc, not 3"; bad=$((bad + 1)); fi
  echo "receipt-kind self-test: $((n - bad)) of $n cases behaved"
  [ "$bad" -eq 0 ] || exit 1
  exit 0
fi
TAG="${1:-}"
[ -n "$TAG" ] || { echo "COULD-NOT-RUN: no tag, so which receipt applies was not decided"; exit 3; }
case "$TAG" in
  *-payload-*|*-payload-*@*) echo "payload"; exit 0 ;;
  *-desktop-*|*-android-*|*-web-*|*-mac-*|*-linux-*|*-ios-*) echo "page"; exit 0 ;;
  *) echo "COULD-NOT-RUN: '$TAG' names no product release and no payload, so which receipt applies is not known"; exit 3 ;;
esac
