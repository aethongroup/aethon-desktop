#!/bin/bash
# Drive EON on the emulator through a delete, and measure it in the view hierarchy rather than on the screen.
#
# What this exists to prove: the delete controls used to call confirm(), which a WebView blocks - it returns
# false without drawing anything - so on the phone pressing Delete entity did nothing at all, silently. They
# now ask on the control itself: the first press changes the button to "Press again to delete <thing>", the
# second press does it.
#
# So the assertions are: the resting label exists, pressing it once REPLACES it with the armed label (that is
# the press registering), and after the second press the entity is gone from the hierarchy. A screenshot
# corroborates; it is not the verdict, because a tap that missed and a control that did nothing look the same
# in a picture and do not look the same in a dump.
#
# Run inside apk-smoke-test's drive step, where adb talks to the emulator.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
NODE="python3 $HERE/ui-node.py"
WORK=${WORK:-ev/drive}   # inside the evidence directory, so the dumps that decided the verdict travel with it
mkdir -p "$WORK"
PASS=0
fail(){ echo "FAIL: $*"; exit 1; }
step(){ echo; echo "== $*"; }

dump(){ # <name>
  local out="$WORK/$1.xml"
  adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || fail "uiautomator dump failed, so the hierarchy was not read"
  adb pull /sdcard/u.xml "$out" >/dev/null 2>&1 || fail "the dump could not be pulled off the device"
  [ -s "$out" ] || fail "the dump is empty"
  echo "dump: $out ($(wc -c < "$out") bytes)"
  LAST="$out"
}
# Presence is --any, not "exactly one node carries it". Measured 2026-12-14 on run 49287982793: the gallery
# carried CREATE THIS EON six times (two with area, four zero-sized duplicates) and this helper read the
# ambiguity as absence, so the drive reported "the app did not reach its first-run gallery" while the dump it
# had just pulled listed the gallery in full. Several nodes is not none.
has(){ $NODE --dump "$LAST" --text "$1" --any >/dev/null 2>&1; }
has_prefix(){ $NODE --dump "$LAST" --text "$1" --prefix --any >/dev/null 2>&1; }
absent(){ $NODE --dump "$LAST" --text "$1" --absent >/dev/null 2>&1; }
# Presses are aimed at a node with area on the screen: a zero-sized duplicate is the page's own copy, and a
# tap at its centre lands on whatever is behind it. The matcher says how many it found and which it chose.
PRESSABLE="--min-side 40 --max-bottom 1750"
tap(){ $NODE --dump "$LAST" --text "$1" --area-index 0 $PRESSABLE --tap | sed 's/^/press: /' || fail "the control '$1' was not on the screen, so nothing was pressed"; sleep 2; }
# For a label several controls carry - every starter card has its own CREATE THIS EON - the first one with
# area is chosen deliberately and said out loud, rather than the matcher quietly picking one.
tap_first(){ $NODE --dump "$LAST" --text "$1" --area-index 0 $PRESSABLE --tap | sed 's/^/press: /' || fail "no control carrying '$1' was on the screen"; sleep 2; }
# A control can be in the hierarchy with area and still be peeking in at the bottom edge, where a tap at its
# centre lands on the navigation bar. Measured 2026-12-14 on run 49303138525 - one swipe brought the delete
# control to y 1911 on a 1920-tall screen, the press landed at the very edge, and the control never armed.
# So "pressable" means at least 40px on a side with its bottom above 1750, not merely non-zero area.
# A control can be in the hierarchy and off the bottom of the screen: the WebView exposes it with zero area,
# which is present but not pressable, and a press at its centre lands on whatever is behind it. Measured
# 2026-12-14 on run 49302281143 - the Governance tab carried the delete card, and every node carrying it had
# no area. Swipe until it has area, and say how many swipes it took.
scroll_to(){ # <label> [max swipes]
  local want="$1" max="${2:-6}" i
  for i in $(seq 1 "$max"); do
    if $NODE --dump "$LAST" --text "$want" --area-index 0 $PRESSABLE >/dev/null 2>&1; then
      [ "$i" -gt 1 ] && echo "scroll: '$want' has area after $((i-1)) swipe(s)"
      return 0
    fi
    adb shell input swipe 540 1500 540 600 300 >/dev/null 2>&1
    sleep 1
    dump scrolled
  done
  echo "scroll: '$want' still has no area after $max swipes"
  return 1
}

