#!/bin/bash
# A FAILED CUT MUST LEAVE NOTHING BEHIND THAT REFUSES THE NEXT ONE.
#
# The tag is created in the release job after every leg is green, and the draft follows it - so a failure
# between those two points leaves a tag naming this commit and a release nobody finished, and the next cut
# for the same version is refused because the tag already names an older tree. That cost alhayat-room 1.5.58
# three runs on 2026-12-21, and none of it was visible from outside.
#
# This removes exactly what the failing run created, and it is told which that is by a marker the creating
# step writes: the tag on line 1, the commit it named on line 2. Everything else is left alone, and every
# refusal says which case it found:
#   - no marker            this run created no ref; nothing of its own exists
#   - published release    never removed, and neither is the tag that names it
#   - ref names other sha  another run created or moved it; not this run's to remove
#   - draft state unknown  nothing is deleted on a reading that failed
#
# Usage: failed-cut-cleanup.sh <owner/repo> <marker-file>
# Exit: 0 in every case that leaves the repository as it should be, 1 when a delete could not be done.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
REPO="${1:?failed-cut-cleanup.sh needs owner/repo}"
MARKER="${2:?failed-cut-cleanup.sh needs the marker file the creating step wrote}"
if [ ! -f "$MARKER" ]; then
  echo "this run created no tag ref, so it has nothing of its own to remove; a failure before the ref exists leaves nothing behind"
  exit 0
fi
OWN_TAG=$(sed -n 1p "$MARKER")
OWN_SHA=$(sed -n 2p "$MARKER")
[ -n "$OWN_TAG" ] && [ -n "$OWN_SHA" ] || { echo "COULD-NOT-RUN: the marker does not name a tag and a commit (read '$OWN_TAG' '$OWN_SHA'), so nothing is deleted"; exit 1; }
echo "this run created $OWN_TAG on $OWN_SHA, and the cut failed after that"
DRAFT=$(gh release view "$OWN_TAG" --repo "$REPO" --json isDraft --jq '.isDraft' 2>/dev/null || echo "absent")
case "$DRAFT" in
  true)
    echo "deleting the draft release $OWN_TAG, which this run created and never published"
    gh release delete "$OWN_TAG" --repo "$REPO" --yes 2>&1 | tail -2 || { echo "COULD-NOT-RUN: the draft could not be deleted, so it is still there"; exit 1; } ;;
  absent)
    echo "no release is recorded under $OWN_TAG, so there is no draft to delete" ;;
  false)
    echo "REFUSING TO TOUCH $OWN_TAG: its release is PUBLISHED. A published release and the tag that names it are not removed to retry a cut; this run's failure is reported instead."
    exit 0 ;;
  *)
    echo "COULD-NOT-RUN: whether $OWN_TAG's release is a draft could not be read (got '$DRAFT'), so nothing is deleted"
    exit 0 ;;
esac
# A REF THAT IS ABSENT IS NOT A REF THAT NAMES ANOTHER TREE. gh prints the API's error body on stdout when the
# read fails, so a bare `|| echo ""` leaves the JSON in the variable: measured 2026-12-21 on the first run of
# this script, the delete succeeded, the read-back after it put {"message":"Not Found"...} in the variable, and
# the rule warned that a ref it had just removed was still there. A value counts as a ref only when it is a sha.
ref_sha() {
  local out
  if out=$(gh api "repos/${REPO}/git/ref/tags/${1}" --jq '.object.sha' 2>/dev/null); then
    if printf '%s' "$out" | grep -Eq '^[0-9a-f]{40}$'; then printf '%s' "$out"; return 0; fi
    printf 'unreadable'; return 0
  fi
  printf 'gone'
}
NOW_SHA=$(ref_sha "$OWN_TAG")
if [ "$NOW_SHA" = "gone" ]; then
  echo "the ref $OWN_TAG is already gone, so there is nothing to delete"
  exit 0
fi
if [ "$NOW_SHA" != "$OWN_SHA" ]; then
  echo "REFUSING TO DELETE $OWN_TAG: it now names $NOW_SHA and this run built $OWN_SHA. A ref another run created or moved is not this run's to remove."
  exit 0
fi
echo "deleting $OWN_TAG at $NOW_SHA, the ref this run created and never published"
gh api -X DELETE "repos/${REPO}/git/refs/tags/${OWN_TAG}" >/dev/null 2>&1 || { echo "COULD-NOT-RUN: the ref could not be deleted, so the next cut for this version will be refused by it"; exit 1; }
LEFT=$(ref_sha "$OWN_TAG")
echo "read back: $OWN_TAG is $LEFT"
if [ "$LEFT" != "gone" ]; then
  echo "::warning::the ref $OWN_TAG is still on the remote after the delete; the next cut for this version will be refused by it"
  exit 1
fi
exit 0
