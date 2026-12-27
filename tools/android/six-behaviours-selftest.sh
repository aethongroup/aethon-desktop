#!/usr/bin/env bash
# Self-test for tools/android/six-behaviours.sh - runs with no device, no emulator and no runner.
#
# Why this file exists: the six behaviours lived as an inline script in the workflow until it crossed GitHub's
# 21,000-character cap on one expression value (21,941 at alhayat-room-six-behaviours.yml:91 on 2026-12-26),
# and a red about the cap cost a run without saying anything about the product. A script in a file can be run
# by hand and tested here; an inline one could not be tested at all.
#
# What it proves, and why each one can fail:
#   1. every coordinate the script taps is "x,y" and lands inside the panel the workflow declares, because a
#      coordinate outside the panel is a tap that hits nothing and reads as a product failure;
#   2. all six behaviours reach the verdict function, because a behaviour that is never asserted is a silent
#      pass in a run that says "6 of 6";
#   3. the verdict function itself counts a fail and a could-not-run as failures and a works as not one,
#      because a verdict that cannot fail is the disease this whole repo keeps killing;
#   4. the workflow step calls this file and no longer carries the body inline, because re-inlining is how the
#      cap comes back.
#
# Usage: bash tools/android/six-behaviours-selftest.sh
# exit 0 all cases pass; exit 1 a case failed; exit 3 could not run (a file it needs is missing)

set -u
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/six-behaviours.sh"
WORKFLOW="$HERE/../../.github/workflows/alhayat-room-six-behaviours.yml"
PANEL_W=720
PANEL_H=1600
FAILED=0
PASSED=0
CR=0

fail() { echo "FAIL: $*"; FAILED=$((FAILED + 1)); }
pass() { echo "PASS: $*"; PASSED=$((PASSED + 1)); }

[ -f "$SCRIPT" ] || { echo "COULD-NOT-RUN: $SCRIPT is missing, so there is nothing to test"; exit 3; }

# 1. coordinates
COORDS=$(grep -E '^[A-Z_]+="[0-9]+,[0-9]+"$' "$SCRIPT" | wc -l)
if [ "${COORDS:-0}" -lt 10 ]; then
  fail "only ${COORDS:-0} coordinate(s) parsed out of the script - the parse broke, not the script"
else
  BAD=""
  while IFS= read -r line; do
    name=${line%%=*}
    val=${line#*=\"}; val=${val%\"}
    x=${val%%,*}; y=${val#*,}
    if [ "$x" -gt "$PANEL_W" ] || [ "$y" -gt "$PANEL_H" ]; then
      BAD="$BAD $name=$val"
    fi
  done < <(grep -E '^[A-Z_]+="[0-9]+,[0-9]+"$' "$SCRIPT")
  if [ -n "$BAD" ]; then
    fail "coordinate(s) outside the ${PANEL_W}x${PANEL_H} panel the workflow declares:$BAD"
  else
    pass "$COORDS coordinate(s) parse as x,y and all sit inside ${PANEL_W}x${PANEL_H}"
  fi
fi

# 2. six behaviours, each asserted
MISSING=""
for b in file folder camera photo recording microphone; do
  grep -q "verdict $b " "$SCRIPT" || MISSING="$MISSING $b"
done
if [ -n "$MISSING" ]; then
  fail "behaviour(s) never reach the verdict function:$MISSING"
else
  pass "all six behaviours reach the verdict function"
fi

# 3. the verdict function can fail. Extracted from the script itself, so the test proves the shipped function
#    rather than a copy of it.
FN=$(awk '/^verdict\(\) *\{/{f=1} f{print} f&&/^\}/{exit}' "$SCRIPT")
if [ -z "$FN" ]; then
  fail "the verdict function could not be extracted from $SCRIPT, so whether it can fail is unknown"
else
  OUT=$(bash -c 'FAILED=0; '"$FN"'; verdict file works "a file was created" >/dev/null 2>&1; echo "$FAILED"' 2>&1)
  if [ "$OUT" != "0" ]; then fail "a passing verdict counted as a failure (FAILED=$OUT)"; else pass "a passing verdict does not count as a failure"; fi
  OUT=$(bash -c 'FAILED=0; '"$FN"'; verdict file fails "no file" >/dev/null 2>&1; echo "$FAILED"' 2>&1)
  if [ "$OUT" != "1" ]; then fail "a failing verdict did not count (FAILED=$OUT)"; else pass "a failing verdict counts as one failure"; fi
  OUT=$(bash -c 'FAILED=0; COULD_NOT_RUN=0; '"$FN"'; verdict file could-not-run "no logcat" >/dev/null 2>&1; echo "$COULD_NOT_RUN"' 2>&1)
  if [ "$OUT" != "1" ]; then fail "a could-not-run verdict was not counted as unmeasured (COULD_NOT_RUN=$OUT)"; else pass "a could-not-run verdict counts as one unmeasured behaviour, not as a failure"; fi
fi

# 4. the workflow calls the file
if [ -f "$WORKFLOW" ]; then
  if grep -q 'six-behaviours\.sh' "$WORKFLOW" && ! grep -q '^ *script: |' "$WORKFLOW"; then
    pass "the workflow step calls six-behaviours.sh and carries no inline script"
  else
    fail "the workflow does not call six-behaviours.sh, or still carries an inline script block"
  fi
  SIZE=$(wc -c < "$WORKFLOW")
  if [ "$SIZE" -gt 21000 ]; then fail "the workflow is $SIZE bytes, over the 21,000-character cap"; else pass "the workflow is $SIZE bytes, under the cap"; fi
else
  echo "note: $WORKFLOW not found, so the workflow half of this test did not run"
fi

# 4. THE DOOR CHECK CAN SAY EVERY ANSWER IT HAS, INCLUDING "UNKNOWN". Extracted from the shipped script, driven
# against planted logs: a course that loaded, a page that said failed, one that said slow, and one that said
# nothing at all - that last one is the case that must NOT come back ready, because a door check that treats
# silence as ready is how run 52016302130 photographed six behaviours on the entry screen.
DOOR_FN=$(awk '/^door_state\(\) *\{/{f=1} f{print} f&&/^\}/{exit}' "$SCRIPT")
if [ -z "$DOOR_FN" ]; then
  fail "the door check could not be extracted from $SCRIPT, so what it says about a silent page is unknown"
else
  TMPD=$(mktemp -d)
  printf 'AlHayatContent: loaded subjects=6\n' > "$TMPD/ready.txt"
  printf 'AlHayatContent: state=failed\n' > "$TMPD/failed.txt"
  printf 'AlHayatContent: state=slow\n' > "$TMPD/slow.txt"
  printf 'no content lines at all\n' > "$TMPD/silent.txt"
  door_case() {
    local want="$1" file="$2" name="$3"
    local got
    got=$(bash -c "$DOOR_FN"'; door_state '"$file" 2>&1)
    if [ "$got" = "$want" ]; then pass "the door says $want for $name"; else fail "the door said '$got' for $name, wanted '$want'"; fi
  }
  door_case ready  "$TMPD/ready.txt"  "a course that loaded"
  door_case failed "$TMPD/failed.txt" "a page that said failed"
  door_case slow   "$TMPD/slow.txt"   "a page that said slow"
  door_case unknown "$TMPD/silent.txt" "a log with no content lines at all"
  rm -rf "$TMPD"
fi

# 5. THE ACCOUNT COMES FROM THE ENVIRONMENT, AND AN EMPTY ONE IS A REFUSAL. The script used to read
# ${{ inputs.account_name }} straight out of the workflow, which is a bad substitution in a file: run 52033085876
# died on it at line 168, after the door had already been proved ready. Three things have to hold, and each is
# checked separately because each fails on its own.

# 5a. NO WORKFLOW EXPRESSION MAY SURVIVE IN A SHELL FILE. GitHub expands ${{ }} in the workflow file and nowhere
# else, so one in a script is a bad substitution the moment that line runs. This grep is what would have caught run
# 52033085876 before an emulator was ever booted.
EXPR=$(grep -n '\${{' "$SCRIPT" | grep -v '^[0-9]*:[[:space:]]*#' || true)
if [ -n "$EXPR" ]; then
  echo "$EXPR"
  fail "a workflow expression is left in the script: every line above is a bad substitution the moment it runs"
else
  pass "no workflow expression is left in the script"
fi

# 5b. THE WORKFLOW HANDS THE ACCOUNT OVER AS ENVIRONMENT. A script that reads the environment and a workflow that
# never sets it are two halves of the same run as nobody.
if grep -q 'ACCOUNT_NAME: ${{ inputs.account_name }}' "$WORKFLOW" && grep -q 'ACCOUNT_PIN: ${{ inputs.account_pin }}' "$WORKFLOW"; then
  pass "the workflow passes ACCOUNT_NAME and ACCOUNT_PIN as environment"
else
  fail "the workflow does not pass ACCOUNT_NAME and ACCOUNT_PIN as environment, so the guard would refuse every run"
fi

# 5c. THE GUARD ITSELF, CUT OUT AND RUN ON ITS OWN. The earlier version of this check ran the whole script with an
# empty account and read its last line, and any earlier refusal satisfies that - on a machine with no adb the last
# line is the adb refusal, so the check passed without ever reaching the guard. Here the guard is the only code in
# the shell, so COULD-NOT-RUN can come from nowhere else.
GUARD=$(sed -n '/^NAME="${ACCOUNT_NAME:-}"$/,/^fi$/p' "$SCRIPT")
if [ -z "${GUARD:-}" ]; then
  fail 'the account guard is not in the script: the line NAME="${ACCOUNT_NAME:-}" and its refusal are gone'
else
  OUT=$(ACCOUNT_NAME="" ACCOUNT_PIN="" bash -c 'FAILED=0; COULD_NOT_RUN=0; '"$GUARD"'; echo reached-the-end' 2>&1 | tail -1)
  case "$OUT" in
    COULD-NOT-RUN:*) pass "an empty account is refused by the guard itself, not by a step before it" ;;
    *) fail "the guard let an empty account through: its last line was $OUT" ;;
  esac
