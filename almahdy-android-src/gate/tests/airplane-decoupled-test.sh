#!/usr/bin/env bash
# The airplane rows do not inherit the android job's verdict - proved against a FAILING android job, not a remembered one.
#
# usage: airplane-decoupled-test.sh [workflow.yml]     (default .github/workflows/almahdy-android.yml)
#
# Why (main's instruction, 2026-12-22): "50973634991 is the case the airplane rows exist for - android failed and both APKs
# were in the artifacts - and a remembered run is not a fixture. Make it one: a self-test where the android verdict is a
# failure and the artifact is present, asserting that both rows still paint with their own result rather than inheriting
# the verdict." A check that only ever exercises the healthy path is not a check.
#
# Two halves, because the wiring has two halves:
#   1. the job's own condition, read out of the workflow: it must run when android FAILED, and must not run when the job
#      was cancelled or never started, and its artifact download must be allowed to fail.
#   2. the job's own script, extracted from the workflow and run with a failing-android environment: both rows must be
#      invoked, in order, and nothing in its output may be a verdict inherited from the other job.
set -uo pipefail

WF=${1:-.github/workflows/almahdy-android.yml}
[ -f "$WF" ] || { echo "FAIL: no workflow at $WF"; exit 1; }

n=0; fail=0
ok() { n=$((n+1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail+1)); echo "FAIL $1"; fi; }

# ---- 1. the wiring, read out of the workflow -------------------------------------------------------------------------
COND=$(python3 - "$WF" <<'PY'
import sys, yaml
d = yaml.safe_load(open(sys.argv[1]))
print((d['jobs']['airplane'].get('if') or '').strip())
PY
)
ok 'the airplane job is not gated on the android verdict being a success' \
   'case "$COND" in *"needs.android.result == '\''success'\''"*) false ;; *) true ;; esac'
ok 'the airplane job still refuses a cancelled or skipped android job' \
   'case "$COND" in *"!= '\''cancelled'\''"*"!= '\''skipped'\''"*) true ;; *) false ;; esac'

DL=$(python3 - "$WF" <<'PY'
import sys, yaml
d = yaml.safe_load(open(sys.argv[1]))
for st in d['jobs']['airplane']['steps']:
    if str(st.get('uses', '')).startswith('actions/download-artifact'):
        print(st.get('continue-on-error'))
PY
)
ok 'the artifact download is allowed to fail, so a missing artifact reaches the rows as their own answer' \
   '[ "$DL" = "True" ]'

# ---- 2. the job's script, run with a FAILING android verdict ---------------------------------------------------------
T=$(mktemp -d) || exit 1
trap 'rm -rf "$T"' EXIT
python3 - "$WF" "$T/job.sh" <<'PY'
import sys, yaml
d = yaml.safe_load(open(sys.argv[1]))
for st in d['jobs']['airplane']['steps']:
    if st.get('name', '').startswith('Both airplane rows'):
        script = st['with']['script']
        script = script.replace("${{ inputs.version }}", "1.0.49")
        open(sys.argv[2], 'w').write(script)
        break
else:
    raise SystemExit("FAIL: no airplane rows step found")
PY

# THE SCRIPT UNDER TEST IS THE REAL ONE, NOT A REMEMBERED SHAPE OF IT. On 2026-12-29 the rows moved out of the
# workflow's script block into tools/device/almahdy_airplane_run.sh (the shared emulator action runs a block with
# `sh`, where pipefail is inert), and this test kept stubbing only almahdy-android-src/gate/airplane.sh - so the
# extracted job script called a file that was not in the fixture, exited 127, and the self-test went red inside
# step 13 of the android workflow. A red self-test there stops the run before the APK is built, which is why no
# cut could come out. The runner is copied in from the tree this test lives in, and the row gate stays stubbed.
ROOT=$(cd "$(dirname "$WF")/../.." && pwd)
mkdir -p "$T/tools/device" "$T/apk" "$T/almahdy-android-src/gate"
cp "$ROOT/tools/device/almahdy_airplane_run.sh" "$T/tools/device/" || { echo "FAIL: the tree has no tools/device/almahdy_airplane_run.sh, so the workflow's airplane step calls a file that does not exist"; exit 1; }
printf 'not really an apk' > "$T/apk/Almahdy-Android-1.0.49-release.apk"
cat > "$T/almahdy-android-src/gate/airplane.sh" <<'STUB'
#!/usr/bin/env bash
# stands in for the real gate so this test is about the job's wiring and nothing else
case="$2"
echo "invoked case=$case apk=$4 version=$6"
echo "row $case painted almahdy-1.0.49 (99 colours)"
exit 0
STUB
chmod +x "$T/almahdy-android-src/gate/airplane.sh"

( cd "$T" && ANDROID_VERDICT=failure ANDROID_JOB_CONCLUSION=failure bash job.sh > "$T/out.txt" 2>&1 ); RC=$?
ok 'with the android job FAILED and the artifact present, the job script exits 0' '[ "$RC" = 0 ]'
ok 'row A is invoked even though android failed' 'grep -q "invoked case=cached" "$T/out.txt"'
ok 'row B is invoked even though android failed' 'grep -q "invoked case=first" "$T/out.txt"'
ok 'both rows paint their own result' '[ "$(grep -c "painted almahdy-1.0.49" "$T/out.txt")" = 2 ]'
ok 'nothing in the job script reads the android verdict' '! grep -qiE "android\.result|needs\.android|ANDROID_VERDICT" "$T/job.sh"'

# ---- 3. an ABSENT artifact answers in its own words, and they are not the fallback's ---------------------------------
#
# THE VERDICT IS IN THE RECORD NOW, NOT IN THE EXIT CODE, and this assertion moved with it rather than being dropped.
# Measured 2026-12-28 in run 327: the APK artifact was absent because the android job had failed for its own reason,
# this step printed COULD-NOT-RUN, and the runner turned its exit 3 into "##[error] The process '/usr/bin/sh' failed
# with exit code 3" - so a reader of the run's conclusion could not tell an inability to measure from a finding, and
# the job was red for a thing nobody had done. The job script therefore exits 0 on this path and records the refusal
# in ev-airplane/verdict.txt as "row=none rc=3". The property being asserted is unchanged - an absent artifact must
# never read as a pass - but it is the record that has to say so, because the exit code was the part nobody could
# read. Do not put the exit 3 back to "strengthen" this: that is the unreadable red, and it was removed on purpose.
rm -rf "$T/apk"
( cd "$T" && ANDROID_VERDICT=failure bash job.sh > "$T/absent.txt" 2>&1 ); RC=$?
ok 'an absent artifact does not red the job for an inability to measure' '[ "$RC" = 0 ]'
ok 'an absent artifact is recorded as could-not-run, not as a pass' 'grep -qx "row=none rc=3" "$T/ev-airplane/verdict.txt"'
ok 'no row is recorded as having run, so nothing claims a measurement' '! grep -qE "^row=(cached|first) " "$T/ev-airplane/verdict.txt"'
ok 'the absent-artifact sentence names the APK being missing' \
   'grep -q "the APK this job reads is not there" "$T/absent.txt"'
ok 'the absent-artifact sentence is not the missing-number fallback' \
   '! grep -q "FALLBACK, NO COMPARISON" "$T/absent.txt" && ! grep -q "previous build" "$T/absent.txt"'

if [ "$fail" = 0 ]; then echo "airplane-decoupled self-test: $n passed"; exit 0; fi
echo "airplane-decoupled self-test: FAILED ($fail of $n)"; exit 1
