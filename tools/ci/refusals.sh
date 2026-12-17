#!/usr/bin/env bash
# The shell half of tools/ci/refusals.mjs: a script declares its refusals by id, its self-test says which id each
# case fires, and the coverage gate compares ids instead of matching helper spellings in source text.
#
# Why a second file rather than a rewrite: the contract is the same three calls in both languages, so a shell
# gate and a node gate answer the same `--refusals` and tools/ci/refusal-contract.py reads either. What differs
# is only how the two lists are carried, and a shell gate cannot import a .mjs.
#
#   declare_refusal <id> <sentence>     at the top of the file, once per refusal it can raise
#   fired_refusal <id>                  in the case that fires it
#   dump_refusals                       prints {"declared":[{"id","sentence"}],"fired":[...]}
#
# A case that fires an id nobody declared is an error at the moment it fires, not a gap found later: the same
# rule as the node module, because a contract that is strict in one language and forgiving in the other is two
# contracts. A declaration nothing fires is reported by the gate, which is the red this exists for.
#
# usage, from a gate:
#   . tools/ci/refusals.sh
#   declare_refusal engine-without-entry 'FAIL: --engine was given without --engine-entry'
#   ...
#   if [ "${1:-}" = "--refusals" ]; then run_self_test >/dev/null; dump_refusals; exit 0; fi
#
#   bash tools/ci/refusals.sh --self-test
set -uo pipefail

REFUSAL_IDS=()
REFUSAL_SENTENCES=()
REFUSAL_FIRED=()

declare_refusal() { # <id> <sentence>
  local id=${1:-} sentence=${2:-}
  [ -n "$id" ] || { echo "refusals.declare: an id is required" >&2; return 9; }
  local seen
  for seen in ${REFUSAL_IDS[@]+"${REFUSAL_IDS[@]}"}; do
    [ "$seen" = "$id" ] && { echo "refusals.declare: $id is declared twice" >&2; return 9; }
  done
  REFUSAL_IDS+=("$id")
  REFUSAL_SENTENCES+=("$sentence")
  return 0
}

fired_refusal() { # <id>
  local id=${1:-} seen found=0
  for seen in ${REFUSAL_IDS[@]+"${REFUSAL_IDS[@]}"}; do
    [ "$seen" = "$id" ] && { found=1; break; }
  done
  [ "$found" = 1 ] || { echo "refusals.fired: $id is not a declared refusal - a case naming an id that does not exist is a failure, not a pass" >&2; return 9; }
  for seen in ${REFUSAL_FIRED[@]+"${REFUSAL_FIRED[@]}"}; do
    [ "$seen" = "$id" ] && return 0
  done
  REFUSAL_FIRED+=("$id")
  return 0
}

_json_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

dump_refusals() {
  local i n=${#REFUSAL_IDS[@]}
  printf '{\n  "declared": [\n'
  for ((i = 0; i < n; i++)); do
    printf '    {"id": "%s", "sentence": "%s"}%s\n' \
      "$(_json_escape "${REFUSAL_IDS[$i]}")" "$(_json_escape "${REFUSAL_SENTENCES[$i]}")" \
      "$([ "$i" -lt $((n - 1)) ] && echo ,)"
  done
  printf '  ],\n  "fired": [\n'
  local m=${#REFUSAL_FIRED[@]}
  for ((i = 0; i < m; i++)); do
    printf '    "%s"%s\n' "$(_json_escape "${REFUSAL_FIRED[$i]}")" "$([ "$i" -lt $((m - 1)) ] && echo ,)"
  done
  printf '  ]\n}\n'
}

# Only when this file is the program, never when a gate sources it. A gate that sources the contract and then
# runs its own self-test would otherwise hand its --self-test to this block, which would run five cases of the
# contract's own, print PASS, and exit 0 - a green self-test of a file whose cases never ran. Found on
# 2026-12-16, converting the first shell gate to the contract.
if [ "${BASH_SOURCE[0]}" = "$0" ] && [ "${1:-}" = "--self-test" ]; then
  st_n=0; st_bad=0
  st_ok() { echo "PASS self-test: $1"; }
  st_no() { st_bad=$((st_bad + 1)); echo "SELF-TEST FAIL $1 :: $2"; }

  st_n=$((st_n + 1))
  declare_refusal a 'FAIL: a'; declare_refusal b 'FAIL: b'
  fired_refusal a
  if [ "${#REFUSAL_FIRED[@]}" = 1 ] && [ "${REFUSAL_FIRED[0]}" = a ]; then st_ok 'a declared id that a case fires is recorded'
  else st_no 'a fired id was not recorded' "${REFUSAL_FIRED[*]:-none}"; fi

  st_n=$((st_n + 1))
  if ( fired_refusal nope ) 2>/dev/null; then st_no 'a case naming an undeclared id did not fail' 'it passed'
  else st_ok 'a case naming an id nobody declared is an error'; fi

  st_n=$((st_n + 1))
  if ( declare_refusal a 'FAIL: a again' ) 2>/dev/null; then st_no 'a duplicate id did not fail' 'it passed'
  else st_ok 'a duplicate id is an error'; fi

  st_n=$((st_n + 1))
  out=$(dump_refusals)
  if printf '%s' "$out" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert len(d["declared"])==2 and d["fired"]==["a"]' 2>/dev/null; then
    st_ok 'the dump is JSON with both lists, and a sentence carrying a quote survives it'
  else st_no 'the dump is not the JSON the reader expects' "$out"; fi

  st_n=$((st_n + 1))
  declare_refusal quoted 'FAIL: a "quoted" sentence with a backslash \ in it'
  fired_refusal quoted
  out=$(dump_refusals)
  if printf '%s' "$out" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert any(x["id"]=="quoted" for x in d["declared"])' 2>/dev/null; then
    st_ok 'a sentence with a quote and a backslash is still valid JSON'
  else st_no 'a sentence with a quote broke the JSON' "$out"; fi

  if [ "$st_bad" -ne 0 ]; then echo "SELF-TEST FAILED: $st_bad of $st_n case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $st_n cases - a fired id is recorded, an undeclared id and a duplicate id are errors, and the dump is JSON that survives a quote and a backslash in a sentence"
  exit 0
fi
