#!/usr/bin/env bash
# mac-requeue-loop: re-queue a mac leg that was cancelled WHILE QUEUED, up to N times.
#
# A cancelled mac leg with zero steps and no runner name is a machine that was never assigned, not a build that
# failed. Measured 2026-12-27 across the fleet: nur-desktop 51768719437, alhayat-room-desktop 52081171935 and
# lucid-build-mac 52014956570 all showed the same fingerprint - steps=0, runner empty, ~15 minutes between start
# and cancel. One re-queue answers a transient shortage; a shortage that lasts hours needs more than one ask.
#
# The loop stops for the reasons that are not this job's to retry: a leg that got a runner and failed there, a leg
# that ended in a state this loop does not know, and a re-queue the API refused. Every stop says which it was.
#
# A STOP THAT MEANS "I COULD NOT DO MY JOB" IS A RED. On 2026-12-28 the room's 1.5.335 mac-only finish (run
# 52374657288) had its mac leg cancelled with zero steps and no runner, this loop ran, and it concluded SUCCESS
# having re-queued nothing: gh api wrote the body of a failed read to stdout, job_id took its first line "{\r" as
# a job id, the fingerprint read was built into the URL ".../actions/jobs/{\r", and every refusal path here
# returned 0. A green that means "the retry happened" while nothing was retried is the one thing this script
# exists to prevent, so the two paths that mean it could not measure or could not ask now exit 1.
set -uo pipefail

REPO=${REPO:-}
RUN_ID=${RUN_ID:-}
ATTEMPTS=${ATTEMPTS:-3}
GAP=${GAP:-120}
SETTLE=${SETTLE:-10}
WAIT=${WAIT:-1080}
GH=${GH:-gh}
# THE READ TOKEN IS NOT THE WRITE TOKEN. Measured 2026-12-27 on the room's 1.5.279 run: the old inline step read its own
# run's jobs with GH_TOKEN=secrets.RELEASE_TOKEN, a fine-grained token, which answers 404 - not 403 - for anything outside
# its scope. So the requeue died on "gh: Not Found (HTTP 404)" before it tried anything, and the record said an attempt was
# made. github.token always has actions:read on its own run, so every read uses READ_TOKEN and only the rerun POST uses the
# elevated one.
READ_TOKEN=${READ_TOKEN:-${GH_TOKEN:-}}

# A NUMBER OR NOTHING, AND THE READ'S OWN STATUS SAID SEPARATELY. gh api writes a response body to stdout even
# when the read failed, so the first line of an error object reads as an id to everything downstream. The status
# of the read is kept in JOB_READ_RC, because "the list could not be read" and "this run has no mac job" are two
# different facts and only one of them is this loop's failure.
# IT ANSWERS IN VARIABLES, NOT ON STDOUT, because $(...) runs in a subshell: a status set inside a command
# substitution never reaches the caller, which is the same class of mistake as the id itself - a value that looks
# measured and was not.
# THE PATH CARRIES "repos/". Measured 2026-12-30 on ident-mac-release run 52718936055: the requeue job failed
# with "requeue refused: Not Found (HTTP 404)" while the run and its jobs were plainly readable with another
# token. The token was not the problem - the job's own permissions block reads "Actions: write, Metadata: read".
# The URL was: "aethongroup/aethon-desktop/actions/runs/<id>/jobs" answers 404, and
# "repos/aethongroup/aethon-desktop/actions/runs/<id>/jobs" answers 200, both read in the same minute with the
# same token. gh api does not insert "repos/" for a path that names an owner and a repository; it appends what it
# is given to https://api.github.com/. So this loop had never once read the jobs list, and its 404 read as a
# token scope problem for three days. The self-test below now drives the loop against a fake that answers 404 to
# the short path, so a tree that drops the prefix again fails here instead of at a cancelled mac leg.
JOB_ID=""
JOB_READ_RC=0
job_id() {
  local raw
  raw=$(GH_TOKEN="$READ_TOKEN" "$GH" api "repos/$REPO/actions/runs/$RUN_ID/jobs?per_page=100" \
    --jq '.jobs[] | select(.name | endswith("/ mac") or . == "mac") | .id' 2>/dev/null)
  JOB_READ_RC=$?
  JOB_ID=$(printf '%s\n' "$raw" | grep -E '^[0-9]+$' | head -1)
  return 0
}

