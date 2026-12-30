#!/usr/bin/env bash
# A publish must carry the measurement it was allowed on.
#
# On 11 December the shared emulator action's pin was a package name, so the step that installs the
# emulator compared "37.3.10" against "emulator" and failed every Android run from 05:20Z on. The red
# runs were the honest ones. The dangerous shape is the other one: a job that publishes while its
# emulator step did not succeed, because a gate that passes because it could not run is worse than a
# gate that fails. The jobs API cannot answer that question - a composite action's internal steps are
# not in it, so a scan of step conclusions answers "the emulator step did not fail" for every job,
# including one whose emulator never installed. The answer is in the log, and this reads it.
#
# The reference case is FORGE, run 48728965616 on dc778969f, 06:31:21Z on 11 December: it published,
# and its log carries "PASS: installed emulator on attempt 2 (version read: 37.3.10, pinned 37.3.10)"
# and both EMULATOR_INSTALLED and EMULATOR_PINNED as 37.3.10. That is the shape every publish that
# rides an emulator should have.
#
# usage: emulator-provenance-gate.sh --run <run-id> [--repo owner/name] [--job <job-id>]
#                                    [--allow-no-publish]
#        emulator-provenance-gate.sh --log <file> [--label <text>]      # judge one log
#        emulator-provenance-gate.sh --self-test
#
# Exit 0 measured and consistent, 1 a publish without the measurement, 3 could not measure (no token,
# no log, nothing published and --allow-no-publish was not given).
set -uo pipefail

SELF_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

fail() { echo "FAIL: $*"; exit 1; }
cannot() { echo "CANNOT MEASURE: $*"; exit 3; }

# One log, judged. Prints what it found, names the log it read, and returns 0 or 1. This is the whole
# rule, and it is a function so the self-test can plant the cases without a run or a network.
judge_log() {
  local file="$1" label="${2:-$1}"
  [ -r "$file" ] || { echo "CANNOT MEASURE: the log $file could not be read, so whether this job measured an emulator is unknown"; return 3; }

  local installed pinned passline
  # The env block the action writes, which is the reading that survives into the job that published.
  installed=$(sed -n 's/.*EMULATOR_INSTALLED:[[:space:]]*\([0-9][0-9.]*\).*$/\1/p' "$file" | tail -1)
  pinned=$(sed -n 's/.*EMULATOR_PINNED:[[:space:]]*\([0-9][0-9.]*\).*$/\1/p' "$file" | tail -1)
  # Either install path: freshly installed, or already present and matching.
  # The two PASS lines the action writes, verbatim from its own source: one for a fresh install and one
  # for a build already present. Matched loosely around the package name so a different package still
  # reads, and strictly around the two versions, because those are the measurement.
  passline=$(grep -oE 'PASS: (installed [^ ]+ on attempt [0-9]+ \(version read: [0-9][0-9.]*, pinned [0-9][0-9.]*\)|the pinned emulator [0-9][0-9.]* is already installed and its version was read)' "$file" | tail -1)

  if [ -z "$passline" ]; then
    echo "FAIL: $label carries no PASS line for the emulator install. Read: $file"
    echo "      The emulator either never installed, or installed without its version being read, so this"
    echo "      log cannot say which build measured the app - and if this job published, it published on a"
    echo "      measurement nobody has."
    return 1
  fi
  if [ -z "$installed" ] || [ -z "$pinned" ]; then
    echo "FAIL: $label carries the emulator PASS line but not both variables (EMULATOR_INSTALLED='${installed:-<none>}', EMULATOR_PINNED='${pinned:-<none>}'). Read: $file"
    echo "      A pass line alone does not survive into the job that publishes; the two variables are what"
    echo "      the later steps read, and a publish that cannot name its emulator is a publish on a guess."
    return 1
  fi
  if [ "$installed" != "$pinned" ]; then
    echo "FAIL: $label measured on emulator $installed while it pins $pinned. Read: $file"
    return 1
  fi
  local said
  # The version out of the pass line itself, not the first number in it: the line reads "... on attempt
  # 2 (version read: 37.3.10, pinned 37.3.10)", and the attempt number is the first number there.
  case "$passline" in
    *'version read: '*) said=$(printf '%s' "$passline" | sed -E 's/.*version read: ([0-9][0-9.]*).*/\1/') ;;
    *) said=$(printf '%s' "$passline" | sed -E 's/.*the pinned emulator ([0-9][0-9.]*) is already installed.*/\1/') ;;
  esac
  if [ -n "$said" ] && [ "$said" != "$installed" ]; then
    echo "FAIL: $label's PASS line says $said and its EMULATOR_INSTALLED says $installed, so the two"
    echo "      readings in this log disagree about which build measured the app. Read: $file"
    return 1
  fi
  echo "PASS: $label measured on emulator $installed, pinned $pinned, read from $file"
  return 0
}

