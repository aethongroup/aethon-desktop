#!/usr/bin/env bash
# The emulator's own state, on the page, every run.
#
# Why: on 10 Dec a warm relaunch came back, drew the page with 101 text nodes, and then left the
# screen on its own with nothing playing - on an emulator whose first draw had already reported
# "tile memory limits exceeded", whose Play Services had ANR'd and been killed, and which had killed
# NFC, Gmail, settings intelligence and the intent resolver for good measure. Nothing in that run said
# any of it, so it read as an app verdict. An instrument that is not neutral has to say so on its own
# face, the same way a row that could not measure says it could not measure.
#
# usage: emulator-state.sh start|end
#   start  RAM total and available, cores, image, and what the emulator has killed so far. Writes the
#          counts to ev/emulator-state-start.txt as the mark `end` measures the window against.
#   end    what was killed DURING the window, by process name, whether chromium printed its
#          tile-memory line, and a NOTE that names the run as taken on a thrashing emulator.
set -uo pipefail
MODE=${1:?usage: emulator-state.sh start|end}
MARK=${MARK:-ev/emulator-state-start.txt}
mkdir -p "$(dirname "$MARK")"

ANR='ANR in '
KILL='ActivityManager: Killing [0-9]+:|lowmemorykiller|am_kill|Killing [0-9]+:'
TILE='tile memory limits exceeded'

mem() { adb shell cat /proc/meminfo 2>/dev/null | tr -d '\r' | awk -v k="$1" '$1==k":"{printf "%.0f MB", $2/1024}'; }
count() { local n; n=$(adb logcat -d -b all 2>/dev/null | grep -c -E "$1" 2>/dev/null); printf '%s' "${n:-0}"; }
prop() { adb shell getprop "$1" 2>/dev/null | tr -d '\r'; }
# defaulted-input-ok: "unknown" is printed as the core count and matches no expected value, so an
# unreadable one reads as unknown instead of as a number that agrees with the caller.
cores() { local n; n=$(adb shell nproc 2>/dev/null | tr -d '\r'); printf '%s' "${n:-unknown}"; }

case "$MODE" in
start)
  echo "=== emulator: $(prop ro.product.model) / $(prop ro.product.cpu.abi) / API $(prop ro.build.version.sdk) / $(cores) core(s)"
  echo "=== emulator renderer: egl $(prop ro.hardware.egl), vulkan $(prop ro.hardware.vulkan), gles $(prop ro.opengles.version), audio device: $(adb shell getprop ro.audio.silent 2>/dev/null | tr -d '\r' | sed 's/^1$/silent/; s/^0$/present/; t; s/^$/unknown/')"
  echo "=== emulator RAM at the start: total $(mem MemTotal), available $(mem MemAvailable)"
  a=$(count "$ANR"); k=$(count "$KILL"); t=$(count "$TILE")
  echo "=== emulator before this run's app did anything: $a ANR line(s), $k kill line(s), tile-memory line(s): $t"
  printf 'anr=%s\nkill=%s\ntile=%s\n' "$a" "$k" "$t" > "$MARK"
  echo "=== emulator state mark written to $MARK"
  ;;
end)
  a=$(count "$ANR"); k=$(count "$KILL"); t=$(count "$TILE")
  wa=0; wk=0; wt=0
  if [ -r "$MARK" ]; then
    wa=$(sed -n 's/^anr=//p' "$MARK"); wk=$(sed -n 's/^kill=//p' "$MARK"); wt=$(sed -n 's/^tile=//p' "$MARK")
    wa=${wa:-0}; wk=${wk:-0}; wt=${wt:-0}
  fi
  da=$((a-wa)); dk=$((k-wk)); dt=$((t-wt))
  if [ "$da" -lt 0 ] || [ "$dk" -lt 0 ] || [ "$dt" -lt 0 ]; then
    echo "=== NOTE: logcat was cleared during this run, so these counts are the current buffer only, not the whole window"
    da=$a; dk=$k; dt=$t
  fi
  echo "=== emulator during this run: $da ANR line(s), $dk kill line(s), $dt tile-memory line(s); RAM available now $(mem MemAvailable)"
  if [ "$da" -gt 0 ] || [ "$dk" -gt 0 ]; then
    echo "=== what it took away, by process:"
    adb logcat -d -b all 2>/dev/null \
      | grep -E "ANR in |ActivityManager: Killing [0-9]+:|lowmemorykiller|am_kill" \
      | sed -E 's/^[0-9-]+ [0-9:.]+ +[0-9]+ +[0-9]+ [A-Z] //' | tail -10 | sed 's/^/      /'
  fi
  if [ "$dt" -gt 0 ]; then
    echo "=== chromium said, on this run's own machine:"
    adb logcat -d -b all 2>/dev/null | grep -m2 "tile memory limits exceeded" | sed 's/^/      /'
  fi
  if [ "$da" -gt 0 ] || [ "$dk" -gt 0 ] || [ "$dt" -gt 0 ]; then
    echo "=== NOTE: these readings were taken on an emulator that was killing processes or running out of"
    echo "===       renderer tile memory during the window. They are what happened on this machine, not a"
    echo "===       verdict about the app on a clean one, and any row here that says the app was gone has to"
    echo "===       be read next to this line."
  else
    echo "=== the emulator killed nothing and reported no tile-memory pressure during this run"
  fi
  ;;
*)
  echo "FAIL: usage: emulator-state.sh start|end"
  exit 2
  ;;
esac
exit 0
