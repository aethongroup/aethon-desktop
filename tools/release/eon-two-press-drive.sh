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
#
# --self-test runs every refusal below against a planted hierarchy and a stand-in adb, and asserts both that
# it fired and that it said the sentence a person reads, plus the clean cases that must pass. It exists
# because five instrument faults in this drive on 2026-12-14 each reported the app at fault while the app was
# fine: a presence check that read six nodes as none, a matcher that read "several" as absent, a drive that
# never left the tab the control is on, a press that accepted a control peeking in at the bottom edge, and a
# memory step with no scroll. A refusal nobody has watched fire is the same risk one layer down.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
NODE="python3 $HERE/ui-node.py"
ADB=${ADB:-adb}
WORK=${WORK:-ev/drive}   # inside the evidence directory, so the dumps that decided the verdict travel with it
SELFTEST=${SELFTEST:-0}
GALLERY_TRIES=${GALLERY_TRIES:-20}   # x2s; the self-test sets 1 so a refusal fires at once
SCROLL_SWIPES=${SCROLL_SWIPES:-6}
[ "$SELFTEST" = 1 ] || mkdir -p "$WORK"
PASS=0
fail(){ echo "FAIL: $*"; exit 1; }
step(){ echo; echo "== $*"; }
# Every wait in this drive goes through nap, so the self-test does not spend forty seconds waiting for a
# screen it has planted.
nap(){ [ "$SELFTEST" = 1 ] && return 0; sleep "${1:-2}"; }