fi

# 6. A REFUSAL ABOUT THE SCREEN LEAVES THE SCREEN. Run 10 refused the first tap with "'اكتب اسمك' is not on screen
# after 20s" and its artifact held no picture of what was on the screen at that moment - the only evidence was a list
# of launcher labels inside a sentence. Each screen refusal has to call whats_on_screen before it refuses, and the
# read has to ask the system (dumpsys, pidof) rather than the accessibility walk that may have caused the change.
# THE ENTRY DOES NOT NEED THE TREE, because on this panel it never comes back: run 52036902317 dumped for twenty
# seconds and every dump was package com.android.launcher3 while the app was focused, resumed, alive, and drawing the
# entry form. The entry is proved in pixels and in the app's own paint line now, and each of those has to be there.
MISSING=""
grep -q 'ink.py diff --box' "$SCRIPT" || MISSING="$MISSING the-pixel-read-back"
# THE FIXED COORDINATES ARE GONE ON PURPOSE. Main's ruling, 27 Dec 05:28: the dvh fix moved the door down 110 device
# pixels and the table typed the name into the PIN field, so the boxes are no longer constants in this script - they come
# from the page (case 15 below asserts that). What this case keeps is the part that must not come back: the entry must not
# read the accessibility tree, and the door must still be proved by the app's own paint line, not by a picture.
grep -q 'NAME_BOX="20,562,700,663"' "$SCRIPT" && MISSING="$MISSING the-fixed-name-box-is-back"
grep -q 'DOOR_TAP="360,856"' "$SCRIPT" && MISSING="$MISSING the-fixed-door-number-is-back"
grep -q "console paint route=room" "$SCRIPT" || MISSING="$MISSING the-apps-own-paint-line"
grep -q 'whats_on_screen before-entry' "$SCRIPT" || MISSING="$MISSING the-state-before-the-first-tap"
if [ -z "$MISSING" ]; then
  pass "the entry carries no fixed coordinates and still proves the door by the app's own paint line"
else
  fail "the entry regressed:$MISSING"
fi
# and the tree-dependent entry must not come back
if grep -q 'field_tap "اكتب اسمك"' "$SCRIPT"; then
  fail "the entry taps the name field by its accessibility label again: on this panel that dump is the launcher"
else
  pass "the entry no longer taps by accessibility label"
fi
if grep -q 'dumpsys window' "$SCRIPT" && grep -q 'dumpsys activity activities' "$SCRIPT" && grep -q 'pidof com.alhayat.room' "$SCRIPT"; then
  pass "the screen read asks dumpsys and pidof, not the accessibility walk it is checking against"
else
  fail "the screen read does not ask dumpsys and pidof, so it cannot say whether the app was in front or alive"
fi
if grep -q '/tmp/gate-logcat.txt' "$WORKFLOW"; then
  pass "the artifact keeps the whole run's logcat, not the door's copy of it"
else
  fail "the artifact does not keep /tmp/gate-logcat.txt, so the log stops where the door step ended"
fi

# 7. THE CALLER CARRIES THE CALLEE'S COULD-NOT-RUN. tap-text.py --has now exits 3 when every dump came from
# another window. Read as "not found", that would declare the entry screen gone on a tree that never belonged to the
# app - so the caller has to tell 1 from 3, and the shape that loses it is the one-liner "if ... --has ...; then".
if grep -q 'if python3 tools/android/tap-text.py --has' "$SCRIPT"; then
  fail 'the --has caller is a one-liner again: exit 3 (no dump from the app) would read as "the entry screen is gone"'
else
  pass "the --has caller tells 1 (not on screen) from 3 (no dump from the app)"
fi

# ink.py has its own planted cases, and it is the instrument the entry now rests on.
INK=$(python3 "$HERE/ink.py" --selftest 2>&1 | tail -1)
case "$INK" in
  PASS:*) pass "ink.py's own cases pass ($INK)" ;;
  *) fail "ink.py's cases did not pass: $INK" ;;
esac

# 8. THE DESTINATION BAR IS SETTLED BEFORE ANY BEHAVIOUR. Both frames of the room showed its band flat dark, and the
# six verdicts below depend on reaching الكود - so the gate asks whether anything is drawn there and whether a tap at
# its centre changes the route, and refuses before it measures anything it cannot reach.
NAV=""
grep -q 'ink.py band --box' "$SCRIPT" || NAV="$NAV the-drawn-read"
grep -q 'NAV_TAP="360,1400"' "$SCRIPT" || NAV="$NAV the-bands-centre-number"
grep -q 'tap "\$NAV_TAP" 4' "$SCRIPT" || NAV="$NAV the-tap-that-uses-it"
grep -q 'the bar did not answer a tap at its own centre' "$SCRIPT" || NAV="$NAV the-informational-line"
grep -q 'this line cannot fail the run' "$SCRIPT" || NAV="$NAV the-cannot-fail-note"
if grep -q 'the destination bar did not answer a tap at its own centre' "$SCRIPT"; then NAV="$NAV the-bar-still-refuses"; fi
if [ -z "$NAV" ]; then
  pass "the destination bar is settled by a pixel read and a route change before any behaviour runs"
else
  fail "the destination-bar probe is incomplete:$NAV"
fi

# 9. THE BAR'S VERDICT READS THE BAR'S OWN ROWS. Run 52043854361 printed "the band has ink in it" on 815 pixels while
# its own rows line said the bar's rows were zero - all 815 were the card's shadow 40 rows above. The planted case is
# the pair: the bar's rows are their own box, the strip above is its own box, and the verdict reads the first.
NB=""
grep -q 'NAV_ROWS="12,1376,708,1476"' "$SCRIPT" || NB="$NB the-bars-own-rows-are-not-a-box"
grep -q 'NAV_ABOVE="12,1336,708,1376"' "$SCRIPT" || NB="$NB the-shadow-strip-is-not-measured-separately"
grep -q 'if python3 tools/android/ink.py band --box "$NAV_ROWS"' "$SCRIPT" || NB="$NB the-verdict-does-not-read-the-bars-rows"
if grep -q 'NAV_BAND=' "$SCRIPT"; then NB="$NB the-old-whole-band-box-is-back"; fi
if [ -z "$NB" ]; then pass "the bar's verdict reads the bar's own rows, and the shadow above it is measured and not counted"
else fail "the band verdict still counts what it printed as not-the-bar:$NB"; fi

# 10. A CONTROL THAT WAS NEVER ON THE SCREEN IS NOT-MEASURED, NOT FAILED. Run 52043854361 tapped five controls on the
# room screen because nothing had navigated to the code screen, then reported "0 of 6 worked, 6 failed". The planted
# case runs the shipped verdict chain with the file behaviour's control recorded as unreached and asserts it comes back
# could-not-run, and that a behaviour which WAS reached is not marked unmeasured.
VFN=$(awk '/^verdict\(\) *\{/{f=1} f{print} f&&/^\}/{exit}' "$SCRIPT")
UFN=$(awk '/^  unmeasured\(\) *\{/{f=1} f{print} f&&/^  \}/{exit}' "$SCRIPT")
if [ -z "$VFN" ] || [ -z "$UFN" ]; then
  fail "the verdict chain or the unmeasured function could not be extracted from $SCRIPT, so whether a missed tap is not-measured is unknown"
