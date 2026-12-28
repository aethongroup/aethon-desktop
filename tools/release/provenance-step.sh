#!/usr/bin/env bash
# provenance-step.sh - run the release-provenance check from a publish job, and decide what its answer means.
#
# tools/release/verify-release-exact.sh answers three ways, and they are not the same kind of news:
#   0  the tag's commit, the asset's bytes and the build identity inside the asset agree - say nothing
#   1  they disagree - a release nobody should install: fail the job, naming both values
#   3  the run could not measure it (no digest beside the asset, no build identity inside it, release
#      unreadable) - publish, and annotate loudly what is unmeasured
#   5  THE RELEASE OBJECT PREDATES THIS RUN - something other than this run created it, and this run would
#      publish into it. That is a provenance hole, not a fact to record: the object's author is whatever
#      credential made it, and nobody can say what else that credential can do. Measured 2026-12-28:
#      alhayat-room-android-v1.5.322's object was created 05:45:42Z, five seconds before the push-triggered
#      runs started and seven minutes before the run that filled it, by the shared PAT every lane holds. The
#      row was printed and the job carried on, so the only reason anyone knows is that a human read the log.
#      A re-run that legitimately publishes into an existing object says so with PROVENANCE_REUSE_OBJECT=1,
#      and the row still prints - a declared reuse is a decision, an undeclared one is a hole.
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

# THE RELEASE OBJECT AND THE RUN THAT FILLED IT ARE NOT THE SAME AGE, AND THE DIFFERENCE IS NEWS A READER
# CANNOT SEE. Measured 2026-12-27: prism-android-v1.0.157's release object was created 22:00:56Z, the run
# that published into it started 22:03:58Z, and nothing ran at 22:00 - a release object made outside a run,
# filled by one. Finding that took archaeology across three run listings. It is not a wrong release, so it
# does not fail the job: a re-run attaching assets to an existing release is legitimate and common. So it is
# one row, printed with both timestamps, at the moment it happens.
#
# THE RUN ID IS READ BACK, because a record that cites a run nobody can resolve is a record that cannot be
# checked. Measured the same night: another lane reported "the newest PRISM run" as 52174158697, which is
# not a run in this repository at all - it 404s. We keep no run id anywhere, so there is nothing to repair;
# what this row guarantees is that the one id a publish does have - its own - answers before anything is
# concluded from it.
PREDATES=0
object_and_run_note() {
  local created started rid target
  created=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json createdAt --jq .createdAt 2>/dev/null) || return 0
  [ -n "${created:-}" ] || return 0
  [ -n "${GITHUB_RUN_ID:-}" ] || return 0
  rid=$("$GH_BIN" api "repos/$REPO/actions/runs/$GITHUB_RUN_ID" --jq .id 2>/dev/null) || rid=""
  if [ -z "${rid:-}" ]; then
    echo "RUN ID NOT RESOLVED: this step is running as run ${GITHUB_RUN_ID} and that id does not answer in ${REPO}, so anything citing it could not be checked. Nothing about the release was concluded from it."
    return 0
  fi
  started=$("$GH_BIN" api "repos/$REPO/actions/runs/$GITHUB_RUN_ID" --jq .run_started_at 2>/dev/null || true)
  [ -n "${started:-}" ] || return 0
  if [[ "$created" < "$started" ]]; then
    PREDATES=1
    # THE TARGET IS PART OF THE ROW. "something else made this object" is only actionable with the commit it
    # points at: that is what tells a reader whether it is this build, an older one, or a branch nobody meant.
    target=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json targetCommitish --jq .targetCommitish 2>/dev/null || true)
    echo "RELEASE OBJECT PREDATES THIS RUN: $TAG was created $created and this run started $started, so something other than this run created the release object and this run is publishing into it. target_commitish ${target:-unreadable}."
  fi
  return 0
}

# WHAT THE ROW MEANS. An undeclared object is a refusal: this run did not make it, and nothing about the
# credential that did can be read from here. A declared one (PROVENANCE_REUSE_OBJECT=1) is a re-run publishing
# into an object it means to reuse, which is legitimate and common - the row prints and the job carries on.
predates_verdict() {
  [ "$PREDATES" = "1" ] || return 0
  if [ "${PROVENANCE_REUSE_OBJECT:-}" = "1" ]; then
    echo "RELEASE OBJECT REUSED BY DECLARATION: PROVENANCE_REUSE_OBJECT=1, so this run is publishing into an object it did not create on purpose."
    return 0
  fi
  echo "::error::RELEASE OBJECT PREDATES THIS RUN: $TAG existed before this run started, so this run is publishing into an object it did not create and the credential that did cannot be read from here. Nothing is published by this step. A re-run that means to reuse the object sets PROVENANCE_REUSE_OBJECT=1."
  return 5
}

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
  # THE AGE ROW: a release object older than the run that published into it is a fact about the publish,
  # not a fault in the bytes, so it prints one row with both timestamps and the job stays green.
  cat > "$d/gh-age" <<'G'