fingerprint() { # "<conclusion-or-status>|<runner>|<steps>"
  GH_TOKEN="$READ_TOKEN" "$GH" api "repos/$REPO/actions/jobs/$1" --jq '[(.conclusion // .status), (.runner_name // ""), ((.steps // []) | length)] | join("|")'
}

status_of() { GH_TOKEN="$READ_TOKEN" "$GH" api "repos/$REPO/actions/jobs/$1" --jq '.status'; }

wait_for_end() { # $1 = job id; 0 when it reached completed, 1 when it did not within WAIT
  local waited=0 st=""
  while [ "$waited" -lt "$WAIT" ]; do
    st=$(status_of "$1")
    case "$st" in
      completed) return 0;;
      queued|in_progress|waiting|pending) sleep 30; waited=$((waited + 30));;
      *) echo "the job reported status '$st', which is not a state this loop knows - not retried further"; return 1;;
    esac
  done
  echo "the leg was still '$st' after $((WAIT / 60)) minutes, so it was never cancelled and this job has nothing to retry"
  return 1
}

run_loop() {
  local job f conc rest runner steps attempt
  job_id
  job=$JOB_ID
  if [ -z "${job:-}" ]; then
    # A READ THAT FAILED AND A RUN WITH NO MAC JOB ARE DIFFERENT FACTS. The read's own sentence is the only thing that tells
    # them apart, so it is quoted rather than swallowed: a 404 from a token without scope looked exactly like "no mac job"
    # until this line existed.
    err=$(GH_TOKEN="$READ_TOKEN" "$GH" api "repos/$REPO/actions/runs/$RUN_ID/jobs?per_page=100" 2>&1 >/dev/null || true)
    if [ -n "${err:-}" ] || [ "${JOB_READ_RC:-0}" -ne 0 ]; then
      if [ -n "${err:-}" ]; then echo "requeue refused: ${err##*gh: }"
      else echo "requeue refused: the jobs list for run $RUN_ID answered something that carries no job id"; fi
      echo "  the jobs list for run $RUN_ID could not be read, so whether a mac leg exists was not measured and nothing was re-queued"
      echo "  this job fails rather than reporting a retry that did not happen"
      return 1
    fi
    echo "the mac leg was cancelled and this run has no mac job to re-queue - not retried"; return 0
  fi
  f=$(fingerprint "$job")
  # THE SHAPE IS THREE FIELDS SEPARATED BY TWO PIPES, and an empty conclusion is a shape, not a malformed read:
  # FERRY's mac job came back "||" - no conclusion, no runner, no steps - and the guard below used to refuse it as
  # "not a conclusion, a runner and a step count" before the loop could ask again. A read with the right shape but
  # no values yet is the unsettled case the loop now handles; only a read with no separators at all is malformed.
  case "$f" in
    *"|"*"|"*) ;;
    *) echo "requeue refused: the job read for job $job answered '$f', which is not a conclusion, a runner and a step count"
       echo "  nothing was measured about this leg and nothing was re-queued, so this job fails rather than reporting a retry that did not happen"
       return 1;;
  esac
  echo "mac leg job $job came back as $f (conclusion|runner|steps)"
  attempt=1
  while [ "$attempt" -le "$ATTEMPTS" ]; do
    conc=${f%%|*}; rest=${f#*|}; runner=${rest%%|*}; steps=${rest#*|}
    if [ "$conc" = "success" ]; then
      echo "attempt $attempt: the mac leg completed on a runner and succeeded - nothing to re-queue"; return 0
    fi
    if [ -n "$runner" ]; then
      echo "attempt $attempt: job $job ran on [$runner] and ended '$conc' there, not while queued - this is a build problem, not a runner one, and re-queueing would only hide it"
      return 0
    fi
    # AN UNSETTLED READ IS NOT A CONCLUSION. Measured 2026-12-27 on FERRY run 52104226372: the mac job was
    # cancelled while queued, the read came back with an empty conclusion AND an empty step count, and this loop
    # called it "not a queued cancel, so not re-queued" - declining to retry the one condition it exists for. A
    # job with no runner assigned, no steps and no conclusion has not finished being written; it is asked again
    # until the answer settles, and if it never settles it is a queued cancel, because a runner never touched it.
    if [ -z "$conc" ] || [ -z "$steps" ]; then
      settle=0
      while { [ -z "$conc" ] || [ -z "$steps" ]; } && [ "$settle" -lt 5 ]; do
        settle=$((settle + 1))
        sleep "$SETTLE"
        f=$(fingerprint "$job")
        conc=${f%%|*}; rest=${f#*|}; runner=${rest%%|*}; steps=${rest#*|}
      done
      echo "attempt $attempt: the read settled after $settle re-read(s) as '$conc' with $steps steps and runner [${runner:-none}]"
      if [ -n "$runner" ]; then
        echo "attempt $attempt: job $job ran on [$runner] after all - this is a build problem, not a runner one"; return 0
      fi
      if [ -z "$conc" ]; then
        echo "attempt $attempt: job $job still has no conclusion after $settle re-reads, no runner and no steps - a job no runner ever touched is a queued cancel, so it is re-queued rather than called a build problem"
        conc=cancelled
      fi
    fi
    case "$conc" in
      cancelled|timed_out|abandoned) ;;
      *) echo "attempt $attempt: job $job ended '$conc' with no runner assigned and $steps steps - not a queued cancel, so not re-queued"; return 0;;
    esac
    echo "attempt $attempt of $ATTEMPTS: job $job was cancelled while queued - no runner was ever assigned, $steps steps recorded, so nothing was built and nothing failed."
    if ! "$GH" api -X POST "repos/$REPO/actions/jobs/$job/rerun" >/dev/null 2>&1; then
      echo "attempt $attempt: the re-queue was refused by the API - stopping here rather than reporting a retry that did not happen"
      echo "  this job fails because the one action it exists for was not taken"
      return 1
    fi
    echo "attempt $attempt: re-queued job $job. The release itself is not re-run."
    wait_for_end "$job" || return 0
    f=$(fingerprint "$job")
    echo "attempt $attempt: job $job came back as $f"
    attempt=$((attempt + 1))
    if [ "$attempt" -le "$ATTEMPTS" ]; then sleep "$GAP"; fi
  done
  echo "gave up after $ATTEMPTS attempts: the mac leg was cancelled while queued every time, so no macos runner was assigned to this label in that window. The leg is not built and nothing here can publish it."
}

