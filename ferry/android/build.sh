#!/bin/sh
# Builds FERRY's Android app and signs it.
#
#   VC=1 VN=0.1.0 ./build.sh
#
# Nothing is downloaded here: the whole app is the Java in src/, the page in ../page, and the
# Android SDK. Set SDK, KS and KS_PASS_FILE if they are not in the usual places. The keystore is
# this app's identity for life: Android only installs an update over itself with the same package
# id and the same key, so the first key generated here is the one every later build must use.
set -e
JAVA_HOME=${JAVA_HOME:-$HOME/jdk}
[ -x "$JAVA_HOME/bin/javac" ] || { echo "FAIL: no JDK at $JAVA_HOME, set JAVA_HOME to a JDK 17"; exit 1; }
export JAVA_HOME; export PATH=$JAVA_HOME/bin:$PATH
SDK=${SDK:-${ANDROID_HOME:-$HOME/sdk}}
BT=${BT:-$SDK/build-tools/34.0.0}
AJ=${AJ:-$SDK/platforms/android-34/android.jar}
[ -d "$BT" ] || BT=$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1)
[ -f "$AJ" ] || AJ=$(ls -d "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)
KS=${KS:-$HOME/ferry-release.jks}
KS_PASS_FILE=${KS_PASS_FILE:-$HOME/.ferry-ks-pass}
[ -d "$BT" ] || { echo "FAIL: no build-tools at $BT"; exit 1; }
[ -f "$AJ" ] || { echo "FAIL: no android-34 platform at $AJ"; exit 1; }

# The version is the product's content hash, not a number somebody remembered to bump.
# A version answers "is this newer" and only an ordered number can. A content hash answers "is this
# the same bytes" and stays as the build id: it is still the page's stamp, still in the file name and
# still what the app shows beside the version. Two jobs, two fields - a hash used as a version sorts
# "a" above "3" and tells a person they are up to date when they are not.
if [ -z "${VN:-}" ] && [ -f ../VERSION-ORDER ]; then VN=$(tr -d ' \n\r' < ../VERSION-ORDER); fi
VN=${VN:-$(cat ../VERSION | sed 's/^v//')}
# versionCode is the same number in a form the installer compares: 0.1.7 -> 1007, so an update can
# never install over a newer build because a date was mistaken for an order
if [ -z "${VC:-}" ] && [ -f ../VERSION-ORDER ]; then
  # 0.1.7 -> 1007, and it refuses rather than wrapping: a minor or patch past 999 would make the
  # installer's number smaller than an older build's, and an "update" that installs backwards is
  # worse than a release that stops and says so.
  VC=$(awk -F. '{
    if ($2 > 999 || $3 > 999) { print "FAIL: " $0 " cannot become a versionCode: minor and patch must stay under 1000" > "/dev/stderr"; exit 1 }
    printf "%d%03d%03d", $1, $2, $3
  }' ../VERSION-ORDER) || { echo "FAIL: VERSION-ORDER cannot be turned into a versionCode"; exit 1; }
fi
VC=${VC:-$(date +%y%m%d)}
# the version is the content id (a hash), so the shape is hex or dotted digits, never empty
case "$VN" in ''|*[!0-9A-Za-z.]*) echo "FAIL: VN='$VN' is not a version id"; exit 1;; esac
case "$VC" in ''|*[!0-9]*) echo "FAIL: VC='$VC' is not a whole number"; exit 1;; esac

if [ ! -f "$KS" ]; then
  # An app's identity is the key, and Android installs an update only when the key matches. A build
  # machine that mints a key because it could not find one produces an APK nobody who has the app can
  # install: measured on FERRY 2026-12-11, three builds, three certificates, every update refused.
  # So minting is an explicit first-build act, never something a runner does by accident.
  if [ "${FERRY_ALLOW_NEW_KEY:-0}" != "1" ]; then
    echo "FAIL: no keystore at $KS. The app's identity is this key: restore it, or set"
    echo "      FERRY_ALLOW_NEW_KEY=1 if this really is the first build of a new app."
    exit 1
  fi
  echo "no keystore at $KS and FERRY_ALLOW_NEW_KEY=1: creating this app's identity, once"
  mkdir -p "$(dirname "$KS_PASS_FILE")"
  if [ ! -f "$KS_PASS_FILE" ]; then
    head -c 32 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-24 > "$KS_PASS_FILE"
    chmod 600 "$KS_PASS_FILE"
  fi
  keytool -genkeypair -keystore "$KS" -alias ferry -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$(cat "$KS_PASS_FILE")" -keypass "$(cat "$KS_PASS_FILE")" \
    -dname "CN=FERRY by DATUM, O=DATUM, C=EG" >/dev/null 2>&1
