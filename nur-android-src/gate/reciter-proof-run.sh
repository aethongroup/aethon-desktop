#!/usr/bin/env bash
# Everything the reciter proof needs on a device, in one shell, with the proof's exit code as this
# script's exit code.
#
# Why a script and not a script: block. The emulator action runs each line of that block as its own
# sh -c, so nothing set on one line survives to the next. Run 48806892591 ended with
# "reciter-proof exit " - rc was empty, `exit $rc` with no argument returns 0, and the step went green
# on a proof that had just printed FAIL. A green taken from an empty variable is the same fault as a
# row that grants itself a pass, so the collection lives here where a variable keeps its value.
#
# usage: reciter-proof-run.sh <reciter-folder> [candidate.apk]
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
WANT=${1:-MaherAlMuaiqly128kbps}
APK=${2:-${GITHUB_WORKSPACE:-.}/candidate.apk}
PKG=com.aethon.nur
mkdir -p ev

[ -f "$APK" ] || { echo "CANNOT MEASURE: there is no APK at $APK, so nothing was installed"; exit 3; }
out=$(adb install -r -t "$APK" 2>&1 | tail -2)
echo "$out"
echo "$out" | grep -q Success || { echo "CANNOT MEASURE: the APK did not install, so the proof never ran: $(printf '%s' "$out" | tail -1)"; exit 3; }
adb shell dumpsys package "$PKG" | grep -E "versionName|versionCode" | head -2
adb shell am start -n "$PKG/.MainActivity" --ez webdebug true >/dev/null 2>&1 || true
sleep 15
adb exec-out screencap -p > ev/01-opened.png || echo "NOTE: the opening screenshot failed"

# The machine, written down before the question is asked. A could-not-run that names the memory it had
# is a fact about the emulator; one that does not is an invitation to guess, and this question has been
# guessed at four times tonight.
{
  echo "--- the machine this proof ran on"
  echo "guest RAM: $(adb shell cat /proc/meminfo 2>/dev/null | head -1 | tr -d '\r')"
  echo "guest swap: $(adb shell cat /proc/meminfo 2>/dev/null | grep -m1 SwapTotal | tr -d '\r')"
  echo "host cores: $(nproc 2>/dev/null || echo unknown)"
} | tee ev/machine.txt

bash "$HERE/reciter-proof.sh" "$WANT" > ev/reciter-proof.txt 2>&1
rc=$?
cat ev/reciter-proof.txt

# The evidence is collected whatever the proof said. Run 48786231458 needed it most and kept none.
adb exec-out screencap -p > ev/02-after-choice.png || echo "NOTE: the after-choice screenshot failed"
adb shell pidof "$PKG" > ev/pid-after.txt 2>&1 || true
adb logcat -d -v brief > ev/logcat.txt 2>&1 || true
echo "reciter-proof exit $rc"
exit "$rc"