self_test() {
  local tmp fails=0 case_dir out
  tmp=$(mktemp -d)
  mkdir -p "$tmp/bin"
  cat > "$tmp/bin/gh" <<'FAKEGH'
#!/usr/bin/env bash
all="$*"
# THE REAL API'S SHAPE, REPRODUCED: a path without "repos/" is a 404, whatever the token. Measured 2026-12-30.
case "$all" in
  *"api "*)
    case "$all" in *" repos/"*) ;; *) echo "gh: Not Found (HTTP 404)" >&2; exit 1;; esac;;
esac
case "$all" in
  *"/rerun"*) echo rerun >> "$FAKE_DIR/reruns"; exit "${FAKE_RERUN_CODE:-0}";;
  *"jobs?per_page=100"*)
    if [ -f "$FAKE_DIR/404" ]; then echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi
    # THE SHAPE THAT BROKE IT ON 2026-12-28: a read that fails and still writes a body to stdout, whose first
    # line is "{" - which an unvalidated job_id took as an id.
    if [ -f "$FAKE_DIR/garbage" ]; then echo "{"; exit 1; fi
    echo "161000000001"; exit 0;;
esac
case "$all" in
  *"join("*)  head -1 "$FAKE_DIR/seq"; tail -n +2 "$FAKE_DIR/seq" > "$FAKE_DIR/seq.next" && mv "$FAKE_DIR/seq.next" "$FAKE_DIR/seq"; exit 0;;
  *"--jq .status"*) echo "completed"; exit 0;;
