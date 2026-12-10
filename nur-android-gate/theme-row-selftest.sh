#!/usr/bin/env bash
# Planted disagreements for the theme row.
#
# A guard only ever asked to pass is not a guard. This feeds theme_row the cases that must fail,
# with both readings printed, and the cases that must not, and it fails loudly if the row's verdict
# is wrong in either direction. Run it before a device pass; the device pass runs it too.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=theme-row.sh
. "$HERE/theme-row.sh"

FAILS=0
UNMEASURED=0
NOTE_LOG=""
note() { NOTE_LOG="${NOTE_LOG}    note: $*"$'\n'; }
fail() { FAILS=$((FAILS + 1)); NOTE_LOG="${NOTE_LOG}    fail: $*"$'\n'; }
unmeasured() { UNMEASURED=$((UNMEASURED + 1)); NOTE_LOG="${NOTE_LOG}    unmeasured: $*"$'\n'; }

BAD=0
case_run() {
  local want="$1" desc="$2" line="$3" night="$4" uiset="$5" got
  FAILS=0; UNMEASURED=0; NOTE_LOG=""
  theme_row "$line" "$night" "$uiset"
  if [ "$FAILS" -gt 0 ]; then got=fail
  elif [ "$UNMEASURED" -gt 0 ]; then got=unmeasured
  else got=pass
  fi
  printf '%s  want=%-11s got=%-11s  %s\n' "$([ "$got" = "$want" ] && echo OK || echo WRONG)" "$want" "$got" "$desc"
  printf '%s' "$NOTE_LOG" | sed 's/^/      /'
  [ "$got" = "$want" ] || BAD=$((BAD + 1))
}

echo "=== planted: the WebView tells the page dark while the phone says light"
case_run fail "mqDark=true, phone light, never chose" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=dark source=auto stored=auto mqDark=true mqLight=false bodyBg=rgb(10,13,11)' \
  'Night mode: no' 'null'

echo "=== planted: the same the other way, the WebView tells the page light on a dark phone"
case_run fail "mqDark=false, phone dark, never chose" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=light source=auto stored=auto mqDark=false mqLight=true bodyBg=rgb(251,243,226)' \
  'Night mode: yes' '2'

echo "=== the two agreeing cases, which must not fail"
case_run pass "mqDark=false, phone light" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=light source=auto stored=auto mqDark=false mqLight=true bodyBg=rgb(251,243,226)' \
  'Night mode: no' 'null'
case_run pass "mqDark=true, phone dark" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=dark source=auto stored=auto mqDark=true mqLight=false bodyBg=rgb(10,13,11)' \
  'Night mode: yes' '2'

echo "=== the person's own choice: recorded, not failed"
case_run pass "chose dark on a light phone" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=dark source=stored stored=dark mqDark=false mqLight=true bodyBg=rgb(10,13,11)' \
  'Night mode: no' 'null'
echo "=== and the failure that must survive: the stored choice overruled by the system"
case_run fail "stored=dark but painted light" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=light source=stored stored=dark mqDark=false mqLight=true bodyBg=rgb(251,243,226)' \
  'Night mode: no' 'null'

echo "=== a probe that cannot answer is unmeasured, not a pass"
case_run unmeasured "v164 probe, no mqDark field" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v164 theme=dark system=dark stored=auto' \
  'Night mode: no' 'null'
case_run unmeasured "no probe line at all" "" 'Night mode: no' 'null'
case_run unmeasured "the phone did not answer" \
  'probe=home-painted ms=989 cards=68 build=nur-web-v165 theme=dark source=auto stored=auto mqDark=true mqLight=false bodyBg=rgb(10,13,11)' \
  '' 'null'

echo
if [ "$BAD" -gt 0 ]; then
  echo "FAIL: the theme row gave the wrong verdict in $BAD case(s) above; it is not proved in both directions"
  exit 1
fi
echo "PASS: the theme row refuses the planted disagreements and passes the agreeing cases, both directions"
