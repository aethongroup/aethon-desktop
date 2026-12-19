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
# This app carries its own page. Its payload is index.html, app.js, catalog.js, i18n.js, ota.js,
# sentrix-open.js and the LocalEngine, and the console at sentrix.aethongroup.workers.dev is a different
# surface, not the thing inside this APK. So the check is not "equal the site" - which is what deleted
# the engine and shipped two APKs without it - but "carries the build it says it carries", with every
# local file its page references present. The build line it writes is read back out of the finished APK
# by ident-verify.sh and checked against the page actually inside it.
sh ../../tools/release/gate/web-parity.sh --own-page assets || exit 1
# The identity document, written from the page this package actually carries. The fleet gate answers "which
# build is inside this APK" by reading a packaged document; without one the row is NOT MEASURED and a stale
# APK is invisible rather than a mismatch. Values come from the payload and the build's own inputs - never
# typed, never defaulted.
#
# THE PRODUCT NAME IS NOT TYPED HERE. Measured 2026-12-19: this file wrote "product": "sentrix" and
# "site": "https://sentrix.aethongroup.workers.dev" long after the product was renamed IDENT, and that
# console address is a different surface from the app's own page - so the published 2.2.71 carried a name
# that no longer exists and an address that is not this app's. A name written down in a second place
# survives every rename. tools/release/identity-for-tree.py reads it from tools/release/products.json,
# where the product key is the one name, and refuses when no product declares this tree.
IDENTITY=$(python3 ../../tools/release/identity-for-tree.py --tree android/sentrix) || {
  echo "FAIL: the product this tree belongs to is not named in tools/release/products.json, so the identity document would have to invent one"; exit 1; }
echo "identity: $IDENTITY"
python3 - "$VN" "$VC" "$IDENTITY" > assets/build-identity.json <<'IDEOF'
import datetime, hashlib, json, subprocess, sys
version, code, ident = sys.argv[1], int(sys.argv[2]), json.loads(sys.argv[3])
product, site = ident["product"], ident["site"]
page = open("assets/index.html", "rb").read()
sha = hashlib.sha256(page).hexdigest()
md5 = hashlib.md5(page).hexdigest()
commit = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip() or "unknown"
print(json.dumps({
    "product": product,
    "commit": commit,
    "version": version,
    "versionCode": code,
    "site": site,
    "pageId": product + "/" + sha[:12],
    "pageStamp": "own-page/" + sha[:7],
    "pageMd5": md5,
    "pageSha256": sha,
    "built": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
}, indent=2, sort_keys=True))
IDEOF
echo "identity written to assets/build-identity.json"
# VC and VN are inputs, not defaults. Reading them out of AndroidManifest.xml when they were unset
# looked convenient and is how a build gets stamped with whatever number was last written there: the
# manifest sat at 2.2.13 / 21 while the live releases were 2.2.24 / 33, so a build without VC and VN
# produced the older number in silence and the only thing that caught it was the publish guard.
# Refuse instead, the same way this script refuses to run without the keystore.
[ -n "${VC:-}" ] || { echo "FAIL: VC is not set. The versionCode is an input - a default goes stale and ships a number that installs over nothing. Example: VC=34 VN=2.2.25 ./build.sh"; exit 1; }
[ -n "$VN" ] || { echo "FAIL: VN is not set. The versionName is an input for the same reason. Example: VC=34 VN=2.2.25 ./build.sh"; exit 1; }
case "$VC" in *[!0-9]*|'') echo "FAIL: VC='$VC' is not a whole number"; exit 1;; esac
case "$VN" in *[!0-9.]*|'') echo "FAIL: VN='$VN' is not a dotted version"; exit 1;; esac
OUT=${OUT:-Sentrix-Android-$VN.apk}
# STORE=1 builds the store submission: no REQUEST_INSTALL_PACKAGES, and the updater compiled with
# STORE_BUILD=true so it never checks, downloads or installs. STORE=0 (the default) is the channel
# build that phones installed from GitHub keep updating from.
STORE=${STORE:-0}
echo "building versionCode=$VC versionName=$VN -> $OUT"
sed -i -E "s/android:versionCode=\"[0-9]+\" android:versionName=\"[^\"]+\"/android:versionCode=\"$VC\" android:versionName=\"$VN\"/" AndroidManifest.xml
rm -rf out && mkdir -p out/compiled out/classes out/gen/app/sentrix
if [ "$STORE" = "1" ]; then
  printf 'package app.sentrix;\n\n/** Generated by build.sh for the store submission. */\npublic final class BuildFlags {\n    public static final boolean STORE_BUILD = true;\n    private BuildFlags() {}\n}\n' > out/gen/app/sentrix/BuildFlags.java
  FLAGS=out/gen/app/sentrix/BuildFlags.java
  sed '/REQUEST_INSTALL_PACKAGES/d' AndroidManifest.xml > out/AndroidManifest.store.xml
  MANIFEST=out/AndroidManifest.store.xml
  grep -q REQUEST_INSTALL_PACKAGES "$MANIFEST" && { echo "FAIL: the store manifest still declares REQUEST_INSTALL_PACKAGES"; exit 1; }
