#!/usr/bin/env bash
# What a run's conclusion is allowed to mean: three endings and no fourth.
#
#   success            measured green                     exit 0
#   failure            measured red                       exit 1
#   cancelled/skipped  measured nothing: COULD-NOT-RUN    exit 3
#   anything else      named, and COULD-NOT-RUN           exit 3
#
# The clause that matters most is the one inside cancelled: a cancelled run can already have completed
# a job that failed. On 2026-12-11 run 48725961895 was cancelled by the next push after its tool-absence
# job had gone red, so the run's own conclusion says nothing while the run carried a real finding. A
# reader who takes a conclusion at face value loses that. So a completed-and-failed job inside a
# cancelled run is promoted to its own red line, and the answer is RED (exit 1) with a COULD-NOT-RUN line
# beside it - one red and one could-not-run, never one could-not-run alone.
#
# Why exit 3 rather than 0 for cancelled: a watcher that reads only success and failure folds cancelled
# into green, and a commit then looks confirmed by a run that never looked at it. Could-not-run is a
# third answer, and it has to be a third answer everywhere it is read.
#
# Usage: tools/ci/run-verdict.sh <run-id> [<repo>]
#        tools/ci/run-verdict.sh --self-test
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
case "${1:-}" in
  api)
    case "${2:-}" in
      *"/jobs"*) body=${JOBSJSON:?} ;;
      *"/actions/runs/"*) body=${RUNJSON:?} ;;
      *) echo "stub gh: unhandled api $*" >&2; exit 1 ;;
    esac
    jqexpr=''
    while [ "$#" -gt 0 ]; do
      case "$1" in --jq) jqexpr=$2; shift 2 ;; *) shift ;; esac
    done
    if [ -n "$jqexpr" ]; then jq -r "$jqexpr" "$body"; else cat "$body"; fi
    exit 0 ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH"
  bad=0; n=0
  run() { # <name> <run json> <jobs json> <expect rc> <expect text> [<also expect text>]
    local name=$1 runj=$2 jobsj=$3 want_rc=$4 want_text=$5 also=${6:-}
    printf '%s\n' "$runj" > "$st/$name.run.json"
    printf '%s\n' "$jobsj" > "$st/$name.jobs.json"
    local out rc
    out=$(RUNJSON="$st/$name.run.json" JOBSJSON="$st/$name.jobs.json" bash "$0" 4242 aethongroup/aethon-desktop 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    elif [ -n "$also" ] && ! printf '%s' "$out" | grep -qF "$also"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not also say '$also'"; printf '%s\n' "$out" | sed 's/^/    /'
    else
      echo "PASS self-test: $name -> exit $rc, and it said why"
    fi
  }
  okjobs='{"jobs":[{"name":"empty-verdict","conclusion":"success"}]}'
  onebad='{"jobs":[{"name":"tool-absence","conclusion":"failure"},{"name":"empty-verdict","conclusion":"success"}]}'
  nobad='{"jobs":[{"name":"tool-absence","conclusion":"cancelled"},{"name":"empty-verdict","conclusion":"queued"}]}'
  run success '{"conclusion":"success","head_sha":"abc"}' "$okjobs" 0 "GREEN: run 4242 succeeded"
  run failure '{"conclusion":"failure","head_sha":"abc"}' "$onebad" 1 "RED: run 4242 failed"
  # the planted case: cancelled overall, one job completed and failed. It must be one red that names
  # the job AND one could-not-run - folding it to a bare 3 loses the finding, folding it to a bare 0
  # loses the truth that the run as a whole measured nothing.
  run cancelled-with-a-red '{"conclusion":"cancelled","head_sha":"abc"}' "$onebad" 1 \
    "RED: run 4242 concluded cancelled" "tool-absence"
  run cancelled-nothing-red '{"conclusion":"cancelled","head_sha":"abc"}' "$nobad" 3 \
    "COULD-NOT-RUN: run 4242 concluded cancelled"
  run skipped '{"conclusion":"skipped","head_sha":"abc"}' "$nobad" 3 "COULD-NOT-RUN: run 4242 concluded skipped"
  run timed-out '{"conclusion":"timed_out","head_sha":"abc"}' "$okjobs" 3 "COULD-NOT-RUN: run 4242 concluded timed_out"
  run not-concluded '{"conclusion":null,"head_sha":"abc"}' "$okjobs" 3 "COULD-NOT-RUN: run 4242 has not concluded"
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $n cases - success is green, failure is red, a cancelled run with a failed job is one red and one could-not-run (never a bare 3), a cancelled run with nothing red is could-not-run, and skipped, timed_out and a run that has not concluded are could-not-run with the conclusion named"
  exit 0
fi

command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so run ${1:-<none>} has no verdict"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: jq is not on PATH, so run ${1:-<none>} has no verdict"; exit 3; }

run="${1:?usage: run-verdict.sh <run-id> [<repo>]}"
repo="${2:-${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}}"

conclusion=$(gh api "repos/$repo/actions/runs/$run" --jq '.conclusion // ""' 2>/dev/null) || conclusion=''
if [ -z "$conclusion" ]; then
  echo "COULD-NOT-RUN: run $run has not concluded, or could not be read from $repo, so it has no verdict"; exit 3
fi

failed=$(gh api "repos/$repo/actions/runs/$run/jobs?per_page=100" --jq '[.jobs[] | select(.conclusion == "failure") | .name] | join(", ")' 2>/dev/null) || failed=''

case "$conclusion" in
  success)
    echo "GREEN: run $run succeeded, so it is a measured green"
    exit 0 ;;
  failure)
    echo "RED: run $run failed${failed:+ - failed job(s): $failed}"
    exit 1 ;;
  cancelled|skipped)
    if [ -n "$failed" ]; then
      # The run measured nothing as a whole, and it still carried a red. Both facts, one line each.
      echo "RED: run $run concluded $conclusion, and these jobs inside it completed and failed: $failed"
      echo "COULD-NOT-RUN: run $run concluded $conclusion, so the run as a whole measured nothing - the red above is the only verdict in it, and the commit has none of its own"
      exit 1
    fi
    echo "COULD-NOT-RUN: run $run concluded $conclusion, so it measured nothing. This is not green and not red: no verdict was produced about its commit"
    exit 3 ;;
  *)
    echo "COULD-NOT-RUN: run $run concluded $conclusion, which is not a verdict about the commit${failed:+ (job(s) that failed inside it: $failed)}"
    exit 3 ;;
esac
