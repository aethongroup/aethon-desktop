#!/usr/bin/env bash
# THE SEND POINT COMES FROM THE PAGE, AND THIS PROVES IT DOES - INCLUDING WHEN THE PAGE WILL NOT SAY.
#
# Why this test exists. The gate tapped the send control at a coordinate it kept in composer-rect.json, mirrored
# for a right-to-left layout ("width minus x"). Measured 2026-12-23, run 51253478996: the recorded centre is CSS
# 322 of 411, the mirror is CSS 89, and the page named the tap there as "probe=click tag=div id=app" - the app's
# root, no control at all - at both widths. The composer tap in the same run reached "tag=textarea id=input", so
# the probe and the capture were both fine and the point was the whole fault.
#
# A check that reports nothing because it is broken is this project's recurring failure, so every refusal below
# is a planted fault and is asserted by its exit code, and the one case that must succeed is asserted by the exact
# point it prints - including that it is NOT the mirrored one.
#
# Run: tests/lucid-send-point-cases.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
PY="$ROOT/lucid-android-src/gate/send-point-from-page.py"
GATE="$ROOT/lucid-android-src/gate/device-gate.sh"

fails=0
pass() { printf 'PASS: %s -> %s\n' "$1" "$2"; }
bad() { printf 'FAIL: %s -> %s, expected %s\n' "$1" "$2" "$3"; fails=$((fails + 1)); }

# run <line> <density> ; sets RC, OUT, ERR
run() {
  _all=$(python3 "$PY" "$1" "$2" 2>/tmp/send-point-err.$$); RC=$?
  OUT=$(printf '%s\n' "$_all" | sed -n '1p')
  BOX=$(printf '%s\n' "$_all" | sed -n 's/^BOX //p')
  ERR=$(cat /tmp/send-point-err.$$ 2>/dev/null); rm -f /tmp/send-point-err.$$
}

# 1. THE LINE THE PAGE ACTUALLY SENT ON 2026-12-23 at 411 CSS px, dpr 2.625. The point is the control's own
#    centre from the page: CSS 322,582 -> device 845,1528. The mirror the gate used to compute was device 234,
#    which is the tap that reached div id=app.
run 'probe=rect send=302,562,342,602 composer=14,559,397,620 vw=411 vh=731' 420
[ "$RC" = 0 ] && [ "$OUT" = "845 1528" ] && pass 'the page-sent rect at 411 gives device 845 1528' "$OUT" \
  || bad 'the page-sent rect at 411 gives device 845 1528' "${OUT:-rc=$RC} ${ERR}"
case "$OUT" in
  234*) bad 'the point is not the old mirror' "$OUT" "anything but 234 x" ;;
  *) pass 'the point is not the old mirror (device 234)' "$OUT" ;;
esac
# THE BOX, IN DEVICE PIXELS, IS A SECOND FACT AND IS CHECKED SEPARATELY. The gate asserts the point it tapped
# falls inside this rect; run 51259243717 is why both facts exist - the tap landed inside the button and named
# the icon, and only the box could have told the gate that the place was right while the word was wrong.
[ "$BOX" = "793 1475 898 1580" ] && pass 'the page-sent rect gives the control box in device px' "$BOX" \
  || bad 'the page-sent rect gives the control box in device px' "${BOX:-none}" "793 1475 898 1580"

# 2. The same at 360 CSS px, dpr 1.0: CSS 269.5,701.5 -> device 270,702.
run 'probe=rect send=250,682,289,721 composer=14,692,346,754 vw=360 vh=800' 160
[ "$RC" = 0 ] && [ "$OUT" = "270 702" ] && pass 'the page-sent rect at 360 gives device 270 702' "$OUT" \
  || bad 'the page-sent rect at 360 gives device 270 702' "${OUT:-rc=$RC} ${ERR}"

# 3. NO LINE AT ALL. The gate must refuse in words, not tap a guess.
run '' 420
[ "$RC" = 3 ] && case "$ERR" in *'has not reported'*) pass 'no probe=rect line is a refusal that says so' "exit 3" ;; \
  *) bad 'no probe=rect line is a refusal that says so' "$ERR" "exit 3 naming the missing line" ;; esac \
  || bad 'no probe=rect line is a refusal' "rc=$RC ${OUT:-}" "exit 3"

