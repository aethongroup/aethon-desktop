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
passes=0
notmeasured=0
failed_names=""
notmeasured_names=""

say() { printf '%s\n' "$*" | tee -a "$OUT"; }

rule() {  # rule <name> <command...>
  local name="$1"; shift
  local out rc last
  out=$("$@" 2>&1); rc=$?
  last=$(printf '%s\n' "$out" | grep -v '^$' | tail -1)
  case $rc in
    0) passes=$((passes + 1)); say "PASS          $name  ${last:0:150}" ;;
    3) notmeasured=$((notmeasured + 1)); notmeasured_names="$notmeasured_names $name"
       say "NOT MEASURED  $name  ${last:0:150}" ;;
    *) fails=$((fails + 1)); failed_names="$failed_names $name"
       say "FAIL          $name  ${last:0:150}" ;;
  esac
}

say "gates-local: $(git rev-parse --short HEAD 2>/dev/null || echo '(not a git tree)') on $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
say "scope: the rules that need no runner. The ones that need a phone, an emulator, a macOS runner or the"
say "Android SDK are listed at the end and are NOT green here."
say ""

for lint in tools/ci/lint-*.py; do
  rule "$(basename "$lint") self-test" python3 "$lint" --self-test
done
# A lint that judges only the files a commit changed needs to be told which commit to compare against.
# It is given one here rather than defaulted inside the lint: the runner knows it is in a git tree, the
# lint should not have to guess what "before" means.
ORPHAN_BASE=origin/main
git rev-parse --verify -q "$ORPHAN_BASE" >/dev/null 2>&1 || ORPHAN_BASE=HEAD~1
for lint in tools/ci/lint-*.py; do
  case "$(basename "$lint")" in
    lint-orphan-scripts.py) rule "$(basename "$lint")" python3 "$lint" --base "$ORPHAN_BASE" ;;
    *) rule "$(basename "$lint")" python3 "$lint" ;;
  esac
done