dump(){ # <name>
  local out="$WORK/$1.xml"
  $ADB shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || fail "uiautomator dump failed, so the hierarchy was not read"
  $ADB pull /sdcard/u.xml "$out" >/dev/null 2>&1 || fail "the dump could not be pulled off the device"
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
# The matcher's verdict is captured before anything is piped: a pipeline's status is its LAST command's, so
# "$NODE ... | sed" exits 0 when the matcher refuses and the refusal below could never fire. Found by this
# file's own self-test on 2026-12-14, and it is the same shape as run 49302281143, where a press that found
# nothing printed COULD-NOT-RUN and the drive carried on to fail on the next assertion instead.
tap(){ local out; out=$($NODE --dump "$LAST" --text "$1" --area-index 0 $PRESSABLE --tap) || fail "the control '$1' was not on the screen, so nothing was pressed"; printf '%s\n' "$out" | sed 's/^/press: /'; nap 2; }
# For a label several controls carry - every starter card has its own CREATE THIS EON - the first one with
# area is chosen deliberately and said out loud, rather than the matcher quietly picking one.
tap_first(){ local out; out=$($NODE --dump "$LAST" --text "$1" --area-index 0 $PRESSABLE --tap) || fail "no control carrying '$1' was on the screen"; printf '%s\n' "$out" | sed 's/^/press: /'; nap 2; }
# A control can be in the hierarchy with area and still be peeking in at the bottom edge, where a tap at its
# centre lands on the navigation bar. Measured 2026-12-14 on run 49303138525 - one swipe brought the delete
# control to y 1911 on a 1920-tall screen, the press landed at the very edge, and the control never armed.
# So "pressable" means at least 40px on a side with its bottom above 1750, not merely non-zero area.
# A control can be in the hierarchy and off the bottom of the screen: the WebView exposes it with zero area,
# which is present but not pressable, and a press at its centre lands on whatever is behind it. Measured
# 2026-12-14 on run 49302281143 - the Governance tab carried the delete card, and every node carrying it had
# no area. Swipe until it has area, and say how many swipes it took.
scroll_to(){ # <label> [max swipes]
  local want="$1" max="${2:-$SCROLL_SWIPES}" i
  for i in $(seq 1 "$max"); do
    if $NODE --dump "$LAST" --text "$want" --area-index 0 $PRESSABLE >/dev/null 2>&1; then
      [ "$i" -gt 1 ] && echo "scroll: '$want' has area after $((i-1)) swipe(s)"
      return 0
    fi
    $ADB shell input swipe 540 1500 540 600 300 >/dev/null 2>&1
    nap 1
    dump scrolled
  done
  echo "scroll: '$want' still has no area after $max swipes"
  return 1
}

# ---------------------------------------------------------------------------------------------------------
# The assertions, each in one place so the self-test can make it fire. Everything a case needs is an
# environment variable or the file LAST points at, so no case needs an emulator.
wait_for_gallery(){
  local i
  for i in $(seq 1 "$GALLERY_TRIES"); do dump home; has "Create this EON" && return 0; nap 2; done
  echo "the screen did not carry 'Create this EON' after $((GALLERY_TRIES * 2))s; what it did carry:"
  python3 "$HERE/ui-texts.py" "$LAST" 40
  fail "no 'Create this EON' control after $((GALLERY_TRIES * 2))s, so the app did not reach its first-run gallery"
}
assert_entity_opened(){ has "Create this EON" && fail "the gallery is still on screen after pressing Create, so no entity page opened"; return 0; }
assert_delete_control(){
  has "Delete entity and its keys" || fail "the Governance tab did not carry 'Delete entity and its keys', so the entity page is not where this drive expects it"
  scroll_to "Delete entity and its keys" || fail "'Delete entity and its keys' is in the hierarchy but never gained area, so it could not be pressed"
}
assert_armed(){
  has_prefix "Press again to delete" || fail "after one press the control did not change to 'Press again to delete ...', so the press did not register or the two-press state is not on the control"
  $NODE --dump "$LAST" --text "Press again to delete" --prefix --area-index 0 | sed 's/^/armed label: /'
  has "Delete entity and its keys" && fail "the resting label is still there beside the armed one, so the control did not change"
  return 0
}
press_armed(){ local out; out=$($NODE --dump "$LAST" --text "Press again to delete" --prefix --area-index 0 --tap) || fail "the armed control could not be pressed a second time"; printf '%s\n' "$out" | sed 's/^/second press: /'; nap 6; }
assert_deleted(){ has "Delete entity and its keys" && fail "the entity page is still open after the second press, so nothing was deleted"; return 0; }
assert_memory_armed(){
  scroll_to "Delete all memory" || fail "'Delete all memory' is in the hierarchy but never became pressable"
  tap "Delete all memory"
  dump memarmed
  has_prefix "Press again to delete all memory" || fail "the memory control did not arm with its own wording"
  return 0
}

# ---------------------------------------------------------------------------------------------------------
self_test(){
  local TMP FAILED=0 CASES=0
  TMP=$(mktemp -d) || { echo "SELFTEST: no temporary directory, so nothing was measured"; exit 3; }
  trap "rm -rf '$TMP'" EXIT
  WORK="$TMP/work"; mkdir -p "$WORK"; export WORK

  # A hierarchy in the shape uiautomator writes. Only text, content-desc and bounds matter to the matcher.
  node(){ printf '<node index="0" text="%s" resource-id="" class="android.widget.Button" package="com.aethon.eon" content-desc="" bounds="%s" />' "$1" "$2"; }
  hierarchy(){ { printf "<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\">"; printf '%s' "$2"; printf '</hierarchy>'; } > "$1"; }
  local GALLERY ENTITY GOV GOVZERO ARMED BOTH MEMZERO MEMREST MEMARMED AFTER EMPTY
  GALLERY="$TMP/gallery.xml"; ENTITY="$TMP/entity.xml"; GOV="$TMP/gov.xml"; GOVZERO="$TMP/govzero.xml"
  ARMED="$TMP/armed.xml"; BOTH="$TMP/both.xml"; MEMZERO="$TMP/memzero.xml"; MEMREST="$TMP/memrest.xml"
  MEMARMED="$TMP/memarmed.xml"; AFTER="$TMP/after.xml"; EMPTY="$TMP/empty.xml"; : > "$EMPTY"

  hierarchy "$GALLERY" "$(node 'CREATE THIS EON' '[63,1039][1021,1157]')$(node 'CREATE THIS EON' '[0,0][0,0]')"
  hierarchy "$ENTITY"  "$(node 'Chat' '[55,737][173,826]')"
  hierarchy "$GOV"     "$(node 'Delete entity and its keys' '[63,1039][1021,1157]')"
  hierarchy "$GOVZERO" "$(node 'Delete entity and its keys' '[0,0][0,0]')"
  hierarchy "$ARMED"   "$(node 'Press again to delete Scout' '[63,1039][1021,1157]')"
  hierarchy "$BOTH"    "$(node 'Press again to delete Scout' '[63,1039][1021,1157]')$(node 'Delete entity and its keys' '[63,1400][1021,1500]')"
  hierarchy "$MEMZERO" "$(node 'Delete all memory' '[0,0][0,0]')"
  hierarchy "$MEMREST" "$(node 'Delete all memory' '[63,1039][1021,1157]')"
  hierarchy "$MEMARMED" "$(node 'Press again to delete all memory' '[63,1039][1021,1157]')"
  hierarchy "$AFTER"   "$(node 'No entities yet' '[63,1039][1021,1157]')"

  # A stand-in adb: it answers the two calls dump() makes and records presses, so a case can plant a failure
  # without a device. DUMP_RC/PULL_RC decide whether the two calls fail; FIXTURE is what pull brings back.
  local STUB="$TMP/adb"
  cat > "$STUB" <<'STUBEOF'
#!/bin/bash
case "$1" in
  shell) case "$2" in
           uiautomator) exit "${DUMP_RC:-0}" ;;
           input) echo "$*" >> "${TAPS:-/dev/null}"; exit 0 ;;
         esac; exit 0 ;;
  pull) [ "${PULL_RC:-0}" = 0 ] || exit 1
        if [ -n "${QUEUE:-}" ] && [ -s "$QUEUE" ]; then
          src=$(head -1 "$QUEUE"); tail -n +2 "$QUEUE" > "$QUEUE.next"; mv "$QUEUE.next" "$QUEUE"
        else
          src="${FIXTURE:-/dev/null}"
        fi
        cp "$src" "$3"; exit 0 ;;
