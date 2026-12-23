#!/usr/bin/env bash
# Judge the datum-hub pin against datum-hub main.
#
# usage: hub-pin-gap.sh <pin-file> <compare-json> [branch-head-sha]
#
# The pin file's first line is the commit. A line after it starting "gap:" declares what the page is behind
# by; a line starting "branch:" declares that the pin is the head of a named datum-hub branch rather than a
# commit on main.
#
# WHY A BRANCH SHAPE EXISTS AT ALL. The page is built from the pin, and the pin was held at the look the
# shipped hub-v1.1.25 package carries while datum-hub main moved on. A change that must reach the page but
# not drag main's newer look onto it therefore cannot be a commit on main - and a pin naming a commit main
# does not have is exactly what the compare calls "diverged", which this rule refused outright. main's
# decision, 2026-12-23 11:50: a named branch is the one shape that satisfies both, on condition that the pin
# file says which branch and why, and that the branch is folded into main when the next hub version ships -
# a debt with an end rather than a second main. So the branch shape passes only when the branch's own head
# is the pin: a branch that has moved past the pin fails, because the page would be built from a commit the
# branch no longer points at.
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
CMP_JSON=${2:?usage: hub-pin-gap.sh <pin-file> <compare-json> [branch-head-sha]}
BRANCH_HEAD=${3:-}

PIN=$(sed -n '1p' "$PIN_FILE" | tr -d ' \r\n')
# THE PIN FILE IS ONE LINE, AND STAYS ONE LINE. Everything about why it is old or where it comes from lives
# in a sibling file beside it, because a file format is a contract with every reader that exists today - and
# on 2026-12-23 making the pin three lines broke datum-hub.yml's own reader, which had every right to assume
# one line, and stopped a release. The sibling is optional: no sibling means a plain pin, judged against main.
WHY_FILE="${PIN_FILE}.why"
GAP=""
BRANCH_LINE=""
BRANCH_NAME=""
if [ -s "$WHY_FILE" ]; then
  GAP=$(sed -n 's/^gap:[[:space:]]*//p' "$WHY_FILE" | tr -d '\r')
  BRANCH_LINE=$(grep '^branch:' "$WHY_FILE" | head -1 | tr -d '\r' || true)
  BRANCH_NAME=$(printf '%s' "$BRANCH_LINE" | sed -E 's/^branch:[[:space:]]*([^[:space:]]+).*/\1/')
fi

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
  [ -n "$GAP" ] || return 1
  case "$GAP" in
    gap:*) ;;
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
    # The pin carries commits main does not have. That is a failure unless the pin file declares the named
    # branch it is the head of - and then only when it really is that branch's head.
    if [ -z "$BRANCH_NAME" ]; then
      echo "FAIL: the pin $PIN is not on aethongroup/datum-hub main ($STATUS: main is $MAIN_AHEAD ahead, the pin carries $PIN_EXTRA commit(s) main does not). A page built from a commit main does not have is built from a tree no release carries, unless the pin file names the branch it is the head of." >&2
      exit 1
    fi
    if [ -z "$BRANCH_HEAD" ]; then
      echo "COULD-NOT-MEASURE: the pin file names branch $BRANCH_NAME but this run could not read that branch's head, so whether the pin is the branch or a commit the branch has moved past is unknown (exit 3)." >&2
      exit 3
    fi
    if [ "$BRANCH_HEAD" != "$PIN" ]; then
      echo "FAIL: the pin $PIN is not the head of datum-hub branch $BRANCH_NAME (the branch is at $BRANCH_HEAD). A page built from a commit the branch has moved past is a page no branch describes." >&2
      exit 1
    fi
    echo "PASS: the pin is the head of datum-hub branch $BRANCH_NAME ($PIN), which carries $PIN_EXTRA commit(s) main does not, and the pin file says why:"
    printf '%s\n' "$BRANCH_LINE" | sed 's/^/  /'
    ;;
esac
