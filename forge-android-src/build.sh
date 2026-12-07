#!/bin/sh
# Builds a signed FORGE APK: the Forge web app is packaged inside the APK. JDK 17, build-tools 34, android-34.
set -e
SDK=${SDK:-$HOME/sdk}; BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
KS=${KS:-$HOME/sentrix-release.jks}; SRC=${1:?usage: build.sh <forge app folder with index.html>}
KS_PASS_FILE=${KS_PASS_FILE:-$HOME/.sx-ks-pass}
ALIAS_ARG=""
[ -n "$ALIAS" ] && ALIAS_ARG="--ks-key-alias $ALIAS"
[ "$GATE" = 1 ] && sed -i "s/static final boolean DBG = false/static final boolean DBG = true/" src/dev/aethongroup/forge/MainActivity.java
sed -i -E "s/android:versionCode=\"[0-9]+\" android:versionName=\"[^\"]+\"/android:versionCode=\"${VC:-1}\" android:versionName=\"${VN:-1.0.0}\"/" AndroidManifest.xml
rm -rf out assets && mkdir -p out/compiled out/classes assets && cp -r "$SRC"/. assets/ && cp res/drawable/splash_icon.png assets/splash_icon.png
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I $AJ --manifest AndroidManifest.xml -A assets --min-sdk-version 23 --target-sdk-version 34 --version-code ${VC:-1} --version-name ${VN:-1.0.0} out/compiled/*.flat
javac -source 8 -target 8 -bootclasspath $AJ -d out/classes src/dev/aethongroup/forge/*.java
$BT/d8 --lib $AJ --min-api 23 --output out out/classes/dev/aethongroup/forge/*.class
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass file:"$KS_PASS_FILE" $ALIAS_ARG --out forge.apk out/aligned.apk
$BT/apksigner verify --verbose forge.apk | head -5
