#!/bin/sh
# How long from starting the app to its window being the one on screen.
#
# The gate "the app started but is not the window on screen" is a verdict, not a number: it cannot tell a
# slow boot from a broken one. On 2026-12-13 the console page became the app's page and the probe sat for
# 35 minutes where the previous build took 4, with "Skipped 44 frames" and 1518ms frames in the app's own
# log. A person feels that every time they open the app, so it is measured rather than inferred: one
# install, one start, and the elapsed time to the focused window, printed whether it arrives or not.
#
# The settle window is not widened anywhere: this reports, the gate still decides.
set -u
if [ "${1:-}" = "--self-test" ]; then
  # Each refusal in this file, fired once. The adb calls are stubbed, so the cases run anywhere.
  d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
  bad=0
  say() { printf '%s %s\n' "$1" "$2"; [ "$1" = FAIL ] && bad=1; return 0; }
  mkdir -p "$d/bin"
  # a device that never focuses: dumpsys prints another package forever
  cat > "$d/bin/adb" <<'EOF'
#!/bin/sh
case "$1" in
  install) exit 0 ;;
  uninstall|logcat|force-stop) exit 0 ;;
  shell)
    shift
    case "$1" in
      cmd) echo "app.sentrix/.MainActivity" ;;
      am) echo "Status: ok" ;;
      dumpsys) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/com.android.launcher3.Launcher}" ;;
    esac ;;
esac
exit 0
EOF
  chmod +x "$d/bin/adb"
  out=$(ADB="$d/bin/adb" sh "$0" "$d/missing.apk" app.sentrix 5 2>&1); rc=$?
  [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "CANNOT MEASURE: no APK" && say PASS "no APK refuses with CANNOT MEASURE and exit 3" || say FAIL "no APK: exit $rc, said $out"
  : > "$d/app.apk"
  out=$(ADB="$d/bin/adb" sh "$0" "$d/app.apk" app.sentrix 1 2>&1); rc=$?
  [ "$rc" = 1 ] && printf '%s' "$out" | grep -q "NEVER FOCUSED" && say PASS "a device that never focuses reports NEVER FOCUSED and exits 1" || say FAIL "never-focused: exit $rc, said $out"
  # a device that focuses on the second read
  cat > "$d/bin/adb2" <<'EOF'
#!/bin/sh
case "$1" in
  install) exit 0 ;;
  uninstall|logcat|force-stop) exit 0 ;;
  shell)
    shift
    case "$1" in
      cmd) echo "app.sentrix/.MainActivity" ;;
      am) echo "Status: ok" ;;
      dumpsys)
        n=$(cat "$D/f" 2>/dev/null || echo 0); echo $((n+1)) > "$D/f"
        if [ "$n" -ge 1 ]; then echo "  mCurrentFocus=Window{2 u0 app.sentrix/app.sentrix.MainActivity}"
        else echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/com.android.launcher3.Launcher}"; fi ;;
    esac ;;
esac
exit 0
EOF
  chmod +x "$d/bin/adb2"
  out=$(D="$d" ADB="$d/bin/adb2" sh "$0" "$d/app.apk" app.sentrix 5 2>&1); rc=$?
  [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "TIME-TO-FOCUS:" && say PASS "a device that focuses reports TIME-TO-FOCUS" || say FAIL "focusing device: exit $rc, said $out"
  [ "$bad" = 0 ] && echo "ident-start-timing self-test: the three outcomes are all reachable - no APK, never focused, focused"
  exit "$bad"
fi
APK=${1:?usage: ident-start-timing.sh <apk> [package] [seconds] | --self-test}
PKG=${2:-app.sentrix}
LIMIT=${3:-120}
ADB=${ADB:-adb}

[ -f "$APK" ] || { echo "CANNOT MEASURE: no APK at $APK"; exit 3; }
$ADB uninstall "$PKG" >/dev/null 2>&1 || true
if ! $ADB install -r "$APK" >/tmp/install.log 2>&1; then
  echo "CANNOT MEASURE: the install failed: $(tail -2 /tmp/install.log)"
  exit 3
fi
ACT=$($ADB shell cmd package resolve-activity --brief "$PKG" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { echo "CANNOT MEASURE: no launchable activity for $PKG"; exit 3; }
$ADB logcat -c >/dev/null 2>&1 || true

# Monotonic, not the wall clock: this number is the whole output of the script, and a clock step between
# the two readings turns a launch time into a negative or a wildly wrong one.
start=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
$ADB shell am start -W -n "$ACT" >/tmp/start.log 2>&1
waited=0
while [ "$waited" -lt $((LIMIT * 4)) ]; do
  focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r')
  if printf '%s' "$focus" | grep -q "$PKG"; then
    end=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
    printf 'TIME-TO-FOCUS: %.2fs (%s)\n' "$(awk -v a="$start" -v b="$end" 'BEGIN{printf "%.2f", (b-a)}')" "$focus"
    $ADB shell am force-stop "$PKG" >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 0.25
  waited=$((waited + 1))
done
end=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
printf 'NEVER FOCUSED within %ss (%.2fs elapsed); last focus: %s\n' "$LIMIT" "$(awk -v a="$start" -v b="$end" 'BEGIN{printf "%.2f", (b-a)}')" "${focus:-<none>}"
echo "--- am start said:"; sed -n '1,12p' /tmp/start.log
echo "--- the app's own lines since the start:"
$ADB logcat -d -v brief 2>/dev/null | grep -E "$PKG|SENTRIX|chromium|ANR|FATAL|Choreographer" | tail -40
exit 1