else
  OUT=$(bash -c 'FAILED=0; COULD_NOT_RUN=0; UNREACHED=" file "; '"$VFN"'; '"$UFN"'; unmeasured file "the control was never on the screen" >/dev/null 2>&1; echo "$FAILED/$COULD_NOT_RUN"' 2>&1)
  if [ "$OUT" != "0/1" ]; then fail "a behaviour whose control was never on the screen was not counted as unmeasured (FAILED/COULD_NOT_RUN=$OUT)"; else pass "a control that was never on the screen is not-measured, not failed"; fi
  OUT=$(bash -c 'FAILED=0; COULD_NOT_RUN=0; UNREACHED=""; '"$VFN"'; '"$UFN"'; unmeasured file "x" >/dev/null 2>&1; echo "$FAILED/$COULD_NOT_RUN"' 2>&1)
  if [ "$OUT" != "0/0" ]; then fail "a behaviour that WAS reached was still counted as unmeasured (FAILED/COULD_NOT_RUN=$OUT)"; else pass "a behaviour that was reached is not marked unmeasured"; fi
fi
# AND THE CALL SITES HAVE TO USE IT. The two cases above prove the function; nothing in them proves the verdict chain
# ever asks it - so the wiring is asserted by name, and breaking the call site turns this case red (proved by hand:
# replacing "if unmeasured file" with "if false" left the function cases green and this one red).
WIRE=""
for b in camera photo recording microphone; do
  grep -q "if unmeasured $b " "$SCRIPT" || WIRE="$WIRE $b-does-not-ask"
done
if [ -z "$WIRE" ]; then pass "the four behaviours that measure a control ask whether it was ever on the screen"
else fail "a behaviour does not consult the unreached list:$WIRE"; fi
# 11. THE SENTENCE NAMES THE CONTROL THAT ACTUALLY FAILED, NOT THE ONE THAT WORKED. Run 52064026295 found #camShot at
# 510,1130 and tapped it, then found #camCancel absent and marked photo unreached - and the verdict said "the shutter was
# never on the screen", which that run's own out/3-controls.txt contradicts. The planted case is exactly that pair: the
# shutter reached, the cancel the reason. The sentence must name #camCancel and must not say the shutter was missing.
# Breaking it is easy to check by hand: drop the recorded control from unmeasured and this goes red while every other
# case stays green, because none of them carries a control that differs from the behaviour it marks.
if [ -z "$VFN" ] || [ -z "$UFN" ]; then
  fail "the verdict chain or the unmeasured function could not be extracted, so whether the sentence names the right control is unknown"
else
  OUT=$(bash -c 'FAILED=0; COULD_NOT_RUN=0; UNREACHED=" photo "; UNREACHED_WHY="photo|#camCancel;"; '"$VFN"'; '"$UFN"'; unmeasured photo "the shutter was never on the screen, so no photo was asked for" 2>&1' 2>&1)
  case "$OUT" in
    *"#camCancel was not on the screen"*)
      case "$OUT" in
        *"the shutter was never on the screen"*) fail "the photo sentence still blames the shutter when the cancel is what was missing: $OUT" ;;
        *) pass "a behaviour whose second control was missing names that control as the reason, not the one that worked" ;;
      esac ;;
    *) fail "the photo sentence does not name the control that actually failed: $OUT" ;;
  esac
fi
# AND THE TWO THAT HAVE NO MARKER ARE JUDGED ON THE LIST THE PAGE DRAWS. They used to be refused by name, which was
# honest and left every run red with two unmeasured behaviours; the workspace list carries the path of every file and
# folder the app's own model holds, so the behaviour is asserted on that. What must not come back is a verdict read from
# a marker nothing writes, and what must not appear is an empty list standing in for a failed read.
NM=""
for b in file folder; do
  grep -q "ws_verdict $b " "$SCRIPT" || NM="$NM $b-is-not-judged-on-the-workspace-list"
# AND A BEHAVIOUR THAT WAS NEVER TAPPED CANNOT HAVE FAILED. Run 52071737083 read an unchanged workspace list and said
# "file: fails" for a behaviour whose controls the elementFromPoint check had just refused to tap. The list verdict consults
# the unreached list first, and that is asserted here because it is the difference between a product failure and a could-not-run.
grep -q 'if unmeasured "\$_wb"' "$SCRIPT" || NM="$NM a-list-verdict-ignores-whether-it-was-tapped"
done
grep -q 'data-wsopen' "$SCRIPT" || NM="$NM no-workspace-read"
grep -q 'REASON\*)' "$SCRIPT" || NM="$NM a-failed-read-is-not-separated-from-an-empty-list"
if [ -z "$NM" ]; then pass "the file and folder behaviours are judged on the workspace list the page draws, and a read that failed is a refusal rather than an empty list"
else fail "a behaviour is still judged by something the product never writes:$NM"; fi
# THE COUNTS IN WORDS, FIRST IN THE SUMMARY. A job that exits 3 for two unmeasured behaviours looks in a run list exactly
# like a job that failed, so the red has to say which it is without being opened.
CS=""
grep -q 'measured and working' "$SCRIPT" || CS="$CS no-words"
grep -q 'GITHUB_STEP_SUMMARY' "$SCRIPT" || CS="$CS no-step-summary"
if [ -z "$CS" ]; then pass "the counts are printed in words and put first in the step summary"
else fail "the counts are not readable from the run list:$CS"; fi
if grep -q 'grep -q "AlHayat" out/logcat.txt' "$SCRIPT"; then
  fail 'the logcat guard greps the bare word AlHayat, which matches the process name and passes with no page lines'
else pass "the logcat guard reads the app's own tags, not the process name"; fi

# 11. THE SIX ARE TAPPED ON A SCREEN THAT WAS ENTERED BY THE ROUTE. Main's ruling, 27 Dec 04:51: the bar's coordinate
# is informational, page-eval sets the route, and a route that did not change is COULD-NOT-RUN rather than six taps on
# the room screen.
RT=""
grep -q 'page-eval.py --hash code' "$SCRIPT" || RT="$RT no-route-step"
grep -q 'the page never moved to the code route' "$SCRIPT" || RT="$RT no-refusal"
if [ -z "$RT" ]; then pass "the code screen is entered by page-eval's route step, and a route that did not change is COULD-NOT-RUN"
else fail "the route step is incomplete:$RT"; fi

# 12. THE RUN SAYS WHICH BROWSER AND WHICH BYTES IT MEASURED. The emulator's WebView is Chromium 101, where dvh does not
# exist, and that is the whole cause of the bar's night; the artifact line is what tells a harness build from a release.
# 13. THE HARNESS GATE IS ADDRESSED BY A PATH THAT SURVIVES THE cd. Run 52049177093 red-ed this step with a product
# sentence while the tool was simply not at the relative path it was called by, after the step cd'd into the android
# tree: a check that never ran, wearing the words of a failure. The gate must be absolute, and a missing gate must be
# COULD-NOT-RUN.
WG=""
grep -q 'GATE="$GITHUB_WORKSPACE/tools/android/devtools-gate.py"' "$WORKFLOW" || WG="$WG the-gate-is-addressed-relatively"
grep -q 'COULD-NOT-RUN: \$GATE is not in this workspace' "$WORKFLOW" || WG="$WG a-missing-gate-is-not-refused"
grep -q 'cd alhayat-room-android-src' "$WORKFLOW" || WG="$WG the-build-does-not-enter-the-android-tree"
if grep -q 'python3 tools/android/devtools-gate.py --harness' "$WORKFLOW"; then WG="$WG the-relative-path-is-back"; fi
if [ -z "$WG" ]; then pass "the harness devtools gate is addressed absolutely, and a missing gate says COULD-NOT-RUN"
else fail "the harness gate step can mistake a missing tool for a product failure:$WG"; fi