esac
exit 0
FAKEGH
  chmod +x "$tmp/bin/gh"

  new_case() { # $1 name, rest: sequence lines
    case_dir="$tmp/$1"; mkdir -p "$case_dir"
    local n=$1; shift
    printf '%s\n' "$@" > "$case_dir/seq"
    : > "$case_dir/reruns"
    echo "$case_dir"
  }

  check() { # $1 dir, $2 wanted phrase, $3 name, $4 must-not-contain (optional)
    local d=$1 want=$2 name=$3 forbid=${4:-}
    out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1)
    if ! printf '%s' "$out" | grep -qF "$want"; then
      echo "  FAIL: $name (wanted: $want)"; printf '%s\n' "$out" | sed 's/^/      /' | head -8; fails=$((fails+1)); return
    fi
    if [ -n "$forbid" ] && printf '%s' "$out" | grep -qF "$forbid"; then
      echo "  FAIL: $name (must not contain: $forbid)"; printf '%s\n' "$out" | sed 's/^/      /' | head -8; fails=$((fails+1)); return
    fi
    echo "  pass: $name"
  }

  # A REFUSAL MUST BE A RED. The loop's whole purpose is to ask again, so a run where it could not measure the
  # leg or could not ask must not exit 0: on 2026-12-28 it exited 0 having re-queued nothing and the job went green.
  check_rc() { # $1 dir, $2 wanted exit code, $3 name - the dir must be fresh: a case's sequence is consumed
    local d=$1 want=$2 name=$3 rc=0
    out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1) || rc=$?
    if [ "$rc" = "$want" ]; then echo "  pass: $name (exit $rc)"
    else echo "  FAIL: $name (exit $rc, wanted $want)"; printf '%s\n' "$out" | sed 's/^/      /' | head -8; fails=$((fails+1)); fi
  }

  echo "mac-requeue-loop self-test:"
  d=$(new_case success_after_retry 'cancelled||0' 'success||4')
  check "$d" "the mac leg completed on a runner and succeeded" "a leg that succeeds on the first re-queue stops the loop" "attempt 2 of 3"
  if [ "$(wc -l < "$d/reruns")" = 1 ]; then echo "  pass: it re-queued exactly once"; else echo "  FAIL: it re-queued $(wc -l < "$d/reruns") times, wanted 1"; fails=$((fails+1)); fi

  d=$(new_case ran_on_runner 'cancelled|GitHub Actions 1000201578|3')
  check "$d" "ran on [GitHub Actions 1000201578] and ended 'cancelled' there, not while queued" "a leg that ran on a machine is not re-queued" "re-queued job"
  if [ -s "$d/reruns" ]; then echo "  FAIL: it re-queued a leg that had a runner"; fails=$((fails+1)); else echo "  pass: no re-queue for a leg that had a runner"; fi
  d2=$(new_case ran_on_runner_rc 'cancelled|GitHub Actions 1000201578|3')
  check_rc "$d2" 0 "a leg that ran on a machine and failed there is not this job's red"

  d=$(new_case never_assigned 'cancelled||0' 'cancelled||0' 'cancelled||0' 'cancelled||0')
  check "$d" "gave up after 3 attempts" "a leg never assigned a runner is tried three times, then named"
  if [ "$(wc -l < "$d/reruns")" = 3 ]; then echo "  pass: it re-queued three times"; else echo "  FAIL: it re-queued $(wc -l < "$d/reruns") times, wanted 3"; fails=$((fails+1)); fi

  # FERRY'S SHAPE, EXACTLY: a first read with no conclusion, no runner and no steps, then a settled queued
  # cancel. Before the fix this printed "not a queued cancel, so not re-queued" and re-queued nothing.
  d=$(new_case ferry_unsettled '||' 'cancelled||0' 'success||4')
  out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 SETTLE=0 WAIT=1 GH=gh bash "$0" 2>&1)
  if printf '%s' "$out" | grep -qF "the read settled after 1 re-read(s) as 'cancelled'" \
     && printf '%s' "$out" | grep -qF "cancelled while queued"; then
    echo "  pass: an unsettled read is asked again and then treated as a queued cancel"
  else
    echo "  FAIL: an unsettled read was not classified as a queued cancel"; printf '%s\n' "$out" | sed 's/^/      /' | head -8; fails=$((fails+1))
  fi
  if [ -s "$d/reruns" ]; then echo "  pass: FERRY's shape is re-queued"; else echo "  FAIL: FERRY's shape re-queued nothing"; fails=$((fails+1)); fi

  d=$(new_case api_refused 'cancelled||0')
  out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" FAKE_RERUN_CODE=1 REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1)
  if printf '%s' "$out" | grep -qF "the re-queue was refused by the API"; then echo "  pass: a refused re-queue is reported, not counted as a retry"; else echo "  FAIL: a refused re-queue was not reported"; printf '%s\n' "$out" | sed 's/^/      /' | head -6; fails=$((fails+1)); fi
  d2=$(new_case api_refused_rc 'cancelled||0')
  out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d2" FAKE_RERUN_CODE=1 REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1 || true)
  check_rc "$d2" 1 "a re-queue the API refused fails the job"

  d=$(new_case read_404 'cancelled||0')
  : > "$d/404"
  out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1)
  if printf '%s' "$out" | grep -qF "requeue refused: Not Found (HTTP 404)"; then
    echo "  pass: a read that 404s says 'requeue refused: <reason>' instead of failing obscurely"
  else
    echo "  FAIL: a 404 read was not reported as a refusal"; printf '%s\n' "$out" | sed 's/^/      /' | head -6; fails=$((fails+1))
  fi
  if [ -s "$d/reruns" ]; then echo "  FAIL: it re-queued after a read it could not make"; fails=$((fails+1)); else echo "  pass: nothing was re-queued when the read failed"; fi
  d2=$(new_case read_404_rc 'cancelled||0'); : > "$d2/404"
  check_rc "$d2" 1 "a read that 404s fails the job instead of going green"

  # THE 2026-12-28 SHAPE, REPRODUCED: the list read fails and writes "{" to stdout. Before this case the loop
  # printed "requeue refused: the job read answered ''" and exited 0, which is a green job that retried nothing.
  d=$(new_case garbage_read 'cancelled||0')
  : > "$d/garbage"
  out=$(PATH="$tmp/bin:$PATH" FAKE_DIR="$d" REPO=r/r RUN_ID=1 ATTEMPTS=3 GAP=0 WAIT=1 GH=gh bash "$0" 2>&1)
  if printf '%s' "$out" | grep -qF "answered something that carries no job id"; then echo "  pass: a body with no job id in it is named as a failed read"; else echo "  FAIL: a body with no job id in it was not named"; printf '%s\n' "$out" | sed 's/^/      /' | head -6; fails=$((fails+1)); fi
  d2=$(new_case garbage_read_rc 'cancelled||0'); : > "$d2/garbage"
  check_rc "$d2" 1 "a list read that answers garbage fails the job"

  echo "mac-requeue-loop self-test: $fails failure(s) in the checks above"
  rm -rf "$tmp"
  return "$fails"
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
run_loop