self_test() {
  local st=0 d
  d=$(mktemp -d)
  # 1. the reference case: FORGE 48728965616, trimmed to the lines that decide it
  cat > "$d/good.log" <<'LOG'
emulator install attempt 1 of 3: emulator;37.3.10
Warning: Failed to find package 'emulator;37.3.10'
emulator install attempt 2 of 3: emulator
PASS: installed emulator on attempt 2 (version read: 37.3.10, pinned 37.3.10)
  EMULATOR_INSTALLED: 37.3.10
  EMULATOR_PINNED: 37.3.10
LOG
  judge_log "$d/good.log" "planted good job" >/dev/null || { echo "self-test FAIL: the reference case was rejected"; st=1; }
  # 2. a publish with no pass line at all
  cat > "$d/none.log" <<'LOG'
using sdkmanager /usr/local/lib/android/sdk/cmdline-tools/latest/bin/sdkmanager
FAIL: the emulator that installed is 37.3.10 and this gate pins emulator, so this run is not evidence about the pinned emulator.
LOG
  judge_log "$d/none.log" "planted silent job" >/dev/null && { echo "self-test FAIL: a log with no pass line was accepted"; st=1; }
  # 3. a pass line with no variables
  cat > "$d/novars.log" <<'LOG'
PASS: installed emulator on attempt 1 (version read: 37.3.10, pinned 37.3.10)
LOG
  judge_log "$d/novars.log" "planted no-vars job" >/dev/null && { echo "self-test FAIL: a pass line without the two variables was accepted"; st=1; }
  # THE CARRIER, WHICH NOTHING RAN. The cases above call judge_log and check its return, so the function that
  # carries the verdict out of the script - fail() at line 28 - was never read: changing its `exit 1` to
  # `exit 0` left this self-test green while the script printed "FAIL: ..." and exited 0. Measured 2026-12-30.
  # These two run the SCRIPT, through the --log argument it already offers, and read its exit code.
  bash "$0" --log "$d/none.log" >/dev/null 2>&1; got=$?
  [ "$got" = 1 ] || { echo "self-test FAIL: the script exited $got on a log with no pass line, not 1 - the verdict does not reach the exit code"; st=1; }
  bash "$0" --log "$d/good.log" >/dev/null 2>&1; got=$?
  [ "$got" = 0 ] || { echo "self-test FAIL: the script exited $got on the reference log, not 0"; st=1; }
  # 4. a mismatch
  cat > "$d/mismatch.log" <<'LOG'
PASS: installed emulator on attempt 1 (version read: 37.3.10, pinned 37.3.10)
  EMULATOR_INSTALLED: 37.3.10
  EMULATOR_PINNED: 37.4.3
LOG
  judge_log "$d/mismatch.log" "planted mismatch" >/dev/null && { echo "self-test FAIL: installed != pinned was accepted"; st=1; }
  # 5. the log says one build and the variable says another
  cat > "$d/disagree.log" <<'LOG'
PASS: installed emulator on attempt 1 (version read: 37.3.10, pinned 37.3.10)
  EMULATOR_INSTALLED: 37.4.3
  EMULATOR_PINNED: 37.4.3
LOG
  judge_log "$d/disagree.log" "planted disagreement" >/dev/null && { echo "self-test FAIL: a pass line that disagrees with the variable was accepted"; st=1; }
  # 6. the already-installed path
  cat > "$d/present.log" <<'LOG'
PASS: the pinned emulator 37.3.10 is already installed and its version was read
  EMULATOR_INSTALLED: 37.3.10
  EMULATOR_PINNED: 37.3.10
LOG
  judge_log "$d/present.log" "planted already-installed" >/dev/null || { echo "self-test FAIL: the already-installed path was rejected"; st=1; }
  # 7. a log that cannot be read is 3, not a pass
  judge_log "$d/missing.log" "planted absent log" >/dev/null; [ $? -eq 3 ] || { echo "self-test FAIL: an unreadable log did not exit 3"; st=1; }
  rm -rf "$d"
  if [ "$st" -eq 0 ]; then
    echo "self-test: 7 cases - the reference case and the already-installed path pass; no pass line, no variables, a pin mismatch and a log that disagrees with itself all fail; an unreadable log is 3"
  fi
  return "$st"
}

