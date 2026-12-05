#!/bin/sh
# Builds a signed Sentrix APK with the Android SDK command line tools (JDK 17, build-tools 34, android-34).
set -e
SDK=${SDK:-$HOME/sdk}; BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
KS=${KS:-$HOME/sentrix-release.jks}
sed -i -E "s/android:versionCode=\"[0-9]+\" android:versionName=\"[^\"]+\"/android:versionCode=\"${VC:-4}\" android:versionName=\"${VN:-1.1.2}\"/" AndroidManifest.xml
rm -rf out assets && mkdir -p out/compiled out/classes assets && cp ../app/* assets/ && cp res/drawable/splash_icon.png assets/splash_icon.png
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I $AJ --manifest AndroidManifest.xml -A assets --min-sdk-version 23 --target-sdk-version 34 --version-code ${VC:-4} --version-name ${VN:-1.1.2} out/compiled/*.flat
javac -source 8 -target 8 -bootclasspath $AJ -d out/classes src/app/sentrix/*.java
$BT/d8 --lib $AJ --min-api 23 --output out out/classes/app/sentrix/*.class
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass file:$HOME/.sx-ks-pass --out sentrix.apk out/aligned.apk
$BT/apksigner verify --verbose sentrix.apk | head -5
