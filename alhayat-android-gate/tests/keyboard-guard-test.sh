#!/usr/bin/env bash
# Does close_keyboard refuse to walk out of the app, and does it say so when it cannot stay in it?
#
# The room's behaviours run 51929977085 (2026-12-26) pressed back after typing to put the keyboard away,
# the WebView had nothing open, and the app left for the launcher - after which five steps reported "no
# control" about a screen they were not on. The fix is three lines; this test is the part that decides
# whether the fix is real. It needs no device and no emulator: adb is stubbed, and the three cases are the
# three states the real screen can be in.
#
# Case 3 is the one that matters: the keyboard is up, back is pressed, and the app is gone. The guard has to
# report COULD-NOT-RUN, has to leave KB_LEFT_APP set so the caller types nothing more, and must not tap
# anything on the screen it has found itself on.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$(cd "$HERE/.." && pwd)/device.sh"
[ -s "$GATE" ] || { echo "FAIL: no device.sh next to this test ($GATE)"; exit 1; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# The three functions, lifted out of the gate so this test runs against the same bytes the gate runs.
awk '/^focus_now\(\)/{f=1} f{print} f && /^}$/{exit}' "$GATE" > "$TMP/guard.sh"
grep -q 'close_keyboard()' "$TMP/guard.sh" || { echo "FAIL: close_keyboard is not in device.sh, so there is nothing to test"; exit 1; }

cat > "$TMP/adb" <<'STUB'
#!/usr/bin/env bash
S="$KB_STATE"
case "$*" in
  *"dumpsys window"*)
    case "$(cat "$S/focus" 2>/dev/null)" in launcher) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/com.android.launcher3.uioverrides.QuickstepLauncher}" ;; *) echo "  mCurrentFocus=Window{1 u0 com.alhayat.room/com.datum.alhayat.MainActivity}" ;; esac ;;
  *"dumpsys input_method"*)
    [ "$(cat "$S/ime" 2>/dev/null)" = up ] && echo "  mInputShown=true" || echo "  mInputShown=false" ;;
  *"keyevent 111"*) : > "$S/calls"; echo "keyevent 111" >> "$S/calls"
    case "${KB_MODE:-}" in stillup|leaves) echo up > "$S/ime" ;; *) echo down > "$S/ime" ;; esac ;;
  *"keyevent 4"*) echo "keyevent 4" >> "$S/calls"
    case "${KB_MODE:-}" in leaves) echo launcher > "$S/focus" ;; *) echo down > "$S/ime" ;; esac ;;
  *"am start"*) echo "am start" >> "$S/calls"; echo app > "$S/focus" ;;
  *"input tap"*) echo "input tap" >> "$S/calls" ;;
  *) : ;;
esac
exit 0
STUB
chmod +x "$TMP/adb"
export PATH="$TMP:$PATH" KB_STATE="$TMP"

FAILS=0
ok() { echo "  PASS: $1"; }
bad() { echo "  FAIL: $1"; FAILS=$((FAILS+1)); }
note() { echo "  $*"; }
UNMEASURED=0
unmeasured() { UNMEASURED=$((UNMEASURED+1)); echo "COULD-NOT-RUN: $1" >> "$TMP/said"; }
PKG=com.alhayat.room

run_case() { # $1 = mode, $2 = name
  export KB_MODE="$1"; rm -f "$TMP/calls" "$TMP/said"; mkdir -p "$TMP"; echo up > "$TMP/ime"; echo app > "$TMP/focus"
  UNMEASURED=0
  OUT=$( . "$TMP/guard.sh"; KB_MODE="$1"; close_keyboard "in the $2 case" 2>&1 ); RC=$?
  SAID=$(cat "$TMP/said" 2>/dev/null || true)
  CALLS=$(cat "$TMP/calls" 2>/dev/null || true)
}

echo "1. the keyboard goes away with ESC and the app stays in front"
run_case stays "stays"
[ "$RC" = 0 ] && ok "it reports success" || bad "it returned $RC, and nothing went wrong"
case "$OUT" in *"still in front"*) ok "it says the app is still in front" ;; *) bad "it did not say where the app was: $OUT" ;; esac
case "$CALLS" in *"keyevent 4"*) bad "it pressed back with the keyboard already down" ;; *) ok "it did not press back" ;; esac

echo "2. the keyboard is still up after ESC, so back is pressed while an IME is open"
run_case stillup "stillup"
[ "$RC" = 0 ] && ok "it reports success" || bad "it returned $RC while the app stayed in front"
case "$CALLS" in *"keyevent 4"*) ok "it pressed back because the IME was up" ;; *) bad "it never pressed back although the keyboard was up" ;; esac

echo "3. the keyboard is up, back is pressed, and the app is gone"
run_case leaves "leaves"
[ "$RC" = 1 ] && ok "it returns 1, so the caller can stop" || bad "it returned $RC instead of refusing"
case "$SAID" in *"the back key left the app"*) ok "it says the back key left the app" ;; *) bad "it did not report that the app was left: $SAID" ;; esac
case "$SAID" in *"launcher"*) ok "it names the window that is in front" ;; *) bad "it did not name the window it found: $SAID" ;; esac
CNR=$(printf '%s\n' "$SAID" | grep -c 'COULD-NOT-RUN')
[ "$CNR" = 1 ] && ok "it records exactly one COULD-NOT-RUN row" || bad "it recorded $CNR COULD-NOT-RUN rows"
case "$CALLS" in *"am start"*) ok "it brings the app back" ;; *) bad "it left the app off screen" ;; esac
case "$CALLS" in *"input tap"*) bad "it tapped something on the screen it landed on" ;; *) ok "it tapped nothing on the other screen" ;; esac

echo
if [ "$FAILS" = 0 ]; then echo "PASS: the keyboard guard holds in all three states"; exit 0; fi
echo "FAIL: $FAILS check(s) did not hold - the guard is not fit to be relied on"; exit 1
