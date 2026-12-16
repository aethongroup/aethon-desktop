#!/usr/bin/env bash
# Is there a green gate-store run for the cut this publish is about to ship?
#
# Usage:
#   require-gate-store-run.sh --repo <owner/repo> --run <run-id> --version <v> --version-code <n> \
#                             --store <gate host> --commit <sha> [--source <path>]
#
# --source is the app's own source tree (almahdy-android-src). It is required only when the gate-store run
# and this publish are on different commits, and then the difference is read: an empty diff means the
# measurement is about this app, a diff means it is not.
#
# Exit 0: that run measured this exact cut on the gate store, and its verdict is PASS. The rows it judged
#         are the rows this publish stands on, and it prints them.
# Exit 1: it did not - a named mismatch, or a verdict that is not a pass. Nothing ships.
# Exit 3: the answer could not be read at all (no gh, no artifact, an unreadable verdict). Nothing ships,
#         and this is not a finding about the app.
#
# Why this exists. ALMAHDY's gate signs in to the store to judge the back button, the nav button, the
# control tap, the camera and his mode. The fixture account lives on the gate store, which is disposable;
# the yard's real store never carries one, by rule. So on 2026-12-16 a publish dispatch against the real
# store measured 20 rows and refused to call itself a pass on six it could not resolve for want of a
# session - an honest verdict that made the release impossible, which is a gate that lies one step later.
# The measuring store and the publishing store are now two dispatches. The gate store proves the session
# rows; the publish dispatch does not re-run them; and what replaces the strength of "this run passed" is
# this file: the publish must name a completed, successful gate-store run whose own verdict file says
# PASS for this version, this version code, this store and this commit.
#
# A red row is still the app. A verdict that is not PASS - FAILED, COULD-NOT-RUN, COULD-NOT-MEASURE,
# QUARANTINED - does not stand in for one, because the gate-store run is the one that was supposed to
# settle those rows and did not.
set -u

REPO=""; RUN=""; VERSION=""; CODE=""; STORE=""; COMMIT=""; SOURCE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --run) RUN=${2:-}; shift 2 ;;
    --version) VERSION=${2:-}; shift 2 ;;
    --version-code) CODE=${2:-}; shift 2 ;;
    --store) STORE=${2:-}; shift 2 ;;
    --commit) COMMIT=${2:-}; shift 2 ;;
    --source) SOURCE=${2:-}; shift 2 ;;
    *) echo "COULD-NOT-RUN: $1 is not an argument this reads"; exit 3 ;;
  esac
done

missing=""
[ -n "$REPO" ] || missing="$missing --repo"
[ -n "$RUN" ] || missing="$missing --run"
[ -n "$VERSION" ] || missing="$missing --version"
[ -n "$CODE" ] || missing="$missing --version-code"
[ -n "$STORE" ] || missing="$missing --store"
[ -n "$COMMIT" ] || missing="$missing --commit"
if [ -n "$missing" ]; then
  echo "COULD-NOT-RUN: nothing was checked, because these were not given:$missing"
  echo "  A publish that names no gate-store run has no measurement behind it, and this refuses rather than guessing one."
  exit 3
fi

