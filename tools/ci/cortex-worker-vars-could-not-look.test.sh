#!/usr/bin/env bash
# A COULD-NOT-READ THAT REPORTS AS A RED IS THE SAME FAULT AS A RED THAT REPORTS AS A PASS.
#
# The step that compares cortex-cloud-api's live vars against the config that was just deployed reads
# worker-vars-drift.py's exit code: 3 means the settings could not be read, and the step is meant to say
# so as a warning and carry on, because nothing about the vars was established either way. The step
# captured that code with `python3 ...` on one line and `rc=$?` on the next, under `bash -e` - so a 3
# ended the step at the python3 line and the warning branch below never ran. The deploy lane then read a
# red for a comparison that was never made, which is the failure the branch exists to prevent.
#
# This fixture drives the step's own body out of the workflow file - not a copy of it - with a stub
# python3, and asserts both directions: a 3 becomes the warning and exit 0, a 1 stays a red. A fixture
# that only proved the warning would not tell a working step from one that swallows every failure.
#
# Exit 0 when all of it holds, 1 when it does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
WF="$ROOT/.github/workflows/cortex-worker-deploy.yml"
STEP="The live worker's vars are compared against the config that was just deployed"
WARNING="the live vars were not read, so this deploy cannot say they match the config"
[ -r "$WF" ] || { echo "COULD-NOT-RUN: $WF is not readable"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

python3 - "$WF" "$STEP" > "$TMP/step.sh" <<'PY'
import re, sys, textwrap
path, name = sys.argv[1], sys.argv[2]
lines = open(path, encoding="utf-8").read().split("\n")
i, body = 0, None
while i < len(lines):
    m = re.match(r"^(\s*)- name:\s*(.*)$", lines[i])
    if m and m.group(2).strip().strip('"\'') == name:
        ind = len(m.group(1)); i += 1
        while i < len(lines) and not re.match(r"^\s*run:\s*\|", lines[i]):
            i += 1
        i += 1; body = []
        while i < len(lines):
            line = lines[i]
            lead = len(line) - len(line.lstrip())
            if line.strip() and lead <= ind:
                break
            body.append(line); i += 1
        break
    i += 1
if body is None:
    sys.exit(1)
sys.stdout.write(textwrap.dedent("\n".join(body)))
PY
[ -s "$TMP/step.sh" ] || { echo "COULD-NOT-RUN: the step body could not be read out of $WF"; exit 3; }

mkdir -p "$TMP/bin" "$TMP/runner"
run_step() { # <stub exit> -> sets out and rc
  cat > "$TMP/bin/python3" <<STUB
#!/usr/bin/env bash
echo "COULD-NOT-RUN: the live settings could not be read (fixture stub, exit $1)"
exit $1
STUB
  chmod +x "$TMP/bin/python3"
  # `bash -e`: GitHub runs a `run:` block as `bash -e {0}`, and -e is the whole subject here. Driving
  # the body without it would pass on the broken step, which is what this fixture did on its first
  # run - measured 2026-12-25: without -e the pre-fix step passes all six cases.
  out=$(cd "$ROOT" && PATH="$TMP/bin:$PATH" bash -e "$TMP/step.sh" 2>&1)
  rc=$?
}

# 3 - could not read the live side. THE CONTRACT CHANGED ON 2026-12-26 AND THIS FIXTURE LOCKED IN THE OLD ONE.
# It used to assert that a 3 ended the step green with a warning, which is the three-to-zero the bypass lint
# exists for: a deploy that never compared the worker with its config reported success. The step now routes the
# gate's code through tools/release/gate-exit.sh, so 3 fails the step and the number is in the annotation. This
# case asserts the new contract in both directions - the code and the words - because a fixture that proves only
# the words would not tell a step that reds from one that says "could not run" and passes.
run_step 3
if [ "$rc" = "3" ]; then ok "an unreadable live side is a red carrying 3 (exit 3)"
else bad "an unreadable live side ended $rc; the contract says a 3 is a measurement that did not happen and must fail the step: $out"; fi
case "$out" in *"COULD-NOT-RUN"*) ok "the sentence says the settings could not be read";; *) bad "the step never printed its COULD-NOT-RUN sentence: $out";; esac
# The annotation itself is the adapter's business and it is written for the runner; what this fixture can
# prove about the step is that the gate's own sentence travelled with the code, which is what a reader at 2am
# sees first. Asserting ::error:: here would test gate-exit.sh, not this step, and would fail wherever the
# adapter is run outside Actions.
case "$out" in *"what this is not"*) ok "the gate's own sentence travelled with the code";; *) bad "the gate's sentence is missing from the step's output: $out";; esac
case "$out" in *"::warning::"*) bad "a could-not-read is still being reported as a warning: $out";; *) ok "no warning annotation for a could-not-read";; esac

# 1 - the drift script says the vars disagree. That is a real red and must stay one.
run_step 1
if [ "$rc" = "1" ]; then ok "a comparison that found a disagreement is still red (exit 1)"
else bad "a disagreement did not fail the step (exit $rc): $out"; fi

# 0 - the vars match. Green, and no warning about a read that happened.
run_step 0
if [ "$rc" = "0" ]; then ok "a comparison that agreed is green"; else bad "a readable agreeing comparison failed (exit $rc): $out"; fi
case "$out" in *"::warning::"*) bad "a warning was printed for a read that succeeded: $out";; *) ok "no warning when the live side was read";; esac

if [ "$fails" = "0" ]; then echo "fixture passed: 5 case(s), the step's own body, no network"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