RUN=""; REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"; JOB=""; LOG=""; LABEL=""; ALLOW_NO_PUBLISH=0
while [ $# -gt 0 ]; do
  case "$1" in
    --self-test) self_test; exit $? ;;
    --run) RUN="${2:-}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --job) JOB="${2:-}"; shift 2 ;;
    --log) LOG="${2:-}"; shift 2 ;;
    --label) LABEL="${2:-}"; shift 2 ;;
    --allow-no-publish) ALLOW_NO_PUBLISH=1; shift ;;
    *) cannot "unknown argument $1" ;;
  esac
done

if [ -n "$LOG" ]; then
  judge_log "$LOG" "${LABEL:-$LOG}"; exit $?
fi

[ -n "$RUN" ] || cannot "no --run given, so there is no job to read and nothing was measured"
: "${GH_TOKEN:?emulator-provenance-gate.sh reads the run with gh and needs GH_TOKEN}"
command -v gh >/dev/null 2>&1 || cannot "gh is not on this machine, so no log could be read"

jobs_json=$(gh api "repos/$REPO/actions/runs/$RUN/jobs?per_page=100" 2>/tmp/emu-gate-jobs.err) \
  || cannot "the jobs of run $RUN could not be read: $(tail -1 /tmp/emu-gate-jobs.err)"

# A job published when it has a step whose name says so and whose conclusion is success. That is the
# only definition this gate can hold across products, and it is the one that matters: the question is
# about jobs that shipped something, not about jobs that ran.
pairs=$(printf '%s' "$jobs_json" | python3 -c '
import json,sys
d=json.load(sys.stdin)
for j in d.get("jobs",[]):
    pub=[s for s in j.get("steps") or [] if s.get("conclusion")=="success" and "publish" in (s.get("name") or "").lower()]
    if pub:
        print(j["id"], "|", j["name"])
')
if [ -z "$pairs" ]; then
  if [ "$ALLOW_NO_PUBLISH" = "1" ]; then
    echo "nothing published in run $RUN, and --allow-no-publish was given, so there is no publish to check"
    exit 0
  fi
  cannot "no job in run $RUN published anything, so this gate has no publish to check - say --allow-no-publish if that is the expected shape of this run"
fi

st=0; checked=0
while IFS='|' read -r jid jname; do
  jid=$(printf '%s' "$jid" | tr -d ' '); jname=$(printf '%s' "$jname" | sed 's/^ *//;s/ *$//')
  [ -n "$JOB" ] && [ "$JOB" != "$jid" ] && [ "$JOB" != "$jname" ] && continue
  log="/tmp/emu-gate-$RUN-$jid.log"
  # --allow-escape-sequences because a job log carries colour codes and gh refuses to write one without
  # it: the refusal is not an unreadable log, and treating it as one would have failed every job.
  if ! gh api --allow-escape-sequences "repos/$REPO/actions/jobs/$jid/logs" >"$log" 2>/tmp/emu-gate-log.err; then
    echo "CANNOT MEASURE: the log of job $jname ($jid) in run $RUN could not be read: $(tail -1 /tmp/emu-gate-log.err)"
    echo "      A publish whose log cannot be read is a publish nobody has checked, so this blocks."
    st=3; continue
  fi
  checked=$((checked + 1))
  judge_log "$log" "job '$jname' in run $RUN" || st=1
done <<< "$pairs"

[ "$checked" -gt 0 ] || cannot "no job matched, so nothing was measured"
exit "$st"
