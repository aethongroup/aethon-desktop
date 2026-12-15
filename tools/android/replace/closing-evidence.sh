#!/usr/bin/env bash
# Is a fleet run closing evidence?
#
# A fleet run measures every product at once. It is closing evidence - the run a person can point at and say
# "every product was measured on this date" - only if every row in it measured something. A run where some
# products came back NOT RUN (the guest never brought the app to the front) re-measured nothing for those
# products, and a table written from it would be a table with holes in it that nobody could see.
#
# So this refuses: it takes the verdict files a fleet run produced, puts each through verdict-evidence.sh (the
# same guard a row is written through), and fails if any one of them is not evidence. A failure here is not a
# verdict on a product; it is the statement that this run cannot be the closing one.
#
# Usage: closing-evidence.sh <dir with verdict files> [--expect N]
#   --expect N   how many products the run was supposed to measure; a run that produced fewer is not closing
#                evidence either, because the missing ones were not measured at all.
# exit 0 = every verdict in the run is evidence, and there are as many as expected
# exit 1 = it is not closing evidence; the reason is printed per product
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
GUARD="$HERE/verdict-evidence.sh"

DIR=${1:-}; EXPECT=""
shift 2>/dev/null || true
while [ $# -gt 0 ]; do
  case "$1" in
    --expect) EXPECT=${2:-}; shift 2 ;;
    *) echo "usage: closing-evidence.sh <dir> [--expect N]" >&2; exit 3 ;;
  esac
done

if [ "${DIR:-}" = "--self-test" ]; then
  T=$(mktemp -d); F=0
  ok()  { echo "PASS self-test: $*"; }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  mkdir -p "$T/good/p1" "$T/good/p2" "$T/mixed/p1" "$T/mixed/p2" "$T/short/p1"
  printf '%s\n' 'REOPEN LUCID com.aethon.lucid 1.10.56->1.10.61: updated - the package moved to 1.10.61; ... | expected updated -> PASS' > "$T/good/p1/verdict.txt"
  printf '%s\n' 'REOPEN NUR com.aethon.nur 1.0.9->1.0.12: updated - the package moved to 1.0.12; ... | expected updated -> PASS' > "$T/good/p2/verdict.txt"
  cp "$T/good/p1/verdict.txt" "$T/mixed/p1/verdict.txt"
  printf '%s\n' 'NOT RUN: REOPEN STASH com.aethon.stash 1.1.2 - the app never came to the front before the replacement (no after 150s)' > "$T/mixed/p2/verdict.txt"
  cp "$T/good/p1/verdict.txt" "$T/short/p1/verdict.txt"
  out=$(bash "$0" "$T/good" --expect 2 2>&1); rc=$?
  [ "$rc" = 0 ] && ok "two measured products are closing evidence" || bad "two measured products exited $rc: $out"
  out=$(bash "$0" "$T/mixed" --expect 2 2>&1); rc=$?
  [ "$rc" = 1 ] && ok "one NOT RUN in the run is not closing evidence (exit 1)" || bad "a NOT RUN exited $rc, wanted 1"
  case "$out" in *"NOT CLOSING EVIDENCE"*) ok "and it says so in as many words" ;; *) bad "it did not say it was not closing evidence: $out" ;; esac
  out=$(bash "$0" "$T/short" --expect 3 2>&1); rc=$?
  [ "$rc" = 1 ] && ok "fewer verdicts than products is not closing evidence" || bad "a short run exited $rc, wanted 1"
  case "$out" in *"produced 1 verdict file(s) for 3 product(s)"*) ok "and it names the shortfall" ;; *) bad "it did not name the shortfall: $out" ;; esac
  rm -rf "$T"
  if [ "$F" = "0" ]; then echo "closing-evidence: 4 of 4 planted cases behave"; exit 0; fi
  echo "closing-evidence: FAIL"; exit 1
fi

[ -n "${DIR:-}" ] || { echo "COULD-NOT-RUN: no directory of verdict files was given, so there is nothing to judge"; exit 3; }
[ -d "$DIR" ] || { echo "COULD-NOT-RUN: $DIR is not a directory, so there is nothing to judge"; exit 3; }
[ -f "$GUARD" ] || { echo "COULD-NOT-RUN: the guard is missing at $GUARD"; exit 3; }

N=0; BAD=0
while IFS= read -r f; do
  N=$((N + 1))
  out=$(bash "$GUARD" "$f" 2>&1); rc=$?
  if [ "$rc" = 0 ]; then
    printf 'measured  %s\n' "$(printf '%s' "$out" | cut -c1-150)"
  else
    BAD=$((BAD + 1))
    printf 'NOT EVIDENCE  %s: %s\n' "$(basename "$(dirname "$f")")" "$(printf '%s' "$out" | head -1 | cut -c1-160)"
  fi
done < <(find "$DIR" -name 'verdict.txt' -o -name '*.verdict.txt' | sort)

if [ -n "$EXPECT" ] && [ "$N" -lt "$EXPECT" ]; then
  echo
  echo "NOT CLOSING EVIDENCE: this run produced $N verdict file(s) for $EXPECT product(s), so the rest were not measured at all."
  exit 1
fi
if [ "$BAD" -gt 0 ]; then
  echo
  echo "NOT CLOSING EVIDENCE: $BAD of $N product(s) came back with a line that is not a verdict, so this run re-measured nothing for them. Run it again; do not write a table from it."
  exit 1
fi
if [ "$N" = 0 ]; then
  echo "NOT CLOSING EVIDENCE: no verdict files at all under $DIR."
  exit 1
fi
echo
echo "CLOSING EVIDENCE: $N product(s), every one a verdict this file will stand behind."
exit 0
