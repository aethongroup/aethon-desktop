#!/usr/bin/env bash
# Build the share probe: an APK that declares ACTION_SEND and records what it is actually handed.
#
# Usage: build.sh <out-dir>   -> writes <out-dir>/share-probe.apk and prints what it built
#
# WHY IT IS A REAL APK AND NOT A SCRIPT: the question is what a phone hands a receiving app when the room app
# shares a file - the stream, the name, the type. Nothing but a real receiver with a real intent filter can answer
# it. The workflow installs this beside the room app and shares one file to it.
#
# THE GRADLE WRAPPER IS THE ROOM APP'S, deliberately: one wrapper in the repository rather than a second copy that
# drifts. -p points it at this project directory.
set -uo pipefail
OUT=${1:?an output directory}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
WRAPPER="$ROOT/alhayat-room-android-src/gradlew"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"

[ -x "$WRAPPER" ] || { echo "COULD-NOT-RUN: no gradle wrapper at $WRAPPER, so the probe cannot be built here."; exit 3; }
[ -d "$SDK" ] || { echo "COULD-NOT-RUN: no Android SDK at $SDK (set ANDROID_HOME), so the probe cannot be built here."; exit 3; }
mkdir -p "$OUT" || { echo "COULD-NOT-RUN: cannot write to $OUT"; exit 3; }

export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
echo "building the share probe from $HERE with the SDK at $SDK"
if ! ( cd "$ROOT" && bash "$WRAPPER" -p "$HERE" --no-daemon --console=plain :app:assembleDebug ); then
  echo "FAIL: gradle did not produce the probe; the output above names the step that stopped."
  exit 1
fi

APK=$(find "$HERE/app/build/outputs/apk/debug" -name '*.apk' 2>/dev/null | head -1)
[ -n "$APK" ] || { echo "FAIL: gradle reported success and there is no APK under $HERE/app/build/outputs/apk/debug"; exit 1; }
cp "$APK" "$OUT/share-probe.apk" || { echo "FAIL: could not copy $APK to $OUT/share-probe.apk"; exit 1; }

# WHAT IT BUILT, READ OUT OF THE APK RATHER THAN FROM THE BUILD LOG: a package that does not declare ACTION_SEND
# is a probe that will never be offered a share, and the run would then fail at the emulator for a reason three
# steps away from the cause.
BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)
if [ -n "$BT" ] && [ -x "$BT/aapt2" ]; then
  BAD=$("$BT/aapt2" dump badging "$OUT/share-probe.apk" 2>/dev/null)
  echo "$BAD" | grep -q "package: name='com.datum.shareprobe'" || { echo "FAIL: the APK's package is not com.datum.shareprobe"; exit 1; }
  "$BT/aapt2" dump xmltree --file AndroidManifest.xml "$OUT/share-probe.apk" 2>/dev/null | grep -qi "android.intent.action.SEND" \
    || { echo "FAIL: the APK does not declare ACTION_SEND, so no share will ever reach it"; exit 1; }
  echo "probe declares ACTION_SEND and is com.datum.shareprobe"
else
  echo "COULD-NOT-RUN: no aapt2 under $SDK/build-tools, so the APK was built but not read back."
  exit 3
fi
ls -l "$OUT/share-probe.apk"
