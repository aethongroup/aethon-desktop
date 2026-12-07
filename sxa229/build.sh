#!/bin/sh
export JAVA_HOME=${JAVA_HOME:-$HOME/jdk}; export PATH=$JAVA_HOME/bin:$PATH
# Sentrix Android 2.2.2: same app code as the shipped 2.2.1, rebuilt from source with the
# download host moved to datum-dl, plus a version bump.
set -e
SDK=${SDK:-$HOME/sdk}; BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
KS=${KS:-$HOME/sentrix-release.jks}
VC=${VC:-17}; VN=${VN:-2.2.9}
sed -i -E "s/android:versionCode=\"[0-9]+\" android:versionName=\"[^\"]+\"/android:versionCode=\"$VC\" android:versionName=\"$VN\"/" AndroidManifest.xml
rm -rf out && mkdir -p out/compiled out/classes
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I $AJ --manifest AndroidManifest.xml -A assets --min-sdk-version 23 --target-sdk-version 34 --version-code $VC --version-name $VN out/compiled/*.flat
javac -source 8 -target 8 -bootclasspath $AJ -d out/classes src/app/sentrix/*.java 2>&1 | grep -v "^Note:" || true
$BT/d8 --lib $AJ --min-api 23 --output out out/classes/app/sentrix/*.class
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass file:$HOME/.sx-ks-pass --out Sentrix-Android-2.2.9.apk out/aligned.apk
$BT/apksigner verify --verbose Sentrix-Android-2.2.9.apk | head -6