# 14. THE DEVICE IS CLEANED BEFORE THE INSTALL, AND THE HEADER SAYS THE HARNESS IS DEBUG-SIGNED. A shipped copy under the
# same id is release-signed, so an install over one gives INSTALL_FAILED_UPDATE_INCOMPATIBLE and the gate would report the
# device's leftover as the product's state.
CL=""
grep -q 'adb uninstall com.alhayat.room' "$SCRIPT" || CL="$CL no-uninstall"
grep -q 'DEBUG-SIGNED' "$SCRIPT" || CL="$CL the-header-does-not-say-debug-signed"
if [ -z "$CL" ]; then pass "the run uninstalls the previous package first and says the harness is debug-signed"
else fail "the install step can fail on a leftover app, or the header hides the signature:$CL"; fi

# 15. THE ENTRY IS AIMED BY THE PAGE AND PROVED BY THE PAGE'S OWN VALUE. Run 52049439274 typed the account name into
# the PIN field and reported "what was typed is in the field", because the check read a rectangle diff and a keyboard
# satisfies one. The planted cases: the geometry must come from the page, the value must be read back and compared to
# what was typed, the pixel diff must NOT be the gate, and the workflow must pass AH_BUILD_TYPE so the header cannot say
# "release" while installing the harness.
EN=""
grep -q 'entry_geometry()' "$SCRIPT" || EN="$EN no-geometry-reader"
grep -q 'devicePixelRatio' "$SCRIPT" || EN="$EN no-device-pixel-ratio"
grep -q 'entry_values()' "$SCRIPT" || EN="$EN no-value-reader"
grep -q 'the fields do not hold what was typed' "$SCRIPT" || EN="$EN no-value-refusal"
grep -q 'tap "$DOOR_X,$DOOR_Y"' "$SCRIPT" || EN="$EN the-door-is-not-tapped-at-its-own-rect"
grep -q 'what was typed is in the field' "$SCRIPT" && EN="$EN the-rectangle-diff-is-the-gate-again"
grep -q 'AH_BUILD_TYPE: harness' "$WORKFLOW" || EN="$EN the-workflow-does-not-name-the-build-type"
# THE SOCKET OPENS ONLY FOR A LAUNCH THAT ASKS FOR IT. Run 52051022490 started the harness package with a plain `am start`,
# so MainActivity never opened the socket and page-eval answered nothing - and the helper had thrown its refusal away.
grep -q 'START_ARGS="--ez webdebug true"' "$SCRIPT" || EN="$EN the-harness-launch-does-not-ask-for-the-socket"
grep -q 'am start -n "$ACT" \$START_ARGS' "$SCRIPT" || EN="$EN the-launch-ignores-START_ARGS"
grep -q 'out/1e-entry-geometry.raw' "$SCRIPT" || EN="$EN page-evals-refusal-is-thrown-away"
# THE DOOR IS MEASURED AFTER THE KEYBOARD IS PUT AWAY, NOT BEFORE. The geometry is read once before any typing and the door
# is tapped after two ESCAPEs; if the IME was up at read time the tap lands above the button.
grep -q 'out/1e-door-rect-twice.txt' "$SCRIPT" || EN="$EN the-door-is-not-re-read-after-the-keyboard"
# and it has to be a SECOND READ, not the first one copied: the function must be called at least three times (its
# definition, the read before typing, the read after the keyboard). A case that only greps the file name passed while the
# second read was `GEO2="$GEO"`, which is the defect this line exists for.
CALLS=$(grep -c 'entry_geometry' "$SCRIPT")
[ "${CALLS:-0}" -ge 3 ] || EN="$EN the-door-rect-is-not-read-a-second-time(${CALLS:-0}-calls)"
grep -q 'the door is tapped at the position the page reports now' "$SCRIPT" || EN="$EN the-door-tap-does-not-say-which-read-it-used"
if [ -z "$EN" ]; then pass "the entry is aimed from the page's own rects, proved by the fields' values, and the header names the harness"
else fail "the entry can type into the wrong field and call it a pass:$EN"; fi

WV=""
grep -q 'webview: ' "$SCRIPT" || WV="$WV no-webview-version"
grep -q 'the artifact this run installs' "$SCRIPT" || WV="$WV no-artifact-line"
grep -q 'AH_BUILD_TYPE=harness' "$HERE/../../.github/workflows/alhayat-room-six-behaviours.yml" || WV="$WV the-workflow-does-not-build-the-harness-type"
if [ -z "$WV" ]; then pass "the run prints its WebView version and the sha256 of the artifact it installs"
else fail "the run header is incomplete:$WV"; fi

# PAGE-EVAL'S STREAMS, because a reader cannot parse prose: a note ahead of the object made a good geometry read as
# "neither a geometry nor a reason" (run 52054245727), and a refusal printed only a sentence left a --json caller with
# nothing to parse exactly when it needed the reason.
STREAM=$(python3 - <<'PY' 2>/dev/null
import importlib.util, io, json, contextlib
spec = importlib.util.spec_from_file_location("pe", "tools/android/page-eval.py")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
m.JSON_MODE = True
o, e = io.StringIO(), io.StringIO()
with contextlib.redirect_stdout(o), contextlib.redirect_stderr(e):
    rc = m.refuse("stub refusal")
lines = [l for l in o.getvalue().splitlines() if l.strip()]
parsed = False
try:
    json.loads(lines[-1]); parsed = True
except Exception:
    pass
o2, e2 = io.StringIO(), io.StringIO()
with contextlib.redirect_stdout(o2), contextlib.redirect_stderr(e2):
    m.note("the page advertised ws://127.0.0.1/devtools/page/A; attaching through ws://127.0.0.1:9222/devtools/page/A")
print("refuse=%d first=%s parses=%s note_stdout_empty=%s note_stderr=%s" % (
    rc, lines[0].split(":")[0] if lines else "none", parsed, o2.getvalue() == "", bool(e2.getvalue().strip())))
PY
)
case "$STREAM" in
  *"refuse=3 first=COULD-NOT-RUN parses=True note_stdout_empty=True note_stderr=True"*)
    pass "page-eval keeps stdout to one object: a refusal is its sentence and then a parseable object, and the note goes to stderr" ;;
  *) fail "page-eval's streams do not hold: [$STREAM]" ;;
esac

# AND THE CALL SITE, because the case above tests the note() function and would pass while the call site printed the
# note with say(): a case that does not exercise the path the product takes is a test of the test (the first version of
# this case passed with the call site planted back to say(), which is how it was caught).
PE="$HERE/page-eval.py"
CS=""
grep -q 'say("the page advertised' "$PE" && CS="$CS the-ws-rewrite-note-is-still-printed-on-stdout"
grep -q 'note("the page advertised' "$PE" || CS="$CS the-ws-rewrite-note-does-not-go-to-stderr"
grep -q 'if JSON_MODE:' "$PE" || CS="$CS the-refusal-has-no-json-object"
if [ -z "$CS" ]; then pass "page-eval's ws-rewrite note is written with note() at its call site, and the refusal carries an object"
else fail "page-eval's streams are right in the function and wrong where they are used:$CS"; fi

# THE GEOMETRY EVAL, DRIVEN ON THE REAL FUNCTION, because run 52055941917 died here in under two seconds with no verdict:
# entry_geometry's caller captures stdout, devtools_forward teed its three notes to stdout inside that capture, and
# `eval "$GEO"` ran "app pid: 2943" as a command - exit 127 under set -e. The geometry was right and the note killed it.
GEOSH="$HERE/.geo-fn.sh"
sed -n '/^geo_eval()/,/^}/p' "$HERE/six-behaviours.sh" > "$GEOSH"
GEOUT=$(bash -c '
set -e
. '"$GEOSH"'
T="app pid: 2943
adb forward --list: emulator-5554 tcp:9222 localabstract:webview_devtools_remote_2943
webview devtools sockets: webview_devtools_remote_2943
DPR=2
NAME_X=360
NAME_Y=534
PIN_X=360
PIN_Y=658
DOOR_X=360
DOOR_Y=777"
geo_eval "$T"
echo "$DPR $NAME_X $NAME_Y $PIN_X $PIN_Y $DOOR_X $DOOR_Y"
' 2>&1)
rm -f "$GEOSH"
case "$GEOUT" in
  "2 360 534 360 658 360 777") pass "geo_eval reads the assignments out of a transcript that has notes above them, and runs nothing else" ;;
  *) fail "geo_eval does not survive a transcript with notes in it: [$GEOUT]" ;;
esac
GCS=""
grep -qE '^[^#]*[^[:alnum:]_]eval "\$GEO' "$SCRIPT" && GCS="$GCS a-bare-eval-of-the-transcript-is-back"
grep -q 'tee out/1e-devtools.txt$' "$SCRIPT" && GCS="$GCS the-devtools-notes-are-on-stdout-again"
if [ -z "$GCS" ]; then pass "the geometry is only ever evalled through geo_eval, and the devtools notes go to stderr"
else fail "the geometry transcript can become commands again:$GCS"; fi

