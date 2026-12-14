#!/usr/bin/env bash
# pull-release.sh <tag> - take a published release back down, and prove the tag went with it.
#
# Written because a release that turns out to be wrong has to be reversible by someone under pressure, and
# reconstructing the unwind at that moment is how a tag is left behind pointing at nothing. The proof runs a
# frame check before it publishes, and this is the other half: what to do if the frame comes back wrong.
#
#   pull-release.sh --self-test    the four refusals, each fired against a fake gh
#
# A tag that outlives its release is worse than either alone: it resolves, it is not a draft, and it promises a
# download that does not exist. So the tag's absence is confirmed by asking again, not assumed from the delete.
#
# WHY THIS IS DISPATCHED FROM main AND NOTHING ELSE. A release can only be cut from the default branch. Dispatch
# the same workflow from a temporary branch or tag and the job fails in about one second with zero steps, no
# runner and no log; the environment refuses it with
#   Branch "pin-..." is not allowed to deploy to signing due to environment protection rules
# Measured 2026-12-14 on three attempts (a sha, a tag, a branch) while trying to pin a publish to the commit the
# frames were taken from. So: pin the RECEIPT, not the ref - the release body carries the run id and the commit,
# and the proof ran in that same run. And read the shape of a red: one second, zero steps, no log is "never
# built", not "failed", and it is about the branch or the environment rather than the code.
set -uo pipefail

# The cases this file has. The suite counts them as it runs them and fails when the two disagree, so this number
# is checked by the run rather than believed: tools/ci/lint-fixture-coverage.py reads it as the file's claim.
CASES_DECLARED=7

# The cases below are the four refusals this script can raise, each fired against a fake gh, plus the two
# paths that must pass. A refusal nobody has watched fire is a refusal that may not work: the frame check
# that this script exists to undo was itself once a check with no case.
self_test() {
  T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so no case ran"; exit 3; }
  trap 'rm -rf "$T"' EXIT
  mkdir -p "$T/bin"
  cat > "$T/bin/gh" <<'FAKE'
#!/usr/bin/env bash
# A fake gh. Every answer comes from FAKE_STATE, so each case below asks for one behaviour and nothing else.
state="${FAKE_STATE:?}"
case "$1" in
  release)
    case "$2" in
      view)
        case "$state" in
          view-error) echo "HTTP 500: the API did not answer" >&2; exit 1 ;;
          no-release) echo "release not found" >&2; exit 1 ;;
          *) echo '{"tagName":"v9"}'; exit 0 ;;
        esac ;;
      delete)
        case "$state" in
          release-delete-fails) echo "HTTP 500: cannot delete" >&2; exit 1 ;;
          *) exit 0 ;;
        esac ;;
    esac ;;
  api)
    if [ "${2:-}" = "--method" ]; then
      case "$state" in
        tag-delete-fails) echo "HTTP 500: cannot delete the ref" >&2; exit 1 ;;
        *) exit 0 ;;
      esac
    fi
    n=$(cat "$FAKE_COUNT" 2>/dev/null || echo 0); n=$((n + 1)); printf '%s' "$n" > "$FAKE_COUNT"
    case "$state" in
      no-tag|no-release) echo "Not Found" >&2; exit 1 ;;
      tag-survives) echo '{"ref":"refs/tags/v9"}'; exit 0 ;;
      tag-delete-fails) [ "$n" = 1 ] && { echo '{"ref":"refs/tags/v9"}'; exit 0; }; echo "Not Found" >&2; exit 1 ;;
      *) [ "$n" = 1 ] && { echo '{"ref":"refs/tags/v9"}'; exit 0; }; echo "Not Found" >&2; exit 1 ;;
    esac ;;
esac
exit 0
FAKE
  chmod +x "$T/bin/gh"
  fails=0
  cases=0
  run() { # <label> <state> <wanted exit> <text that must appear>
    label=$1; state=$2; want=$3; text=$4
    cases=$((cases + 1))
    printf '0' > "$T/count"
    out=$(FAKE_STATE="$state" FAKE_COUNT="$T/count" PATH="$T/bin:$PATH" GH_TOKEN=test-token \
          bash "$0" v9 2>&1); rc=$?
    if [ "$rc" != "$want" ] || ! printf '%s' "$out" | grep -qF -- "$text"; then
      echo "SELF-TEST FAIL: $label -> exit $rc, wanted $want carrying '$text': $out"
      fails=$((fails + 1)); return
    fi
    echo "PASS self-test: $label (exit $rc)"
  }
  run "a clean unwind leaves nothing behind"        clean            0 "PASS: v9 is gone"
  run "nothing to pull is a pass, not a failure"    no-release       0 "no release v9 to delete"
  run "asking about the release failed, so nothing was deleted" view-error 3 "COULD-NOT-RUN"
  run "the release could not be deleted"            release-delete-fails 1 "the release v9 could not be deleted"
  run "the tag exists and its delete failed"        tag-delete-fails 1 "tag v9 exists and could not be deleted"
  run "the tag still resolves after the delete"     tag-survives     1 "still resolves after the delete"
  cases=$((cases + 1))
  out=$(GH_TOKEN=test-token bash "$0" 2>&1); rc=$?
  if [ "$rc" = 2 ] && printf '%s' "$out" | grep -qF "usage:"; then
    echo "PASS self-test: no tag is a usage refusal (exit 2)"
  else
    echo "SELF-TEST FAIL: no tag -> exit $rc: $out"; fails=$((fails + 1))
  fi
  echo "CASES RUN: $cases"
  if [ "$cases" != "$CASES_DECLARED" ]; then
    echo "SELF-TEST FAIL: the declaration says $CASES_DECLARED case(s) and the run executed $cases"
    return 1
  fi
  if [ "$fails" -ne 0 ]; then echo "SELF-TEST FAIL: $fails case(s) wrong"; return 1; fi
  echo "PASS self-test: $cases cases, the four refusals and the two passes among them"
  return 0
}
if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

TAG="${1:-}"
REPO="${REPO:-aethongroup/aethon-desktop}"
[ -n "$TAG" ] || { echo "usage: pull-release.sh <tag>"; exit 2; }
: "${GH_TOKEN:?GH_TOKEN must be set - the release token, the one that can write a ref}"

if out=$(gh release view "$TAG" --repo "$REPO" 2>&1); then
  gh release delete "$TAG" --repo "$REPO" --yes --cleanup-tag || { echo "FAIL: the release $TAG could not be deleted"; exit 1; }
  echo "deleted release $TAG"
else
  case "$out" in
    *"release not found"*|*"HTTP 404"*|*"Not Found"*) echo "no release $TAG to delete" ;;
    *) echo "COULD-NOT-RUN: could not ask whether $TAG exists, so nothing was deleted: $(printf '%s' "$out" | head -1)"; exit 3 ;;
  esac
fi

if gh api "repos/$REPO/git/ref/tags/$TAG" >/dev/null 2>&1; then
  gh api --method DELETE "repos/$REPO/git/refs/tags/$TAG" >/dev/null || { echo "FAIL: tag $TAG exists and could not be deleted"; exit 1; }
  echo "deleted tag $TAG"
fi

if gh api "repos/$REPO/git/ref/tags/$TAG" >/dev/null 2>&1; then
  echo "FAIL: tag $TAG still resolves after the delete, so it would still promise a download"
  exit 1
fi
echo "PASS: $TAG is gone - no release, no tag, nothing left promising a download"
