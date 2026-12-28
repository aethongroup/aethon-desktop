#!/usr/bin/env bash
# hand-publish-is-recorded.sh - a release that went public outside its own lane says so, in the release.
#
# WHY THIS EXISTS. On 2026-12-28 alhayat-room-android-v1.5.327 and v1.5.328 went public at 09:41:44Z and
# 09:41:45Z. Their own publish steps had failed at 09:25:25Z and 09:37:31Z and neither run published them; a lane
# holding RELEASE_TOKEN flipped both by API, on an explicit instruction, because the identity checks had already
# passed on exactly those bytes and the provenance guard had refused the objects for their shape. The act was
# defensible. The silence was not: the run list showed a publish step that failed and a release that was public
# anyway, and finding out why took two hours of archaeology across three run listings. A hand-publish is not the
# defect this refuses - a hand-publish nobody can see is.
#
# THE QUESTION THIS ASKS, AND WHY IT IS ABOUT TIME RATHER THAN STEP NAMES. A release body names the run that built
# it ("Built by run .../actions/runs/<id>"). If the release went public AFTER that run had ended, then no step of
# that run published it - the run was already over - and something else did. If it went public while the run was
# still live, its own lane published it, whatever the step was called. Step names vary by family and reading them
# is how a check becomes a guess; the two timestamps are the fact.
#
# WHAT IT REQUIRES WHEN THE PUBLISH WAS SOMEBODY ELSE'S. A line in the body, in these words, so the next person
# reading the run list finds a release that explains itself:
#
#   Published by hand at <ISO time>: the provenance guard refused this object for <reason>; the identity checks had
#   passed on <what they named>; authorised by <who>.
#
# A hand-publish is allowed only when the identity checks have passed on exactly those bytes AND the guard's refusal
# was about the object's provenance shape rather than an unverified artifact. That distinction is the difference
# between an override and a shortcut, and this check enforces the recording of it, not the judgement - the judgement
# is the person's, and the release body is where they make it.
#
# usage: hand-publish-is-recorded.sh <tag> [--repo OWNER/NAME] [--grace SECONDS] [--self-test]
# exit:  0 recorded, published by its own lane, or not published; 1 published by hand and not recorded;
#        2 usage; 3 could not tell (no run named, or the API did not answer)
set -uo pipefail
GRACE=120
TAG=''; REPO=${GITHUB_REPOSITORY:-}; GH_BIN=${PROVENANCE_GH:-${GH_BIN:-gh}}
while [ $# -gt 0 ]; do
  case "$1" in
    --self-test) SELF=1; shift ;;
    --repo) REPO=${2:-}; shift 2 ;;
    --grace) GRACE=${2:-120}; shift 2 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    -*) echo "unknown argument: $1" >&2; exit 2 ;;
    *) TAG=$1; shift ;;
  esac
done
api() { "$GH_BIN" api "$1"; }
epoch() { date -u -d "${1:-}" +%s 2>/dev/null || echo ''; }
recorded() {
  local body=$1
  printf '%s' "$body" | grep -qiF 'published by hand at' || return 1
  printf '%s' "$body" | grep -qiF 'the provenance guard refused' || return 1
  printf '%s' "$body" | grep -qiF 'identity checks had passed' || return 1
  printf '%s' "$body" | grep -qiF 'authorised by' || return 1
  return 0
}
SENTENCE='Published by hand at <ISO time>: the provenance guard refused this object for <reason>; the identity checks had passed on <what they named>; authorised by <who>.'

judge() { # judge <release-json> <run-json>
  local rel=$1 run=$2 draft body rid ended status pub e_end e_pub
  draft=$(printf '%s' "$rel" | jq -r '.draft // false')
  body=$(printf '%s' "$rel" | jq -r '.body // ""')
  if [ "$draft" = "true" ]; then echo "not published: $TAG is a draft, so there is nothing to record"; return 0; fi
  rid=$(printf '%s' "$body" | grep -oE 'actions/runs/[0-9]+' | head -1 | cut -d/ -f3)
  if [ -z "${rid:-}" ]; then
    echo "COULD-NOT-RUN: $TAG's body names no run, so whether its own lane published it was not measured. A release that cannot say which run built it cannot say whether a hand published it either."
    return 3
  fi
  # A RUN THAT IS COMPLETED CAN STILL HAVE NO completed_at, AND READING ONLY THAT FIELD CALLS A FINISHED RUN UNFINISHED.
  # Measured 2026-12-28 on this repository: run 52264943061 is status completed, conclusion failure, and
  # "completed_at": null, with updated_at 09:25:55Z. alhayat-room-android-v1.5.327 went public at 09:41:44Z - sixteen
  # minutes after that run ended - and this check said "the run had not finished when this was read, so a publish in it is
  # its own lane's: nothing to record". A false pass on the exact case the check exists for. updated_at is the end time
  # GitHub records for a run that completed without a completed_at, so it is the fallback; a run whose status is not
  # completed is genuinely in flight and still takes the in-flight path.
  ended=$(printf '%s' "$run" | jq -r '.completed_at // empty')
  status=$(printf '%s' "$run" | jq -r '.status // empty')
  if [ -z "${ended:-}" ] && [ "$status" = "completed" ]; then ended=$(printf '%s' "$run" | jq -r '.updated_at // empty'); fi
  if [ -z "${ended:-}" ]; then
    echo "the run $rid that built $TAG had not finished when this was read, so a publish in it is its own lane's: nothing to record"
    return 0
  fi
  pub=$(printf '%s' "$rel" | jq -r '.published_at // empty')
  e_end=$(epoch "$ended"); e_pub=$(epoch "$pub")
  if [ -z "$e_end" ] || [ -z "$e_pub" ]; then
    echo "COULD-NOT-RUN: the times of $TAG ($pub) and of run $rid ($ended) could not be read, so whether the lane published it was not measured"
    return 3
  fi
  if [ "$e_pub" -le "$((e_end + GRACE))" ]; then
    echo "published by its own lane: $TAG went public at $pub, and the run that built it ended at $ended - the publish happened while that run was live, so nothing outside it is being claimed"
    return 0
  fi
  if recorded "$body"; then
    echo "recorded: $TAG went public at $pub, after run $rid ended at $ended - it was published by hand and the body says so"
    return 0
  fi
  echo "FAIL: $TAG went public at $pub, after the run that built it (run $rid) ended at $ended, so its own lane did not publish it - and its body carries no record of who did. Add this line to the body, with the reason the guard gave and who authorised it:"
  echo "  $SENTENCE"
  return 1
}

