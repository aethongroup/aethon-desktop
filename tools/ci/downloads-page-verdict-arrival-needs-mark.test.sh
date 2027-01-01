#!/usr/bin/env bash
# The verdict must not be green when the run neither generated nor marked.
#
# Measured 2026-12-31 on run 53029566539 (dispatch 19:59:51Z): the mark job failed its own guard ("It marked
# nothing and returned. writer=1 is the generation path; mark_only=true is how a caller asks for the mark
# alone."), decide, page, deploy and site all skipped, and downloads-page-green-means-site-ran.sh called the
# shape an ARRIVAL and exited 0 - so a run that generated nothing and marked nothing concluded GREEN. Twice in
# three hours (run 4748 at 16:49:59Z was the first).
#
# This fixture runs the real script against both shapes and requires the difference:
#   case A  mark=failure, everything else skipped  -> exit 3, a COULD-NOT-RUN line naming the mark job, what it
#                                                     ended as, and the job's OWN WORDS quoted back - the fixture
#                                                     asserts the quoted sentence and not only the token, because a
#                                                     verdict that says could-not-run without saying what could not
#                                                     run is a colour with better manners
#   case B  mark=success, everything else skipped  -> exit 0, the arrival sentence (the design, untouched)
#
# The clean case is here because a guard that reds an honest arrival is the red-everyone-skips shape this file
# was written to avoid, and one case alone cannot tell the two apart.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$HERE/downloads-page-green-means-site-ran.sh"
[ -f "$SCRIPT" ] || { echo "FAIL: $SCRIPT does not exist"; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"
cat > "$TMP/bin/gh" <<'STUB'
#!/usr/bin/env bash
# gh api <path> --jq <expr> : the two reads the verdict makes when a job's own words are needed.
args="$*"
case "$args" in
  *"/jobs"*)
    echo "https://api.github.com/repos/o/r/check-runs/1" ;;
  *"check-runs/1"*)
    echo "It marked nothing and returned. writer=1 is the generation path; mark_only=true is how a caller asks for the mark alone." ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$TMP/bin/gh"
export PATH="$TMP/bin:$PATH"
export GH_REPOSITORY="o/r" GH_RUN_ID="1" GH_SHA="deadbeef" GITHUB_REF="refs/heads/main"
export GITHUB_STEP_SUMMARY="$TMP/summary.md"

run_case() { # run_case <mark result> <summary file>
  : > "$GITHUB_STEP_SUMMARY"
  env NEEDS_DECIDE_RESULT=skipped NEEDS_PAGE_RESULT=skipped NEEDS_DEPLOY_RESULT=skipped \
      NEEDS_SITE_RESULT=skipped NEEDS_ALIAS_RESULT=skipped NEEDS_MARK_RESULT="$1" \
      NEEDS_PAGE_OUTPUT_DEPLOYED=no NEEDS_PAGE_OUTPUT_LIVE="" NEEDS_DEPLOY_OUTPUT_UPLOADED=no \
      NEEDS_DEPLOY_OUTPUT_DEPLOYMENT="" NEEDS_DECIDE_OUTPUT_SUPERSEDED=false \
      GITHUB_STEP_SUMMARY="$GITHUB_STEP_SUMMARY" GITHUB_REF="$GITHUB_REF" \
      bash "$SCRIPT" > "$TMP/out.txt" 2>&1
  echo "$?"
}

bad=0

code="$(run_case failure)"
if [ "$code" != "3" ]; then
  echo "FAIL: a run whose mark job FAILED and whose every other job skipped exited $code, not 3 - a run that neither generated nor marked is not a green"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi
if ! grep -q 'COULD-NOT-RUN' "$TMP/out.txt"; then
  echo "FAIL: the refusal is not a COULD-NOT-RUN line"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi
if ! grep -q "mark job ended as 'failure'" "$TMP/out.txt"; then
  echo "FAIL: the line does not name the mark job and what it ended as"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi
if ! grep -q 'It marked nothing and returned' "$TMP/out.txt"; then
  echo "FAIL: the line does not carry the mark job's own words, so a reader has to reconstruct why it failed"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi
if grep -q '^green' "$TMP/out.txt" || grep -q 'ARRIVAL' "$TMP/out.txt"; then
  echo "FAIL: a run that neither generated nor marked still printed the arrival or a green"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi

code="$(run_case success)"
if [ "$code" != "0" ]; then
  echo "FAIL: an honest arrival - mark succeeded, every other job skipped by design - exited $code, not 0"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi
if ! grep -q 'ARRIVAL' "$TMP/out.txt"; then
  echo "FAIL: an honest arrival no longer says it was an arrival"
  sed -n '1,12p' "$TMP/out.txt"
  bad=1
fi

if [ "$bad" = "0" ]; then
  echo "PASS: a run that neither generated nor marked is COULD-NOT-RUN with the mark job's own words, and an honest arrival is still a green"
fi
exit "$bad"
