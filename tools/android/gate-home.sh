#!/usr/bin/env bash
# The home-app chooser is not the app. One copy, for every product's device gate.
#
# Why this is shared rather than living in CORTEX's gate: on 2026-12-18 run 50333677740 failed every page row
# of the CORTEX full build with "the page never ran its own JS", and the gate's own evidence showed why -
# ev-perms/ui-open.xml read "Select a Home app / CORTEX Full / Pixel Launcher / Just once / Always". CORTEX
# declares android.intent.category.HOME on purpose (it is a kiosk), so on a fresh emulator with no default
# home there are two candidates and anything that presses HOME raises Android's chooser. The app never came
# forward, so the gate measured a dialog and called it a broken app.
#
# Every kiosk product in this fleet declares HOME, and every one of them will meet this the next time an
# emulator starts clean. A fix copied into each product's gate is a bug the next product is born with.
#
# Usage, sourced:
#   . tools/android/gate-home.sh
#   gate_home_settle <ev-dir>     # set the default home, read it back, refuse to continue if it did not take
#   gate_home_assert <dump.xml>   # fail when the chooser is on screen where the app is expected
#
# Or run directly, which is what a workflow uses to prove the helper itself:
#   bash tools/android/gate-home.sh --self-test
#
# The launcher is resolved from the device rather than assumed: a hardcoded component is the same defect as a
# hardcoded package name, one release cycle later.

GATE_HOME_LAUNCHER_DEFAULT="com.google.android.apps.nexuslauncher/com.google.android.apps.nexuslauncher.NexusLauncherActivity"

# The caller's adb, when it passes one: a gate that wraps adb (lucid uses adb_t for retries) exports ADB, and a
# helper that called bare adb would step around that wrapper without saying so.
# The activity Android would actually start for a HOME intent right now. Prints it, or nothing.
gate_home_resolved() {
  ${ADB:-adb} shell cmd package resolve-activity --brief -a android.intent.action.MAIN \
    -c android.intent.category.HOME 2>/dev/null | tr -d '\r' | tail -1
}

# True when what resolved is a chooser rather than a concrete home activity.
gate_home_is_chooser() {
  case "${1:-}" in
    *ResolverActivity*|*android/com.android.internal.app*|"") return 0 ;;
  esac
  return 1
}

gate_home_settle() {
  local ev="${1:-ev}"
  mkdir -p "$ev"
  local before; before=$(gate_home_resolved)
  printf 'home before: %s\n' "${before:-<nothing resolved>}" > "$ev/home.txt"
  # Set it only when the device does not already have a concrete default: overriding a device that is already
  # settled would hide the very state this helper exists to read.
  if gate_home_is_chooser "$before"; then
    ${ADB:-adb} shell cmd package set-home-activity "$GATE_HOME_LAUNCHER_DEFAULT" >/dev/null 2>&1 || true
  fi
  local after; after=$(gate_home_resolved)
  printf 'home after:  %s\n' "${after:-<nothing resolved>}" >> "$ev/home.txt"
  if gate_home_is_chooser "$after"; then
    # NOT a note. A run that could not settle the default home is a run whose next measurement is of a dialog,
    # and a measurement of a dialog reported as an app failing is the thing this file exists to stop.
    echo "FAIL: no default home could be settled - a HOME intent still resolves to '${after:-nothing}'. Anything that presses HOME raises Android's chooser, so the app cannot be the focused window and every row after this would be measuring a dialog."
    return 1
  fi
  echo "home: $after (read back from the device, not assumed from the set)"
  return 0
}

# The chooser on screen where the app should be. Called at the moment the gate expects the app in front.
gate_home_assert() {
  local dump="${1:?usage: gate_home_assert <dump.xml>}"
  if grep -q 'Select a Home app' "$dump" 2>/dev/null; then
    echo "FAIL: Android's 'Select a Home app' chooser is on screen where the app was expected to be focused, so what follows measures a dialog and not the app. This product declares android.intent.category.HOME; the gate must settle the default home before it measures anything."
    return 1
  fi
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  # The helper's own refusals, driven by planted inputs: the two cases that cost run 50333677740 an hour.
  bad=0
  tmp=$(mktemp -d)
  printf '<?xml version="1.0"?><hierarchy><node text="Select a Home app"/><node text="CORTEX Full"/><node text="Pixel Launcher"/></hierarchy>\n' > "$tmp/chooser.xml"
  printf '<?xml version="1.0"?><hierarchy><node text="CORTEX"/><node text="Settings"/></hierarchy>\n' > "$tmp/app.xml"
  if gate_home_assert "$tmp/chooser.xml" >/dev/null 2>&1; then echo "FAIL self-test: the chooser dump was accepted"; bad=1; else echo "PASS self-test: a chooser on screen is refused by name"; fi
  if gate_home_assert "$tmp/app.xml" >/dev/null 2>&1; then echo "PASS self-test: the app's own screen passes"; else echo "FAIL self-test: the app's own screen was refused"; bad=1; fi
  if gate_home_is_chooser "android/com.android.internal.app.ResolverActivity"; then echo "PASS self-test: a ResolverActivity resolution is a chooser"; else echo "FAIL self-test: ResolverActivity was not recognised"; bad=1; fi
  if gate_home_is_chooser "com.google.android.apps.nexuslauncher/.NexusLauncherActivity"; then echo "FAIL self-test: a concrete launcher was called a chooser"; bad=1; else echo "PASS self-test: a concrete launcher is not a chooser"; fi
  if gate_home_is_chooser ""; then echo "PASS self-test: nothing resolved is a chooser, not a home"; else echo "FAIL self-test: an empty resolution was accepted as a home"; bad=1; fi
  rm -rf "$tmp"
  [ "$bad" -eq 0 ] && echo "SELF-TEST PASS: 5 cases - the chooser is refused by name, the app's own screen passes, ResolverActivity counts as a chooser, a concrete launcher does not, and nothing-resolved is refused rather than assumed"
  exit "$bad"
fi
