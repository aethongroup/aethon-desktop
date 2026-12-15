#!/usr/bin/env bash
# Build one build of the reopen probe: a real, signed, installable APK whose receiver does exactly one of
# four things when the system says the package was replaced.
#
#   bash build-probe-apk.sh --mode start --version-code 1 --version-name 1.0 --target-sdk 33 --out old.apk
#   bash build-probe-apk.sh --mode start --version-code 2 --version-name 1.1 --target-sdk 33 --out new.apk
#
# --no-receiver builds the same app with the receiver taken out of its manifest, which is the planted fault
# the reopen check has to go red on: same code, same key, one declaration missing.
#
# No Gradle: aapt2, javac, d8 and apksigner out of the runner's own SDK. A build that cannot be made says
# COULD-NOT-RUN and which tool was missing, because a probe that never ran must not read as a probe that
# measured nothing about the app.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
MODE=""; VC=""; VN=""; TARGET=""; OUT=""; RECEIVER=1; KEYSTORE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --mode) MODE=${2:-}; shift 2 ;;
    --version-code) VC=${2:-}; shift 2 ;;
    --version-name) VN=${2:-}; shift 2 ;;
    --target-sdk) TARGET=${2:-}; shift 2 ;;
    --out) OUT=${2:-}; shift 2 ;;
    --keystore) KEYSTORE=${2:-}; shift 2 ;;
    --no-receiver) RECEIVER=0; shift ;;
    *) echo "usage: build-probe-apk.sh --mode start|notify|fsi|none --version-code N --version-name V --target-sdk N --out FILE [--no-receiver] [--keystore FILE]" >&2; exit 3 ;;
  esac
done
case "$MODE" in start|notify|fsi|none) : ;; *) echo "COULD-NOT-RUN: --mode must be start, notify, fsi or none (got '${MODE}')"; exit 3 ;; esac
[ -n "$VC" ] && [ -n "$VN" ] && [ -n "$TARGET" ] && [ -n "$OUT" ] || { echo "COULD-NOT-RUN: --version-code, --version-name, --target-sdk and --out are all required"; exit 3; }

SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}
BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)
PLATFORM=$(ls -d "$SDK"/platforms/android-* 2>/dev/null | sort -V | tail -1 || true)
for tool in aapt2 d8 apksigner zipalign; do
  [ -n "$BT" ] && [ -x "$BT/$tool" ] || { echo "COULD-NOT-RUN: no $tool under ${SDK}/build-tools, so the probe could not be built"; exit 3; }
done
[ -n "$PLATFORM" ] && [ -f "$PLATFORM/android.jar" ] || { echo "COULD-NOT-RUN: no platform android.jar under ${SDK}/platforms, so the probe could not be compiled"; exit 3; }
command -v javac >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no javac on this runner"; exit 3; }
command -v keytool >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no keytool on this runner"; exit 3; }

W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/gen/com/datum/reopenprobe" "$W/classes" "$W/dex"

# The two build-time constants, written as source so the dex carries them: a mode read from a file at
# runtime would let one APK behave four ways and the four builds would no longer be one variable apart.
cat > "$W/gen/com/datum/reopenprobe/Probe.java" <<JAVA
package com.datum.reopenprobe;
public final class Probe {
    public static final String MODE = "$MODE";
    public static final String VERSION = "$VN";
    private Probe() { }
}
JAVA

RECEIVER_XML='    <receiver android:name=".AfterUpdateReceiver" android:exported="false">
      <intent-filter>
        <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
      </intent-filter>
    </receiver>'
[ "$RECEIVER" = 1 ] || RECEIVER_XML='    <!-- --no-receiver: the declaration the reopen check must go red without. -->'

cat > "$W/AndroidManifest.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.datum.reopenprobe">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="$TARGET" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <application android:label="Reopen probe" android:allowBackup="false">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
$RECEIVER_XML
    </application>
</manifest>
XML

"$BT/aapt2" link -o "$W/base.apk" -I "$PLATFORM/android.jar" --manifest "$W/AndroidManifest.xml" \
  --version-code "$VC" --version-name "$VN" --min-sdk-version 24 --target-sdk-version "$TARGET" \
  > "$W/aapt2.log" 2>&1 || { echo "COULD-NOT-RUN: aapt2 could not link the probe manifest"; tail -5 "$W/aapt2.log"; exit 3; }

javac -nowarn -source 8 -target 8 -classpath "$PLATFORM/android.jar" -d "$W/classes" \
  "$HERE"/probe/src/com/datum/reopenprobe/*.java "$W/gen/com/datum/reopenprobe/Probe.java" > "$W/javac.log" 2>&1 \
  || { echo "COULD-NOT-RUN: the probe did not compile"; tail -10 "$W/javac.log"; exit 3; }

"$BT/d8" --lib "$PLATFORM/android.jar" --min-api 24 --output "$W/dex" $(find "$W/classes" -name '*.class') > "$W/d8.log" 2>&1 \
  || { echo "COULD-NOT-RUN: d8 could not dex the probe"; tail -10 "$W/d8.log"; exit 3; }
[ -f "$W/dex/classes.dex" ] || { echo "COULD-NOT-RUN: d8 produced no classes.dex"; exit 3; }
( cd "$W/dex" && zip -q "$W/base.apk" classes.dex ) || { echo "COULD-NOT-RUN: the dex could not be added to the APK"; exit 3; }

"$BT/zipalign" -f 4 "$W/base.apk" "$W/aligned.apk" || { echo "COULD-NOT-RUN: zipalign failed"; exit 3; }

# ONE KEY FOR THE PAIR, or the replacement is refused before anything is measured. Android will not replace a
# package whose signature changed: run 49537807591 built its two probe APKs in two steps, each made its own
# throwaway key, and every job died on INSTALL_FAILED_UPDATE_INCOMPATIBLE - a harness fault wearing the shape
# of a product that does not update. The key is a path the caller passes, so both builds of a pair share it.
KS=${KEYSTORE:-probe.jks}
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass probeonly -keypass probeonly -alias probe \
    -keyalg RSA -keysize 2048 -validity 365 -dname "CN=reopen-probe, O=probe, C=XX" > "$W/keytool.log" 2>&1 \
    || { echo "COULD-NOT-RUN: no throwaway signing key could be made"; tail -5 "$W/keytool.log"; exit 3; }
  echo "signing key: made $KS (one key per pair of builds, so the replacement is allowed)"
else
  echo "signing key: $KS (already there, shared with the other build of this pair)"
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:probeonly --key-pass pass:probeonly --out "$OUT" "$W/aligned.apk" > "$W/sign.log" 2>&1 \
  || { echo "COULD-NOT-RUN: apksigner refused to sign the probe"; tail -5 "$W/sign.log"; exit 3; }

python3 "$HERE/apk-facts.py" "$OUT" | sed 's/^/  /'
echo "probe built: mode=$MODE version=$VN($VC) receiver=$([ "$RECEIVER" = 1 ] && echo declared || echo REMOVED) target=$TARGET -> $OUT"
