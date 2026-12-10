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

# 2. the same ANR outside every window: recorded, not judged, because one ANR is one row and the single
# owner of that judgement is at the end of the session. Three callers reading the same buffer used to
# fail three times on one event (run 48507243978: one ANR, three red rows), so a caller that sees it
# outside a window says so and records the time, and exits 0.
rm -f /tmp/gate-anr-outside.txt
printf '12-10 04:30:00.000   512  4969 I am_anr  : [0,4443,%s,552123972,Input dispatching timed out]\n' "$PKG" > "$TMP/out.txt"
OUT=$(anr_check "$TMP/out.txt" "cold start" 2>&1); RC=$?
printf '%s\n' "$OUT" | sed 's/^/  outside: /'
if [ "$RC" = 0 ] && ! printf '%s' "$OUT" | grep -q 'COULD-NOT-MEASURE' \
   && grep -q '^12-10 04:30:00.000$' /tmp/gate-anr-outside.txt 2>/dev/null; then
  echo "PASS: an ANR outside the window is recorded once for the session's owner and does not judge (exit 0)"
else
  echo "FAIL: an ANR outside the window was not recorded for the owner (rc=$RC)"; exit 1
fi
# ...and the same buffer read by three callers records it once, not three times.
rm -f /tmp/gate-anr-outside.txt
anr_check "$TMP/out.txt" "cold start" >/dev/null 2>&1
anr_check "$TMP/out.txt" "the strip" >/dev/null 2>&1
anr_check "$TMP/out.txt" "the session" >/dev/null 2>&1
n=$(sort -u /tmp/gate-anr-outside.txt 2>/dev/null | grep -c . || true)
[ "$n" = "1" ] && echo "PASS: three callers reading one ANR leave one row for the owner, not three" || { echo "FAIL: one ANR became $n rows"; exit 1; }

# 3. no ANR at all: nothing printed, exit 0
printf '12-10 04:11:04.724   512  4969 I am_proc_start: [0,4443,10086,%s,activity]\n' "$PKG" > "$TMP/none.txt"
OUT=$(anr_check "$TMP/none.txt" "cold start" 2>&1); RC=$?
if [ "$RC" = 0 ] && [ -z "$OUT" ]; then
  echo "PASS: a buffer with no ANR says nothing and exits 0"
else
  echo "FAIL: a clean buffer produced rc=$RC and output '$OUT'"; exit 1
fi

# 4. an ANR in one window and another outside it: the window's ANR still voids the rows judged in it,
# and the outside one is recorded for the owner, so neither hides the other.
rm -f /tmp/gate-anr-outside.txt
cat "$TMP/in.txt" "$TMP/out.txt" > "$TMP/both.txt"
OUT=$(anr_check "$TMP/both.txt" "cold start" 2>&1); RC=$?
if [ "$RC" = 3 ] && printf '%s' "$OUT" | grep -q 'COULD-NOT-MEASURE' \
   && grep -q '^12-10 04:30:00.000$' /tmp/gate-anr-outside.txt 2>/dev/null; then
  echo "PASS: a mixed buffer voids the window's rows and still hands the outside ANR to the owner"
else
  echo "FAIL: mixed buffer gave rc=$RC, so one of the two ANRs was lost"; exit 1
fi
rm -f /tmp/gate-anr-outside.txt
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

# 6. the quarantine bar for an ANR is two consecutive clean re-runs, not one, and the verdict file says
# which case it was. A single sample of "it did not happen this time" is the least informative evidence
# there is for the failure class most likely to be intermittent.
grep -q '^ANR_RERUN_CLEAN_NEEDED=2' "$SRC" && echo "PASS: the ANR re-run needs two consecutive clean runs, not one" || { echo "FAIL: the ANR re-run bar is not two"; exit 1; }
grep -q 'while \[ "\$RERUN_CLEAN" -lt "\$ANR_RERUN_CLEAN_NEEDED" \]' "$SRC" && echo "PASS: the re-runs loop until that many clean, and stop on the first that is not" || { echo "FAIL: the re-runs do not loop on the bar"; exit 1; }
grep -q 'ANR_STATE="quarantined-2-clean-reruns"' "$SRC" && echo "PASS: a quarantined ANR records the two-clean-rerun state" || { echo "FAIL: the quarantined ANR state is not recorded"; exit 1; }
grep -q 'echo "anr=\$' "$SRC" && echo "PASS: the verdict file carries the ANR state for the publish job to read" || { echo "FAIL: the verdict file does not carry the ANR state"; exit 1; }
# ...and an ANR state nobody read is not "no ANR": the initial value has to be the unread one.
grep -q '^ANR_STATE=unread' "$SRC" && echo "PASS: the ANR state starts unread, so a run that never read a buffer cannot claim none" || { echo "FAIL: the ANR state does not start unread"; exit 1; }

rm -rf "$TMP"
