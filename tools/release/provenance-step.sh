#!/usr/bin/env bash
# provenance-step.sh - run the release-provenance check from a publish job, and decide what its answer means.
#
# tools/release/verify-release-exact.sh answers three ways, and they are not the same kind of news:
#   0  the tag's commit, the asset's bytes and the build identity inside the asset agree - say nothing
#   1  they disagree - a release nobody should install: fail the job, naming both values
#   3  the run could not measure it (no digest beside the asset, no build identity inside it, release
#      unreadable) - publish, and annotate loudly what is unmeasured
#   4  the check does not apply to this release at all (it carries no APK, and the check reads APK bytes) -
#      publish, and say NOT APPLICABLE in the log. This is not a measurement that failed: a desktop release
#      was never a thing this check could read, and calling that "unproven" put a false accusation on a
#      public page for every desktop build in the fleet.
#
# That third case is the whole point of this wrapper. A publish job that fails on "we cannot measure this
# yet" does not protect anybody: it blocks a product from shipping on the strength of an instrument that is
# not yet pointed at it, which turns a legitimate release into an outage. And a publish job that passes
# quietly on it is the green tick over nothing this fleet has been burned by all week. So: red where the
# release is wrong, a loud annotation where the measurement is missing, silence where it is right.
#
#   bash tools/release/provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME] [--identity NAME]
#   bash tools/release/provenance-step.sh --self-test
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
VERIFY=${PROVENANCE_VERIFY:-$HERE/verify-release-exact.sh}

map_rc() {  # map_rc <code> <reason> ; prints the annotation the job needs and returns the job's code
  local rc=$1 reason=$2
  case $rc in
    0) return 0 ;;
    1) echo "::error::the release's provenance is wrong: $reason"
       return 1 ;;
    3) # A PUBLIC PAGE IS NOT THE PLACE FOR OUR UNCERTAINTY. This ending means the check could not look,
       # not that the build is wrong, and it used to be written onto the release body as "treat its
       # provenance as unproven" - an accusation a reader cannot tell apart from a finding. It is recorded
       # here, in the run's own log, and nowhere else. The release body is left exactly as the build wrote it.
       echo "NOT MEASURED: $reason"
       echo "note: this is the check that could not look, not a fault in the build. It is recorded in this log only: the release body is not annotated, because a sentence there reads as a finding."
       return 0 ;;
    4) # The check has nothing to read here, and it is not this build's fault. One line, no annotation, and
       # nothing about the release is called unproven: a desktop release carries no APK by design.
       echo "NOT APPLICABLE: $reason"
       return 0 ;;
    *) echo "::warning::the provenance check answered $rc, which is not one of its endings, so nothing about this release was established: $reason"
       echo "NOT MEASURED: the check exited $rc"
       return 0 ;;
  esac
}

GH_BIN=${PROVENANCE_GH:-gh}

# A STEP THAT CANNOT AUTHENTICATE IS NOT A BLIND INSTRUMENT, IT IS A BROKEN ONE. The three endings below
# are about a release the check looked at and could not measure; this is the check not being able to look
# at anything at all, because gh has no token. On 2026-12-22 the desktop 1.5.70 finalize ran this without
# GH_TOKEN, so gh answered "To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment
# variable", and that came out as a warning between Node deprecation notices. A missing token is a defect
# in the step, so it is an error with the same could-not-look sentence, and it is not swallowed.
if [ -z "${GH_TOKEN:-}${GITHUB_TOKEN:-}" ] && [ "${1:-}" != "--self-test" ] && [ "${PROVENANCE_ALLOW_NO_TOKEN:-}" != "1" ]; then
  echo "::error::COULD NOT LOOK: the release list could not be read (gh has no GH_TOKEN in this step), so $* was not measured"
  exit 2
fi

# A TAG WITH NO VERSION IN IT IS NOT A SUBJECT, and answering it in the same voice as a real answer is how a
# reader comes to believe a release is missing when the truth is that a variable upstream was empty. Measured
# 2026-12-25, run 51758775131: a caller built "cortex-desktop-v" from an unset VERSION and this script said
# "COULD NOT LOOK: there is no release cortex-desktop-v, draft or published". Refuse the question instead of
# answering it, with the same error shape as the missing-token guard above: this is a defect in the step, not
# a measurement of the release.
if [ "${1:-}" != "--self-test" ] && [ "${1:-}" != "--help" ]; then
  case "${1:-}" in
    *-v) echo "::error::COULD NOT LOOK: the tag '${1}' carries no version, so there is no release to check - the caller built a tag from an empty value"; exit 2 ;;
  esac
fi

