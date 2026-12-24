#!/usr/bin/env bash
# The send-control finder, against the frames that failed.
#
# Run 51075601102 at 411 CSS px reported "the composer row holds no accent-filled circle between device y
# 1446 and 1606" over a frame whose send control sat at y 1710: the band was the recorded height of the
# composer, and the composer is a textarea that grows with the text, so the control had moved out of it.
# The band now runs to the bottom of the screen, and the fill is measured against the filled-est column
# instead of against the band's own height, because a 140-pixel circle in a 450-pixel band can never be
# half of any column.
#
# Every case here is one of those frames, kept so the two defects cannot come back quietly: the old band
# must still find nothing in it (that is the fault), the new band must find the control where the pixels
# put it, and an empty composer must be refused rather than guessed at.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
FIND="$HERE/find-send-point.sh"
F="$HERE/fixtures"
N=0; BAD=0
ok()   { N=$((N+1)); echo "ok   $*"; }
bad()  { N=$((N+1)); BAD=$((BAD+1)); echo "FAIL $*"; }

want_found() { # <label> <frame> <top> <bottom> <dpr> <want-x> <tolerance>
  local label=$1 frame=$2 top=$3 bot=$4 dpr=$5 wx=$6 tol=$7 out rc x
  out=$("$FIND" "$frame" "$top" "$bot" "$dpr" 2>&1); rc=$?
  if [ "$rc" != 0 ]; then bad "$label wanted a found control, got exit $rc: $out"; return; fi
  x=${out%% *}
  if [ "$(( x > wx ? x - wx : wx - x ))" -le "$tol" ]; then ok "$label found it at x=$x (wanted $wx +/- $tol)"
  else bad "$label found x=$x, wanted $wx +/- $tol"; fi
}
want_exit() { # <label> <want-rc> <frame> <top> <bottom> <dpr> <must-appear>
  local label=$1 w=$2 frame=$3 top=$4 bot=$5 dpr=$6 must=$7 out rc
  out=$("$FIND" "$frame" "$top" "$bot" "$dpr" 2>&1); rc=$?
  if [ "$rc" != "$w" ]; then bad "$label wanted exit $w, got $rc: $out"; return; fi
  case "$out" in *"$must"*) ok "$label (exit $rc)";; *) bad "$label exited $w without saying '$must': $out";; esac
}

# 1. The frame that failed, with the band that was used on the run: nothing, and that is the fault itself.
want_exit "the old recorded band still finds nothing in the typed 411 frame" 1 \
  "$F/composer-typed-411.png" 1446 1606 2.625 "holds no accent-filled circle"
# 2. The same frame with the band that runs to the bottom of the screen: the control, where the pixels are.
want_found "the typed 411 frame finds the send control" "$F/composer-typed-411.png" 1467 1916 2.625 994 12
# 3. And at 360, which the run also drove.
want_found "the typed 360 frame finds the send control" "$F/composer-typed-360.png" 692 796 1.0 331 12
# 4. An empty composer puts the send button at 0x0 and lights the voice button instead: refuse, do not guess.
# 2b. THE BOX, NOT THE CENTRE PIXEL. The send button's middle is its white arrow glyph, so a single-pixel
#     reading at the centre is white on a control that is drawn correctly (run 51587992425, 2026-12-24).
box_case() { # <label> <want rc> <want text> <frame> <l> <t> <r> <b>
  local label=$1 w=$2 text=$3 out rc
  shift 3
  out=$("$FIND" --in-box "$@" 2>&1); rc=$?
  N=$((N+1))
  if [ "$rc" != "$w" ] || ! printf '%s' "$out" | grep -qF "$text"; then
    echo "FAIL $label (exit $rc, wanted $w, said: $out)"; BAD=$((BAD+1))
  else echo "ok   $label ($out)"; fi
}
box_case "the send button box is lit even though its centre is the glyph" 0 "LIT" "$F/composer-typed-411.png" 960 1650 1030 1720
box_case "a box of page background is not a lit control" 1 "DARK" "$F/composer-typed-411.png" 400 1650 470 1720
want_exit "an empty composer is refused rather than tapped" 4 \
  "$F/composer-empty-411.png" 1467 1916 2.625 "cannot say which is the send button"
# 5. A band above the composer holds no control: nothing found, said in words, not a silent tap at a guess.
want_exit "a band with no control in it finds nothing" 1 \
  "$F/composer-typed-411.png" 100 120 2.625 "holds no accent-filled circle"
# 6. A band with no height is could-not-run, because there is nothing to sample at all.
want_exit "a zero-height band is could-not-run" 3 \
  "$F/composer-typed-411.png" 200 200 2.625 "nothing to sample"

echo "find-send-point selftest: $((N-BAD))/$N case(s) behaved"
[ "$BAD" = 0 ] || exit 1
