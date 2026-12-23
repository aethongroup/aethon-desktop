#!/usr/bin/env bash
# ONE WAY TO START AN APP ON AN EMULATOR, FOR EVERY GATE IN THE FLEET.
#
# On 2026-12-23 two LUCID gate runs (51221978993, 51224257977) reported "the guest never brought the app to the
# front" and it read as a fact about the build. It was not: every launch in both runs had been refused by the
# system with "java.lang.IllegalStateException: Too early to start activity" (ActivityStarter$DefaultFactory),
# because the gate started the app before ActivityManagerService was ready to accept a start. Waiting for HOME
# to leave the SDK setup activity is not the same as the system being ready to start an activity.
#
# A survey the same night found twelve gate runners for eight products, twelve different files, and only one of
# them (STASH's) waiting for sys.boot_completed at all. Eight throw the launch output away entirely, so a
# refused start is silent and the gate goes on to measure whatever is on screen and report it as the product.
# That is why this file exists: the wait and the retry live here once, and a gate that starts an app uses it
# instead of writing its own.
#
# Usage - source it, then:
#   . gate-common/launch-app.sh
#   aethon_wait_for_boot 180 || { echo "NOT RUN: ..."; exit 78; }
#   aethon_launch "$PKG" "$PKG/.MainActivity" "$OUT/launch.txt"
#     -> 0 the app is in front, 1 it never came to the front, 2 the system refused every start
#
# Env: ADB (default adb), ADB_TIMEOUT (default 90), AETHON_LAUNCH_ATTEMPTS (3), AETHON_REFUSAL_WAITS (6),
#      AETHON_FOCUS_POLL_SECONDS (20), AETHON_BOOT_LIMIT_SECONDS (180).
#
# Self-test, which needs no device: bash gate-common/launch-app.sh --self-test
set -u
: "${ADB:=adb}"
: "${ADB_TIMEOUT:=90}"
: "${AETHON_LAUNCH_ATTEMPTS:=3}"
: "${AETHON_REFUSAL_WAITS:=6}"
: "${AETHON_FOCUS_POLL_SECONDS:=20}"
: "${AETHON_BOOT_LIMIT_SECONDS:=180}"

aethon_adb() { timeout "$ADB_TIMEOUT" "$ADB" "$@"; }
aethon_boot_completed() { [ "$(aethon_adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | tail -1)" = 1 ]; }
aethon_focus() { aethon_adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus' | head -1 | tr -d '\r'; }

# Wait for the system to be ready to start an activity at all. 0 when it is, 1 when it never is.
aethon_wait_for_boot() {
  local limit="${1:-$AETHON_BOOT_LIMIT_SECONDS}" s=0
  while ! aethon_boot_completed; do
    [ "$s" -ge "$limit" ] && return 1
    sleep 5; s=$((s+5))
    # The first poll says so at once, then every 30s: a wait with no output is indistinguishable from a hang.
    case $((s % 30)) in 0) echo "  waiting for the guest to finish booting (sys.boot_completed is not 1 yet, ${s}s of ${limit}s)";; esac
    [ "$s" -eq 5 ] && echo "  waiting for the guest to finish booting (sys.boot_completed is not 1 yet, ${s}s of ${limit}s)"
  done
  return 0
}

# Start the app and require that it is in front. The launch's own words are printed on every attempt, so a
# refusal or an error is in the log a reader already has, not only in an artifact.
aethon_launch() {
  local pkg="$1" comp="$2" out="${3:-/dev/null}" i=0 fg why refused=0 w
  shift 3 2>/dev/null || shift $#
  # Any further arguments go to am start unchanged, for a gate that opens an activity with an extra
  # (LUCID's control panel is started with --ez aethon_control_panel true).
  while [ "$i" -lt "$AETHON_LAUNCH_ATTEMPTS" ]; do
    i=$((i+1))
    why=""
    aethon_adb shell am start -W -n "$comp" "$@" > "$out" 2>&1
    if grep -q 'Too early to start activity' "$out" 2>/dev/null; then
      refused=$((refused+1))
      if [ "$refused" -gt "$AETHON_REFUSAL_WAITS" ]; then
        echo "  the SYSTEM refused every start with \"Too early to start activity\" (${refused} times), so no launch reached the app"
        return 2
      fi
      echo "  attempt $i: the SYSTEM refused the start - \"Too early to start activity\" - so this was not an attempt against the app; waiting for it to finish booting (${refused} of ${AETHON_REFUSAL_WAITS})"
      aethon_wait_for_boot 60 || true
      sleep 5
      i=$((i-1))
      continue
    fi
    why=$(grep -m1 -E 'Exception occurred|^Error|Error type' "$out" 2>/dev/null | tr -d '\r' | cut -c1-200 || true)
    [ -n "$why" ] || why=$(tail -2 "$out" 2>/dev/null | tr -d '\r' | tr '\n' ' ' | cut -c1-200)
    [ -n "$why" ] && echo "  attempt $i: the launch said: $why"
    w=0
    while [ "$w" -lt "$AETHON_FOCUS_POLL_SECONDS" ]; do
      sleep 2; w=$((w+2))
      fg=$(aethon_focus)
      case "$fg" in *"$pkg"*) break ;; esac
    done
    case "$fg" in
      *"$pkg"*) echo "  the app is in front ($(printf '%s' "$fg" | sed 's/.*mCurrentFocus=//'))"; return 0 ;;
    esac
    echo "  attempt $i left the focused window as ${fg:-nothing}${why:+ (the launch said: $why)}"
  done
  return 1
}

