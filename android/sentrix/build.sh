#!/bin/sh
# Builds the Sentrix Android wrapper from the source in this directory and signs it with the
# release key. Nothing here is downloaded: the whole app is these files plus the Android SDK.
#
#   VC=18 VN=2.2.10 ./build.sh
#
# Needs JAVA_HOME, an Android SDK with build-tools 34.0.0 and platform android-34, and the
# release keystore. Set SDK, KS and KS_PASS_FILE if they are not in the usual places.
set -e
# Use $JAVA_HOME only when it is a real JDK; a stale path here silently hands javac and d8
# different runtimes, and d8 crashes with an R8 NullPointerException instead of a clear error.
JAVA_HOME=${JAVA_HOME:-$HOME/jdk}
[ -x "$JAVA_HOME/bin/javac" ] || { echo "FAIL: no JDK at $JAVA_HOME, set JAVA_HOME to a JDK 17"; exit 1; }
export JAVA_HOME; export PATH=$JAVA_HOME/bin:$PATH
java -version 2>&1 | head -1
SDK=${SDK:-${ANDROID_HOME:-$HOME/sdk}}
BT=$SDK/build-tools/34.0.0
AJ=$SDK/platforms/android-34/android.jar
KS=${KS:-$HOME/sentrix-release.jks}
KS_PASS_FILE=${KS_PASS_FILE:-$HOME/.sx-ks-pass}
[ -d "$BT" ] || { echo "FAIL: no build-tools at $BT"; exit 1; }
[ -f "$AJ" ] || { echo "FAIL: no android-34 platform at $AJ"; exit 1; }
[ -f "$KS" ] || { echo "FAIL: no release keystore at $KS, refusing to sign with anything else"; exit 1; }
[ -f "$KS_PASS_FILE" ] || { echo "FAIL: no keystore password file at $KS_PASS_FILE"; exit 1; }
VC=${VC:-$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml)}
VN=${VN:-$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml)}
OUT=${OUT:-Sentrix-Android-$VN.apk}
echo "building versionCode=$VC versionName=$VN -> $OUT"
sed -i -E "s/android:versionCode=\"[0-9]+\" android:versionName=\"[^\"]+\"/android:versionCode=\"$VC\" android:versionName=\"$VN\"/" AndroidManifest.xml
rm -rf out && mkdir -p out/compiled out/classes
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I $AJ --manifest AndroidManifest.xml -A assets --min-sdk-version 23 --target-sdk-version 34 --version-code $VC --version-name $VN out/compiled/*.flat
javac -source 8 -target 8 -bootclasspath $AJ -d out/classes src/app/sentrix/*.java 2>&1 | grep -v "^Note:" || true
$BT/d8 --lib $AJ --min-api 23 --output out out/classes/app/sentrix/*.class
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass "file:$KS_PASS_FILE" --out "$OUT" out/aligned.apk
$BT/apksigner verify --verbose "$OUT" | head -6
sha256sum "$OUT" | tee "$OUT.sha256"