# NO TAP IN THE SYSTEM NAVIGATION BAR'S ROWS. Main's ruling, 27 Dec 06:51: tap "472,1506" 6 aimed at the system bar
# (the pill's bottom edge is at 1480, the system bar starts at 1472) and could only do nothing or open the overview and
# take the app out of the foreground. The band's taps are gone; the room is entered by the page's own route instead, with
# a read-back that refuses. A literal tap above the band would be the same defect back in the file.
NAVTAPS=$(grep -oE '^[[:space:]]*tap "[0-9]+,[0-9]+"' "$SCRIPT" 2>/dev/null | sed 's/.*"\([0-9]*\),\([0-9]*\)"/\2/' | awk '$1>=1472 {printf "%s ", $1}' || true)
if [ -z "$NAVTAPS" ]; then pass "no tap aims at the system navigation bar's rows (y >= 1472); the literal taps left are inside the app's own frame"
else fail "a tap still aims at the system navigation bar's rows (y=$NAVTAPS), where it can only do nothing or leave the app out of the foreground"; fi
RS=""
grep -q 'page-eval.py --hash settings' "$SCRIPT" || RS="$RS the-settings-screen-is-not-entered-by-the-page-route"
grep -q 'out/2y-route-settings.txt' "$SCRIPT" || RS="$RS the-settings-route-is-not-read-back"
if [ -z "$RS" ]; then pass "the settings screen is entered by the page's own route and the route is read back before behaviours 3 and 4"
else fail "behaviours 3 and 4 can run on a screen nobody proved:$RS"; fi

# EVERY MARKER THE GATE GREPS MUST EXIST IN THE PRODUCT. Main's ruling, 27 Dec 06:56: "AlHayatShare exists in the gate
# and not in the app" - the fifth time tonight that an instrument and the thing it measures disagreed about the same word.
# This is the gate of its own he asked for: the marker list is read out of the script and each one is looked for in the
# page's own source, so a marker nothing writes reds the self-test instead of silently making a behaviour unassertable.
PAGE="$HERE/../../alhayat-room/app/app.js"
MISSING=""
for m in $(grep -oE '^MARKERS="[^"]+"' "$SCRIPT" | sed 's/^MARKERS="//; s/"$//'); do
  grep -qF "$m" "$PAGE" || MISSING="$MISSING $m"
done
# AND NO MARKER OUTSIDE THAT LIST MAY BE GREPPED: a grep for a name the product does not write is the same defect even if
# it is not in MARKERS. The five families are named here so the check does not depend on the gate's own wording.
for m in AlHayatWs AlHayatShare AlHayatRecord; do
  # ONLY ACTUAL grep INVOCATIONS COUNT: the message this gate prints names AlHayatWs in prose, and a substring search over
  # the whole file matched that sentence and called the file a liar. The lines that matter are the ones that run grep.
  if awk '/^[[:space:]]*(if |elif )?grep /' "$SCRIPT" | grep -qF "$m"; then
    grep -qF "$m" "$PAGE" || MISSING="$MISSING $m(grepped)"
  fi
done
if [ -z "$MISSING" ]; then pass "every marker this gate greps exists in the page's own source"
else fail "the gate greps markers the product never writes:$MISSING - a behaviour with no marker can never be asserted"; fi

# EVERY CONTROL IS TAPPED WHERE THE PAGE SAYS IT IS. The coordinate table rotted twice in one night - the door moved with
# the dvh fix, and the camera and mic controls never answered at their old numbers (408 AlHayat lines, not one Cam or Mic).
# A tap at a variable that came from a table is the defect; a tap at a rect read from the element is the fix.
TAPS=""
grep -q 'tap_id micBtn microphone' "$SCRIPT" || TAPS="$TAPS the-mic-is-tapped-at-a-table-coordinate"
grep -q 'tap_id camShot photo' "$SCRIPT" || TAPS="$TAPS the-shutter-is-tapped-at-a-table-coordinate"
grep -q 'tap_id stopShare recording' "$SCRIPT" || TAPS="$TAPS the-record-control-is-tapped-at-a-table-coordinate"
grep -q 'tap_id picCamera camera' "$SCRIPT" || TAPS="$TAPS the-camera-card-is-tapped-at-a-table-coordinate"
grep -q 'tap_id startShare recording' "$SCRIPT" || TAPS="$TAPS the-share-control-is-tapped-by-its-word"
grep -q 'tap_id stopShare recording' "$SCRIPT" || TAPS="$TAPS the-recording-is-stopped-at-a-control-that-has-no-handler"
grep -q 'tap_id_optional picSkip' "$SCRIPT" || TAPS="$TAPS the-picture-card-dismiss-is-tapped-at-a-coordinate"
# THE CALL SITE, not the definition: a grep for the function's name passes while nothing calls it, which is the same
# defect as every other case that tested the tool instead of the path the product takes (proved: replacing the call with
# "if false; then" left this case green until it named the call).
grep -qE '^[[:space:]]*if ! consent_media_projection' "$SCRIPT" || TAPS="$TAPS the-media-projection-consent-dialog-is-never-answered"
grep -qE '^[[:space:]]*tap "\$MIC"' "$SCRIPT" && TAPS="$TAPS a-mic-tap-still-uses-the-old-variable"
if [ -z "$TAPS" ]; then pass "the mic, the shutter and the record control are tapped at the rect the page reports for them"
else fail "a control is still tapped at a coordinate from a table:$TAPS"; fi
# AND A MISSING CONTROL REFUSES RATHER THAN TAPPING THE ROOM: the helper must mark the behaviour unreached.
grep -q 'unreached "$_tbeh"' "$SCRIPT" || fail "tap_id does not mark the behaviour unreached when the element is absent"
# AND A RECT IS NOT A TAP TARGET. Run 52065744212 measured [data-wsnew="file"] at 359,396, tapped it, and the naming row never
# appeared - the screen afterwards had a file open, so the tap did something the gate never asked for. The gate now asks the
# page what is at the point before it presses it, refuses by name when that is not the thing, and prints what it found when
# it is. Three source assertions and one behavioural one: the behavioural case runs the same normalisation the gate uses, so
# a selector written with quotes on one side and without on the other is a match rather than a refusal.
EP=""
grep -q 'document.elementFromPoint' "$SCRIPT" || EP="$EP the-point-is-never-asked"
# AND CONTAINMENT DECIDES, NOT THE HIT'S NAME. The files toggle is a <button data-wsfiles="1"> whose content is an inline <svg>,
# so elementFromPoint answers "svg" at its centre - a descendant of the element that owns the click handler, and a thumb there
# fires the button. Run 52071737083 refused that tap because the names did not match, which is a check stricter than reality.
grep -q 'if v.get("hitOk")' "$SCRIPT" || EP="$EP the-hit-is-judged-by-its-name-not-by-containment"
grep -q "a tap there would have hit something else" "$SCRIPT" || EP="$EP a-mismatch-does-not-refuse-by-name"
grep -q "the page says '\$_tfound' is at that point" "$SCRIPT" || EP="$EP a-match-does-not-name-what-it-found"
if [ -z "$EP" ]; then pass "every tap asks the page what is at the point, refuses a mismatch by name, and names what it found on a match"
else fail "a tap can still press a point it never checked:$EP"; fi
CMPSH=$(mktemp)
cat > "$CMPSH" <<'EOS'
n() { printf '%s' "$1" | tr -cd 'A-Za-z0-9'; }
a=$(n '[data-wsnew="file"]'); b=$(n 'button[data-wsnew=file]'); c=$(n 'div.ws-row')
case "$b" in *"$a"*) r1=yes ;; *) r1=no ;; esac
case "$c" in *"$a"*) r2=yes ;; *) r2=no ;; esac
echo "$r1/$r2"
EOS
MATCHES=$(bash "$CMPSH" 2>&1); rm -f "$CMPSH"
if [ "$MATCHES" = "yes/no" ]; then pass "the same selector spelled with and without quotes is a match, and a different element is not"
else fail "the selector comparison does not tell a quoting difference from a different element ($MATCHES)"; fi
[ -n "$(grep 'unreached "$_tbeh"' "$SCRIPT")" ] && pass "a control that is not on the screen marks its behaviour unreached instead of tapping blind"