esac
exit 0
STUBEOF
  chmod 700 "$STUB"
  export ADB="$STUB" TAPS="$TMP/taps.txt" SELFTEST=1

  # A refusal is only proved when it fired AND said the sentence a person reads: a case that exits non-zero
  # for some other reason is not evidence that this guard works.
  refuses(){ # <case name> <expected sentence fragment> <function> [args...]
    local name="$1" want="$2"; shift 2
    local out rc
    CASES=$((CASES+1))
    out=$( "$@" 2>&1 ); rc=$?
    if [ "$rc" -eq 0 ]; then echo "SELFTEST FAIL: $name did not refuse"; FAILED=$((FAILED+1)); return 1; fi
    case "$out" in
      *"$want"*) echo "SELFTEST PASS: $name refused - $want" ;;
      *) echo "SELFTEST FAIL: $name refused with the wrong sentence: $out"; FAILED=$((FAILED+1)); return 1 ;;
    esac
  }
  accepts(){ # <case name> <function> [args...]
    local name="$1"; shift
    local out rc
    CASES=$((CASES+1))
    out=$( "$@" 2>&1 ); rc=$?
    if [ "$rc" -ne 0 ]; then echo "SELFTEST FAIL: $name refused when it should have passed: $out"; FAILED=$((FAILED+1)); return 1; fi
    echo "SELFTEST PASS: $name passed, as it must"
  }

  echo "== the dump: three ways to have no hierarchy"
  DUMP_RC=1 refuses "dump: uiautomator fails" "uiautomator dump failed, so the hierarchy was not read" dump launch
  PULL_RC=1 refuses "dump: pull fails" "the dump could not be pulled off the device" dump launch
  FIXTURE="$EMPTY" refuses "dump: empty" "the dump is empty" dump launch

  echo "== a press that cannot be aimed"
  LAST="$ENTITY" refuses "tap: control not on the screen" "was not on the screen, so nothing was pressed" tap "Delete entity and its keys"
  LAST="$ENTITY" refuses "tap_first: no control carrying it" "no control carrying" tap_first "Create this EON"

  echo "== the gallery"
  FIXTURE="$ENTITY" LAST="$ENTITY" GALLERY_TRIES=1 refuses "gallery: never reached" "did not reach its first-run gallery" wait_for_gallery
  LAST="$GALLERY" refuses "gallery: still on screen after Create" "still on screen after pressing Create" assert_entity_opened

  echo "== the delete control"
  LAST="$ENTITY" refuses "delete control: not on the Governance tab" "Governance tab did not carry" assert_delete_control
  FIXTURE="$GOVZERO" LAST="$GOVZERO" SCROLL_SWIPES=1 refuses "delete control: never gained area" "never gained area, so it could not be pressed" assert_delete_control
  LAST="$GOV" accepts "delete control: present and pressable" assert_delete_control

  echo "== the two-press state"
  LAST="$GOV" refuses "armed: the press did not change the label" "did not change to 'Press again to delete" assert_armed
  LAST="$BOTH" refuses "armed: resting label still there" "resting label is still there beside the armed one" assert_armed
  LAST="$ARMED" accepts "armed: the armed label replaces the resting one" assert_armed
  LAST="$ENTITY" refuses "second press: no armed control" "could not be pressed a second time" press_armed
  LAST="$GOV" refuses "deleted: the page is still open" "still open after the second press" assert_deleted
  LAST="$AFTER" accepts "deleted: the page is gone" assert_deleted

  echo "== the memory control"
  FIXTURE="$MEMZERO" LAST="$MEMZERO" SCROLL_SWIPES=1 refuses "memory: never became pressable" "never became pressable" assert_memory_armed
  LAST="$MEMREST" FIXTURE="$MEMREST" refuses "memory: did not arm with its own wording" "did not arm with its own wording" assert_memory_armed
  # The clean memory case needs two screens: the resting control to press, then the armed one it becomes.
  printf '%s\n' "$MEMARMED" > "$TMP/queue.txt"
  LAST="$MEMREST" QUEUE="$TMP/queue.txt" accepts "memory: armed with its own wording" assert_memory_armed

  echo
  echo "selftest: $((CASES-FAILED))/$CASES case(s) behaved"
  [ "$FAILED" -eq 0 ] || { echo "SELFTEST FAIL: $FAILED case(s) did not behave"; return 1; }
  return 0
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
esac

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
nap 3