step "dismiss the notification prompt the first launch raises"
# Measured 2026-12-14 on run 49275509261: the whole hierarchy was three nodes - "Allow EON to send you
# notifications?", Allow, Don't allow - and the page behind it was invisible to every query below, so the
# drive waited forty seconds for a control that was behind a system dialog. Answer it, do not skip it.
dump launch
# The prompt's own wording uses a curly apostrophe, so the straight one missed it on 2026-12-14 and the
# drive answered "Allow" instead. Both spellings are tried.
if has "Don’t allow"; then
  tap "Don’t allow"
  echo "answered the notification prompt with Don't allow (curly apostrophe, as the prompt writes it)"
elif has "Don't allow"; then
  tap "Don't allow"
  echo "answered the notification prompt with Don't allow"
elif has "Allow"; then
  tap "Allow"
  echo "answered the notification prompt with Allow"
else
  echo "no notification prompt on this launch"
fi
sleep 3

step "the app is on its Home screen and offering a starter entity"
for i in $(seq 1 20); do dump home; has "Create this EON" && break; sleep 2; done
if ! has "Create this EON"; then
  echo "the screen did not carry 'Create this EON' after 40s; what it did carry:"
  python3 "$HERE/ui-texts.py" "$LAST" 40
  fail "no 'Create this EON' control after 40s, so the app did not reach its first-run gallery"
fi
tap_first "Create this EON"
sleep 6
dump created
# The entity page opens on Chat. The delete control is the last card of the Governance tab - eon.js draws
# the Lifecycle card and then the delete button there - so a drive that stays on the first tab reports the
# control missing when the page is exactly where it should be. Measured 2026-12-14 on run 49301257909.
has "Create this EON" && fail "the gallery is still on screen after pressing Create, so no entity page opened"
tap "Governance"
sleep 2
dump gov
has "Delete entity and its keys" || fail "the Governance tab did not carry 'Delete entity and its keys', so the entity page is not where this drive expects it"
scroll_to "Delete entity and its keys" || fail "'Delete entity and its keys' is in the hierarchy but never gained area, so it could not be pressed"

step "the first press asks instead of deleting"
tap "Delete entity and its keys"
dump armed
has_prefix "Press again to delete" || fail "after one press the control did not change to 'Press again to delete ...', so the press did not register or the two-press state is not on the control"
$NODE --dump "$LAST" --text "Press again to delete" --prefix --area-index 0 | sed 's/^/armed label: /'
has "Delete entity and its keys" && fail "the resting label is still there beside the armed one, so the control did not change"
PASS=$((PASS+1)); echo "PASS: one press armed the control and did not delete"

step "the second press deletes, and the entity is gone from the hierarchy"
$NODE --dump "$LAST" --text "Press again to delete" --prefix --area-index 0 --tap | sed 's/^/second press: /' || fail "the armed control could not be pressed a second time"
sleep 6
dump after
has "Delete entity and its keys" && fail "the entity page is still open after the second press, so nothing was deleted"
absent "Create this EON" && echo "note: the gallery is not on this screen either"
has "No entities yet" || has "Create a new entity" || echo "note: the entities screen did not say 'No entities yet'; reading the dump for what it does say"
PASS=$((PASS+1)); echo "PASS: the second press deleted the entity"

step "the memory control asks in its own words"
# A second entity, so there is memory to delete and a page to stand on.
has "Create this EON" || adb shell input keyevent KEYCODE_BACK
sleep 2; dump back
if has "Create this EON"; then tap_first "Create this EON"; sleep 6; dump second; fi
# The memory control lives on the entity's Memory tab, for the same reason as the delete control above.
has "Memory" && { tap "Memory"; sleep 2; dump memtab; }
if has "Delete all memory"; then
  # Same below-the-fold rule as the delete control: the memory control can be in the hierarchy and not
  # pressable until the page is scrolled to it.
  scroll_to "Delete all memory" || fail "'Delete all memory' is in the hierarchy but never became pressable"
  tap "Delete all memory"
  dump memarmed
  has_prefix "Press again to delete all memory" || fail "the memory control did not arm with its own wording"
  PASS=$((PASS+1)); echo "PASS: the memory control arms with its own sentence"
else
  echo "note: no 'Delete all memory' control on this screen, so the memory control was not exercised"
fi

echo
echo "drive: $PASS assertion(s) passed"
exit 0
