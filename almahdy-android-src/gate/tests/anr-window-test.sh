#!/usr/bin/env bash
# An ANR inside the window a row judges voids that row; an ANR outside it is the app's own failure.
# Both directions, on planted buffers, against the functions as they sit in run.sh.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
SRC=almahdy-android-src/gate/run.sh
PKG=com.aethon.almahdy
STRIP_T0="12-10 04:10:47"; STRIP_T1="12-10 04:12:13"
STRIP2_T0=""; STRIP2_T1=""
eval "$(awk '/^strip_anr\(\) \{/,/^\}/' "$SRC")"
eval "$(awk '/^anr_check\(\) \{/,/^\}/' "$SRC")"
TMP=$(mktemp -d)

# 1. the ANR inside the strip's window: could-not-measure, exit 3, and it names the time and the window
printf '12-10 04:11:04.724   512  4969 I am_anr  : [0,4443,%s,552123972,Input dispatching timed out]\n' "$PKG" > "$TMP/in.txt"
OUT=$(anr_check "$TMP/in.txt" "cold start" 2>&1); RC=$?
printf '%s\n' "$OUT" | sed 's/^/  inside:  /'
if [ "$RC" = 3 ] && printf '%s' "$OUT" | grep -q 'COULD-NOT-MEASURE' && printf '%s' "$OUT" | grep -q '04:11:04'; then
  echo "PASS: an ANR inside the window is could-not-measure (exit 3) and names its time"
else
  echo "FAIL: an ANR inside the window did not become could-not-measure (rc=$RC)"; exit 1
fi

# 2. the same ANR outside every window: the app itself stopped responding, exit 1, not a refusal
printf '12-10 04:30:00.000   512  4969 I am_anr  : [0,4443,%s,552123972,Input dispatching timed out]\n' "$PKG" > "$TMP/out.txt"
OUT=$(anr_check "$TMP/out.txt" "cold start" 2>&1); RC=$?
printf '%s\n' "$OUT" | sed 's/^/  outside: /'
if [ "$RC" = 1 ] && ! printf '%s' "$OUT" | grep -q 'COULD-NOT-MEASURE'; then
  echo "PASS: an ANR outside the window still fails the run (exit 1), so the rule is not a blanket refusal"
else
  echo "FAIL: an ANR outside the window was not judged (rc=$RC)"; exit 1
fi

# 3. no ANR at all: nothing printed, exit 0
printf '12-10 04:11:04.724   512  4969 I am_proc_start: [0,4443,10086,%s,activity]\n' "$PKG" > "$TMP/none.txt"
OUT=$(anr_check "$TMP/none.txt" "cold start" 2>&1); RC=$?
if [ "$RC" = 0 ] && [ -z "$OUT" ]; then
  echo "PASS: a buffer with no ANR says nothing and exits 0"
else
  echo "FAIL: a clean buffer produced rc=$RC and output '$OUT'"; exit 1
fi

# 4. an ANR in one window and another outside it: the app's own ANR wins, exit 1
cat "$TMP/in.txt" "$TMP/out.txt" > "$TMP/both.txt"
OUT=$(anr_check "$TMP/both.txt" "cold start" 2>&1); RC=$?
if [ "$RC" = 1 ]; then
  echo "PASS: an ANR inside and another outside gives exit 1 - the app's own ANR is not hidden by the instrument's"
else
  echo "FAIL: mixed buffer gave rc=$RC, so a real ANR can hide behind the capture window"; exit 1
fi
# 5. nothing read the ANR state: the reader must say UNREAD, not "no ANR". A default of 0 here is the
# fault the adb guard exists for, one variable further in.
eval "$(awk '/^anr_state\(\) \{/,/^\}/' "$SRC")"
unset ANR_VOIDS
[ "$(anr_state)" = "UNREAD" ] && echo "PASS: an unset ANR_VOIDS reads UNREAD, so a row cannot invent 'no ANR'" || { echo "FAIL: an unset ANR_VOIDS read $(anr_state)"; exit 1; }
ANR_VOIDS=""
[ "$(anr_state)" = "UNREAD" ] && echo "PASS: an empty ANR_VOIDS reads UNREAD too" || { echo "FAIL: an empty ANR_VOIDS read $(anr_state)"; exit 1; }
ANR_VOIDS=0
[ "$(anr_state)" = "JUDGE" ] && echo "PASS: ANR_VOIDS=0 from a real read lets the row judge" || { echo "FAIL: ANR_VOIDS=0 read $(anr_state)"; exit 1; }
ANR_VOIDS=1
[ "$(anr_state)" = "VOIDS" ] && echo "PASS: ANR_VOIDS=1 voids the row" || { echo "FAIL: ANR_VOIDS=1 read $(anr_state)"; exit 1; }
ANR_VOIDS=junk
[ "$(anr_state)" = "UNREAD" ] && echo "PASS: a value nobody defined reads UNREAD rather than judging" || { echo "FAIL: ANR_VOIDS=junk read $(anr_state)"; exit 1; }

rm -rf "$TMP"
