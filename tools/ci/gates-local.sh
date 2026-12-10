#!/usr/bin/env bash
# Run the gate rules that do not need a runner, and say which ones do.
#
#   bash tools/ci/gates-local.sh [verdict-file]
#
# The lint scripts under tools/ci are the rules: each one reads the tree, prints what it read, and fails
# when the tree breaks the rule. They ran only inside .github/workflows/workflow-hygiene.yml, which means
# that on a day GitHub does not start runners - a payment failure, an outage, a spending cap - the rules
# existed on paper and nothing enforced them. A gate that cannot run without GitHub is a gate we do not
# have, so this runs the same rules, the same way, in a box, and writes the same kind of verdict.
#
# Every rule is run twice: --self-test plants the fault and proves the rule still catches it, then the
# rule runs on the tree. A rule that cannot run is NOT MEASURED and exit 3, never a pass - the three
# endings in tools/release/gate/README.md section 2, in the same order.
#
# What it cannot do, it says: the rules that need an Android device, an emulator, a macOS runner or the
# Android SDK are named at the end with what they would need. They are not run here and they are not
# reported green.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 3

OUT=${1:-gates-local-verdict.txt}
: > "$OUT"
fails=0
notmeasured=0

say() { printf '%s\n' "$*" | tee -a "$OUT"; }

rule() {  # rule <name> <command...>
  local name="$1"; shift
  local out rc last
  out=$("$@" 2>&1); rc=$?
  last=$(printf '%s\n' "$out" | grep -v '^$' | tail -1)
  case $rc in
    0) say "PASS          $name  ${last:0:150}" ;;
    3) notmeasured=$((notmeasured + 1)); say "NOT MEASURED  $name  ${last:0:150}" ;;
    *) fails=$((fails + 1)); say "FAIL          $name  ${last:0:150}" ;;
  esac
}

say "gates-local: $(git rev-parse --short HEAD 2>/dev/null || echo '(not a git tree)') on $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
say "scope: the rules that need no runner. The ones that need a phone, an emulator, a macOS runner or the"
say "Android SDK are listed at the end and are NOT green here."
say ""

for lint in tools/ci/lint-*.py; do
  rule "$(basename "$lint") self-test" python3 "$lint" --self-test
done
for lint in tools/ci/lint-*.py; do
  rule "$(basename "$lint")" python3 "$lint"
done

rule "tree-check.sh" bash tools/ci/tree-check.sh
rule "lint-empty-verdict.py inert-set-e (ratchet)" python3 tools/ci/lint-empty-verdict.py --rule inert-set-e

say ""
# The rules that need something this box does not have. Counted from the workflows rather than typed in,
# so the number cannot rot, and named with what each one needs.
DEVICE_LINE=$(python3 - <<'PYCOUNT'
import glob, re, yaml
DEV = re.compile(r'\b(adb|emulator|screencap|uiautomator|xcrun|simctl|hdiutil|openbox|xdpyinfo|Xvfb|xvfb-run)\b')
steps = device = 0
for path in glob.glob('.github/workflows/*.y*ml'):
    doc = yaml.safe_load(open(path, encoding='utf-8'))
    if not isinstance(doc, dict):
        continue
    for job in (doc.get('jobs') or {}).values():
        if not isinstance(job, dict):
            continue
        runs_on = str(job.get('runs-on', ''))
        for st in (job.get('steps') or []):
            if not isinstance(st, dict):
                continue
            blk = st.get('run') if isinstance(st.get('run'), str) else st.get('script')
            if not isinstance(blk, str) or not re.search(r'exit\s+[13]\b|\bFAIL\b|VERDICT', blk):
                continue
            steps += 1
            if 'macos' in runs_on or DEV.search(blk) or 'android-emulator-runner' in str(st.get('uses', '')):
                device += 1
print('%d of %d verdict steps in .github/workflows need a phone, an emulator, a macOS runner or the Android '
      'SDK; they cannot run in a box and are not green here' % (device, steps))
PYCOUNT
)
say "NOT MEASURED  device rules  ${DEVICE_LINE:-(the count could not be read from the workflows)}"

# wrapper-compile.sh needs the Android SDK's android.jar. Without it the rule cannot run, and "cannot run"
# is exit 3, never a red for the wrong reason and never a pass.
SDKJAR=$(ls "${ANDROID_HOME:-/nonexistent}"/platforms/*/android.jar 2>/dev/null | head -1 || true)
if [ -n "$SDKJAR" ]; then
  rule "wrapper-compile.sh" bash tools/ci/wrapper-compile.sh
else
  notmeasured=$((notmeasured + 1))
  say "NOT MEASURED  wrapper-compile.sh  no android.jar under ANDROID_HOME, so the wrapper was not compiled"
fi

say ""
if [ "$fails" -gt 0 ]; then
  say "RESULT: RED - $fails rule(s) failed, $notmeasured could not run"
  exit 1
fi
if [ "$notmeasured" -gt 0 ]; then
  say "RESULT: NOT MEASURED - every rule that could run passed, $notmeasured could not run here"
  exit 3
fi
say "RESULT: GREEN for the rules that need no runner. ${DEVICE_LINE:-0 verdict steps need a device}; those are"
say "not measured by this run and this run does not claim them."
