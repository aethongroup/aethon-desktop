#!/usr/bin/env bash
# The gate table against planted workflows: every case is a shape this repository could really be in.
#
# The case that matters is the second one. On 2027-01-02 the real table listed lucid only while
# nur-android-device.yml had been writing markers, and NUR 1.0.24 published saying it had no device gate. A
# product WITH a gate must never be described as having none, so that case is planted here rather than trusted
# to a note.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
N=0; BAD=0
ok(){ N=$((N+1)); echo "ok   $*"; }
bad(){ N=$((N+1)); BAD=$((BAD+1)); echo "FAIL $*"; }

# <label> <want-exit> <table-json> <workflow-name:contains-writer>... <must-appear>
run(){ # $1 label, $2 want, $3 table, $4 must, rest = workflows
  local label=$1 want=$2 table=$3 must=$4; shift 4
  rm -rf "$T/root" "$T/script"
  mkdir -p "$T/root/.github/workflows" "$T/script"
  printf '%s\n' "$table" > "$T/script/device-gate-products.json"
  cp "$HERE/check-gate-table.py" "$T/script/check-gate-table.py"
  local wf
  for wf in "$@"; do
    local name=${wf%%:*} body=${wf#*:}
    printf '%s\n' "$body" > "$T/root/.github/workflows/$name"
  done
  local out rc
  out=$(python3 "$T/script/check-gate-table.py" "$T/root" 2>&1); rc=$?
  if [ "$rc" != "$want" ]; then bad "$label wanted exit $want, got $rc: $out"; return; fi
  case "$out" in *"$must"*) ok "$label (exit $rc)";; *) bad "$label exited $want without saying '$must': $out";; esac
}

TABLE_LUCID='{"products":["lucid"]}'
TABLE_BOTH='{"products":["lucid","nur"]}'
WRITER='      bash tools/release/record-device-gate.sh "$TAG" "$ASSET" "$SHA" 0 "$RUN_ID"'
NOTHING='      echo hello'

run "a listed product whose gate writes markers passes" 0 "$TABLE_LUCID" "must pass before publishing" \
  "lucid-device-gate.yml:$WRITER"
# THE CASE THIS FILE EXISTS FOR. A product whose own workflow writes markers and which the table does not require
# must still be reported as having a gate: the writer turns this answer into "this product has a device gate and
# it did not report", never into "this product has no device gate".
run "a product with a gate that is not required is reported as having a gate, never as having none" 0 "$TABLE_LUCID" \
  "publishes without a required verdict - its body must say the gate exists and did not report" \
  "lucid-device-gate.yml:$WRITER" "nur-android-device.yml:$WRITER"
run "a listed product with no workflow writing markers is refused" 1 "$TABLE_BOTH" "no workflow in this repository writes a marker" \
  "lucid-device-gate.yml:$WRITER"
run "a workflow writing markers under a name whose product cannot be read is refused" 1 "$TABLE_LUCID" \
  "cannot be read from its name" "lucid-device-gate.yml:$WRITER" "_device-gate.yml:$WRITER"
run "a workflow that does not write markers is not a gate" 0 "$TABLE_LUCID" "1 product(s) with a gate" \
  "lucid-device-gate.yml:$WRITER" "lucid-flow-gate.yml:$NOTHING"
run "a retired workflow writing markers is not counted" 0 "$TABLE_LUCID" "1 product(s) with a gate" \
  "lucid-device-gate.yml:$WRITER" "retired-eon-android-1127-gate.yml:$WRITER"

# The writer reads this shape: the gated set and the listed set, so "has a gate" and "must pass" stay two answers.
rm -rf "$T/root" "$T/script"; mkdir -p "$T/root/.github/workflows" "$T/script"
printf '%s\n' "$TABLE_LUCID" > "$T/script/device-gate-products.json"
cp "$HERE/check-gate-table.py" "$T/script/check-gate-table.py"
printf '%s\n' "$WRITER" > "$T/root/.github/workflows/lucid-device-gate.yml"
printf '%s\n' "$WRITER" > "$T/root/.github/workflows/nur-android-device.yml"
out=$(python3 "$T/script/check-gate-table.py" --json "$T/root" 2>&1); rc=$?
if [ "$rc" = "0" ] && [ "$out" = '{"gated": {"lucid": ["lucid-device-gate.yml"], "nur": ["nur-android-device.yml"]}, "listed": ["lucid"], "disagreements": 0}' ]; then
  ok "the writer's shape carries the gated set and the listed set separately"
else bad "--json gave exit $rc and '$out'"; fi

# No workflows at all is a state, not a pass.
rm -rf "$T/root" "$T/script"; mkdir -p "$T/root" "$T/script"
printf '%s\n' "$TABLE_LUCID" > "$T/script/device-gate-products.json"
cp "$HERE/check-gate-table.py" "$T/script/check-gate-table.py"
out=$(python3 "$T/script/check-gate-table.py" "$T/root" 2>&1); rc=$?
if [ "$rc" = "3" ]; then ok "no workflows is could-not-run, not a pass (exit 3)"; else bad "no workflows exited $rc: $out"; fi

echo "check-gate-table selftest: $((N-BAD))/$N case(s) behaved"
[ "$BAD" = 0 ]
