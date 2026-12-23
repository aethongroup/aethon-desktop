#!/usr/bin/env bash
# A COMPARISON THAT COULD NOT READ THE LIVE SIDE MUST NOT REPORT GREEN.
#
# The dl-worker push deploy compares each worker's live vars against the config that was just deployed. Until
# 2026-12-23 that step caught a 3 - "the live settings could not be read", which on this account is usually the
# shared API allowance - printed a warning, and exited 0. A missing or rejected token therefore turned into a
# silent never-ran: the run reported success about a comparison it never made, and the deploy's own record said
# the vars matched. That is the shape that cost the whole morning of 2026-12-23 in other lanes.
#
# This fixture drives the step's own body from the workflow file - not a copy of it - with a stub python3 that
# answers the way a rate-limited read does, and asserts the whole path: the step is red, the adapter's label is
# in the annotation, and the gate's own sentence is carried into it. It also asserts the other direction with a
# stub that succeeds, because a fixture that only proves "red" cannot tell a working step from a broken one.
#
# Exit 0 when all of that holds, 1 when it does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
WF="$ROOT/.github/workflows/dl-worker-push-deploy.yml"
STEP="The live workers' vars are compared against the configs that were just deployed"
LABEL="the live workers' vars against the configs just deployed"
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
  out=$(cd "$ROOT" && PATH="$TMP/bin:$PATH" RUNNER_TEMP="$TMP/runner" bash "$TMP/step.sh" 2>&1)
  rc=$?
}

run_step 3
if [ "$rc" != "0" ]; then ok "a comparison that could not read the live side is red (exit $rc)"
else bad "a comparison that could not read the live side passed: $out"; fi
case "$out" in *"$LABEL"*) ok "the adapter's label names which comparison could not look";; *) bad "the step never printed its label '$LABEL': $out";; esac
case "$out" in *"the live settings could not be read"*) ok "the gate's own sentence is carried into the annotation";; *) bad "the gate's sentence was dropped: $out";; esac
case "$out" in *"::error title="*) ok "the red is an error annotation, not a warning";; *) bad "the red carried no error annotation: $out";; esac

run_step 0
if [ "$rc" = "0" ]; then ok "the same step is green when the live side can be read"; else bad "the step failed on a readable live side (exit $rc): $out"; fi

if [ "$fails" = "0" ]; then echo "fixture passed: 5 case(s), the step's own body, no network"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
