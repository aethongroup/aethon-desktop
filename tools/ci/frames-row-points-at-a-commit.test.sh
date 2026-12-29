#!/usr/bin/env bash
# THE ROW MUST NAME A BUILD A READER CAN RESOLVE. Measured 2026-12-29: the clock compared the served id against
# the tag's suffix, so a row could only be pointed if somebody had named a tag after the id. prism-axd served
# v7ddd5025855b, deployed from commit 0d79c1660, and no tag named either - the row was stale for a reason that had
# nothing to do with staleness.
#
# So a row may name the commit its deployment was built from, and these cases prove the three answers apart:
#   a commit that derives the served build        -> POINTED
#   a commit that derives a different build       -> UNMEASURED, both ids named, nothing dispatched
#   no commit, a tag that matches                 -> POINTED (the fallback still works)
#   a commit whose tree carries no such source    -> UNMEASURED with that reason (EON's shape: the commit exists in
#                                                    the repository it names and that tree cannot be derived)
#   a commit with no repo                         -> UNMEASURED, refusing to assume aethon-desktop
# and that a row that cannot be read at all says COULD-NOT-RUN instead of borrowing either verdict.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
HELPER="$ROOT/tools/release/frames-row-build-id.mjs"
BUILD_ID="$ROOT/tools/release/build-id.py"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

mkrepo() { # <dir> <path>...
  local d="$1"; shift
  git -C "$d" init -q 2>/dev/null || { mkdir -p "$d"; git -C "$d" init -q; }
  git -C "$d" config uploadpack.allowAnySHA1InWant true
  for p in "$@"; do mkdir -p "$d/$(dirname "$p")"; printf 'content of %s\n' "$p" > "$d/$p"; done
  git -C "$d" add -A
  git -C "$d" -c user.email=fixture@example.invalid -c user.name=fixture commit -qm "fixture tree"
  git -C "$d" rev-parse HEAD
}

ask() { # <row json> <served> -> sets out and rc
  out=$(node "$HELPER" --row "$1" --served "$2" --build-id-py "$BUILD_ID" 2>&1); rc=$?
}

# A tree that really carries PRISM's served root, so the derivation is the tool's own answer and not a stub.
PRISTREE="$TMP/prism-repo"
PCOMMIT=$(mkrepo "$PRISTREE" "prism/desk-src/app/index.html" "prism/desk-src/app/sw.js")
PID=$(python3 "$BUILD_ID" prism --from-roots "$PRISTREE" | sed -n 's/^build //p')
if [ -n "$PID" ] && [ "$PID" != "none" ]; then ok "the fixture's own tree derives $PID with the real build-id.py"; else bad "the fixture could not derive a build id from its own tree (got '$PID'), so the cases below would prove nothing"; fi

ask "{\"label\":\"PRISM\",\"repo\":\"$PRISTREE\",\"commit\":\"$PCOMMIT\"}" "$PID"
case "$out" in
  "POINTED PRISM $PID") ok "a commit whose tree derives the served build points the row at it";;
  *) bad "a matching commit did not point the row: $out";;
esac

ask "{\"label\":\"PRISM\",\"repo\":\"$PRISTREE\",\"commit\":\"$PCOMMIT\"}" "vdeadbeef"
case "$out" in
  "UNMEASURED PRISM:"*"serves vdeadbeef"*"$PID"*) ok "a commit that derives another build leaves the row unmeasured with both ids named";;
  *) bad "a mismatched commit did not name both ids: $out";;
esac
case "$rc" in 0) ok "and it is unmeasured, not a failure (exit 0)";; *) bad "a stale row exited $rc instead of 0";; esac

ask '{"label":"PRISM","tag":"prism-web-v98cb3ca"}' "v98cb3ca"
case "$out" in "POINTED PRISM v98cb3ca") ok "a row with no commit still falls back to its tag";; *) bad "the tag fallback stopped working: $out";; esac

# EON's shape: the commit exists in the repository the row names, and that tree has no eon source to derive.
EONTREE="$TMP/eon-repo"
ECOMMIT=$(mkrepo "$EONTREE" "README.md")
ask "{\"label\":\"EON\",\"repo\":\"$EONTREE\",\"commit\":\"$ECOMMIT\"}" "v72e8930"
case "$out" in
  "UNMEASURED EON:"*"carries no tree this product can be derived from"*) ok "a commit whose tree has no source for the product is unmeasured with that reason";;
  *) bad "the EON refusal shape came out as something else: $out";;
esac
case "$rc" in 0) ok "and EON's shape is unpointed, not failed and not green";; *) bad "the EON shape exited $rc, so it was reported as a failure or a could-not-run";; esac

ask '{"label":"PRISM","commit":"0d79c1660"}' "v7ddd5025855b"
case "$out" in
  "UNMEASURED PRISM:"*"no repo"*"refusing to assume"*) ok "a commit with no repo refuses rather than assuming aethon-desktop";;
  *) bad "a repo-less commit did not refuse: $out";;
esac

ask '{"label":"NUR"}' "v283"
case "$out" in "UNMEASURED NUR:"*"neither a commit nor a tag"*) ok "a row with neither names what it is missing";; *) bad "a row with neither came out as: $out";; esac

ask '{"label":"PRISM","repo":"aethongroup/does-not-exist","commit":"0123456789abcdef0123456789abcdef01234567"}' "v7ddd5025855b"
case "$out" in "COULD-NOT-RUN:"*) ok "a commit that cannot be fetched is could-not-run, not a stale row";; *) bad "an unreadable commit borrowed another verdict: $out";; esac
case "$rc" in 3) ok "and it exits 3, the fleet's could-not-measure code";; *) bad "an unreadable commit exited $rc, not 3";; esac

ask '{"label":"PRISM","tag":"prism-web-v98cb3ca"}' ""
case "$out" in "COULD-NOT-RUN:"*) ok "a deployment that did not say which build it is is could-not-run";; *) bad "an unknown served build borrowed another verdict: $out";; esac

if [ "$fails" -gt 0 ]; then
  echo "FAIL: $fails case(s) did not hold"
  exit 1
fi
echo "fixture passed: the row names a commit, a tag or nothing, and each answer is its own"