self_test() {
  local d fails=0 out rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  cat > "$d/gh" <<'G'
#!/usr/bin/env bash
case "$2" in
  *"/releases/tags/"*) cat "$FIX/rel.json" ;;
  *"/actions/runs/"*) cat "$FIX/run.json" ;;
  *) echo "stub: unexpected path $2" >&2; exit 1 ;;
esac
G
  chmod +x "$d/gh"
  local B='Built by run https://github.com/o/r/actions/runs/123 from abcdef.'
  local OVER='Published by hand at 2026-12-28T09:41:43Z: the provenance guard refused this object for the pre-creator shape; the identity checks had passed on the tag, the commit and the asset; authorised by main.'
  run_case() { # run_case <name> <rel-json> <run-json> <want-rc>
    mkdir -p "$d/$1"; printf '%s' "$2" > "$d/$1/rel.json"; printf '%s' "$3" > "$d/$1/run.json"
    out=$(FIX="$d/$1" GH_BIN="$d/gh" "$0" v1 --repo o/r 2>&1); rc=$?
    [ "$rc" = "$4" ] || { echo "self-test FAILED: $1 exited $rc, wanted $4 (said: $out)"; fails=$((fails+1)); }
    printf '%s' "$out"
  }
  out=$(run_case lane-published "{\"draft\":false,\"published_at\":\"2026-12-28T09:47:26Z\",\"body\":\"$B\"}" '{"completed_at":"2026-12-28T09:47:55Z"}' 0)
  printf '%s' "$out" | grep -q 'published by its own lane' || { echo "self-test FAILED: a release published while its run was live was not read as its lane's"; fails=$((fails+1)); }
  out=$(run_case hand-unrecorded "{\"draft\":false,\"published_at\":\"2026-12-28T09:41:44Z\",\"body\":\"$B\"}" '{"completed_at":"2026-12-28T09:25:50Z"}' 1)
  printf '%s' "$out" | grep -q 'FAIL: v1' || { echo "self-test FAILED: an unrecorded hand-publish was not refused by name"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -qF 'Published by hand at' || { echo "self-test FAILED: the refusal did not print the sentence to add"; fails=$((fails+1)); }
  out=$(run_case hand-recorded "{\"draft\":false,\"published_at\":\"2026-12-28T09:41:44Z\",\"body\":\"$B $OVER\"}" '{"completed_at":"2026-12-28T09:25:50Z"}' 0)
  printf '%s' "$out" | grep -q '^recorded:' || { echo "self-test FAILED: a recorded hand-publish was not accepted"; fails=$((fails+1)); }
  out=$(run_case draft "{\"draft\":true,\"published_at\":null,\"body\":\"$B\"}" '{"completed_at":"2026-12-28T09:25:50Z"}' 0)
  printf '%s' "$out" | grep -q 'not published' || { echo "self-test FAILED: a draft was not read as nothing to record"; fails=$((fails+1)); }
  out=$(run_case no-run "{\"draft\":false,\"published_at\":\"2026-12-28T09:41:44Z\",\"body\":\"no run named here\"}" '{"completed_at":"2026-12-28T09:25:50Z"}' 3)
  printf '%s' "$out" | grep -q 'COULD-NOT-RUN' || { echo "self-test FAILED: a body naming no run was not read as could-not-run"; fails=$((fails+1)); }
  out=$(run_case still-running "{\"draft\":false,\"published_at\":\"2026-12-28T09:41:44Z\",\"body\":\"$B\"}" '{"completed_at":null}' 0)
  printf '%s' "$out" | grep -q 'had not finished' || { echo "self-test FAILED: a release published inside a run still in flight was not accepted"; fails=$((fails+1)); }
  rm -rf "$d"
  [ "$fails" = 0 ] || return 1
  echo "self-test passed: a release published while its own run was live needs no record, one published after that run ended without a record fails and prints the sentence, one with the record passes, a draft is nothing to record, a body naming no run is could-not-run, and a run still in flight is its own lane's"
  return 0
}
if [ "${SELF:-}" = "1" ]; then self_test; exit $?; fi
[ -n "$TAG" ] || { echo "usage: hand-publish-is-recorded.sh <tag> [--repo OWNER/NAME]" >&2; exit 2; }
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no repository - set GITHUB_REPOSITORY or pass --repo owner/name" >&2; exit 3; }
rel=$(api "repos/$REPO/releases/tags/$TAG" 2>/dev/null) || { echo "COULD-NOT-RUN: the release $TAG could not be read"; exit 3; }
rid=$(printf '%s' "$rel" | jq -r '.body // ""' | grep -oE 'actions/runs/[0-9]+' | head -1 | cut -d/ -f3)
run='{}'
if [ -n "${rid:-}" ]; then run=$(api "repos/$REPO/actions/runs/$rid" 2>/dev/null) || run='{}'; fi
judge "$rel" "$run"
exit $?