# EVERY CONTROL THE GATE TAPS EXISTS IN THE PAGE THE BUILD PACKS.
# A tap addressed by an id or an attribute the page does not carry is the fault that has cost the most tonight: run
# 52043854361 tapped five controls on a screen that did not have them and wrote the result down as six product
# failures, and the door's fields were typed at numbers that had moved. The page read here is the one build-apk.sh
# composes into assets and the APK carries - not a source module - because a check against the wrong file is the
# defect it exists to catch. So: if the page is missing, or older than the source it is composed from, the case says
# so rather than passing on a copy.
PAGE="$HERE/../../alhayat-room-android-src/app/src/main/assets/app.html"
PAGE_SRC="$HERE/../../alhayat-room/app"
if [ ! -f "$PAGE" ]; then
  echo "COULD-NOT-RUN: no packed page at $PAGE, so whether the gate's controls exist in it was never checked"
  CR=1
elif [ -f "$PAGE_SRC/workspace.js" ] && grep -q 'data-wsnew=' "$PAGE_SRC/workspace.js" && ! grep -q 'data-wsnew=' "$PAGE"; then
  echo "COULD-NOT-RUN: $PAGE is older than $PAGE_SRC/workspace.js - the source carries data-wsnew= and the page does not - so it is not the page a build would pack, and nothing is claimed about it"
  CR=1
else
  MISSING=$(python3 - "$SCRIPT" "$PAGE" <<'MZ4Q'
import re, sys
script = open(sys.argv[1], encoding="utf-8").read()
page = open(sys.argv[2], encoding="utf-8", errors="replace").read()
# comment lines are prose, not taps; a usage comment must not become an argument
body = "\n".join(re.sub(r"\s+#.*$", "", l) for l in script.splitlines() if not l.lstrip().startswith("#"))
args = []
for m in re.finditer(r"tap_id(?:_optional)?\s+(?:'([^']*)'|\"([^\"]*)\"|([^\s;|]+))", body):
    a = (m.group(1) or m.group(2) or m.group(3) or "").strip()
    if a:
        args.append(a)
missing, seen = [], set()
for a in args:
    if a in seen:
        continue
    seen.add(a)
    if a.startswith("#"):
        ok = ('id="%s"' % a[1:]) in page
    elif a.startswith("["):
        m = re.match(r"\[([A-Za-z0-9_-]+)(?:=[\"']?([^\"']*)[\"']?)?\]", a)
        if not m:
            missing.append(a + " (a selector this check cannot read)")
            continue
        attr, val = m.group(1), m.group(2)
        ok = (attr + "=") in page if val is None else ('%s="%s"' % (attr, val)) in page
    else:
        ok = ('id="%s"' % a) in page
    if not ok:
        missing.append(a)
# an id read through page-eval's own expression is a control the gate aims at, so it is checked the same way
for tid in sorted(set(re.findall(r"getElementById\(\\?['\"]([A-Za-z0-9_]+)\\?['\"]\)", body))):
    if ('id="%s"' % tid) not in page:
        missing.append("getElementById(%s)" % tid)
print(" ".join(missing))
MZ4Q
)
  if [ -n "$MISSING" ]; then
    fail "the gate aims at controls the packed page does not carry: $MISSING"
  else
    pass "every id and every data- attribute the gate taps exists in the packed page ($(wc -c < "$PAGE") bytes, $PAGE)"
  fi
fi

# 21. A FRAME AFTER A TAP IS ONLY EVIDENCE IF IT WAS TAKEN AFTER THE TAP. Run 52074724905 tapped [data-wsnew="file"] at the
# point the page itself named and the next control read "not on the screen" with no frame in between, so "the product ignored
# the tap" and "the tap opened something else" were the same evidence. The gate now keeps a frame before and after every tap
# and compares their bytes. The comparator gets its own planted cases here, built in this test and never read from the
# machine: two identical frames must come back unchanged, two different frames changed, and a missing frame must be a
# could-not-run rather than "unchanged" - which is the answer a comparator that quietly skips a missing file would give.
FRAMES="$HERE/frames-differ.sh"
if [ ! -f "$FRAMES" ]; then
  echo "COULD-NOT-RUN: $FRAMES is missing, so whether the frames are fresh cannot be tested"
  CR=$((CR + 1))
else
  FT=$(mktemp -d)
  printf 'first frame\n' > "$FT/a.png"
  printf 'second frame\n' > "$FT/b.png"
  : > "$FT/empty.png"
  O1=$(sh "$FRAMES" "$FT/a.png" "$FT/a.png" 2>&1); E1=$?
  O2=$(sh "$FRAMES" "$FT/a.png" "$FT/b.png" 2>&1); E2=$?
  O3=$(sh "$FRAMES" "$FT/a.png" "$FT/nosuch.png" 2>&1); E3=$?
  O4=$(sh "$FRAMES" "$FT/a.png" "$FT/empty.png" 2>&1); E4=$?
  if [ "$O1" = "unchanged" ] && [ "$E1" -eq 0 ] && [ "$O2" = "changed" ] && [ "$E2" -eq 0 ]; then
    pass "two identical frames read unchanged and two different frames read changed"
  else
    fail "the frame comparator does not separate identical from different frames (identical: '$O1' exit $E1, different: '$O2' exit $E2)"
  fi
  if [ "$E3" -eq 3 ] && [ "$E4" -eq 3 ] && [ "${O3#COULD-NOT-RUN}" != "$O3" ] && [ "${O4#COULD-NOT-RUN}" != "$O4" ]; then
    pass "a missing or empty frame is a could-not-run, not an unchanged screen"
  else
    fail "a missing or empty frame was not reported as a could-not-run (missing: '$O3' exit $E3, empty: '$O4' exit $E4)"
  fi
  rm -rf "$FT"
  # the call site, so the comparator cannot sit in the tree unused while the taps go unframed
  if grep -q 'frames-differ.sh "out/ctrl-\$_tslug.before.png" "out/ctrl-\$_tslug.tap.png"' "$SCRIPT"; then
    pass "every control the gate taps compares the frame before it with the frame after it"
  else
    fail "the gate no longer compares a frame before and after the tap, so a tap's picture is assumed rather than taken"
  fi
  if grep -q '_data_wsfiles__1__)' "$SCRIPT" && grep -q 'NOT FRESH' "$SCRIPT"; then
    pass "the files toggle, whose tap is known to open the column, must come back changed or the run says the frames are not fresh"
  else
    fail "nothing asserts that a tap known to change the screen changed it, so a stale frame would read as a product that did nothing"
  fi
  if grep -q 'STALE_FRAMES' "$SCRIPT" && grep -q 'THE FRAMES ARE NOT FRESH' "$SCRIPT"; then
    pass "the summary carries the not-fresh finding, so a stale frame cannot end as a quiet pass"
  else
    fail "the summary does not carry the not-fresh finding"
  fi
fi

# 22. A LABEL WRITTEN FROM THE INTENT DRIFTS FROM THE PROBE. The obstruction path printed "naming row present after a
# human tap: yes" while its probe asked for [data-wsnew] - the new-file button - so "yes" meant the files column had
# opened. That line was read as a product fact about the naming row in run 33's log. The label is now built from the
# selector the probe actually used, so the two cannot disagree. This case turns red if the old wording comes back.
# The case reads the print statement, not the prose: the file's own note quotes the old wording to explain why it went,
# and a check that cannot tell a comment from a line of code would go red on its own explanation.
if grep -qE 'print\("naming row present after a human tap' "$SCRIPT"; then
  fail "the obstruction line is labelled from what the step hoped to prove again, not from the selector it asked for"
else
  pass "the obstruction line is labelled from the selector the probe asked for, not from the naming row it hoped to find"
fi
if grep -q "present after the tap" "$SCRIPT" && grep -q "_tprobe=" "$SCRIPT"; then
  pass "the probe is one named selector and its own words are printed beside its answer"
else
  fail "the probe's label is not built from the selector it uses"
fi

# A CONTINUATION THAT LANDS ON A COMMENT IS A COMMAND THAT SILENTLY LOSES ITS ARGUMENTS.
# Run 52074724905's after-tap files were never written: a line ending in a backslash was followed by a comment, bash
# ended the comment at the newline, the command kept only its first line, and the --expr that followed ran as a
# command of its own and failed into "|| true". Nothing said so, and three files that did not exist were read as
# three identical null answers. This reads every line of the script and refuses that shape.
CC=$(awk 'prev ~ /\\$/ && $0 ~ /^[[:space:]]*#/ {printf "%d ", NR-1} {prev=$0}' "$SCRIPT")
if [ -z "$CC" ]; then pass "no command is continued onto a comment line"
else fail "a line ends in a backslash and the next line is a comment, so that command loses its arguments: line(s) $CC"; fi

