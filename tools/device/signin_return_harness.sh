#!/usr/bin/env bash
# Build the sign-in return harness APK: EON's Android project, in a throwaway copy, with the fixture page
# and the probe activity swapped in and a different applicationId so it installs beside nothing and
# publishes nothing. The component itself is the shipped one - it comes from tools/android/signin-return
# through the project's own source tree.
#
#   tools/device/signin_return_harness.sh /path/to/out.apk
#
# Needs JAVA_HOME, ANDROID_SDK_ROOT, node and a checkout with eon-android-src/node_modules installed.
set -euo pipefail

OUT=${1:?usage: signin_return_harness.sh <out.apk>}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "harness: copying the Android project into $WORK"
cp -a "$ROOT/eon-android-src" "$WORK/eon"

cd "$WORK/eon"
# The web tree is a build output; a fresh checkout has none until Capacitor writes it.
npx cap copy android >/dev/null
FIXTURES="$ROOT/tools/device/fixtures/signin-probe"
cp "$FIXTURES/index.html" android/app/src/main/assets/public/index.html
cp "$FIXTURES/MainActivity.java" android/app/src/main/java/com/aethon/eon/MainActivity.java
# A separate applicationId: this build cannot be mistaken for, or update, the shipped app.
sed -i 's/applicationId "com.aethon.eon"/applicationId "com.aethon.signinprobe"/' android/app/build.gradle
# The packaged config names the app too; left as EON it would describe this build as the product.
python3 - <<'PY2'
import json
p='android/app/src/main/assets/capacitor.config.json'
d=json.load(open(p)); d['appId']='com.aethon.signinprobe'; json.dump(d, open(p,'w'), indent=1)
PY2
grep -q 'applicationId "com.aethon.signinprobe"' android/app/build.gradle \
  || { echo "FAIL: the harness build did not get its own applicationId"; exit 1; }

echo "sdk.dir=${ANDROID_SDK_ROOT}" > android/local.properties
cd android
./gradlew --no-daemon -q assembleDebug
APK=$(ls app/build/outputs/apk/debug/*.apk 2>/dev/null | head -1 || true)
test -f "$APK" || { echo "FAIL: no harness APK"; exit 1; }
cp "$APK" "$OUT"
echo "harness APK: $OUT ($(stat -c%s "$OUT") bytes, applicationId com.aethon.signinprobe)"
