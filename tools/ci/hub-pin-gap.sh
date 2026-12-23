#!/usr/bin/env bash
# Judge the datum-hub pin against datum-hub main.
#
# usage: hub-pin-gap.sh <pin-file> <compare-json>
#
# The pin file's first line is the commit. Any line after it that starts with "gap:" is the declared gap.
#
# The document is GitHub's compare of PIN...main, so its fields are read from MAIN's side, not the pin's:
# ahead_by is how many commits main has that the pin does not (the pin lags by this), and behind_by is how
# many the pin has that main does not (the pin is ahead by this). Reading them the other way round is how a
# lagging pin gets reported as a commit main does not have - measured 2026-12-23 on run 51290253938, which
# called a 6-commit lag "ahead: 6 ahead, 0 behind".
#
#   identical  pass, and a declared gap is stale: the file says the page is behind when it is not
#   ahead      main is ahead of the pin: pass only when a gap line names what the pin is behind by
#   behind     the pin carries commits main does not: fail, the page would be built from a tree no release has
#   diverged   fail, same reason
#
# A declared gap must say "behind" and name what it is behind by - the sentence a reader lands on, so the
# next person does not have to ask why the pin is old.
set -u
PIN_FILE=${1:?usage: hub-pin-gap.sh <pin-file> <compare-json>}
CMP_JSON=${2:?usage: hub-pin-gap.sh <pin-file> <compare-json>}

PIN=$(sed -n '1p' "$PIN_FILE" | tr -d ' \r\n')
GAP=$(sed -n '2,$p' "$PIN_FILE" | tr -d '\r' | grep -v '^[[:space:]]*$' || true)

printf '%s' "$PIN" | grep -Eq '^[0-9a-f]{40}$' || {
  echo "FAIL: $PIN_FILE's first line is not a 40-character commit id ('$PIN')" >&2
  exit 1
}

STATUS=$(jq -r '.status // ""' "$CMP_JSON")
MAIN_AHEAD=$(jq -r '.ahead_by // ""' "$CMP_JSON")
PIN_EXTRA=$(jq -r '.behind_by // ""' "$CMP_JSON")
if [ -z "$STATUS" ] || [ -z "$MAIN_AHEAD" ] || [ -z "$PIN_EXTRA" ]; then
  echo "FAIL: the comparison document carries no status/ahead_by/behind_by, so this says nothing about the pin." >&2
  head -c 400 "$CMP_JSON" >&2 || true
  exit 1
fi

named_gap() {
  case "$GAP" in
    gap:*) ;;
    *) return 1 ;;
  esac
  printf '%s' "$GAP" | grep -qi 'behind' || return 1
  [ "${#GAP}" -ge 40 ] || return 1
  return 0
}

case "$STATUS" in
  identical)
    if [ -n "$GAP" ]; then
      echo "FAIL: the pin is aethongroup/datum-hub main ($PIN) and $PIN_FILE still declares a gap - a stale declaration reads as a gap nobody has." >&2
      printf '%s\n' "$GAP" | sed 's/^/  /' >&2
      exit 1
    fi
    echo "PASS: the pin is aethongroup/datum-hub main ($PIN), and no gap is declared."
    ;;
  ahead)
    if ! named_gap; then
      echo "FAIL: the pin is $MAIN_AHEAD commit(s) behind aethongroup/datum-hub main ($PIN) and $PIN_FILE names no gap. A pin may lag, but not silently: add a second line starting 'gap:' that says what the page is behind by and which release that gap belongs to." >&2
      jq -r '.commits[:10][]|"  "+(.sha[0:9])+" "+(.commit.message|split("\n")[0])' "$CMP_JSON" >&2 || true
      exit 1
    fi
    echo "PASS: the pin is $MAIN_AHEAD commit(s) behind aethongroup/datum-hub main ($PIN) and the gap is named:"
    printf '%s\n' "$GAP" | sed 's/^/  /'
    ;;
  *)
    echo "FAIL: the pin $PIN is not on aethongroup/datum-hub main ($STATUS: main is $MAIN_AHEAD ahead, the pin carries $PIN_EXTRA commit(s) main does not). A page built from a commit main does not have is built from a tree no release carries." >&2
    exit 1
    ;;
esac
