#!/usr/bin/env bash
# node-check-all.sh - every .mjs and .js under a directory is a module node can load.
#
# Why: on 2026-12-21 verify-site.mjs went to main with an apostrophe inside a single-quoted literal. The file
# did not parse, so the guard that runs it could not run at all - for twenty minutes, on main, while the
# commit that broke it was being described as a fix. Nothing in the pre-push gate asked whether a changed
# script loads: the linters looked at workflows, the generators were run for the trees they own, and a file
# nobody ran was nobody's rule. A file that does not parse is not a check.
#
# This asks the question node itself answers, for every file, on every push. It needs no network and no
# dependencies, and it is the cheapest rule in the gate: 392 files in about nine seconds on eight jobs.
#
#   bash tools/ci/node-check-all.sh              # everything under tools/
#   bash tools/ci/node-check-all.sh <dir>        # another tree, used by the self-test
#   bash tools/ci/node-check-all.sh --self-test  # proves the rule can fail and can pass
#
# exit: 0 every file parses / 1 at least one does not, named with node's own message / 3 node is not here, so
# nothing was measured.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  mkdir -p "$tmp/good" "$tmp/bad"
  printf 'export const a = 1;\n' > "$tmp/good/ok.mjs"
  printf 'const b = 2;\n' > "$tmp/good/plain.js"
  printf "const c = 'it's broken';\n" > "$tmp/bad/broken.mjs"
  out=$(bash "$0" "$tmp/good" 2>&1); rc=$?
  if [ "$rc" -ne 0 ]; then echo "SELF-TEST FAIL a tree of good files passes: exit $rc"; echo "$out" | head -5; exit 1; fi
  out=$(bash "$0" "$tmp/bad" 2>&1); rc=$?
  if [ "$rc" -ne 1 ]; then echo "SELF-TEST FAIL a tree with a broken file fails: exit $rc"; echo "$out" | head -5; exit 1; fi
  case "$out" in *broken.mjs*) ;; *) echo "SELF-TEST FAIL the broken file was not named: $out"; exit 1 ;; esac
  case "$out" in *"SyntaxError"*) ;; *) echo "SELF-TEST FAIL node's own message was not carried: $out"; exit 1 ;; esac
  echo "SELF-TEST OK: a tree of good files passes; a tree with one unparseable file fails, names it, and carries node's own message"
  exit 0
fi

DIR=${1:-tools}
[ -d "$DIR" ] || { echo "COULD-NOT-RUN: $DIR is not a directory, so nothing was measured"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: node is not here, so no file was parsed"; exit 3; }

LIST=$(mktemp); OUT=$(mktemp)
trap 'rm -f "$LIST" "$OUT"' EXIT
find "$DIR" \( -name '*.mjs' -o -name '*.js' \) -type f -print | sort > "$LIST"
N=$(wc -l < "$LIST" | tr -d ' ')
if [ "$N" = "0" ]; then echo "COULD-NOT-RUN: no .mjs or .js under $DIR, so nothing was measured"; exit 3; fi

JOBS=$(nproc 2>/dev/null || echo 4)
export OUT
xargs -P "$JOBS" -n 1 sh -c '
  f=$1
  if ! msg=$(node --check "$f" 2>&1); then
    { printf "FAIL %s\n" "$f"; printf "%s\n" "$msg" | head -6 | sed "s/^/    /"; } >> "$OUT"
  fi
' _ < "$LIST"

if [ -s "$OUT" ]; then
  cat "$OUT"
  BAD=$(grep -c '^FAIL ' "$OUT")
  echo "FAIL: $BAD of $N file(s) under $DIR do not parse, so nothing that loads them can run. A file that does not parse is not a check."
  exit 1
fi
echo "ok: all $N .mjs and .js file(s) under $DIR parse (node --check)"
exit 0