rule "tree-check.sh" bash tools/ci/tree-check.sh
rule "lint-empty-verdict.py inert-set-e (ratchet)" python3 tools/ci/lint-empty-verdict.py --rule inert-set-e
# A release is published when every asset its manifest names reads back with the declared hash, not when
# the upload returned. The rule was 24 lines of shell inline in release-payload.yml, where it could only
# be read by a runner and where a manifest naming no assets fell through the loop and exited 0.
rule "payload-readback.sh self-test" bash tools/release/payload-readback.sh --self-test
# The asset a release serves is the build this run made, byte for byte - a size check cannot tell one
# build from another. Planted in a box: a different file of the same size, and a release without the asset.
rule "published-bytes.sh self-test" bash tools/release/published-bytes.sh --self-test
# A wrong versionCode is the mistake that bites silently: Android refuses to install an update whose code
# is not higher. The equal case is the one a re-run hits, and it is planted here.
rule "versioncode-floor.sh self-test" bash tools/release/versioncode-floor.sh --self-test
# One version mechanism for every product: the payload digest moves with the payload bytes, and a payload
# that moved under an unchanged version is refused with the reason named - the failure that keeps a newer
# payload from ever reaching an installed phone. Planted here, including the both-moved and first-release cases.
rule "payload-provenance.sh self-test" bash tools/release/payload-provenance.sh --self-test
# The publish step that reads a release back: 0 silent, 1 fails the job, 3 publishes with a loud NOT MEASURED.
# The third branch is the one that matters - an instrument not yet pointed at a product must not become an
# outage, and must not become a quiet pass either.
rule "provenance-step.sh self-test" bash tools/release/provenance-step.sh --self-test
rule "payload-freshness.sh self-test" bash tools/release/payload-freshness.sh --self-test
# What the publisher proves depends on the state of the release: on a draft the sidecar must describe the
# bytes going up with it (a rebuild has to be able to land), on a published release it must describe the
# bytes already there. Both states are planted, with a sidecar that lies in each.
rule "publish-release-asset.sh self-test" bash tools/release/publish-release-asset.sh --self-test
rule "run-verdict.sh self-test" bash tools/ci/run-verdict.sh --self-test
# The two hooks a clone installs are themselves gates, so their refusals are proved here: a refusal nobody
# has seen fire may not work. setup-clone.sh covers not-a-clone, a missing program and a clone where git
# runs no hooks; install-pre-push-hook.sh covers a foreign hook in the way, a missing restamp tool, that
# same no-hooks clone, and the positive case where both hooks land.
rule "setup-clone.sh self-test" bash tools/ci/setup-clone.sh --self-test
rule "install-pre-push-hook.sh self-test" bash tools/ci/install-pre-push-hook.sh --self-test
rule "workflow-readers self-test" python3 tools/ci/lint-workflow-readers.py --self-test
# A caller that throws away a script's exit 3 turns could-not-measure into a failure one line later.
rule "flattened-exit self-test" python3 tools/ci/lint-flattened-exit.py --self-test
# Two checks that existed and that nothing ran until the fixture-coverage record said so. The needs lint is
# not a duplicate of the shape lint: a broken needs: is valid YAML and the shape lint passes it.
rule "workflow-needs" python3 tools/ci/lint-workflow-needs.py
rule "web-deploy-order" bash tools/ci/web-deploy-order-test.sh
# The scheduled alarms nobody reads: the self-test plants a stale run, a red run and a never-ran workflow.
# The live check needs GitHub's run list, so it runs in the sweep and not here; without a token it would be
# exit 3, which is honest but is not a measurement this box can make.
rule "scheduled-freshness self-test" python3 tools/ci/check-scheduled-freshness.py --self-test
rule "build-checkout-pin self-test" python3 tools/ci/lint-build-checkout-pin.py --self-test
rule "release-guard self-test" bash tools/release/release-exists.sh --self-test
rule "release-notes self-test" bash gate-common/release-notes.sh --self-test
rule "latest-version self-test" bash tools/release/latest-version.sh --self-test
rule "generated-files self-test" python3 tools/ci/generated-files.py --self-test
rule "workflow-permissions self-test" python3 tools/ci/lint-workflow-permissions.py --self-test
rule "dispatch-permission self-test" python3 tools/ci/lint-dispatch-permission.py --self-test
rule "dispatch-permission" python3 tools/ci/lint-dispatch-permission.py
rule "ask-router-deploy self-test" bash tools/release/ask-router-deploy.sh --self-test
rule "workflow-permissions" python3 tools/ci/lint-workflow-permissions.py
rule "generated-files" python3 tools/ci/generated-files.py
rule "stamp-scan self-test" node tools/release/stamp-scan.mjs --self-test
rule "ensure-release self-test" bash tools/release/ensure-release.sh --self-test
rule "release-guard lint self-test" python3 tools/ci/lint-release-guard.py --self-test
rule "android_insets_assert.py self-test" python3 tools/release/android_insets_assert.py --self-test
rule "pre-push-consistency.sh self-test" bash tools/ci/pre-push-consistency.sh --self-test
# The ORION gate's orientation read. Its cases plant the declarations that decide whether the portrait row can
# judge anything - a landscape lock, an allowing value, an absent attribute - because a rule whose only case is
# the build in front of it has one sample, and that sample is the thing under test.
rule "orion manifest-orientation self-test" python3 orion-android-src/gate/manifest-orientation.py --self-test
# The reporter that makes a red legible in the run list: 1 is FAIL, 3 is COULD-NOT-RUN, and a pass writes nothing.
rule "verdict-annotate self-test" bash tools/ci/verdict-annotate.sh --self-test
rule "lint-pipe-status.py" python3 tools/ci/lint-pipe-status.py

