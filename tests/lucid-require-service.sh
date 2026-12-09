#!/usr/bin/env bash
# Both gates' bound-service checks, driven with fake dumps: green on both spellings the image uses, red on
# a service that is enabled but not bound, red when another app is the bound one, and red on an empty dump.
# Run from the repo root: bash tests/lucid-require-service.sh
#
# This is the test that would have caught 9 December. panel-midtask-gate.sh's check matched the package
# name only, the image printed the service by its label, and the pair run had to exit 3 with the panel
# never measured - a red that said "harness" while the harness was fine, produced by a matcher whose green
# nobody had ever seen. So each row here plants the fault, and the green rows go through the real
# functions the gates run, not through a copy of them.
set -u
CG=lucid-android-src/gate/control-gate.sh
PG=lucid-android-src/gate/panel-midtask-gate.sh
A11Y=lucid-android-src/gate/a11y-bound.sh
for f in "$CG" "$PG" "$A11Y"; do
  [ -f "$f" ] || { echo "FAIL: $f not found (run from the repo root)"; exit 1; }
done
. "$A11Y"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
# Pull one function out of a gate by its name, so the test runs the gate's own body.
extract() { # file funcname
  awk -v n="$1" '
    $0 ~ "^"n"\\(\\) \\{" {p=1}
    p {print}
    p && /^\}/ {exit}
  ' "$2"
}
extract require_service "$CG" > "$TMP/require_service.sh"
extract enable_phone_control "$PG" > "$TMP/enable_phone_control.sh"
for f in "$TMP/require_service.sh" "$TMP/enable_phone_control.sh"; do
  if [ ! -s "$f" ]; then echo "FAIL: could not extract $(basename "$f" .sh) from its gate"; exit 1; fi
  grep -q "a11y_bound_ok" "$f" || { echo "FAIL: $(basename "$f" .sh) does not ask the shared reader"; exit 1; }
done

PKG=com.aethon.lucid
SVC="$PKG/com.aethon.lucid.control.LucidControlService"
sleep() { :; }                     # the wait loops run 20 times; keep the test instant
adb_t() {                          # only dumpsys matters here
  case "$*" in
    *dumpsys*) printf '%s' "${FAKE_DUMP:-}" ;;
    *) : ;;
  esac
}
. "$TMP/require_service.sh"
. "$TMP/enable_phone_control.sh"

PASS=0
FAILS=0
LABEL_ONLY='Bound services:{Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], capabilities=33, eventTypes=TYPE_WINDOW_STATE_CHANGED, notificationTimeout=500, requestA11yBtn=false]}'
NESTED='Bound services:{Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], capabilities=33, componentName=ComponentInfo{com.aethon.lucid/com.aethon.lucid.control.LucidControlService}]}'
ENABLED_ONLY='Enabled services:Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC]] Bound services:{}'
OTHER_BOUND='Enabled services:Service[label=LUCID phone control] Bound services:{Service[label=TalkBack, feedbackType[FEEDBACK_GENERIC], componentName=ComponentInfo{com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService}]}'

check() { # gate want(0|1) label dump
  local gate="$1" want="$2" label="$3" dump="$4" rc out
  FAKE_DUMP="$dump"
  SERVICE_OK=1
  MEASURED=()
  HARNESS_FAILS=0
  # No command substitution here: it would run the gate's function in a subshell and the counters it keeps
  # (measured checks, harness faults) would never come back, which is how a green can look like zero work.
  if [ "$gate" = control ]; then
    require_service "a check" >"$TMP/out" 2>&1; rc=$?
  else
    enable_phone_control >"$TMP/out" 2>&1; rc=$?
  fi
  out=$(cat "$TMP/out")
  if [ "$rc" -ne "$want" ]; then
    echo "FAIL $gate: $label -> exit $rc, expected $want"; FAILS=$((FAILS+1)); return
  fi
  if [ "$want" -eq 0 ]; then
    # defaulted-input-ok: this harness assigns HARNESS_FAILS=0 itself at the top of every check, before the
    # gate function runs, so the fallback can never supply a value the check relies on.
    if [ "$gate" = control ] && { [ "${#MEASURED[@]}" -ne 1 ] || [ "${HARNESS_FAILS:-0}" -ne 0 ]; }; then
      echo "FAIL $gate: $label went green but counted ${#MEASURED[@]} measured and ${HARNESS_FAILS:-0} harness faults"; FAILS=$((FAILS+1)); return
    fi
    echo "ok   $gate: $label -> green"; PASS=$((PASS+1)); return
  fi
  # A red has to say why, and has to print the shape it saw.
  case "$out" in
    *"not bound"*|*"did not bind"*) ;;
    *) echo "FAIL $gate: $label went red without saying the service was not bound: $out"; FAILS=$((FAILS+1)); return ;;
  esac
  case "$out" in
    *"bound services"*) ;;
    *) echo "FAIL $gate: $label went red without printing the bound-services shape: $out"; FAILS=$((FAILS+1)); return ;;
  esac
  # defaulted-input-ok: same counter, assigned by this harness before the check ran; the gate function
  # increments it in place, so a missing value here would mean the harness never started the check.
  if [ "$gate" = control ] && [ "${HARNESS_FAILS:-0}" -ne 1 ]; then
    echo "FAIL control: $label went red but counted ${HARNESS_FAILS:-0} harness faults, expected 1"; FAILS=$((FAILS+1)); return
  fi
  echo "ok   $gate: $label -> red, and says so"; PASS=$((PASS+1))
}

for gate in control panel; do
  check "$gate" 0 "label spelling (the live shape)"   "$LABEL_ONLY"
  check "$gate" 0 "label spelling, nested braces"     "$NESTED"
  check "$gate" 1 "enabled but not bound"             "$ENABLED_ONLY"
  check "$gate" 1 "another app is the bound one"      "$OTHER_BOUND"
  check "$gate" 1 "empty dump"                        ""
done

echo
if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS row(s) wrong ($PASS ok)"; exit 1; fi
echo "PASS: $PASS rows across both gates, both spellings green, three unbound shapes red with the reason"
