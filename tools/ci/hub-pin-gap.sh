#!/usr/bin/env bash
# Judge the datum-hub pin against datum-hub main.
#
# usage: hub-pin-gap.sh <pin-file> <compare-json>
#
# The pin file's first line is the commit. Any line after it that starts with "gap:" is the declared gap.
#
#   identical  pass, and a declared gap is stale: the file says the page is behind when it is not
#   behind     pass only when a gap line names what the gap is; silent-behind fails
#   ahead      fail: the pin is a commit main does not have, so the page would be built from a tree no
#              release carries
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
AHEAD=$(jq -r '.ahead_by // ""' "$CMP_JSON")
BEHIND=$(jq -r '.behind_by // ""' "$CMP_JSON")
if [ -z "$STATUS" ] || [ -z "$AHEAD" ] || [ -z "$BEHIND" ]; then
  echo "FAIL: the comparison document carries no status/ahead_by/behind_by, so this says nothing about the pin." >&2
  head -c 400 "$CMP_JSON" >&2 || true
  exit 1
fi

named_gap() {
  # A gap line names the gap: it starts with "gap:", says "behind", and carries a sentence, not a shrug.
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
  behind)
    if ! named_gap; then
      echo "FAIL: the pin is $BEHIND commit(s) behind aethongroup/datum-hub main ($PIN) and $PIN_FILE names no gap. A pin may lag, but not silently: add a second line starting 'gap:' that says what the page is behind by and which release that gap belongs to." >&2
      jq -r '.commits[:10][]|"  "+(.sha[0:9])+" "+(.commit.message|split("\n")[0])' "$CMP_JSON" >&2 || true
      exit 1
    fi
    echo "PASS: the pin is $BEHIND commit(s) behind aethongroup/datum-hub main ($PIN) and the gap is named:"
    printf '%s\n' "$GAP" | sed 's/^/  /'
    ;;
  *)
    echo "FAIL: the pin $PIN is not on aethongroup/datum-hub main ($STATUS: $AHEAD ahead, $BEHIND behind). A page built from a commit main does not have is built from a tree no release carries." >&2
    exit 1
    ;;
esac