# 4. THE PAGE SAYS ITS SEND CONTROL HAS NO BOX. Tapping 0,0 would measure the status bar.
run 'probe=rect send=none composer=14,559,397,620 vw=411 vh=731' 420
[ "$RC" = 3 ] && case "$ERR" in *'no box'*) pass 'send=none is a refusal that says so' "exit 3" ;; \
  *) bad 'send=none is a refusal that says so' "$ERR" "exit 3 naming the empty box" ;; esac \
  || bad 'send=none is a refusal' "rc=$RC" "exit 3"

# 5. A BOX THAT IS NOT FOUR NUMBERS.
run 'probe=rect send=302,562 composer=14,559,397,620 vw=411 vh=731' 420
[ "$RC" = 3 ] && pass 'a truncated box is a refusal' "exit 3" || bad 'a truncated box is a refusal' "rc=$RC ${OUT:-}" "exit 3"

# 6. A BOX WITH NO AREA.
run 'probe=rect send=302,562,302,562 composer=14,559,397,620 vw=411 vh=731' 420
[ "$RC" = 3 ] && case "$ERR" in *'empty'*) pass 'a zero-area box is a refusal that says so' "exit 3" ;; \
  *) bad 'a zero-area box is a refusal that says so' "$ERR" "exit 3 naming the empty box" ;; esac \
  || bad 'a zero-area box is a refusal' "rc=$RC" "exit 3"

# 7. A POINT OUTSIDE THE VIEWPORT THE PAGE ITSELF REPORTED. This is the shape of the mirror bug: a coordinate
#    that looks plausible and is not on the screen. Here the control's centre is below vh, so it is refused
#    rather than tapped on whatever is there.
run 'probe=rect send=302,900,342,960 composer=14,559,397,620 vw=411 vh=731' 420
[ "$RC" = 3 ] && case "$ERR" in *'not on the screen'*) pass 'a point below the reported viewport is refused' "exit 3" ;; \
  *) bad 'a point below the reported viewport is refused' "$ERR" "exit 3 saying it is off screen" ;; esac \
  || bad 'a point below the reported viewport is refused' "rc=$RC ${OUT:-}" "exit 3"

# 8. A LINE WITH NO VIEWPORT IN IT: the point cannot be checked against anything.
run 'probe=rect send=302,562,342,602 composer=14,559,397,620' 420
[ "$RC" = 3 ] && case "$ERR" in *'viewport'*) pass 'a line with no viewport is refused' "exit 3" ;; \
  *) bad 'a line with no viewport is refused' "$ERR" "exit 3 naming the viewport" ;; esac \
  || bad 'a line with no viewport is refused' "rc=$RC" "exit 3"

# 9. THE GATE'S OWN GREP PICKS THE NEWEST LINE, which is the whole reason the probe re-sends it: the last one is
#    from after the keyboard went down, so it describes the layout being tapped. Asserted against the gate's own
#    expression, so the two cannot drift.
GREP=$(grep -o "grep -o 'probe=rect send=[^']*'" "$GATE" | head -1 | sed "s/^grep -o '//; s/'$//")
if [ -z "$GREP" ]; then
  bad 'the gate greps a probe=rect line' 'no such grep in device-gate.sh' 'one grep for probe=rect'
else
  fixture=$(printf '%s\n%s\n' \
    'probe=rect send=302,562,342,602 composer=14,559,397,620 vw=411 vh=731' \
    'probe=rect send=250,682,289,721 composer=14,692,346,754 vw=360 vh=800')
  newest=$(printf '%s\n' "$fixture" | grep -o "$GREP" | tail -1)
  run "$newest" 160
  [ "$RC" = 0 ] && [ "$OUT" = "270 702" ] && pass 'the gate taps the newest line the page sent' "$OUT" \
    || bad 'the gate taps the newest line the page sent' "${OUT:-rc=$RC}" "270 702"
fi

# 10. AND THE GATE ACTUALLY CALLS IT, in the branch that used to tap the mirror. A helper nothing calls is a
#     check that cannot fail.
grep -q 'page_send_point' "$GATE" && pass 'the gate calls page_send_point' 'called' || bad 'the gate calls page_send_point' 'not called' 'called'
if grep -q 'cx = width - cx' "$GATE"; then
  bad 'the mirror is gone from the gate' 'still mirrors the recorded x' 'no mirror'
else
  pass 'the mirror is gone from the gate' 'no mirror'
fi

echo
if [ "$fails" -ne 0 ]; then echo "RESULT: ${fails} case(s) failed"; exit 1; fi
echo "RESULT: all cases passed"