else
  FLAGS=src/app/sentrix/BuildFlags.java
  MANIFEST=AndroidManifest.xml
fi
echo "store build: $STORE, manifest: $MANIFEST"
$BT/aapt2 compile --dir res -o out/compiled
$BT/aapt2 link -o out/base.apk -I $AJ --manifest "$MANIFEST" -A assets --min-sdk-version 23 --target-sdk-version 34 --version-code $VC --version-name $VN out/compiled/*.flat
SRCS=$(ls src/app/sentrix/*.java | grep -v '/BuildFlags.java$' | tr '\n' ' ')
javac -source 8 -target 8 -bootclasspath $AJ -d out/classes $FLAGS $SRCS 2>&1 | grep -v "^Note:" || true
WANT=$([ "$STORE" = "1" ] && echo true || echo false)
javap -p -constants -classpath out/classes app.sentrix.BuildFlags | tee out/buildflags.txt
grep -q "STORE_BUILD = $WANT" out/buildflags.txt || { echo "FAIL: BuildFlags.STORE_BUILD is not $WANT"; exit 1; }
$BT/d8 --lib $AJ --min-api 23 --output out out/classes/app/sentrix/*.class
cd out && cp base.apk unsigned.apk && zip -q -j unsigned.apk classes.dex && cd ..
$BT/zipalign -f -p 4 out/unsigned.apk out/aligned.apk
$BT/apksigner sign --ks "$KS" --ks-pass "file:$KS_PASS_FILE" --out "$OUT" out/aligned.apk
$BT/apksigner verify --verbose "$OUT" | head -6
unzip -p "$OUT" assets/build-identity.json > out/identity.json 2>/dev/null \
  || { echo "FAIL: the signed APK carries no assets/build-identity.json, so the build inside it cannot be read"; exit 1; }
python3 - "$VN" "$VC" out/identity.json <<'IDEOF'
import json, sys
want_v, want_c, path = sys.argv[1], int(sys.argv[2]), sys.argv[3]
d = json.load(open(path))
bad = [k for k, v in (("version", want_v), ("versionCode", want_c)) if d.get(k) != v]
if bad:
    sys.exit("FAIL: the APK's identity disagrees with this build on: " + ", ".join(bad) + ": " + json.dumps(d, sort_keys=True))
missing = [k for k in ("product", "commit", "version", "versionCode", "pageId", "pageStamp") if not d.get(k)]
if missing:
    sys.exit("FAIL: the APK's identity is missing: " + ", ".join(missing))
print("PASS: the APK names its own build - %s %s (%s), page %s" % (d["product"], d["version"], d["versionCode"], d["pageStamp"]))
IDEOF
sha256sum "$OUT" | tee "$OUT.sha256"
