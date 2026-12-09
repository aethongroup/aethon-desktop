#!/usr/bin/env bash
# The bound-service reader, tested against every dump shape that matters, each row planting the fault it
# is meant to catch. Run from the repo root: bash tests/lucid-a11y-bound.sh
#
# Row 1 is the live shape that broke the pair on 9 December: the image prints the service by its label,
# not by its package, and the old matcher in panel-midtask-gate.sh only knew the package. It printed its
# own success as "the system did not bind the service".
# Rows 5 and 6 are the ones a careless matcher passes: the service is enabled but not bound, and a
# different app is bound while LUCID is enabled. Both must read NOT bound, because a bound service is the
# only thing that means the system will hand the app a screen.
set -u
GATE=lucid-android-src/gate/a11y-bound.sh
if [ ! -f "$GATE" ]; then echo "FAIL: $GATE not found (run from the repo root)"; exit 1; fi
. "$GATE"

PASS=0
FAILS=0
row() { # want(bound|unbound) label dump
  local want="$1" label="$2" dump="$3" got
  if a11y_bound_ok "$dump"; then got=bound; else got=unbound; fi
  if [ "$got" = "$want" ]; then
    echo "ok   $label -> $got"
    PASS=$((PASS+1))
  else
    echo "FAIL $label -> $got, expected $want"
    FAILS=$((FAILS+1))
  fi
}

seg() { # label dump needle - the segment must contain the needle, brace-matched, not truncated
  local label="$1" dump="$2" needle="$3" s
  s=$(a11y_bound_segment "$dump")
  case "$s" in
    *"$needle"*) echo "ok   segment $label carries $needle"; PASS=$((PASS+1)) ;;
    *) echo "FAIL segment $label is $(printf '%q' "$s"), which does not carry $needle"; FAILS=$((FAILS+1)) ;;
  esac
}

LABEL_ONLY='Bound services:{Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], capabilities=33, eventTypes=TYPE_WINDOW_STATE_CHANGED, notificationTimeout=500, requestA11yBtn=false]}'
NESTED='Bound services:{Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], capabilities=33, eventTypes=TYPE_WINDOW_STATE_CHANGED, notificationTimeout=500, requestA11yBtn=false, componentName=ComponentInfo{com.aethon.lucid/com.aethon.lucid.control.LucidControlService}]}'
EMPTY='Bound services:{}'
ENABLED_ONLY='Enabled services:Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], capabilities=33] Bound services:{}'
OTHER_BOUND='Enabled services:Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC]] Bound services:{Service[label=TalkBack, feedbackType[FEEDBACK_GENERIC], capabilities=1, componentName=ComponentInfo{com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService}]}'
MULTILINE='accessibility_enabled=1
Enabled services:Service[label=LUCID phone control]
Bound services:{Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC],
  capabilities=33, eventTypes=TYPE_WINDOW_STATE_CHANGED]}'
NO_SECTION='accessibility_enabled=1 Enabled services:Service[label=LUCID phone control]'

row bound   "label spelling (the live shape)"        "$LABEL_ONLY"
row bound   "label spelling, nested ComponentInfo"   "$NESTED"
row bound   "section split across lines"             "$MULTILINE"
row unbound "Bound services:{} is empty"             "$EMPTY"
row unbound "enabled but not bound"                  "$ENABLED_ONLY"
row unbound "another app is bound, LUCID only enabled" "$OTHER_BOUND"
row unbound "no Bound services section at all"       "$NO_SECTION"
row unbound "empty dump"                             ""

seg "nested" "$NESTED" "LucidControlService"
seg "label"  "$LABEL_ONLY" "requestA11yBtn=false"
# The nested case must end at the section's own closing brace, with ComponentInfo's inner brace kept.
case "$(a11y_bound_segment "$NESTED")" in
  *'LucidControlService}]')
    echo "ok   segment ends at the section's brace, not ComponentInfo's"; PASS=$((PASS+1)) ;;
  *)
    echo "FAIL segment ends at the section's brace, not ComponentInfo's: $(printf '%q' "$(a11y_bound_segment "$NESTED")")"; FAILS=$((FAILS+1)) ;;
esac

echo
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS row(s) wrong ($PASS ok)"; exit 1; fi
echo "PASS: $PASS rows, both spellings bound, all four unbound shapes unbound"
