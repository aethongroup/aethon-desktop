#!/usr/bin/env bash
# provenance-step.sh - run the release-provenance check from a publish job, and decide what its answer means.
#
# tools/release/verify-release-exact.sh answers three ways, and they are not the same kind of news:
#   0  the tag's commit, the asset's bytes and the build identity inside the asset agree - say nothing
#   1  they disagree - a release nobody should install: fail the job, naming both values
#   3  the run could not measure it (no digest beside the asset, no build identity inside it, release
#      unreadable) - publish, and annotate loudly what is unmeasured
#
# That third case is the whole point of this wrapper. A publish job that fails on "we cannot measure this
# yet" does not protect anybody: it blocks a product from shipping on the strength of an instrument that is
# not yet pointed at it, which turns a legitimate release into an outage. And a publish job that passes
# quietly on it is the green tick over nothing this fleet has been burned by all week. So: red where the
# release is wrong, a loud annotation where the measurement is missing, silence where it is right.
#
#   bash tools/release/provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]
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
    3) echo "::warning::this release could not be measured, so its provenance is unproven: $reason"
       echo "NOT MEASURED: $reason"
       return 0 ;;
    *) echo "::warning::the provenance check answered $rc, which is not one of its three endings, so nothing about this release was established: $reason"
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

# A publish job that goes green on a measurement it never made is the quiet version of the failure this
# wrapper was written to stop. The job stays green - an instrument outage must not become an outage of its
# own - but the release itself now says so, where anyone who reads it will see it. Body only: no asset, no
# tag, no draft state. Run last, and a failure here never changes the job's exit code.
note_release_unproven() {  # note_release_unproven <tag> <repo> <reason>
  local tag="$1" repo="$2" reason="$3" cur tmp
  cur=$("$GH_BIN" release view "$tag" --repo "$repo" --json body --jq .body 2>/dev/null) || {
    echo "::warning::the release body could not be read, so the unproven provenance is recorded only in this log"
    return 0
  }
  tmp=$(mktemp) || { echo "::warning::no temp file, so the release body was not annotated"; return 0; }
  printf '%s' "$cur" | python3 -c '
import sys
body = sys.stdin.read()
# Idempotent: a re-run replaces the paragraph rather than stacking a second one.
cut = body.find("Provenance: NOT ESTABLISHED")
if cut != -1:
    body = body[:cut].rstrip()
sys.stdout.write((body + "\n\n" if body.strip() else "") +
  "Provenance: NOT ESTABLISHED - " + sys.argv[1] + "\n"
  "This release was published without a provenance check that could be made (run " + sys.argv[2] + ", " +
  sys.argv[3] + "). Treat its provenance as unproven.\n")
' "$reason" "${GITHUB_RUN_ID:-no-run-id}" "$(date -u +%Y-%m-%d)" > "$tmp" 2>/dev/null || {
    rm -f "$tmp"; echo "::warning::the release body could not be composed, so it was not annotated"; return 0; }
  if "$GH_BIN" release edit "$tag" --repo "$repo" --notes-file "$tmp" >/dev/null 2>&1; then
    echo "::notice::$tag now records on the release that its provenance was not established"
  else
    echo "::warning::$tag's body could not be updated, so the unproven provenance is recorded only in this log"
  fi
  rm -f "$tmp"
  return 0
}

self_test() {
  local d fails=0 stub rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  for code in 0 1 3; do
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
  printf '%s' "$out" | grep -q '::warning::' || { echo "self-test FAILED: an unmeasurable release passed without an annotation"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT MEASURED' || { echo "self-test FAILED: the annotation does not say NOT MEASURED in words"; fails=$((fails+1)); }
  # The release body carries the unproven state: written when the check could not measure, and never when it
  # agreed or disagreed. A stub gh records what the wrapper asked it to do, so this is a check and not a hope.
  cap="$d/gh-calls"
  # The stub keeps the file it was handed as well as the argv, because "gh was asked to write a body" is not
  # the same claim as "the body it was given says the provenance is unproven". An empty notes file, or one
  # carrying only the old body, would satisfy the argv check and record nothing.
  cat > "$d/gh" <<'G'
#!/bin/sh
echo "$*" >> "$CAPTURE"
prev=""
for a in "$@"; do
  if [ "$prev" = "--notes-file" ] && [ -n "${NOTES:-}" ]; then cat "$a" >> "$NOTES" 2>/dev/null; fi
  prev="$a"
done
case "$*" in
  "release view"*) printf 'an earlier body\n' ;;
esac
exit 0
G
  chmod +x "$d/gh"
  notes="$d/notes.txt"; : > "$notes"; : > "$cap"
  CAPTURE="$cap" NOTES="$notes" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub3.sh" GITHUB_RUN_ID=4242 "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" || { echo "self-test FAILED: an unmeasurable release did not record the unproven state on the release"; fails=$((fails+1)); }
  grep -q 'Provenance: NOT ESTABLISHED' "$notes" || { echo "self-test FAILED: the body gh was handed does not say the provenance is not established: '$(tr '\n' ' ' < "$notes" | cut -c1-160)'"; fails=$((fails+1)); }
  grep -q 'an earlier body' "$notes" || { echo "self-test FAILED: the annotation replaced the release's own body instead of adding to it"; fails=$((fails+1)); }
  grep -q 'run 4242' "$notes" || { echo "self-test FAILED: the annotation does not name the run that could not measure"; fails=$((fails+1)); }
  : > "$notes"; : > "$cap"
  CAPTURE="$cap" NOTES="$notes" PROVENANCE_GH="$d/gh" GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  CAPTURE="$cap" NOTES="$notes" PROVENANCE_GH="$d/gh" GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: a release whose provenance was measured had its body annotated anyway"; fails=$((fails+1)); }
  [ -s "$notes" ] && { echo "self-test FAILED: a measured release still had a body written for it: '$(tr '\n' ' ' < "$notes" | cut -c1-120)'"; fails=$((fails+1)); }
  # The token case is a planted error: with no token the step must be red and say could-not-look, and it
  # must not be mistaken for the "could not measure the release" ending, which stays green on purpose.
  out=$(env -u GH_TOKEN -u GITHUB_TOKEN PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 2 ] || { echo "self-test FAILED: no token did not exit 2 (rc=$rc) - a step that cannot look must not pass"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::COULD NOT LOOK: the release list could not be read' \
    || { echo "self-test FAILED: no token did not print the could-not-look error"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: 0 passes silently, 1 fails the job with an error annotation, 3 publishes with a warning and writes the unproven state into the release body it hands gh - keeping the old body and naming the run - and 0 and 1 never touch the body at all"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sidecar) SIDECAR=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }

args=(--tag "$TAG" --repo "$REPO")
[ -n "$ASSET" ] && args+=(--asset "$ASSET")
[ -n "$SIDECAR" ] && args+=(--sidecar "$SIDECAR")
out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
printf '%s\n' "$out"
reason=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD NOT LOOK|RESULT)' | head -1)
[ -n "$reason" ] || reason=$(printf '%s\n' "$out" | tail -1)
map_rc "$rc" "$reason"; mapped=$?
# Last, and body-only: everything the job needed to do has finished, so a failure here cannot leave a release
# half-processed, and it cannot change the job's code.
[ "$rc" = 3 ] && note_release_unproven "$TAG" "$REPO" "$reason"
exit "$mapped"
