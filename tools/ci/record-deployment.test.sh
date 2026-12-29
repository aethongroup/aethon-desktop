#!/usr/bin/env bash
# The cases for tools/ci/record-deployment.mjs, written from its source rather than from its name.
#
# WHY THIS FILE EXISTS. This helper is used by three workflows and had no case anywhere: the only test that mentions it
# (tools/ci/site-deploy-promote-test.sh, which IS wired into CI) names it in a COMMENT and never invokes it. A suite built
# from a filename match would have run that test, gone green, and claimed coverage of a helper nothing exercises.
#
# EACH CASE NAMES THE LINES IT WAS WRITTEN FROM, so the next reader can check the case against the code rather than
# against my summary of it:
#   - the missing-argument block ("COULD-NOT-RUN: nothing was written, because the line would not be verifiable
#     without ...", exit 3) - record-deployment.mjs around the `missing` array and its process.exit(3);
#   - the vendored rule: a surface surfaces.json marks vendored must carry --source-commit, and a surface it does NOT
#     mark must not carry one ("a second name for the same commit");
#   - the append: one line per deployment, and a second run says "already recorded: ... so nothing was added";
#   - the --json contract: one JSON line on stdout on EVERY exit path, refusals included, with the human sentence on
#     stderr - the defect measured 2026-12-19, when a step read stdout as JSON, got prose, and failed a run whose
#     deployment had recorded itself correctly.
#
# No network: every case below is a refusal or a local append, and none of them passes --from-host.
set -uo pipefail
cd "$(dirname "$0")/../.."
REC=tools/ci/record-deployment.mjs
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
bad=0
check() { if [ "$2" = "$3" ]; then echo "PASS: $1"; else echo "FAIL: $1 (got $2, wanted $3)"; bad=$((bad+1)); fi; }
has() { if grep -qF -- "$2" "$3" 2>/dev/null; then echo 0; else echo 1; fi; }

# A CASE MUST RUN IN THE ENVIRONMENT IT ASSERTS ABOUT. Measured 2026-12-29, run 52559009477: this file passed in a
# plain shell and failed on the runner with "no --run-id exits 3 (got 0, wanted 3)" - because the runner sets
# GITHUB_RUN_ID and the helper reads it as the run id, so the case never created the absence it asserts. Every call
# below is made with the runner's own variables cleared, and the cases that want one pass it explicitly.
rec() { env -u GITHUB_RUN_ID -u GITHUB_SHA -u GITHUB_ACTIONS node "$REC" "$@"; }

# 1. no --surface: exit 3, the sentence names it, and nothing is written.
rec --deployment-id d-1 --commit abc1234 --run-id 42 --file "$TMP/a.jsonl" >"$TMP/a.out" 2>&1
check "no --surface exits 3" "$?" 3
check "no --surface says the line would not be verifiable" "$(has '' 'would not be verifiable' "$TMP/a.out")" 0
check "no --surface names --surface" "$(has '' '--surface' "$TMP/a.out")" 0
check "no --surface writes nothing" "$([ -e "$TMP/a.jsonl" ] && echo wrote || echo none)" none

# 2. a workflow route with no run id: exit 3, and --run-id is named. A run id is what makes the line checkable.
rec --surface datum-dl --deployment-id d-1 --commit abc1234 --file "$TMP/b.jsonl" >"$TMP/b.out" 2>&1
check "no --run-id exits 3" "$?" 3
check "no --run-id names --run-id" "$(has '' '--run-id' "$TMP/b.out")" 0

# 3. a vendored surface with no --source-commit: refused, because a line naming only the deploying commit reads as if
#    that commit were the product. aethonforge is vendored in tools/ci/surfaces.json.
rec --surface aethonforge --deployment-id d-2 --commit abc1234 --run-id 42 --file "$TMP/c.jsonl" >"$TMP/c.out" 2>&1
check "vendored without --source-commit exits 3" "$?" 3
check "vendored without --source-commit names it" "$(has '' '--source-commit' "$TMP/c.out")" 0

# 4. a surface NOT marked vendored with a --source-commit: refused as a second name for the same commit.
rec --surface datum-dl --deployment-id d-3 --commit abc1234 --run-id 42 --source-commit def5678 --file "$TMP/d.jsonl" >"$TMP/d.out" 2>&1
check "a non-vendored surface with --source-commit exits 3" "$?" 3
check "and says why" "$(has '' 'second name for the same commit' "$TMP/d.out")" 0

# 5. the append: one line, with the surface, the deployment and the run in it.
rec --surface datum-dl --deployment-id d-4 --commit abc1234 --run-id 42 --workflow w.yml --file "$TMP/e.jsonl" >"$TMP/e.out" 2>&1
check "a complete line exits 0" "$?" 0
check "one line written" "$(wc -l < "$TMP/e.jsonl" | tr -d ' ')" 1
# THE LINE IS JSON, so the assertion parses it rather than grepping a formatting that would change if the writer ever
# re-serialised it - the same reason this case exists at all.
check "the line carries the surface, the deployment and the run" \
  "$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8").trim());console.log(j.surface==="datum-dl"&&j.deployment_id==="d-4"&&String(j.run_id)==="42"?"yes":"no")' "$TMP/e.jsonl")" yes

# 6. the same deployment again: still one line, and the message says it was already there.
rec --surface datum-dl --deployment-id d-4 --commit abc1234 --run-id 42 --workflow w.yml --file "$TMP/e.jsonl" >"$TMP/e2.out" 2>&1
check "a repeated deployment exits 0" "$?" 0
check "a repeated deployment adds no line" "$(wc -l < "$TMP/e.jsonl" | tr -d ' ')" 1
check "and says already recorded" "$(has '' 'already recorded' "$TMP/e2.out")" 0

# 7. --json on a REFUSAL: one JSON line on stdout, the sentence on stderr. This is the 2026-12-19 shape.
rec --json --deployment-id d-5 --commit abc1234 --run-id 42 --file "$TMP/f.jsonl" >"$TMP/f.stdout" 2>"$TMP/f.stderr"
rc=$?
check "--json refusal exits 3" "$rc" 3
check "--json writes exactly one line on stdout" "$(wc -l < "$TMP/f.stdout" | tr -d ' ')" 1
check "and that line parses as JSON with ok false and code 3" \
  "$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8").trim());console.log(j.ok===false&&j.code===3?"yes":"no")' "$TMP/f.stdout")" yes
check "--json puts the human sentence on stderr" "$(has '' 'would not be verifiable' "$TMP/f.stderr")" 0

echo
if [ "$bad" -eq 0 ]; then echo "record-deployment test: every case behaved"; else echo "record-deployment test: $bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)