# The host as the record names it: no scheme, no trailing slash, so a dispatch that passes the URL one way
# and the gate that writes it another are comparing the same thing.
norm() { local h=${1#http://}; h=${h#https://}; printf '%s' "${h%/}"; }
STORE_N=$(norm "$STORE")

command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so run $RUN could not be read and nothing here is known"; exit 3; }

META=$(gh run view "$RUN" --repo "$REPO" --json status,conclusion,headSha,workflowName 2>/dev/null) || {
  echo "COULD-NOT-RUN: run $RUN in $REPO could not be read, so whether it measured this cut is unknown"
  exit 3; }
[ -n "$META" ] || { echo "COULD-NOT-RUN: run $RUN in $REPO answered nothing, so nothing here is known"; exit 3; }
field() { printf '%s' "$META" | sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" | head -1; }

STATUS=$(field status); CONCLUSION=$(field conclusion); HEAD=$(field headSha); WF=$(field workflowName)
[ -n "$STATUS" ] && [ -n "$CONCLUSION" ] || { echo "COULD-NOT-RUN: run $RUN's status could not be read from $(printf '%s' "$META" | head -c 200)"; exit 3; }

echo "gate-store run $RUN: $WF $STATUS/$CONCLUSION at ${HEAD:-unread}"
case "$WF" in
  *Almahdy*) ;;
  *) echo "FAIL: run $RUN is $WF, which is not the ALMAHDY build-and-gate workflow. A publish stands on that workflow's verdict and on nothing else."; exit 1 ;;
esac
if [ "$STATUS" != "completed" ]; then
  echo "FAIL: run $RUN is $STATUS, so it has no verdict to stand on yet."
  exit 1
fi
if [ "$CONCLUSION" != "success" ]; then
  echo "FAIL: run $RUN finished $CONCLUSION. The gate store is where the session rows are judged, so a gate-store run that did not succeed is not a measurement this publish can lean on."
  exit 1
fi
if [ "$HEAD" != "$COMMIT" ]; then
  # The two dispatches do not have to be the same commit: main moves under a publish lane all day, and a
  # surface record or a tool edit between the two runs says nothing about the app. What has to be the same
  # is the app's own source and the gate that measured it. So the difference is read rather than assumed:
  # fetch the measured commit and diff the source tree. An empty diff means the measurement transfers; a
  # diff means this publish is shipping something the gate-store run never saw, and that is a refusal.
  if [ -z "$SOURCE" ]; then
    echo "FAIL: run $RUN measured commit ${HEAD:-unread} and this publish is shipping $COMMIT, and no --source was named to show the app is unchanged between them. Two commits are not the same cut unless something reads the difference."
    exit 1
  fi
  GIT=${GIT:-git}
  if ! "$GIT" fetch -q --depth 1 origin "$HEAD" >/dev/null 2>&1 && ! "$GIT" fetch -q origin "$HEAD" >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: commit $HEAD could not be fetched, so whether $SOURCE is the same in the measured commit and this one is unknown"
    exit 3
  fi
  if ! "$GIT" diff --quiet "$HEAD" "$COMMIT" -- "$SOURCE" >/dev/null 2>&1; then
    CHANGED=$("$GIT" diff --name-only "$HEAD" "$COMMIT" -- "$SOURCE" 2>/dev/null | head -8)
    if [ -n "$CHANGED" ]; then
      echo "FAIL: run $RUN measured commit $HEAD and this publish ships $COMMIT, and $SOURCE is not the same in the two:"
      printf '%s\n' "$CHANGED" | sed 's/^/    /'
      echo "  A gate-store verdict is a verdict about the app it built, so it cannot stand for an app that changed under it."
      exit 1
    fi
    echo "COULD-NOT-RUN: the difference between $HEAD and $COMMIT could not be read, so whether the app changed is unknown"
    exit 3
  fi
  echo "commits differ ($HEAD measured, $COMMIT shipping) and $SOURCE is byte-identical between them, so the measurement is about this app"
fi

D=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so the verdict could not be fetched"; exit 3; }
trap 'rm -rf "$D"' EXIT
ART="almahdy-verdict-$VERSION"
if ! gh run download "$RUN" --repo "$REPO" --name "$ART" --dir "$D" >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: run $RUN has no readable artifact named $ART, so it left no verdict for this cut. A publish with no verdict from the gate is a publish nobody measured."
  exit 3
fi
V=$(find "$D" -name 'verdict.txt' -type f | head -1)
[ -n "$V" ] || { echo "COULD-NOT-RUN: the artifact $ART from run $RUN holds no verdict.txt"; exit 3; }
echo "--- the gate-store verdict"
sed 's/^/  /' "$V"

get() { sed -n "s/^$1=//p" "$V" | head -1; }
verdict=$(get verdict); v_version=$(get version); v_code=$(get version_code); v_store=$(get store); v_commit=$(get commit); v_failed=$(get failed); v_passed=$(get passed)

for pair in "verdict:$verdict" "version:$v_version" "version_code:$v_code" "store:$v_store" "commit:$v_commit" "failed:$v_failed"; do
  name=${pair%%:*}; value=${pair#*:}
  if [ -z "$value" ]; then
    echo "COULD-NOT-RUN: the verdict from run $RUN names no $name, so it cannot be tied to this cut. A field nobody wrote is not a match."
    exit 3
  fi
done

case "$v_failed" in
  ''|*[!0-9]*) echo "COULD-NOT-RUN: run $RUN's failed count is '$v_failed', which is not a number"; exit 3 ;;
esac
test "$v_failed" = "0" || { echo "FAIL: run $RUN recorded $v_failed failed row(s). A red row is the app, and the gate-store run is where it was supposed to be settled - it was settled, and it is red."; exit 1; }
test "$verdict" = "PASS" || { echo "FAIL: run $RUN's verdict is '$verdict', not PASS. The gate-store run is the one that was meant to settle the rows the publishing store cannot, so a verdict that is not a pass does not stand in for one."; exit 1; }
test "$v_version" = "$VERSION" || { echo "FAIL: run $RUN measured version $v_version and this publish ships $VERSION."; exit 1; }
test "$v_code" = "$CODE" || { echo "FAIL: run $RUN measured versionCode $v_code and this publish ships $CODE. A version that names one artifact cannot be shipped off a run that measured another."; exit 1; }
[ "$(norm "$v_store")" = "$STORE_N" ] || { echo "FAIL: run $RUN measured $(norm "$v_store") and this publish's gate store is $STORE_N. The gate-store run must be the one for the store the fixture lives on."; exit 1; }
test "$v_commit" = "$COMMIT" || { echo "FAIL: run $RUN's verdict names commit $v_commit and this publish is shipping $COMMIT."; exit 1; }

echo "OK: run $RUN measured $VERSION ($CODE) on $STORE_N at $COMMIT and its verdict is PASS, $v_passed row(s) passed and none failed. The publishing run does not re-judge the session rows; this is what it stands on."
exit 0