fi
[ -f "$KS_PASS_FILE" ] || { echo "FAIL: no keystore password at $KS_PASS_FILE"; exit 1; }

echo "building FERRY versionName=$VN versionCode=$VC"
OUT=${OUT:-FERRY-$VN.apk}

# the page goes in as assets/www, byte for byte, and assets/VERSION is what the app reports
rm -rf assets && mkdir -p assets
cp -r ../page assets/www
rm -rf assets/www/_cache assets/www/node_modules
cp ../VERSION assets/VERSION
# The identity the release run wrote, copied as handed. The run is the only author of its values - the
# commit it checked out, the version, the versionCode - so build.sh does not assemble a second copy from
# arguments: a second place where the same facts are spelled is how a document ends up disagreeing with the
# package it sits in. The workflow sets FERRY_IDENTITY_FILE; a local build says where its own document is.
: "${FERRY_IDENTITY_FILE:?build.sh needs FERRY_IDENTITY_FILE - the identity document the release run wrote}"
[ -s "$FERRY_IDENTITY_FILE" ] || { echo "FAIL: FERRY_IDENTITY_FILE ($FERRY_IDENTITY_FILE) is missing or empty"; exit 1; }
cp "$FERRY_IDENTITY_FILE" assets/build-identity.json
# The same document at the fleet's own path (tools/release/APK-IDENTITY-SCHEMA.md). build-identity.json is
# where this lane has always written the facts; assets/version.json is the one path every reader looks at, so
# a checker no longer has to know which lane produced the package. One author for the values, two paths.
cp "$FERRY_IDENTITY_FILE" assets/version.json
echo "identity: $(cat assets/build-identity.json)"
[ -f assets/www/index.html ] || { echo "FAIL: assets/www/index.html is missing"; exit 1; }
# The page's stamp is the content hash, not the version: they answer different questions and the
# version is no longer the hash. Comparing the stamp to $VN failed the moment VERSION-ORDER existed.
STAMP=$(sed 's/^v//' ../VERSION)
grep -q "<meta name=\"build\" content=\"v$STAMP\"" assets/www/index.html || {
  echo "FAIL: the page carries $(grep -o 'content="v[^"]*"' assets/www/index.html | head -1) but VERSION says $STAMP - run tools/stamp-build.mjs"; exit 1; }

rm -rf out && mkdir -p out/compiled out/classes out/gen
# the two attributes are on their own lines in this manifest; set each where it is
sed -i -E "s/android:versionCode=\"[0-9]+\"/android:versionCode=\"$VC\"/" AndroidManifest.xml
sed -i -E "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VN\"/" AndroidManifest.xml
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I "$AJ" --manifest AndroidManifest.xml -A assets --java out/gen \
  --min-sdk-version 23 --target-sdk-version 34 --version-code "$VC" --version-name "$VN" out/compiled/*.flat
javac -source 8 -target 8 -bootclasspath "$AJ" -d out/classes $(find out/gen -name '*.java') src/app/ferry/*.java 2>&1 | grep -v "^Note:" || true
[ -f out/classes/app/ferry/MainActivity.class ] || { echo "FAIL: javac produced no classes"; exit 1; }
$BT/d8 --lib "$AJ" --min-api 23 --output out $(ls out/classes/app/ferry/*.class | tr '\n' ' ')
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass "file:$KS_PASS_FILE" --out "$OUT" out/aligned.apk
$BT/apksigner verify --verbose "$OUT" | head -4
sha256sum "$OUT" | tee "$OUT.sha256"
echo "built $OUT"
