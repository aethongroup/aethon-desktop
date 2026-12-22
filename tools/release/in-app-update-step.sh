#!/usr/bin/env bash
# The emulator step for the in-app update workflow, in a file because the runner action executes each line of
# its `script:` as its own sh -c - a multi-line block is split and the first line alone is a syntax error.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

# The verdict, in one place, so it can be proved without a device. Three outcomes and they are different
# findings: the version moved to what was asked for (PASS), the version moved to something else (FAIL - the
# updater ran and landed wrong), or the version never moved at all (COULD-NOT-RUN - the updater was never
# driven, which is a tap that missed or a row that was never there, and is not a red against the app).
prove_verdict() {  # <before> <after> <newer>
  local before="$1" after="$2" newer="$3"
  if [ -z "$after" ]; then
    # A read that produced nothing is not a version that did not move: the second is a fact about the
    # updater and the first is a fact about this harness. They end differently.
    echo "COULD-NOT-RUN: the installed version could not be read after the run, so the outcome was not measured"; return 3
  fi
  if [ -z "$newer" ]; then
    echo "COULD-NOT-RUN: no newer_version was given, so nothing was asserted about the outcome"; return 3
  fi
  if [ "$after" = "$newer" ]; then
    echo "PASS: the package went from ${before:-unknown} to $newer from inside the app"; return 0
  fi
  if [ -n "$before" ] && [ "$after" = "$before" ]; then
    echo "COULD-NOT-RUN: the package still reads ${after} - the version never moved, so no stage of the updater ran."
    echo "  Read the frames in ev/: a tap that missed looks the same as a row that was never there."
    return 3
  fi
  echo "FAIL: the package reads ${after:-unread} after driving the updater, not $newer, having started at ${before:-unknown}"
  return 1
}

self_test() {
  local ok=0 total=0
  case_run() {  # <name> <want> <before> <after> <newer>
    local name="$1" want="$2" got
    prove_verdict "$3" "$4" "$5" >/dev/null 2>&1
    got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; fi
  }
  case_run "the version moved to the newer one"              0 2.6.13 2.7.4 2.7.4
  case_run "the version never moved, so nothing was driven"  3 2.6.13 2.6.13 2.7.4
  case_run "the version moved to something else"             1 2.6.13 2.7.0 2.7.4
  case_run "no newer version was named"                      3 2.6.13 2.7.4 ""
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

MODE=${MODE:-}
if [ -z "$MODE" ]; then
  echo "COULD-NOT-RUN: MODE is not set, so which half of the proof to run was not chosen"; exit 3
fi
TAPS=${TAPS:-}
SETTLE=${SETTLE:-6}
NEWER=${NEWER:-}
OUT=ev
mkdir -p "$OUT"

# The WebView exposes one opaque node and no text by default, so a text tap cannot find anything. Chromium has
# a switch for exactly this: --force-renderer-accessibility makes the renderer build its accessibility tree even
# when no service asked for it, and then uiautomator sees the DOM instead of one NAF node. It is written here
# rather than in the shared renderer-flags script because it changes what every gate's tree dump contains, and
# that is a decision for the shared instrument, not a side effect of this workflow.
FLAGS="--force-renderer-accessibility"
if adb shell "printf '%s\n' $FLAGS > /data/local/tmp/webview-command-line" >/dev/null 2>&1; then
  echo "webview flags: $(adb shell 'cat /data/local/tmp/webview-command-line' 2>/dev/null | tr -d '\r') (ro.debuggable=$(adb shell getprop ro.debuggable 2>/dev/null | tr -d '\r'))"
else
  echo "webview flags: NOT WRITTEN - the device refused the command-line file, so the tree will be opaque"
fi

# Install-unknown-apps is granted by the harness, on the emulator, and the grant is printed so no report
# can claim a proven update without saying where the permission came from. Without it the chain stops at
# Android's own "Allow from this source" screen, which is where the 12 December discovery run ended, and
# the last mile - a version read back from the installed package, showing the app was replaced rather than
# that a screen was reached - stays unproven. It is a permission on a throwaway emulator, never on a
# person's phone, and every report that claims a proven update says so in those words.
#
# The tap that reaches that screen is a text tap, not a coordinate: the sheet's height moved between two
# runs on the same build (537,1625 landed on body text in one and 537,1329 on body text in the next), so a
# harness that taps pixels fails for reasons that have nothing to do with the app.
PKG=$(python3 tools/release/apk-manifest.py older.apk | awk '$1=="package"{print $2}')
# The refusal keeps its reason. On 12 December this line said only "the emulator refused the appops
# grant", with the error sent to /dev/null, so the run reported a wall without saying which one - the
# same shape as every other instrument that failed today without saying what it meant.
PERM_ERR=$(adb shell appops set "$PKG" REQUEST_INSTALL_PACKAGES allow 2>&1 | tr -d '\r' || true)
if [ -n "$PKG" ] && ! printf '%s' "$PERM_ERR" | grep -qi 'error\|exception\|denied'; then
  echo "install permission: granted REQUEST_INSTALL_PACKAGES to $PKG by the harness, on this emulator only - $(adb shell appops get "$PKG" REQUEST_INSTALL_PACKAGES 2>/dev/null | tr -d '\r')"
else
  echo "install permission: the appops grant did not take for '${PKG:-unknown}' - the emulator said: ${PERM_ERR:-nothing}"
  echo "install permission: the harness will tap 'Allow from this source' on the Settings screen instead, which is the same permission granted the way a person grants it"
fi

# The older build has to be able to update itself at all. Run 49351989930 installed 1.10.38, tapped Update,
# and read 1.10.38's own home screen - no update row anywhere, because 1.10.38 was built before any updater
# existed in it. The verdict called it "a tap that missed or a row that was never there", and both were
# wrong: the baseline was the thing that could not work. So the baseline is read before it is driven, and a
# baseline with no updater in it is refused in its own words rather than blamed on the tap.
if ! bash tools/release/apk-has-updater.sh older.apk; then
  mkdir -p "$OUT"
  printf '%s\n' "COULD-NOT-RUN: the older build carries no updater code, so no tap in it could ever move the version. Drive a build that carries the updater as the older one." | tee "$OUT/verdict.txt"
  exit 3
fi

ARGS=(--apk older.apk --out "$OUT" --settle "$SETTLE")
# Semicolons, not commas: a coordinate tap is written xy:537,315 and a comma-separated list would split it in
# two - which is exactly what the first attempt did (it tapped "xy:537" and then looked for the text "315").
IFS=';' read -r -a LIST <<< "$TAPS"
for t in "${LIST[@]:-}"; do
  t="$(printf '%s' "$t" | sed 's/^ *//; s/ *$//')"
  if [ -n "$t" ]; then
    case "$t" in
      xy:*) ARGS+=(--tap-xy "${t#xy:}") ;;
      key:*) ARGS+=(--tap-key "${t#key:}") ;;
      *) ARGS+=(--tap-text "$t") ;;
    esac
  fi
