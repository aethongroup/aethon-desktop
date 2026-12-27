#!/usr/bin/env bash
# A behind row must be named as behind and must never roll the router back. Measured 2026-12-27 on run
# 52150160720: it was not named as behind, and the router rolled back anyway.
#
# The parity sweep DID classify correctly - it printed "97 row(s) compared: 96 agree, 0 disagree, ...,
# 1 behind the release list" and took its exit-2 path. What never happened is the step's own exit-2
# handling: GitHub runs `shell: bash` as `bash --noprofile --norc -eo pipefail`, so the pipeline's status 2
# killed the step at the `| tee` line, before `rc=${PIPESTATUS[0]}` could run. The verdict file therefore
# still held worker-parity:pass from the step before, and the rollback narrated that stale pass as
# "THIS ROLLBACK FIRED ON A ROUTER-PARITY DISAGREEMENT" over a table that counted zero disagreements.
#
# So there were two defects and this test pins both:
#   A. the exit-2 path must be reachable under the runner's own shell (errexit off across the pipeline);
#   B. a rollback must never print a cause its recorded verdict contradicts.
#
#   parity-exit2-reachable.test.sh            run the fixtures
#   parity-exit2-reachable.test.sh --old      the pre-fix shape, which must fail this test
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

WORKFLOW=".github/workflows/dl-worker-push-deploy.yml"
n=0; fail=0
ok() { n=$((n + 1)); if eval "$2"; then echo "ok   $1"; else fail=$((fail + 1)); echo "FAIL $1"; fi; }

# --- A. behaviour under the runner's shell: `bash -eo pipefail`, a sweep that exits 2, and the step's shape.
shape_old() {
  cat <<'SH'
set -o pipefail
python3 -c 'import sys; sys.stdout.write("97 row(s) compared: 96 agree, 0 disagree, 1 behind\n"); sys.exit(2)' 2>&1 | tee -a "$OUT"
rc=${PIPESTATUS[0]}
if [ "$rc" -eq 2 ]; then echo "generation-freshness" > "$VERDICT"; exit 0; fi
echo "router-parity:$rc" > "$VERDICT"
exit "$rc"
SH
}
shape_new() {
  cat <<'SH'
set -o pipefail
# EXIT 2 IS THE GENERATION BEHIND THE RELEASE LIST, AND IT MUST REACH ITS OWN HANDLING. The runner runs this
# step as `bash -eo pipefail`, so the pipeline's non-zero status would end the step before the code is read.
set +e
python3 -c 'import sys; sys.stdout.write("97 row(s) compared: 96 agree, 0 disagree, 1 behind\n"); sys.exit(2)' 2>&1 | tee -a "$OUT"
rc=${PIPESTATUS[0]}
set -e
if [ "$rc" -eq 2 ]; then echo "generation-freshness" > "$VERDICT"; exit 0; fi
echo "router-parity:$rc" > "$VERDICT"
exit "$rc"
SH
}
run_shape() { # $1 = old|new, $2 = tmpdir -> prints "exit=<n> verdict=<value|none>"
  local d="$2"; : > "$d/out"
  ( OUT="$d/out" VERDICT="$d/verdict" bash --noprofile --norc -eo pipefail -c "$( "shape_$1" )" >/dev/null 2>&1 ); local rc=$?
  local v=none; [ -s "$d/verdict" ] && v="$(tr -d '\n' < "$d/verdict")"
  echo "exit=$rc verdict=$v"
}

d="$(mktemp -d)"; trap 'rm -rf "$d"' EXIT
if [ "${1:-}" = "--old" ]; then
  got="$(run_shape old "$d")"
  echo "pre-fix shape: $got"
  ok 'PRE-FIX: a behind feed must not be reported as a router disagreement (this should FAIL before the fix)' \
     '! printf "%s" "$got" | grep -q "verdict=generation-freshness"'
else
  got="$(run_shape old "$d")"
  ok 'a behind feed in the pre-fix shape loses its verdict entirely (the defect, pinned)' \
     'printf "%s" "$got" | grep -q "exit=2 verdict=none"'
  got="$(run_shape new "$d")"
  ok 'a behind feed reaches its own handling: exit 0, verdict generation-freshness' \
     'printf "%s" "$got" | grep -q "exit=0 verdict=generation-freshness"'
fi

# --- A2. the workflow itself carries the fix: errexit off across the sweep, on again for the capture.
step="$(python3 - "$WORKFLOW" <<'PY'
import sys
lines = open(sys.argv[1], encoding='utf8').read().splitlines()
start = [i for i, l in enumerate(lines) if 'Every /latest row in the feed hands back the build /version names' in l][0]
out = []
for l in lines[start:]:
    out.append(l)
    if l.strip() == 'exit "$rc"':
        break
print("\n".join(out))
PY
)"
ok 'the sweep step turns errexit off before the pipeline' \
   'printf "%s" "$step" | grep -q "^ *set +e$"'
ok 'and the pipeline sits after that, with the code read after it' \
   'printf "%s" "$step" | awk "/set \+e/{f=1} f&&/PIPESTATUS\[0\]/{print;exit}" | grep -q PIPESTATUS'
ok 'and errexit is restored after the capture' \
   'printf "%s" "$step" | awk "/PIPESTATUS\[0\]/{f=1} f&&/^ *set -e\$/{print;exit}" | grep -q "set -e"'

# --- B. the rollback's own sentence never contradicts the verdict it read.
reason="tools/release/rollback-reason.sh"
ok 'the rollback reason has its own fixtures' '[ -x "$reason" ] && bash "$reason" --self-test >/dev/null 2>&1'
ok 'a stale pass is not narrated as a disagreement' \
   'printf "worker-parity:pass" > "$d/v" && ! bash "$reason" "$d/v" "the parity sweep" | grep -q "FIRED ON A ROUTER-PARITY DISAGREEMENT"'
ok 'a genuine disagreement is still named as one' \
   'printf "router-parity:1" > "$d/v" && bash "$reason" "$d/v" | grep -q "FIRED ON A ROUTER-PARITY DISAGREEMENT"'
ok 'the rollback no longer contains a default arm that invents a cause' \
   '! grep -q "\*) echo \"THIS ROLLBACK FIRED ON A ROUTER-PARITY DISAGREEMENT" "$WORKFLOW"'

echo "parity-exit2-reachable: $((n - fail))/$n passed"
[ "$fail" = 0 ]
