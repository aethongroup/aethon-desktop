#!/usr/bin/env bash
# The mark must not leave before the card paints.
#
# Run 48529591502's warm launch photographed the platform splash, then two frames of the browser's
# own canvas (146 colours each, the page's own card box 0.0% drawn), and only then the store: the page
# took its opening mark off when its data landed, which on a warm cache is before the card has painted
# anything. The row that judges that is the interval, not the single frame after the mark.
#
# Both directions, because a rule that can only pass is not a rule:
#   1. a strip with the mark, then frames with neither the card nor the mark, is red and names them;
#   2. a strip whose card arrives on the mark's next frame is clean;
#   3. a strip with the app's own mark held over the hand-over is clean, and says which frames held it;
#   4. a frame the probe could not read is neither;
#   5. the rule frames.py judges by is the one proved here, not a second copy of it.
set -uo pipefail
cd "$(dirname "$0")/../../.." || exit 2
G=almahdy-android-src/gate
fail=0

out=$(python3 "$G/cardgap.py" 2>&1); rc=$?
[ "$rc" = "0" ] || { echo "FAIL: the card-paint rule failed its own both-ways proof (exit $rc):"; echo "$out"; fail=1; }
case "$out" in
  *'PASS:'*) : ;;
  *) echo "FAIL: the card-paint proof printed no PASS line: $out"; fail=1 ;;
esac
case "$out" in
  *"today's strip is red on f03 and f04"*) : ;;
  *) echo "FAIL: the gap strip (a mark, two empty frames, then the card) was not judged red: $out"; fail=1 ;;
esac
case "$out" in
  *'the mark held over the hand-over is clean'*) : ;;
  *) echo "FAIL: a strip with the mark held over the hand-over was not judged clean: $out"; fail=1 ;;
esac

grep -q 'cardgap.first_card_and_gap' "$G/frames.py" \
  || { echo "FAIL: frames.py does not judge the interval by cardgap.first_card_and_gap, so the proof above is about a rule the strip does not use"; fail=1; }

grep -q 'SITE=${SITE:-}' "$G/run.sh" \
  || { echo "FAIL: run.sh defaults SITE again - a gate with a fallback host measures a store the caller never named"; fail=1; }

[ "$fail" = "0" ] && echo "PASS: a frame between the mark and the card with neither on it is red, the mark held over it is clean, and the strip judges by this rule"
exit "$fail"
