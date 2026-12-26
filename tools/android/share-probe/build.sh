#!/bin/bash
# Build the share probe APK from this directory with the SDK's own tools, so the test does not need a gradle module
# inside the product's project. usage: build.sh [output-dir]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
[ -d "$SDK" ] || { echo "COULD-NOT-RUN: no Android SDK at $SDK"; exit 3; }
BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)"
PLATFORM="$(ls -d "$SDK"/platforms/android-* 2>/dev/null | sort -V | tail -1)"
[ -n "$BT" ] && [ -n "$PLATFORM" ] || { echo "COULD-NOT-RUN: no build-tools or platform under $SDK"; exit 3; }
OUT="${1:-$HERE/build}"
rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2" link -o "$OUT/probe-unsigned.apk" -I "$PLATFORM/android.jar" \
  --manifest "$HERE/AndroidManifest.xml" --min-sdk-version 21 --target-sdk-version 33
javac -nowarn -source 8 -target 8 -classpath "$PLATFORM/android.jar" -d "$OUT/classes" "$HERE/ShareProbe.java" 2>/dev/null \
  || javac -nowarn -classpath "$PLATFORM/android.jar" -d "$OUT/classes" "$HERE/ShareProbe.java"
"$BT/d8" --lib "$PLATFORM/android.jar" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/probe-unsigned.apk" "$OUT/probe.apk"
( cd "$OUT" && zip -q -j probe.apk dex/classes.dex )
"$BT/zipalign" -f 4 "$OUT/probe.apk" "$OUT/probe-aligned.apk"
KS="$OUT/probe.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias probe \
    -keyalg RSA -keysize 2048 -validity 1000 -dname "CN=Share Probe" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT/share-probe.apk" "$OUT/probe-aligned.apk"
echo "built $OUT/share-probe.apk"
