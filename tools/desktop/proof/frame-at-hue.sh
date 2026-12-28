#!/usr/bin/env bash
# TAKE THE SECOND FRAME AT THE FIRST FRAME'S COLOUR, NOT SIX SECONDS LATER.
#
# Al-Hayat Room walks its accent through twelve hues, 4.5 s each, by its owner's own instruction. So any two frames
# of it differ in colour for no reason at all - and on 2026-12-28 two frames taken six seconds apart were read as a
# key press recolouring the whole app. Nothing had been pressed: the app was rotating, as it was built to.
#
# The fix is not to freeze the app (that needs the renderer's own state and a debugging port). It is to use the
# app's behaviour as the clock: measure the first frame's accent hue, and take the second frame only once the
# rotation has come back to it. A real colour change still shows, because it will not be the rotation's hue - and
# the frame carries the hue in its name, so nobody has to take that on trust.
#
#   frame-at-hue.sh --target 249 --out frames/02-after-press --timeout 90
#   frame-at-hue.sh --self-test
#
# CAPTURE_CMD and HUE_CMD exist so the loop can be proved without a display: the self-test sets them to a fixture
# that hands back a sequence of hues, and measures what the loop does with it.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  rc=0; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  # THE FIXTURE IS A SEQUENCE OF HUES, one per capture, so the loop can be measured without a display: it must skip
  # the two that are not the target, take the third, and name the frame with the hue it landed on.
  printf '%s\n' 100 200 249 > "$T/hues"; echo 0 > "$T/n"
  HUE_FIXTURE='n=$(cat '"$T"'/n); h=$(sed -n "$((n+1))p" '"$T"'/hues); echo $((n+1)) > '"$T"'/n; printf "%s" "$h"'
  out=$(CAPTURE_CMD='echo x > "$0"' HUE_CMD="$HUE_FIXTURE" bash "$0" --target 249 --out "$T/f" --timeout 10 --tolerance 8 2>&1); r=$?
  [ "$r" = 0 ] && printf '%s' "$out" | grep -q "h249" && echo "PASS self-test: the loop waits past two wrong hues and names the frame with the hue it was taken at" || { echo "FAIL self-test: the wait did not land on the target hue ($r: $out)"; rc=1; }
  # and a hue that never arrives is could-not-measure naming the hue it did get, never a silent pass
  printf '%s\n' 100 100 100 > "$T/hues"; echo 0 > "$T/n"
  out=$(CAPTURE_CMD='echo x > "$0"' HUE_CMD="$HUE_FIXTURE" bash "$0" --target 249 --out "$T/g" --timeout 2 --tolerance 8 2>&1); r=$?
  [ "$r" = 3 ] && printf '%s' "$out" | grep -q "NOT hue-locked" && echo "PASS self-test: a hue that never comes back is could-not-measure and says the pair is not locked" || { echo "FAIL self-test: the timeout was not reported ($r: $out)"; rc=1; }
  echo "self-test: ${rc} failed check(s)"
  exit $rc
fi

TARGET=""; OUT=""; TIMEOUT=90; TOLERANCE=8; DISPLAY_NUM="${DISPLAY:-:99}"
while [ $# -gt 0 ]; do
  case "$1" in
    --target) TARGET=$2; shift 2 ;;
    --out) OUT=$2; shift 2 ;;
    --timeout) TIMEOUT=$2; shift 2 ;;
    --tolerance) TOLERANCE=$2; shift 2 ;;
    --display) DISPLAY_NUM=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done

HERE=$(cd "$(dirname "$0")" && pwd)
hue_of() {  # $1 frame -> prints the accent hue, or a COULD-NOT-RUN line
  if [ -n "${HUE_CMD:-}" ]; then sh -c "$HUE_CMD" "$1" 2>/dev/null; return 0; fi
  python3 "$HERE/pixel-hue.py" "$1" --accent
}
capture() {  # $1 path
  if [ -n "${CAPTURE_CMD:-}" ]; then sh -c "$CAPTURE_CMD" "$1" 2>/dev/null; return 0; fi
  DISPLAY="$DISPLAY_NUM" import -window root "$1" 2>/dev/null
}

within() {  # $1 a, $2 b, $3 tolerance -> 0 when the two hues are within tolerance around the wheel
  python3 -c 'import sys;a=float(sys.argv[1]);b=float(sys.argv[2]);t=float(sys.argv[3]);d=abs(a-b)%360;print(1 if min(d,360-d)<=t else 0)' "$1" "$2" "$3" | grep -q 1
}



[ -n "$TARGET" ] && [ -n "$OUT" ] || { echo "COULD-NOT-RUN: --target HUE and --out PATH are required; nothing was captured"; exit 3; }
mkdir -p "$(dirname "$OUT")"
waited=0
while :; do
  capture "$OUT.tmp.png"
  if [ ! -s "$OUT.tmp.png" ]; then
    echo "COULD-NOT-RUN: the display did not hand back a frame, so nothing was measured"; exit 3
  fi
  h=$(hue_of "$OUT.tmp.png")
  case "$h" in *COULD-NOT-RUN*) echo "$h"; mv -f "$OUT.tmp.png" "$OUT-hunknown.png" 2>/dev/null; exit 3 ;; esac
  if within "$h" "$TARGET" "$TOLERANCE"; then
    final="$OUT-h${h%%.*}.png"
    mv -f "$OUT.tmp.png" "$final"
    echo "PASS: frame taken at accent hue $h, within ${TOLERANCE} of the first frame's $TARGET after ${waited}s - $final"
    exit 0
  fi
  if [ "$waited" -ge "$TIMEOUT" ]; then
    final="$OUT-h${h%%.*}.png"
    mv -f "$OUT.tmp.png" "$final"
    echo "COULD-NOT-RUN: the accent did not come back to $TARGET within ${TIMEOUT}s (closest this frame: $h), so this pair is NOT hue-locked and its caption must say so - $final"
    exit 3
  fi
  sleep 1; waited=$((waited + 1))
done