say ""
# The queue, per product. A number that shrinks in front of whoever reads it is the difference between a
# backlog and a permanent fixture, and it is the honest answer to "do we have this gate" on a day when
# GitHub starts nothing. Five columns, each one a fact read from the workflows:
#   steps        verdict steps (a block that can print FAIL or exit 1/3, or calls a tools/ script that does)
#   in a box     the step calls a tools/ script, so the rule itself runs here
#   device       needs a phone, an emulator, a macOS runner or the Android SDK - not green here
#   advisory     inline, and marked `advisory:` with a reason: prints, does not gate a release
#   queue        inline, portable and unmarked - the work that is left
QUEUE=$(python3 - <<'PYQUEUE'
import glob, os, re, yaml
DEV = re.compile(r'\b(adb|emulator|screencap|uiautomator|xcrun|simctl|hdiutil|openbox|xdpyinfo|Xvfb|xvfb-run)\b')
TOOL = re.compile(r'(?:python3|bash|sh|node)\s+((?:tools|\.github)/[\w./-]+\.(?:py|sh|mjs|js))')
# A step that hands its verdict to a tools/ script is still a verdict step: the block no longer prints
# FAIL itself, the script it calls does. Counting only the blocks that print FAIL made the queue look
# smaller every time one was converted - the estate shrank in front of the reader while the work stood
# still. So a call to a script that carries verdict vocabulary counts.
_verdict_script_cache = {}
def verdict_script(path):
    if path not in _verdict_script_cache:
        try:
            src = open(path, encoding='utf-8', errors='replace').read()
        except Exception:
            _verdict_script_cache[path] = False
        else:
            # A verdict is something the script PRINTS or EXITS with, not the word FAIL in a comment:
            # a comment is how a script explains a rule it does not implement.
            _verdict_script_cache[path] = bool(re.search(
                r'echo\s+"?FAIL|printf[^\n]*FAIL|gate_fail|gate_could_not_run|gate_row|exit\s+[13]\b', src))
    return _verdict_script_cache[path]
def is_verdict_step(blk):
    if re.search(r'exit\s+[13]\b|\bFAIL\b|VERDICT', blk):
        return True
    return any(verdict_script(m.group(1)) for m in TOOL.finditer(blk))
rows = {}
for path in sorted(glob.glob('.github/workflows/*.y*ml')):
    product = os.path.basename(path).split('-')[0].replace('.yml', '').replace('.yaml', '')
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
            if not isinstance(blk, str) or not is_verdict_step(blk):
                continue
            r = rows.setdefault(product, {'steps': 0, 'box': 0, 'device': 0, 'advisory': 0, 'queue': 0})
            r['steps'] += 1
            device = ('macos' in runs_on or bool(DEV.search(blk))
                      or 'android-emulator-runner' in str(st.get('uses', '')))
            if device:
                r['device'] += 1
            elif TOOL.search(blk):
                r['box'] += 1
            elif 'advisory:' in blk or 'advisory:' in str(st.get('name', '')):
                r['advisory'] += 1
            else:
                r['queue'] += 1
tot = {'steps': 0, 'box': 0, 'device': 0, 'advisory': 0, 'queue': 0}
print('%-14s %6s %8s %8s %9s %6s' % ('product', 'steps', 'in a box', 'device', 'advisory', 'queue'))
for product, r in sorted(rows.items(), key=lambda kv: -kv[1]['steps']):
    for k in tot:
        tot[k] += r[k]
    print('%-14s %6d %8d %8d %9d %6d' % (product, r['steps'], r['box'], r['device'], r['advisory'], r['queue']))
print('%-14s %6d %8d %8d %9d %6d' % ('TOTAL', tot['steps'], tot['box'], tot['device'], tot['advisory'], tot['queue']))
print('%d verdict steps, %d runnable in a box, %d advisory, %d need a device, %d left in the queue'
      % (tot['steps'], tot['box'], tot['advisory'], tot['device'], tot['queue']))
PYQUEUE
)
printf '%s\n' "$QUEUE" | tee -a "$OUT"
DEVICE_COUNT=$(printf '%s\n' "$QUEUE" | awk '/^TOTAL/ {print $4}')
say "NOT MEASURED  device rules  ${DEVICE_COUNT:-unknown} verdict steps in .github/workflows need a phone, an emulator, a macOS runner or the Android SDK; they cannot run in a box and are not green here"

# wrapper-compile.sh needs the Android SDK's android.jar. Without it the rule cannot run, and "cannot run"
# is exit 3, never a red for the wrong reason and never a pass.
SDKJAR=$(ls "${ANDROID_HOME:-/nonexistent}"/platforms/*/android.jar 2>/dev/null | head -1 || true)
if [ -n "$SDKJAR" ]; then
  rule "wrapper-compile.sh" bash tools/ci/wrapper-compile.sh
else
  notmeasured=$((notmeasured + 1))
  notmeasured_names="$notmeasured_names wrapper-compile.sh"
  say "NOT MEASURED  wrapper-compile.sh  no android.jar under ANDROID_HOME, so the wrapper was not compiled"
fi

# The summary separates the three endings in words, because an exit code cannot: 3 and 1 look the same to
# whoever reads a number, and "everything is on fire" and "one thing did not run" are different facts. The
# counts are always all three, so a reader never has to infer one from the others.
say ""
say "SUMMARY: $passes passed, $fails failed, $notmeasured not measured, and ${DEVICE_COUNT:-0} verdict step(s)"
say "         in .github/workflows need a phone, an emulator, a macOS runner or the Android SDK."
if [ "$fails" -gt 0 ]; then
  say "  FAILED:$(printf '%s\n' "$failed_names" | sed 's/^/ /')"
fi
if [ "$notmeasured" -gt 0 ]; then
  say "  NOT MEASURED, so neither passed nor failed:$(printf '%s\n' "$notmeasured_names" | sed 's/^/ /')"
  say "  the reason for each is on its NOT MEASURED line above; the device steps are the block before this."
fi
if [ "$fails" -gt 0 ]; then
  say "RESULT: RED - $fails rule(s) failed. The rules that did not run are listed above and are not a pass."
  exit 1
fi
if [ "$notmeasured" -gt 0 ]; then
  say "RESULT: NOT MEASURED - nothing failed, and $notmeasured rule(s) did not run here. This is not green and"
  say "        it is not a failure: a rule that could not run has no verdict, and saying otherwise either way"
  say "        is the mistake this line exists to prevent."
  exit 3
fi
say "RESULT: GREEN for the rules that need no runner. ${DEVICE_COUNT:-0} verdict steps need a device; those are"
say "not measured by this run and this run does not claim them."
