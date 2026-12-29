#!/usr/bin/env bash
# A REFUSAL THAT REACHES THE LOG AND NOT THE RUN IS NOT A REFUSAL A PERSON SEES.
#
# Measured 2026-12-30 on the keystore-check job: tools/ci/check-workflows.py refused
# .github/workflows/keystore-check.yml for running a repo script with no checkout, and the run's ONLY annotation
# was "Process completed with exit code 123" - xargs maps any failure to 123, so even the checker's own exit 1
# never arrived. The sentence that named the file and the rule was in the log, 623 lines in, where nobody opens it.
#
# The cases below fail on the tree BEFORE the fix: there was no ::error line at all, and running the checker from
# outside the repository named all 61 retired workflows as absent from a tree that had every one of them.
#
#   bash tools/ci/check-workflows-annotates-its-refusal.test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")/../.." && pwd)
CHK="$HERE/tools/ci/check-workflows.py"
GOOD="$HERE/.github/workflows/workflows-can-run.yml"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0
say() { printf '%s %s\n' "$1" "$2"; }

# The shape GitHub refuses and YAML parses badly: a `- name:` joined onto the end of a run: line.
printf 'name: planted\non: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi      - name: joined\n' > "$T/planted.yml"

out=$(cd "$HERE" && python3 "$CHK" "$T/planted.yml" 2>&1); rc=$?
[ "$rc" = 1 ] || { fails=$((fails+1)); say FAIL "a refused file exited $rc, not 1"; }

printf '%s\n' "$out" | grep -q '^FAIL \[parse\] ' \
  || { fails=$((fails+1)); say FAIL "the log line the fixtures grep by slug is gone"; }

printf '%s\n' "$out" | grep -q '^::error title=parse::' \
  || { fails=$((fails+1)); say FAIL "no annotation carrying the refusal - this is the defect: the sentence stayed in the log"; }

printf '%s\n' "$out" | grep -q "planted.yml: mapping values are not allowed" \
  || { fails=$((fails+1)); say FAIL "the annotation does not name the file and the reason"; }

# THE TITLE NAMES THE RULE THAT SPOKE, so a reader of the annotation alone knows which gate refused.
printf '%s\n' "$out" | grep -q '^::error title=parse::' \
  || { fails=$((fails+1)); say FAIL "the annotation's title is not the rule slug"; }

# A FILE THAT IS FINE PRODUCES NO ANNOTATION AND NO VERDICT BUT OK.
out2=$(cd "$HERE" && python3 "$CHK" "$GOOD" 2>&1); rc2=$?
[ "$rc2" = 0 ] || { fails=$((fails+1)); say FAIL "a correct workflow exited $rc2, not 0"; }
printf '%s\n' "$out2" | grep -q '^::error' \
  && { fails=$((fails+1)); say FAIL "a correct workflow produced an annotation"; }

# RUN FROM OUTSIDE THE REPOSITORY: the retired list is resolved against the tree, not the caller's directory.
out3=$(cd "$T" && python3 "$CHK" "$GOOD" 2>&1); rc3=$?
[ "$rc3" = 0 ] || { fails=$((fails+1)); say FAIL "run from $T, a correct workflow exited $rc3 - the retired list was read against the caller's directory"; }
printf '%s\n' "$out3" | grep -q 'retired-list-stale' \
  && { fails=$((fails+1)); say FAIL "run from outside the repository, the retired list named files that are in the tree"; }

if [ "$fails" -eq 0 ]; then
  say PASS "a refusal is annotated with its rule and its sentence, a correct tree is quiet, and the retired list does not depend on where the checker is run from"
fi
[ "$fails" -eq 0 ]
