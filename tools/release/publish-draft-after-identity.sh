#!/usr/bin/env bash
# publish-draft-after-identity.sh - a release goes public only after its own bytes have been checked.
#
# WHY THE ORDER IS THE WHOLE POINT. alhayat-room-android-publish.yml created the release as a draft, uploaded the
# APK and its sidecar, flipped it public with publish-platforms.sh, and only THEN ran the provenance check in the
# next step. Measured 2026-12-28: runs 52250679104, 52251222981 and 52256799110 each published
# alhayat-room-android-v1.5.323, .324 and .325 and then failed at "Say what the release was built from". Three
# artifacts were downloadable and installable, the tag named them, and the check that says whether they should be
# public had not run yet. A check after the door is open is a receipt, not a gate: it cannot refuse anything, and
# the only thing its red changed was the colour of a badge.
#
# So: the draft is uploaded, the identity check reads the uploaded bytes (the same comparison, against the draft's
# own assets, which the token the job already holds can download), and only a pass calls the publisher. A failure
# leaves a draft nobody can install, and the tag - which is what people and the self-updater follow - is never
# written, because GitHub creates the tag ref when the release is published.
#
# usage: publish-draft-after-identity.sh <tag> --asset NAME --sidecar NAME [--repo OWNER/REPO]
# Exit: 0 the release is public and carries the asset;
#       1 the identity check refused, or the publisher refused, or the release was still a draft afterwards;
#       3 nothing could be measured (the release could not be read back).
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
PROVENANCE=${PROVENANCE_STEP:-$HERE/provenance-step.sh}
PUBLISH=${PUBLISH_PLATFORMS:-$HERE/publish-platforms.sh}
GH_BIN=${PROVENANCE_GH:-gh}

self_test() {
  local d fails=0 out rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  # stubs: a provenance check that passes or refuses, a publisher that passes or refuses, and a gh that reports
  # the release as a draft or as public with the asset on it.
  printf '#!/bin/sh\necho "RESULT: the identity agrees"\nexit 0\n' > "$d/prov-ok.sh"
  printf '#!/bin/sh\necho "FAIL: the tag names commit %s and the APK inside it says it was built from %s"\nexit 1\n' aaaa bbbb > "$d/prov-bad.sh"
  printf '#!/bin/sh\necho "published the platform set"\nexit 0\n' > "$d/pub-ok.sh"
  printf '#!/bin/sh\necho "FAIL: the mac dmg is missing, so it stays a draft"\nexit 4\n' > "$d/pub-bad.sh"
  cat > "$d/gh-public" <<'G'
#!/bin/sh
echo '{"isDraft":false,"assets":[{"name":"A.apk","digest":"sha256:aa","size":1}]}'
G
  cat > "$d/gh-draft" <<'G'
#!/bin/sh
echo '{"isDraft":true,"assets":[]}'
G
  chmod +x "$d"/*.sh "$d"/gh-public "$d"/gh-draft

  out=$(PROVENANCE_GH="$d/gh-draft" PROVENANCE_STEP="$d/prov-bad.sh" PUBLISH_PLATFORMS="$d/pub-ok.sh" "$0" t-v1 --asset A.apk --sidecar A.apk.sha256 --repo x/y 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: an identity that disagrees did not stop the publish (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'REFUSED' || { echo "self-test FAILED: the refusal does not say it refused"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -qi 'draft' || { echo "self-test FAILED: the refusal does not say the release stays a draft"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'published the platform set' && { echo "self-test FAILED: the publisher ran after the identity check refused"; fails=$((fails+1)); }

  out=$(PROVENANCE_GH="$d/gh-draft" PROVENANCE_STEP="$d/prov-ok.sh" PUBLISH_PLATFORMS="$d/pub-bad.sh" "$0" t-v1 --asset A.apk --sidecar A.apk.sha256 --repo x/y 2>&1); rc=$?
  [ $rc -eq 4 ] || { echo "self-test FAILED: the publisher's own refusal was not passed through (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -qi 'stays a draft' || { echo "self-test FAILED: a refused publish does not say the release stays a draft"; fails=$((fails+1)); }

  out=$(PROVENANCE_GH="$d/gh-draft" PROVENANCE_STEP="$d/prov-ok.sh" PUBLISH_PLATFORMS="$d/pub-ok.sh" "$0" t-v1 --asset A.apk --sidecar A.apk.sha256 --repo x/y 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a publisher that returned 0 and left the release a draft was accepted (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'still a draft' || { echo "self-test FAILED: the readback does not say the release is still a draft"; fails=$((fails+1)); }

  out=$(PROVENANCE_GH="$d/gh-public" PROVENANCE_STEP="$d/prov-ok.sh" PUBLISH_PLATFORMS="$d/pub-ok.sh" "$0" t-v1 --asset A.apk --sidecar A.apk.sha256 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a checked, published release did not pass (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'public' || { echo "self-test FAILED: the pass does not say the release is public"; fails=$((fails+1)); }

  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: an identity that disagrees never reaches the publisher, a refused publish stays a draft, a publisher that leaves it a draft is caught, and a checked public release passes"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: publish-draft-after-identity.sh <tag> --asset NAME --sidecar NAME [--repo OWNER/REPO]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --asset) ASSET=${2:-}; shift 2 ;;
    --sidecar) SIDECAR=${2:-}; shift 2 ;;
    --repo) REPO=${2:-}; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }
[ -n "$ASSET" ] || { echo "FAIL: no --asset given, so there is nothing to check the release against"; exit 2; }

# THE GATE, BEFORE THE DOOR. The draft's assets are what this reads: the same comparison, against the same bytes,
# at the only moment it can still refuse.
if ! bash "$PROVENANCE" "$TAG" --asset "$ASSET" --sidecar "$SIDECAR" --repo "$REPO"; then
  echo "REFUSED: the identity check on $TAG did not pass, so $TAG stays a draft and no tag is written. A draft nobody can install is the correct failure: the bytes are already uploaded, and the check that says whether they are what they claim ran before anything followed them."
  exit 1
fi

bash "$PUBLISH" "$TAG" --repo "$REPO"; prc=$?
if [ "$prc" -ne 0 ]; then
  echo "the publisher refused $TAG (exit $prc), so it stays a draft and no tag is written"
  exit "$prc"
fi

# AND THE READBACK, because a publisher that returns 0 and leaves the release a draft is a green tick over
# nothing. One question, answered by the release itself.
STATE=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json isDraft,assets 2>/dev/null) || {
  echo "COULD NOT MEASURE: $TAG could not be read back after the publisher ran, so whether it is public is unknown"; exit 3; }
case "$STATE" in
  *'"isDraft":true'*) echo "FAIL: $TAG is still a draft after the publisher returned 0, so nothing was published and the tag does not exist"; exit 1 ;;
esac
case "$STATE" in
  *"$ASSET"*) echo "$TAG is public and carries $ASSET" ;;
  *) echo "FAIL: $TAG is public but carries no $ASSET, so the release does not hold the bytes that were checked"; exit 1 ;;
esac
exit 0
