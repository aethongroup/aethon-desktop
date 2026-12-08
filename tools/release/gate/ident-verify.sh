#!/bin/sh
# Verifies one IDENT Android APK against the set it is supposed to be.
#   ident-verify.sh <apk> <versionCode> <versionName> <store|full>
#
# store: the submission for AppGallery. Exactly INTERNET + ACCESS_NETWORK_STATE, no services or
#        receivers, and no "Sentrix" anywhere the user can read.
# full:  the channel build phones installed from GitHub keep updating from. It carries
#        REQUEST_INSTALL_PACKAGES so its own updater can finish an install.
# Every check prints PASS or FAIL and a FAIL exits non-zero, so a bad APK never reaches a release.
set -e
APK=$1; VC=$2; VN=$3; KIND=$4
[ -f "$APK" ] || { echo "FAIL: no APK at $APK"; exit 1; }
BT=$(ls -d "${ANDROID_HOME:-$HOME/sdk}"/build-tools/* 2>/dev/null | sort -V | tail -1)
[ -x "$BT/aapt2" ] || { echo "FAIL: no aapt2 in ${BT:-the SDK}"; exit 1; }
case "$KIND" in
  store) WANT_PERMS="android.permission.ACCESS_NETWORK_STATE android.permission.INTERNET " ;;
  full)  WANT_PERMS="android.permission.ACCESS_NETWORK_STATE android.permission.INTERNET android.permission.REQUEST_INSTALL_PACKAGES " ;;
  *) echo "FAIL: kind must be store or full, got '$KIND'"; exit 1 ;;
esac
W=$(mktemp -d)
"$BT/aapt2" dump badging "$APK" > "$W/badging.txt" 2>&1 || true
head -20 "$W/badging.txt"
grep -q "package: name='app.sentrix'" "$W/badging.txt" || { echo "FAIL: package is not app.sentrix"; exit 1; }
grep -q "versionCode='$VC'" "$W/badging.txt" || { echo "FAIL: versionCode is not $VC"; exit 1; }
grep -q "versionName='$VN'" "$W/badging.txt" || { echo "FAIL: versionName is not $VN"; exit 1; }
grep -q "application-label:'IDENT'" "$W/badging.txt" || { echo "FAIL: the launcher label is not IDENT"; exit 1; }
grep -qE "(min)?[sS]dkVersion:'23'" "$W/badging.txt" || { echo "FAIL: minSdk is not 23"; exit 1; }
grep -qE "targetSdkVersion:'34'" "$W/badging.txt" || { echo "FAIL: targetSdk is not 34"; exit 1; }
PERMS=$(grep -o "uses-permission: name='[^']*'" "$W/badging.txt" | sed "s/.*name='//;s/'//" | sort | tr '\n' ' ')
echo "permissions: $PERMS"
[ "$PERMS" = "$WANT_PERMS" ] || { echo "FAIL: the permission set for the $KIND build is not exactly: $WANT_PERMS"; exit 1; }
echo "PASS: label, package, version, sdk levels and permissions are the $KIND set"
grep -q "launchable-activity: name='app.sentrix.MainActivity'" "$W/badging.txt" || { echo "FAIL: the launch activity is not app.sentrix.MainActivity"; exit 1; }
echo "PASS: the launch activity is app.sentrix.MainActivity"
if [ "$KIND" = "store" ]; then
  if "$BT/aapt2" dump xmltree --file AndroidManifest.xml "$APK" | grep -qE 'E: (service|receiver)'; then
    echo "FAIL: the store build declares a service or receiver"; exit 1
  fi
  echo "PASS: no services and no receivers declared"
fi
"$BT/apksigner" verify --print-certs "$APK" > "$W/certs.txt" 2>&1 || { echo "FAIL: apksigner verify failed"; cat "$W/certs.txt"; exit 1; }
head -4 "$W/certs.txt"
grep -q "CN=Sentrix" "$W/certs.txt" || { echo "FAIL: the certificate subject is not CN=Sentrix"; exit 1; }
grep -q "O=Aethon Group" "$W/certs.txt" || { echo "FAIL: the certificate organisation is not O=Aethon Group"; exit 1; }
echo "PASS: signed by the key the phones already trust (CN=Sentrix, O=Aethon Group)"
for f in assets/index.html assets/i18n.js; do
  n=$(unzip -p "$APK" "$f" 2>/dev/null | grep -o "Sentrix" | wc -l)
  echo "$f: $n Sentrix occurrence(s)"
  [ "$n" -eq 0 ] || { echo "FAIL: $f still shows Sentrix $n time(s)"; exit 1; }
done
unzip -l "$APK" | awk '{print $4}' | grep -E '^assets/.*\.(js|html|json)$' > "$W/assets.txt" || true
total=0
while read -r a; do
  n=$(unzip -p "$APK" "$a" 2>/dev/null | grep -o "Sentrix" | wc -l)
  total=$((total+n))
  [ "$n" -gt 0 ] && echo "  $a: $n"
done < "$W/assets.txt"
echo "Sentrix occurrences across all bundled text assets: $total"
[ "$total" -eq 0 ] || { echo "FAIL: $total Sentrix occurrence(s) left in the bundled page"; exit 1; }
echo "PASS: the page the user sees reads IDENT"
unzip -p "$APK" assets/index.html > "$W/idx.html"
grep -o "<title>[^<]*</title>" "$W/idx.html" | head -1
grep -o "<h1[^>]*>[^<]*</h1>" "$W/idx.html" | head -1
grep -q "<title>IDENT</title>" "$W/idx.html" || { echo "FAIL: the window title is not IDENT"; exit 1; }
grep -q "<h1>IDENT</h1>" "$W/idx.html" || { echo "FAIL: the in-app header is not IDENT"; exit 1; }
echo "PASS: window title and header both read IDENT"
echo "PASS: $APK is the $KIND build, versionCode $VC, versionName $VN"