step "the app is on its Home screen and offering a starter entity"
wait_for_gallery
tap_first "Create this EON"
nap 6
dump created
# The entity page opens on Chat. The delete control is the last card of the Governance tab - eon.js draws
# the Lifecycle card and then the delete button there - so a drive that stays on the first tab reports the
# control missing when the page is exactly where it should be. Measured 2026-12-14 on run 49301257909.
assert_entity_opened
tap "Governance"
nap 2
dump gov
assert_delete_control

step "the first press asks instead of deleting"
tap "Delete entity and its keys"
dump armed
assert_armed
PASS=$((PASS+1)); echo "PASS: one press armed the control and did not delete"

step "the second press deletes, and the entity is gone from the hierarchy"
press_armed
dump after
assert_deleted
absent "Create this EON" && echo "note: the gallery is not on this screen either"
has "No entities yet" || has "Create a new entity" || echo "note: the entities screen did not say 'No entities yet'; reading the dump for what it does say"
PASS=$((PASS+1)); echo "PASS: the second press deleted the entity"

step "the memory control asks in its own words"
# A second entity, so there is memory to delete and a page to stand on.
has "Create this EON" || $ADB shell input keyevent KEYCODE_BACK
nap 2; dump back
if has "Create this EON"; then tap_first "Create this EON"; nap 6; dump second; fi
# The memory control lives on the entity's Memory tab, for the same reason as the delete control above.
has "Memory" && { tap "Memory"; nap 2; dump memtab; }
if has "Delete all memory"; then
  assert_memory_armed
  PASS=$((PASS+1)); echo "PASS: the memory control arms with its own sentence"
else
  echo "note: no 'Delete all memory' control on this screen, so the memory control was not exercised"
fi

echo
echo "drive: $PASS assertion(s) passed"
exit 0