self_test() {
  local bad=0 rc out
  AETHON_ST_TMP=$(mktemp -d); trap 'rm -rf "$AETHON_ST_TMP"' EXIT
  local tmp="$AETHON_ST_TMP"
  mkdir -p "$tmp/bin"
  cat > "$tmp/bin/adb" <<'ADB'
#!/usr/bin/env bash
set -u
c() { cat "$FAKE/$1" 2>/dev/null || echo 0; }
case "$*" in
  *"getprop sys.boot_completed"*) echo "$(c boot)" ;;
  *"am start"*)
    r=$(c refuse)
    if [ "${r:-0}" -gt 0 ]; then
      echo $((r-1)) > "$FAKE/refuse"
      printf 'Exception occurred while executing '"'"'start'"'"':\njava.lang.IllegalStateException: Too early to start activity.\n'
    else
      echo "Status: ok"
    fi ;;
  *"dumpsys window"*)
    if [ "$(c focus)" = 1 ]; then echo "  mCurrentFocus=Window{1 u0 com.example.app/com.example.app.Main}"; else echo "  mCurrentFocus=null"; fi ;;
  *) : ;;
esac
exit 0
ADB
  chmod +x "$tmp/bin/adb"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/sleep"; chmod +x "$tmp/bin/sleep"
  run() { local name="$1" boot="$2" refuse="$3" focus="$4"; mkdir -p "$tmp/$name"; echo "$boot" > "$tmp/$name/boot"; echo "$refuse" > "$tmp/$name/refuse"; echo "$focus" > "$tmp/$name/focus"
    out=$(FAKE="$tmp/$name" ADB="$tmp/bin/adb" PATH="$tmp/bin:$PATH" bash -c 'source "$1"; shift; aethon_wait_for_boot 10 && aethon_launch com.example.app com.example.app/.Main "''$0.out"' _ "$0" "$@" 2>&1); rc=$?; }

  run refused-then-up 1 2 1
  [ "$rc" -eq 0 ] || { echo "FAIL: a refusal that was waited out ended $rc, not 0"; bad=1; }
  case "$out" in *"the SYSTEM refused the start"*) ;; *) echo "FAIL: a refusal was not named as the system's: $out"; bad=1 ;; esac
  case "$out" in *"the app is in front"*) ;; *) echo "FAIL: the app arriving was not reported: $out"; bad=1 ;; esac

  run refused-always 1 9 1
  [ "$rc" -eq 2 ] || { echo "FAIL: a system that refuses every start ended $rc, not 2"; bad=1; }

  run clean 1 0 1
  [ "$rc" -eq 0 ] || { echo "FAIL: a clean launch ended $rc, not 0"; bad=1; }
  case "$out" in *refused*) echo "FAIL: a clean launch mentions a refusal: $out"; bad=1 ;; esac

  run never-boots 0 0 0
  [ "$rc" -ne 0 ] || { echo "FAIL: a guest that never boots reported success"; bad=1; }
  mkdir -p "$tmp/wait"; echo 0 > "$tmp/wait/boot"
  out=$(FAKE="$tmp/wait" ADB="$tmp/bin/adb" PATH="$tmp/bin:$PATH" bash -c 'source "$1"; aethon_wait_for_boot 5; echo "wait_rc=$?"' _ "$0" 2>&1)
  case "$out" in *"wait_rc=1"*) ;; *) echo "FAIL: waiting on a guest that never boots did not report failure: $out"; bad=1 ;; esac
  case "$out" in *"waiting for the guest to finish booting"*) ;; *) echo "FAIL: the boot wait did not say what it was waiting for: $out"; bad=1 ;; esac

  if [ "$bad" -eq 0 ]; then echo "launch-app: 4 of 4 planted cases behave"; else echo "launch-app: FAIL"; fi
  return "$bad"
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
esac
# Sourced for its functions; a bare invocation explains itself rather than doing nothing.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  echo "gate-common/launch-app.sh is sourced for aethon_wait_for_boot and aethon_launch; run it with --self-test to prove it." >&2
  exit 2
fi
