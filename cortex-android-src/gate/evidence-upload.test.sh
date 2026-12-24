#!/usr/bin/env bash
# Contract 17's own fixture: the evidence is uploaded whatever happened, including on a failed boot.
#
# The rule was bought with four dispatches that died on the KVM rule and left nothing to read - the uploader
# had nothing to find, which reads as a gate that said nothing rather than a host that never booted.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
st_case() { # <want> <description> <workflow>
  local want=$1 desc=$2 wf=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/evidence-upload.py" "$wf" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
REAL="$ROOT/.github/workflows/cortex-device-gate.yml"
st_case 0 "the workflow that drives the gate keeps its evidence on any outcome" "$REAL"
# the shape the rule exists to refuse: the same step, conditioned on success
python3 - "$REAL" "$T/on-success.yml" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
text = open(src, encoding='utf-8').read()
lines = text.splitlines()
out = [l for l in lines]
for i, line in enumerate(out):
    if 'if: always()' in line:
        out[i] = line.replace('if: always()', 'if: success()')
open(dst, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
PY
st_case 1 "an upload step that only runs on success is refused" "$T/on-success.yml"
grep -v 'actions/upload-artifact' -A0 "$REAL" | grep -v 'name: cortex-\${{ inputs.mode }}-gate-evidence' > /dev/null
python3 - "$REAL" "$T/none.yml" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
text = open(src, encoding='utf-8').read()
start = text.index('      - name: The frames and the logs, whatever happened')
end = text.index('retention-days: 14') + len('retention-days: 14')
open(dst, 'w', encoding='utf-8').write(text[:start] + text[end:] + '\n')
PY
st_case 1 "a workflow with no upload step at all is refused" "$T/none.yml"
st_case 3 "a workflow that is not there is could-not-read, not compliant" "$T/missing.yml"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