done

# The system's own account of what happened to the app's broadcasts and launches during the update. The
# update proof reads the installed version and the reopen line reads the resumed activity, and neither says
# WHY the app did or did not come back: whether Android delivered ACTION_MY_PACKAGE_REPLACED to the new build,
# and whether the launch the receiver asked for was started or refused. Android writes that to its own log, so
# the log is cleared here, before anything is installed, and read after. Read-only: nothing is changed on the
# device and nothing is published.
adb logcat -c 2>/dev/null || true

bash tools/release/in-app-update-discover.sh "${ARGS[@]}" 2>&1 | tee "$OUT/discover.log"
rc=${PIPESTATUS[0]}

mkdir -p "$OUT"
adb logcat -d -b all -v threadtime > "$OUT/logcat-all.txt" 2>/dev/null || echo "logcat could not be read" > "$OUT/logcat-all.txt"

if [ "$MODE" = "prove" ]; then
  # The proof half: the version after, read from the installed package rather than the app's own claim.
  PKG=$(python3 tools/release/apk-manifest.py older.apk | awk '$1=="package"{print $2}')
  AFTER=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | awk -F= '/versionName=/{print $2; exit}')
  echo "version after: ${AFTER:-unread}"

  BEFORE=$(python3 - <<'PY2'
import re
try:
    txt = open("ev/discover.log", encoding="utf-8", errors="replace").read()
except FileNotFoundError:
    txt = ""
m = re.search(r"installed versionName: (\S+)", txt)
print(m.group(1) if m else "")
PY2
)
  # The verdict goes to a file as well as to the log, because this script runs inside the emulator
  # action and that action does not pass on its exit code: on 2026-12-12 run 48986895847 this said
  # COULD-NOT-RUN with exit 3 and the job went green, so a run that measured nothing read as a pass.
  # The step after the action reads this file, and that step is what decides the job.
  prove_verdict "$BEFORE" "${AFTER:-}" "$NEWER" | tee "$OUT/verdict.txt"
  VRC=${PIPESTATUS[0]}

  # Does it come back on its own? The sheet tells the person "Updated. The app will reopen on its own", and
  # on run 49071621329 the screen at the end of the settle was the launcher - the version had moved, the
  # promise had not been checked. This polls the resumed activity for up to 90 seconds and writes what it
  # saw, in its own line, so the claim is either measured or named as not measured. It does not decide the
  # job: the version moving is the proof of the update, and this is a separate statement about the app.
  # The three-state reading lives in its own script so it can be tested without an emulator, and so the rule
  # about what "no" and "not measured" mean has one home: bash tools/release/reopen-verdict.sh --selftest
  REOPEN_LINE=$(bash "$(dirname "$0")/reopen-verdict.sh" "$PKG" "$OUT/verdict.txt" 45 2) \
    || REOPEN_LINE="reopen: not measured - the reader did not run, so whether the app came back is unknown"
  echo "$REOPEN_LINE"
  # What Android logged about this package's broadcasts and launches, as lines, not as a verdict: the first
  # run that carries this decides what a reader of them should look for, because the log's own wording is a
  # fact to read before it is a rule to write. The whole log is in ev/logcat-all.txt. Lines are cut to 220
  # characters; none of them carries a secret (system tags, component names, process ids).
  {
    echo "relaunch evidence for $PKG (system log, $(wc -l < "$OUT/logcat-all.txt" | tr -d ' ') lines read):"
    grep -aiE "$PKG|MY_PACKAGE_REPLACED|PACKAGE_REPLACED|background activity|Abort background|BAL_|ActivityStarter.*(Abort|block)|RelaunchReceiver|am_proc_start|am_new_intent|START u0" "$OUT/logcat-all.txt" \
      | grep -aiE "$PKG|PACKAGE_REPLACED|background activity|Abort background|BAL_" | cut -c1-220 | head -60
    echo "end of relaunch evidence"
  } | tee "$OUT/relaunch-evidence.txt"
  exit "$VRC"
fi
exit $rc