#!/bin/sh
case "$*" in
  *"--json createdAt"*) echo "2026-12-27T22:00:56Z" ;;
  *run_started_at*) echo "2026-12-27T22:03:58Z" ;;
  *"--jq .id"*) echo "52178316244" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-age"
  # THE RULE CHANGED ON 2026-12-28, AND THIS CASE CHANGED WITH IT. An object older than the run used to be a
  # row and a green job; it is a refusal now, because the only reason anyone knew about 1.5.322's object was a
  # human reading the log. The row still prints with both timestamps, and the target commit joins it.
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-age" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52178316244 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: an older release object did not refuse the publish (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT PREDATES THIS RUN: t-v1 was created 2026-12-27T22:00:56Z and this run started 2026-12-27T22:03:58Z' \
    || { echo "self-test FAILED: a release object older than the run did not print the row with both timestamps"; fails=$((fails+1)); }
  # and the same release with a run that started before it says nothing at all
  cat > "$d/gh-young" <<'G'
#!/bin/sh
case "$*" in
  *"--json createdAt"*) echo "2026-12-27T23:43:44Z" ;;
  *run_started_at*) echo "2026-12-27T23:43:28Z" ;;
  *"--jq .id"*) echo "52189871385" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-young"
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-young" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1)
  printf '%s' "$out" | grep -q 'PREDATES' && { echo "self-test FAILED: a release created after the run started was reported as predating it"; fails=$((fails+1)); }
  # AN UNDECLARED OBJECT IS A REFUSAL NOW. The row was always printed; what changed is that the job stops.
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-age" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52178316244 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: an object older than the run did not refuse (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::RELEASE OBJECT PREDATES THIS RUN' \
    || { echo "self-test FAILED: an undeclared older object did not annotate the refusal"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'target_commitish' \
    || { echo "self-test FAILED: the predates row does not name the target commit"; fails=$((fails+1)); }
  # a declared reuse is a decision, and the job carries on with the row printed
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_REUSE_OBJECT=1 PROVENANCE_GH="$d/gh-age" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52178316244 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a declared reuse of an existing object was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT REUSED BY DECLARATION' \
    || { echo "self-test FAILED: a declared reuse did not say so"; fails=$((fails+1)); }
  # the preflight refuses before anything is created, and says nothing when the object does not exist yet
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-age" GITHUB_RUN_ID=52178316244 "$0" t-v1 --preflight --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: the preflight did not refuse an object older than the run (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'stub says' && { echo "self-test FAILED: the preflight ran the verifier"; fails=$((fails+1)); }
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-young" GITHUB_RUN_ID=52189871385 "$0" t-v1 --preflight --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: the preflight refused an object this run created (rc=$rc)"; fails=$((fails+1)); }
  # a run id that does not answer is named, not silently trusted
  cat > "$d/gh-norun" <<'G'
#!/bin/sh
case "$*" in
  *"--json createdAt"*) echo "2026-12-27T23:43:44Z" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-norun"
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-norun" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52174158697 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an unresolvable run id failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RUN ID NOT RESOLVED: this step is running as run 52174158697' \
    || { echo "self-test FAILED: an unresolvable run id was not named"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: 0 passes silently, 1 fails the job with an error annotation, 3 publishes green with NOT MEASURED in the log, 4 publishes green with NOT APPLICABLE and no accusation, and no ending writes the release body"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""; IDENTITY=""; PREFLIGHT=""
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sidecar) SIDECAR=$2; shift 2 ;;
    --identity) IDENTITY=$2; shift 2 ;;
    --preflight) PREFLIGHT=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }

# THE PREFLIGHT, BEFORE ANYTHING IS CREATED. A publish job that calls this first learns that the object it is
# about to fill already exists before it uploads a byte or writes a body, instead of after.
if [ -n "$PREFLIGHT" ]; then
  object_and_run_note
  predates_verdict; exit $?
fi

args=(--tag "$TAG" --repo "$REPO")
[ -n "$ASSET" ] && args+=(--asset "$ASSET")
[ -n "$SIDECAR" ] && args+=(--sidecar "$SIDECAR")
[ -n "$IDENTITY" ] && args+=(--identity "$IDENTITY")
out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
printf '%s\n' "$out"
reason=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD NOT LOOK|RESULT)' | head -1)
[ -n "$reason" ] || reason=$(printf '%s\n' "$out" | tail -1)
map_rc "$rc" "$reason"; mapped=$?
object_and_run_note
predates_verdict; pre=$?
[ "$pre" -eq 0 ] || exit "$pre"
exit "$mapped"
