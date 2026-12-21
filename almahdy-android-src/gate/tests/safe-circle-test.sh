#!/usr/bin/env bash
# The safe-circle check, proved both ways on planted layers.
#
# The rule it enforces was invisible until 2026-12-21: the ink was placed at 62 dp in mark.sh and the drawing was a PNG,
# so nothing compared them, and 1.0.45 shipped a foreground whose base and corners sat outside the circle a launcher
# masks with. A check that has never been seen to fail is not a check, so each case here is a layer built for the
# question: outside the circle, inside it, the right size but the wrong dp, and no ink at all.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CHECK="$HERE/../safe-circle.py"
MAGICK="${MAGICK:-$(command -v magick || command -v convert || true)}"
[ -n "$MAGICK" ] || { echo "COULD-NOT-RUN: no ImageMagick, so no planted layer could be built"; exit 3; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail=0
run() { local name="$1" want="$2" png="$3" dp="$4"; shift 4
  out=$(python3 "$CHECK" "$png" "$dp" 33 108 "$@" 2>&1); rc=$?
  if [ "$rc" = "$want" ]; then echo "PASS  $name (exit $rc)"; else echo "FAIL  $name (exit $rc, wanted $want)"; echo "$out" | sed 's/^/        /'; fail=1; fi; }
mk() { local out="$1" canvas="$2" ink="$3"
  "$MAGICK" -size "${canvas}x${canvas}" xc:none -fill white \
    -draw "rectangle $((canvas/2-ink/2)),$((canvas/2-ink/2)) $((canvas/2+ink/2)),$((canvas/2+ink/2))" "PNG32:$out"; }
# 432 px canvas is 108 dp at xxxhdpi. A 208 px square is 52 dp across and its corner is 36.8 dp from the centre.
mk "$T/outside.png" 432 208
run "a 52 dp square whose corner is outside the circle is refused" 1 "$T/outside.png" 52
# 160 px is 40 dp across, corner 28.3 dp from the centre.
mk "$T/inside.png" 432 160
run "a 40 dp square inside the circle passes" 0 "$T/inside.png" 40
# Right shape, wrong number: 40 dp of ink in a build that asked for 52.
run "ink that disagrees with the dp the build asked for is refused" 1 "$T/inside.png" 52
"$MAGICK" -size 432x432 xc:none "PNG32:$T/empty.png"
run "a layer with no ink is refused" 1 "$T/empty.png" 52
if [ "$fail" = "1" ]; then echo "SAFE-CIRCLE TEST FAILED"; exit 1; fi
echo "SAFE-CIRCLE TEST PASS: 4 cases"