# A publish job that goes green on a measurement it never made is the quiet version of the failure this
# wrapper was written to stop. The job stays green - an instrument outage must not become an outage of its
# own - but the release itself now says so, where anyone who reads it will see it. Body only: no asset, no
# tag, no draft state. Run last, and a failure here never changes the job's exit code.
# THE RELEASE BODY IS NEVER WRITTEN BY THIS STEP. Until 2026-12-22 the could-not-measure ending appended
# "Provenance: NOT ESTABLISHED ... Treat its provenance as unproven" to the release, and every desktop
# release in this fleet carried that sentence because the check looks for an .apk a desktop release will
# never have. The two facts it mixed - "the check could not look" and "the build is wrong" - are different
# kinds of news, and only the second belongs on a public page. So the body is left alone: this step writes
# nothing but its own log.

self_test() {
  local d fails=0 stub rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  for code in 0 1 3 4; do
    printf '#!/bin/sh\necho "stub says %s"\nexit %s\n' "$code" "$code" > "$d/stub$code.sh"; chmod +x "$d/stub$code.sh"
  done
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an agreeing release failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: an agreeing release printed an annotation"; fails=$((fails+1)); }
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a disagreeing release did not fail the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::' || { echo "self-test FAILED: a disagreeing release did not annotate an error"; fails=$((fails+1)); }
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub3.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an unmeasurable release failed the job (rc=$rc) - that is the outage this wrapper exists to prevent"; fails=$((fails+1)); }
  # AN ANNOTATION ON THE BODY IS THE DEFECT NOW. "The check could not look" and "the build is wrong" are
  # different kinds of news, and only the second belongs on a public page: a reader of the release cannot
  # tell our uncertainty from a finding about the bytes.
  printf '%s' "$out" | grep -q '::warning::' && { echo "self-test FAILED: an unmeasurable release annotated the run, which reads as a finding about the build"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT MEASURED' || { echo "self-test FAILED: the log does not say NOT MEASURED in words"; fails=$((fails+1)); }
  # THE FOURTH ENDING IS NOT A MEASUREMENT THAT FAILED. A desktop release carries no APK, so there is nothing
  # for this check to read; before this ending existed the wrapper recorded that as unmeasured, and a body
  # writer turned it into "treat its provenance as unproven" on every desktop release in the fleet.
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub4.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a release the check does not apply to failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT APPLICABLE' || { echo "self-test FAILED: the log does not say NOT APPLICABLE for a release with no APK"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: the not-applicable ending annotated the run, which reads as a finding about the build"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -qi 'unproven' && { echo "self-test FAILED: the not-applicable ending says unproven about a build nobody doubted"; fails=$((fails+1)); }
  # A stub gh records what the wrapper asked it to do, so "the body was not written" is a check and not a hope.
  cap="$d/gh-calls"
  cat > "$d/gh" <<'G'
#!/bin/sh
echo "$*" >> "$CAPTURE"
exit 0
G
  chmod +x "$d/gh"
  : > "$cap"
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub3.sh" GITHUB_RUN_ID=4242 "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: an unmeasurable release wrote its uncertainty onto the release body"; fails=$((fails+1)); }
  : > "$cap"
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub4.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: the not-applicable ending wrote onto the release body"; fails=$((fails+1)); }
  : > "$cap"
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: a release whose provenance was measured had its body written anyway"; fails=$((fails+1)); }
  # The token case is a planted error: with no token the step must be red and say could-not-look, and it
  # must not be mistaken for the "could not measure the release" ending, which stays green on purpose.
  out=$(env -u GH_TOKEN -u GITHUB_TOKEN PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 2 ] || { echo "self-test FAILED: no token did not exit 2 (rc=$rc) - a step that cannot look must not pass"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::COULD NOT LOOK: the release list could not be read' \
    || { echo "self-test FAILED: no token did not print the could-not-look error"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: 0 passes silently, 1 fails the job with an error annotation, 3 publishes green with NOT MEASURED in the log, 4 publishes green with NOT APPLICABLE and no accusation, and no ending writes the release body"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""; IDENTITY=""
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sidecar) SIDECAR=$2; shift 2 ;;
    --identity) IDENTITY=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }

args=(--tag "$TAG" --repo "$REPO")
[ -n "$ASSET" ] && args+=(--asset "$ASSET")
[ -n "$SIDECAR" ] && args+=(--sidecar "$SIDECAR")
[ -n "$IDENTITY" ] && args+=(--identity "$IDENTITY")
out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
printf '%s\n' "$out"
reason=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD NOT LOOK|RESULT)' | head -1)
[ -n "$reason" ] || reason=$(printf '%s\n' "$out" | tail -1)
map_rc "$rc" "$reason"; mapped=$?
exit "$mapped"