# A FOLDER'S PATH CARRIES A SLASH AND THE NAME HE TYPED DOES NOT.
# Measured in a browser on the real page on 2026-12-27, driving the app's own controls: pressing the new-folder control
# with "notes" typed makes the list read ["notes/","main.js","notes.txt"], because addDir stores {p:"notes/",d:1} and
# buildTree builds a dir's path as parts.join("/") + "/". A fixed-line compare of the typed name against the drawn path
# reported the one behaviour that worked as a failure on every run that created a folder. The planted cases run the
# shipped function against that list: the folder must come back works; a name that is genuinely absent must still come
# back fails; a look-alike folder must not match; and one that was already there must still come back could-not-run.
# Proved by hand: with the trailing-slash compare removed, the first case goes red and the other three stay green.
WVFN=$(awk '/^  ws_verdict\(\) *\{/{f=1} f{print} f&&/^  \}/{exit}' "$SCRIPT")
if [ -z "$WVFN" ]; then
  fail "the workspace-list verdict could not be extracted from $SCRIPT, so whether a folder's path matches the typed name is unknown"
else
  OUT=$(bash -c 'unmeasured() { return 1; }; verdict() { echo "$1=$2"; }; '"$WVFN"'; WS_BEFORE="main.js"; WS_AFTER=$'"'"'notes/\nmain.js\nnotes.txt'"'"'; ws_verdict folder "notes"' 2>&1)
  if [ "$OUT" = "folder=works" ]; then pass "a folder the page draws with a trailing slash matches the name that was typed for it"
  else fail "a folder the page created and draws was not read as created (verdict was: $OUT)"; fi
  OUT=$(bash -c 'unmeasured() { return 1; }; verdict() { echo "$1=$2"; }; '"$WVFN"'; WS_BEFORE="main.js"; WS_AFTER=$'"'"'notes/\nmain.js\nnotes.txt'"'"'; ws_verdict file "share-notes.txt"' 2>&1)
  if [ "$OUT" = "file=fails" ]; then pass "a file that is not in the list is still a failure, so the folder fix is not a blanket pass"
  else fail "a file that is absent from the list did not come back fails (verdict was: $OUT)"; fi
  OUT=$(bash -c 'unmeasured() { return 1; }; verdict() { echo "$1=$2"; }; '"$WVFN"'; WS_BEFORE="main.js"; WS_AFTER=$'"'"'notes2/\nmain.js'"'"'; ws_verdict folder "notes"' 2>&1)
  if [ "$OUT" = "folder=fails" ]; then pass "a look-alike folder (notes2/) does not satisfy the name notes"
  else fail "a different folder satisfied the typed name (verdict was: $OUT)"; fi
  OUT=$(bash -c 'unmeasured() { return 1; }; verdict() { echo "$1=$2"; }; '"$WVFN"'; WS_BEFORE=$'"'"'notes/'"'"'; WS_AFTER=$'"'"'notes/\nmain.js'"'"'; ws_verdict folder "notes"' 2>&1)
  if [ "$OUT" = "folder=could-not-run" ]; then pass "a folder that was already there is still could-not-run, not works"
  else fail "a folder that existed before the create was reported as created (verdict was: $OUT)"; fi
fi
# A PHOTO IS JUDGED ON WHAT THE APP KEEPS, NOT ON A FILE IT NEVER WRITES.
# The photo verdict used to look for a new .jpg in /sdcard/DCIM/Camera. This app writes nothing there: setPic
# (app.js:747-753) stores a 144px JPEG data URL in localStorage 'ah.pic' and posts it to the room, and the picture card
# draws it. So the verdict could not pass on a photo that worked, and the control it waited on (#camCancel) is destroyed
# by the shot itself (shootPhoto -> closeCamera -> render). The four planted cases run the shipped judgment over a stub
# out/photo-pic.raw: a stored JPEG the card draws, a store with no JPEG, no answer at all, and an answer with no card.
# Proved by hand: put the DCIM grep back and the fourth line below goes red while the other three stay green.
PV=$(awk '/^  # >>> photo-verdict/{f=1;next} f&&/^  # <<< photo-verdict/{exit} f{print}' "$SCRIPT")
if [ -z "$PV" ]; then
  fail "the photo verdict could not be extracted from $SCRIPT, so whether a photo that worked can be reported is unknown"
else
  photo_case() {  # photo_case <raw file contents or ""> <expected verdict>
    d=$(mktemp -d); mkdir -p "$d/out"
    [ -n "$1" ] && printf '%s\n' "$1" > "$d/out/photo-pic.raw"
    ( cd "$d" && bash -c 'unmeasured() { return 1; }; verdict() { echo "$1=$2"; }; '"$PV"'; ' 2>&1 )
    rm -rf "$d"
  }
  OUT=$(photo_case '{"ok": true, "what": "expr", "value": {"len": 8000, "card": {"w": 72, "h": 72}}}')
  if [ "$OUT" = "photo=works" ]; then pass "a stored JPEG that the picture card draws is a photo that worked"
  else fail "a photo the app stored and drew was not read as works (verdict was: $OUT)"; fi
  OUT=$(photo_case '{"ok": true, "what": "expr", "value": null}')
  if [ "$OUT" = "photo=fails" ]; then pass "a shutter that left no JPEG in the app's own store is still a failure"
  else fail "a shot that stored nothing did not come back fails (verdict was: $OUT)"; fi
  OUT=$(photo_case '{"ok": false, "what": "expr", "error": "the page threw"}')
  if [ "$OUT" = "photo=could-not-run" ]; then pass "an expression that failed to run is could-not-run, not a failed photo"
  else fail "a failed expression was read as a product verdict (verdict was: $OUT)"; fi
  OUT=$(photo_case '')
  if [ "$OUT" = "photo=could-not-run" ]; then pass "no answer from the page is could-not-run, not a failed photo"
  else fail "a missing answer was read as something other than could-not-run (verdict was: $OUT)"; fi
  OUT=$(photo_case '{"ok": true, "what": "expr", "value": {"len": 8000, "card": {"w": 0, "h": 0}}}')
  if [ "$OUT" = "photo=could-not-run" ]; then pass "a stored JPEG the card does not draw is could-not-run, not works"
  else fail "a picture that was never on the screen was reported as works (verdict was: $OUT)"; fi
fi
grep -q 'DCIM/Camera after the shot' "$SCRIPT" && fail "the photo verdict still looks for a .jpg in DCIM, which this app never writes" \
  || pass "the photo verdict reads the app's own store and no longer looks for a file the app never writes"
grep -q 'tap_id camCancel photo ' "$SCRIPT" && fail "the cancel is still tapped under the photo behaviour's own name, so a successful shot marks it unreached" \
  || pass "the cancel that a successful shot destroys cannot mark the photo unreached"

# A ROOM CONTROL TAPPED FROM THE SETTINGS SCREEN IS A MISS WITH THE PRODUCT'S NAME ON IT.
# #startShare and #micBtn are drawn by viewRoom (app.js:1457-1459) and nowhere else. The gate hashed to settings for the
# camera and the photo and never came back, then tapped the share and the mic there and filed both behaviours as
# unreached. The script must hash back to the room, read the route back, and only then tap - and it must not tap a room
# control anywhere between the settings hash and that return.
SET_LINE=$(grep -n 'page-eval.py --hash settings' "$SCRIPT" | head -1 | cut -d: -f1)
ROOM_LINE=$(grep -n 'page-eval.py --hash room' "$SCRIPT" | head -1 | cut -d: -f1)
SHARE_LINE=$(grep -n 'tap_id startShare' "$SCRIPT" | head -1 | cut -d: -f1)
MIC6_LINE=$(grep -n 'tap_id micBtn microphone 6' "$SCRIPT" | head -1 | cut -d: -f1)
if [ -z "$ROOM_LINE" ]; then
  fail "the script never hashes back to the room, so the share and mic controls are tapped on the settings screen"
elif ! grep -q 'case "$ROOM_BACK" in' "$SCRIPT"; then
  fail "the room route is set and never read back, so a page that did not go there is not refused"
elif [ -n "$SHARE_LINE" ] && [ "$ROOM_LINE" -gt "$SHARE_LINE" ]; then
  fail "the share control is tapped (line $SHARE_LINE) before the room route is set (line $ROOM_LINE)"
