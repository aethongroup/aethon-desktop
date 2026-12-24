#!/usr/bin/env bash
# THE WEB LABEL IS THE FEED'S, AND A DEPLOY MAY NOT INVENT ONE.
#
# Until 2026-12-23 PRISM's deploy advertised the version in prism/desk-src/package.json. That made the site the
# second source of truth for a fact the download feed already owns, and it made three gates refuse each other in
# a circle: the deploy wanted a published payload or Android release at the new version, the payload wanted the
# site to be serving the new tree, and the Android build wanted the payload. Main's ruling: "a deploy's version
# label is derived from the feed for that product and platform, the deploy prints the label it pinned and the
# feed row it came from, and the deploy may never assert a version of its own."
#
# Two ways, both asserted here against the real script rather than a copy of its logic:
#   feed names an older family version -> the deploy pins it, says so, and does not refuse;
#   feed unreadable                    -> could-not-run, and nothing is uploaded.
#
# Exit 0 when both hold, 1 when one does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
DEPLOY="$ROOT/tools/release/deploy-prism.sh"
[ -r "$DEPLOY" ] || { echo "COULD-NOT-RUN: $DEPLOY is not readable"; exit 3; }

TMP=$(mktemp -d)
# THE FIXTURE MUST NOT DEPEND ON WHETHER THIS TREE HAS BEEN PUSHED. The deploy's first step is stamp-build,
# which refuses when HEAD is not a commit the remote holds: before a push it asks the remote, and where the
# remote cannot be asked it exits 3 and the run stops one step before the label this fixture is about. That made
# the gate red on a tree that had not been pushed yet and green on the same tree a minute after the push -
# measured 2026-12-23, run of push.sh gate at 22:13 failed with "an unreadable feed did not say why it stopped:
# note: --served-version was not given" while the same fixture passed standalone either side of it. A gate whose
# verdict depends on whether you have pushed is not a gate, so the fixture plants the one thing the check reads:
# a remote-tracking ref that contains HEAD. It is created and removed here, it is namespaced as a fixture, and
# nothing else reads it.
PROOF_REF=refs/remotes/origin/prism-label-fixture
git -C "$ROOT" update-ref "$PROOF_REF" HEAD 2>/dev/null || true
trap 'git -C "$ROOT" update-ref -d "$PROOF_REF" 2>/dev/null || true; rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

# A feed that names 1.0.155 on every platform, while the tree's package says whatever it says. The pinned label
# must be the feed's, so the assertion is about the difference and not about a version happening to match.
cat > "$TMP/feed.json" <<'JSON'
{"products":{"prism":{"platforms":{
  "windows":{"version":"1.0.155"},"linux":{"version":"1.0.155"},"linux-deb":{"version":"1.0.155"},
  "mac":{"version":"1.0.155"},"mac-intel":{"version":"1.0.155"},"android":{"version":"1.0.155"},
  "web":{"version":"1.0.155"}}}}}
JSON

# AND IT NAMES THE REF, BECAUSE PLANTING ONE COVERED ONLY HALF THE WAY THIS COULD BE DEFEATED. Measured
# 2026-12-24: on a tree whose commit has not been pushed, the planted ref answered the stamper's local question
# and the stamper then asked the remote, which answered "not our ref" - a definitive no, correctly, about a
# commit that really is not there - and the deploy stopped one step before the label this fixture is about.
# STAMP_BUILD_PROOF_REF is the guard's one named way to be told, so the fixture uses it and the remote is never
# asked. A fixture that only passes after a push is not a fixture, and every lane is unpushed when it runs one.
run() { # <feed file> -> sets out and rc, stopping at the deploy step
  out=$(cd "$ROOT" && PRISM_FEED_FILE="$1" PRISM_STOP_AT_DEPLOY=1 STAMP_BUILD_PROOF_REF="$PROOF_REF" bash "$DEPLOY" 2>&1)
  rc=$?
}

run "$TMP/feed.json"
case "$out" in
  *"the feed names PRISM 1.0.155 for the family"*) ok "the deploy pins the feed's version and prints it";;
  *) bad "the deploy never said which version it pinned: $(printf '%s' "$out" | tail -3)";;
esac
case "$out" in
  *"7 of them name 1.0.155"*) ok "and names the feed row the label came from";;
  *) bad "the pin did not name the feed row it came from: $(printf '%s' "$out" | tail -3)";;
esac
case "$out" in
  *"FAIL: the version this deploy would advertise could not be read from the feed"*)
    bad "the deploy refused a readable feed";;
  *) ok "a readable feed does not stop the deploy";;
esac

run "$TMP/does-not-exist.json"
if [ "$rc" != "0" ]; then ok "an unreadable feed stops the deploy (exit $rc)"; else bad "an unreadable feed let the deploy continue"; fi
case "$out" in
  *"could not be read from the feed, and the deploy does not assert one of its own"*) ok "and says that it will not assert a version of its own";;
  *) bad "an unreadable feed did not say why it stopped: $(printf '%s' "$out" | tail -3)";;
esac
case "$out" in
  *"wrangler"*"pages deploy"*|*"Deployment complete"*) bad "something was uploaded on an unreadable feed";;
  *) ok "nothing was uploaded";;
esac

if [ "$fails" = "0" ]; then echo "fixture passed: 6 case(s), the real deploy script, no upload"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