elif [ -n "$MIC6_LINE" ] && [ "$ROOM_LINE" -gt "$MIC6_LINE" ]; then
  fail "the mic is tapped for behaviour 6 (line $MIC6_LINE) before the room route is set (line $ROOM_LINE)"
elif [ -n "$SET_LINE" ] && [ "$(awk -v a="$SET_LINE" -v b="$ROOM_LINE" 'NR>a && NR<b && /tap_id (micBtn|startShare|stopShare)/ {c++} END{print c+0}' "$SCRIPT")" -gt 0 ]; then
  fail "a room control is tapped between the settings hash and the return to the room, where it does not exist"
else
  pass "the share and mic controls are tapped in the room, after the route is set and read back"
fi

# A FILE NAME IS NOT A PATH. The before/after list was `ls` over two directories, which prints a bare name per line
# plus a header line per directory; the recording verdict then ran stat on that bare name from adb's own working
# directory, where it does not exist, so a recording that worked read "0 bytes, header ". The list is now built by a
# loop that echoes the absolute path, and this case runs the shipped text against a planted tree: one file in, one
# absolute path out, no header.
CMD_LINE=$(grep -F 'for d in /sdcard/Movies/Al-Hayat /sdcard/DCIM/Camera; do for f in "$d"/*; do [ -e "$f" ] && echo "$f"; done; done' "$SCRIPT" | head -1)
if [ -z "$CMD_LINE" ]; then
  fail "the before/after file list is not built from absolute paths, so the recording verdict's stat reads a name that is not there"
else
  CMD=$(printf '%s\n' "$CMD_LINE" | sed "s/.*adb shell '\(.*\)' | tr -d.*/\1/")
  TB=$(mktemp -d); mkdir -p "$TB/Movies/Al-Hayat" "$TB/DCIM/Camera"; : > "$TB/Movies/Al-Hayat/rec.mp4"
  OUT=$(bash -c "${CMD//\/sdcard/$TB}" 2>/dev/null)
  rm -rf "$TB"
  case "$OUT" in
    */Movies/Al-Hayat/rec.mp4) pass "the before/after file list carries the absolute path, with no directory header" ;;
    *) fail "the before/after file list answered '$OUT' for one recording, so a verdict would look for it in the wrong place" ;;
  esac
fi
grep -q "ls /sdcard/Movies/Al-Hayat" "$SCRIPT" && fail "a file list is still built with ls, which prints bare names and directory headers" \
  || pass "no file list is built with ls"

# THE RECORDING CONSENT DIALOG IS NOT A PERMISSION DIALOG, AND THE PRESS HAS TO LAND ON IT.
# Run 52081643432's own dump: a com.android.systemui AlertDialog titled through android:id/alertTitle, buttons
# android:id/button3 "CANCEL" and android:id/button1 "START NOW". perm-dialog.py looks for permission_message, found no
# title, and exited 1 without pressing; the caller's "|| true" swallowed it, the dialog stayed up, and every tap after
# it - stopShare, both mic taps - landed on its backdrop. The planted cases run the shipped press block against that
# dump with a stub adb: it must tap button1's centre and report the dialog gone, must refuse when the dialog does not
# go away, and must refuse a systemui window that is not the recording consent.
PB=$(awk '/^  python3 - <<.PY. \| tee out\/5-consent.txt$/{f=1;next} f&&/^PY$/{exit} f{print}' "$SCRIPT")
if [ -z "$PB" ]; then
  fail "the recording consent press could not be extracted from $SCRIPT, so whether the dialog is ever pressed is unknown"
else
  consent_case() {  # consent_case <xml> <focus the device reports>
    d=$(mktemp -d); mkdir -p "$d/out" "$d/bin"
    printf '%s' "$1" > "$d/out/5-consent.xml"
    {
      echo '#!/bin/bash'
      echo 'if [ "$1" = shell ] && [ "$2" = input ] && [ "$3" = tap ]; then echo "TAP $4 $5" >> "'"$d"'/taps.txt"; exit 0; fi'
      echo 'if [ "$1" = shell ] && [ "$2" = dumpsys ]; then echo "  mCurrentFocus=Window{8f3c1 u0 '"$2"'"; exit 0; fi'
      echo 'exit 0'
    } > "$d/bin/adb"
    chmod +x "$d/bin/adb"
    printf '%s\n' "$PB" > "$d/block.py"
    OUT=$(cd "$d" && PATH="$d/bin:$PATH" python3 "$d/block.py" 2>&1); RC=$?
    TAPPED=$(cat "$d/taps.txt" 2>/dev/null)
    rm -rf "$d"
    printf '%s|%s|%s' "$RC" "$OUT" "$TAPPED"
  }
  MEDIA='<hierarchy><node package="com.android.systemui" class="android.widget.TextView" resource-id="android:id/alertTitle" text="Start recording or casting with X?" bounds="[64,400][656,560]"/><node package="com.android.systemui" class="android.widget.Button" resource-id="android:id/button3" text="CANCEL" bounds="[80,960][240,1040]"/><node package="com.android.systemui" class="android.widget.Button" resource-id="android:id/button1" text="START NOW" bounds="[420,960][640,1040]"/></hierarchy>'
  R=$(consent_case "$MEDIA" "com.alhayat.room/com.datum.alhayat.MainActivity")
  case "$R" in
    0*"the dialog is gone"*"TAP 530 1000"*) pass "the recording consent dialog is pressed on its own button and the press is confirmed by focus" ;;
    *) fail "the consent dialog was not pressed where its button is (rc|out|taps: $R)" ;;
  esac
  R=$(consent_case "$MEDIA" "com.android.systemui/com.android.systemui.media.MediaProjectionPermissionActivity")
  case "$R" in
    1*"did not go away"*) pass "a consent dialog that survives its own button is a refusal, not a recording" ;;
    *) fail "a dialog that stayed up was not refused (rc|out|taps: $R)" ;;
  esac
  R=$(consent_case '<hierarchy><node package="com.android.systemui" resource-id="android:id/alertTitle" text="System UI is not responding" bounds="[0,0][10,10]"/></hierarchy>' "com.alhayat.room/x")
  case "$R" in
    1*"not the recording consent dialog"*) pass "a systemui window that is not the recording consent is refused by name" ;;
    *) fail "an unrelated systemui dialog was treated as the consent dialog (rc|out|taps: $R)" ;;
  esac
fi
# AND THE PAGE CANNOT SEE A NATIVE WINDOW, SO THE APP HAS TO BE IN FRONT BEFORE A TAP. The gate reads the focused
# window before every tap and refuses by name when it is not the app; without this the mic taps went into the consent
# dialog's backdrop while the page still answered that #micBtn was at that point.
grep -q 'mCurrentFocus' "$SCRIPT" && grep -q '\*alhayat\*)' "$SCRIPT" \
  && pass "every tap checks that the app is the window with focus before it taps" \
  || fail "a tap does not check which window has focus, so a native dialog can eat it while the page says the control is there"

# A MICROPHONE THAT IS REFUSED IS NOT A MICROPHONE THAT WAS NEVER ASKED. Run 52085173380 reported "the mic never
# reported on and off" for a refusal the app had already decided: the WebView logged "Requires MODIFY_AUDIO_SETTINGS
# and RECORD_AUDIO. No audio device will be available for recording", because the manifest declared RECORD_AUDIO and not
# MODIFY_AUDIO_SETTINGS. The manifest is generated from permissions.json, so the permission is asserted there, and the
# verdict must quote the app's own refusal when the app writes one.
if grep -q 'MODIFY_AUDIO_SETTINGS' "$HERE/../../alhayat-room-android-src/permissions.json" 2>/dev/null; then
  pass "the product declares MODIFY_AUDIO_SETTINGS, without which the WebView refuses the microphone and says nothing the page can see"
else
  fail "the product declares no MODIFY_AUDIO_SETTINGS, so the WebView refuses the microphone with 'No audio device will be available for recording'"
fi
grep -q 'AlHayatMic: fail' "$SCRIPT" && pass "a refused microphone is quoted from the app's own line, not read as a control that was never reached" \
  || fail "the microphone verdict does not read the app's own refusal line, so a refusal and a missed tap read the same"

echo "six-behaviours self-test: $PASSED passed, $FAILED failed"
[ "$FAILED" -eq 0 ] || exit 1
[ "${CR:-0}" -eq 0 ] || { echo "the self-test measured everything except the packed page, so this is a could-not-run rather than a pass"; exit 3; }
exit 0
