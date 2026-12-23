#!/usr/bin/env bash
# Build the return-leg probe APK: LUCID's Android project, in a throwaway copy, with its own
# applicationId, the product's own web tree, the pinned shared handler, and one probe class.
#
#   tools/device/signin_stub/harness.sh /path/to/out.apk
#
# What is NOT changed, because the proof is about the shipped code:
#   - the shared handler and the account control: the exact bytes from datumhq, the handler's
#     sha256 checked against tools/release/datum-oauth.pin.json before anything is built;
#   - the Capacitor component (SigninReturnPlugin.java) and the app's own origin, which stays
#     https://lucid-aethon.pages.dev so the handler's client table resolves LUCID's real row;
#   - lucid-web's pages, except for one inserted <script> that points the handler's API origin at
#     the local stub (printed in full below, and it is the only edit to the page).
#
# What IS changed, in the copy only: applicationId, cleartext (the stub is on 127.0.0.1), mixed
# content (the page is https and the stub is http), and the probe class registered as the app's
# Application. Nothing here is published; the copy is deleted on exit.
#
# Needs JAVA_HOME, ANDROID_SDK_ROOT, node, curl and a checkout with lucid-android-src/node_modules.
set -euo pipefail

OUT=${1:?usage: harness.sh <out.apk>}
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "harness: copying the LUCID Android project into $WORK"
cp -a "$ROOT/lucid-android-src" "$WORK/lucid"
cd "$WORK/lucid"

# The web tree the app ships is the served site plus native.js, which the payload parity check in
# lucid-build-android.yml already requires. Same shape here, from the same two places.
echo "harness: building the web tree from lucid-web + the app's native.js"
rm -rf www
mkdir -p www
( cd "$ROOT/lucid-web" && tar -cf - --exclude=tests . ) | ( cd www && tar -xf - )
cp "$ROOT/lucid-android-src/www/native.js" www/native.js

# The shared handler and the account control, fetched here and pinned before use.
SHARED="$WORK/shared"
mkdir -p "$SHARED"
curl -fsS --max-time 30 'https://datumhq.pages.dev/datum-oauth.v1.js' -o "$SHARED/datum-oauth.v1.js" \
  || { echo "FAIL: the shared handler could not be fetched, so there is nothing to prove against"; exit 1; }
curl -fsS --max-time 30 'https://datumhq.pages.dev/datum-account.js' -o "$SHARED/datum-account.js" \
  || { echo "FAIL: the shared account control could not be fetched"; exit 1; }
PIN=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["sha256"])' "$ROOT/tools/release/datum-oauth.pin.json")
GOT=$(sha256sum "$SHARED/datum-oauth.v1.js" | cut -d' ' -f1)
[ "$GOT" = "$PIN" ] || { echo "FAIL: the handler served today is $GOT, the pin says $PIN - refusing to prove the app's half against bytes that are not the ones it ships"; exit 1; }
ACC=$(sha256sum "$SHARED/datum-account.js" | cut -d' ' -f1)
echo "harness: shared handler $GOT (matches the pin); account control $ACC (no pin exists for it - recorded here)"

# The one edit to the page: the handler's API origin, pointed at the stub. Bodies cannot be
# rewritten by a WebViewClient, so the exchange itself has to go out through the page's own fetch.
python3 - "$WORK/lucid/www/index.html" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
anchor = '<script src="https://datumhq.pages.dev/datum-oauth.v1.js'
i = s.find(anchor)
if i < 0:
    raise SystemExit("FAIL: index.html does not load the shared handler where this harness expects it")
shim = ('<script>/* signin-stub harness only: the local stub stands where the provider API stands. '
        'Nothing else about the page changes. */\n'
        '(function(){var A="https://datumhq.pages.dev",B="http://127.0.0.1:8787",f=window.fetch;'
        'window.fetch=function(u,o){try{var s=String(u);if(s.indexOf(A+"/api/")===0){u=B+s.slice(A.length);}}'
        'catch(e){}return f.call(this,u,o);};})();\n</script>\n')
s = s[:i] + shim + s[i:]
open(p, 'w', encoding='utf-8').write(s)
print("harness: inserted the stub shim before the shared handler in index.html")
print("harness: " + shim.strip().splitlines()[1])
PY

# The release build puts the callback page in the packaged tree from the app's own www (products.json
# android.extra: www/auth/index.html). The probe builds its own web tree from lucid-web, so the page is
# absent unless it is placed the same way - and a run without it cannot exercise the callback at all.
mkdir -p android/app/src/main/assets/public/auth
if [ ! -f android/app/src/main/assets/public/auth/index.html ]; then
  cp "$ROOT/lucid-android-src/www/auth/index.html" android/app/src/main/assets/public/auth/index.html \
    || { echo "FAIL: the app's callback page is missing at lucid-android-src/www/auth/index.html"; exit 1; }
  echo "harness: placed the app's callback page in the packaged tree, as the release build does"
fi

# The callback page carries the shim too. The exchange is made by the handler on whatever document
# runs it, and in the 302 shape that document is the callback page - which had no shim, so its token
# request went to the real provider and came back invalid_grant for a code the stub had issued
# (run 49554881390). That also made the run's "no production request was made" line false, which is
# the kind of claim this harness exists to stop making. A page with no shim now fails the build.
python3 - <<'PY'
import io, os
p = 'android/app/src/main/assets/public/auth/index.html'
if not os.path.exists(p):
    raise SystemExit('FAIL: the callback page is not in the packaged tree, so the exchange cannot be kept local')
s = io.open(p, encoding='utf-8').read()
shim = ('<script>/* signin-stub harness only: the stub stands where the provider API stands, on this page too. */'
        '(function(){var A="https://datumhq.pages.dev",B="http://127.0.0.1:8787",f=window.fetch;'
        'window.fetch=function(u,o){try{var s=String(u);if(s.indexOf(A+"/api/")===0){u=B+s.slice(A.length);}}'
        'catch(e){}return f.call(this,u,o);};})();</script>')
i = s.lower().find('<head>')
if i < 0:
    raise SystemExit('FAIL: the callback page has no <head>, so the shim has nowhere to go')
if 'B="http://127.0.0.1:8787"' not in s:
    s = s[:i + 6] + shim + s[i + 6:]
    io.open(p, 'w', encoding='utf-8').write(s)
print('harness: the callback page carries the stub shim too')
PY

# This build's own identity, and mixed content so an https page may reach the stub. The hostname
# is deliberately NOT changed: the handler's client table is keyed by the page's origin.
python3 - <<'PY'
import json
d = json.load(open('capacitor.config.json'))
d['appId'] = 'com.aethon.lucidprobe'
d.setdefault('android', {})['allowMixedContent'] = True
json.dump(d, open('capacitor.config.json', 'w'), indent=2)
print('harness: source config appId=%s hostname=%s allowMixedContent=%s'
      % (d['appId'], d.get('server', {}).get('hostname'), d['android']['allowMixedContent']))
PY

sed -i 's/applicationId "com.aethon.lucid"/applicationId "com.aethon.lucidprobe"/' android/app/build.gradle
grep -q 'applicationId "com.aethon.lucidprobe"' android/app/build.gradle \
  || { echo "FAIL: the probe build did not get its own applicationId"; exit 1; }

# The version is stamped at build time and the tree carries 0 on purpose - a build that forgets to stamp
# cannot install over anything. This probe is not a release, so it stamps its own positive value; without
# it gradle refuses to configure and the gate reports a build failure that is about the harness, not the app.
# Anchored to the line: the first "versionCode 0" in build.gradle is inside the comment that explains why
# it is 0, and a substitution that edits the comment leaves the real line at 0.
sed -i -E 's/^([[:space:]]*)versionCode [0-9]+/\1versionCode 1/' android/app/build.gradle
sed -i -E 's/^([[:space:]]*)versionName "[^"]*"/\1versionName "0.0.0-probe"/' android/app/build.gradle
grep -qE '^[[:space:]]*versionCode 1' android/app/build.gradle || { echo "FAIL: the probe's versionCode did not land in build.gradle"; exit 1; }

# Cleartext for 127.0.0.1 and the probe Application. Both only in this copy.
python3 - <<'PY'
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
if 'android:name=".ProbeApp"' not in s:
    s = s.replace('<application\n', '<application\n        android:name=".ProbeApp"\n        android:usesCleartextTraffic="true"\n', 1)
open(p, 'w', encoding='utf-8').write(s)
assert 'android:name=".ProbeApp"' in s and 'usesCleartextTraffic="true"' in s
print('harness: manifest carries the probe Application and cleartext for the local stub')
PY

cp "$ROOT/tools/device/signin_stub/ProbeApp.java" android/app/src/main/java/com/aethon/lucid/ProbeApp.java

# Capacitor writes the packaged config from the source one, so the copy happens after the edit.
npx cap copy android >/dev/null
python3 - <<'PY'
import json
d = json.load(open('android/app/src/main/assets/capacitor.config.json'))
assert d.get('appId') == 'com.aethon.lucidprobe', 'the packaged config still names %s' % d.get('appId')
assert d.get('android', {}).get('allowMixedContent') is True, 'the packaged config forbids mixed content'
assert d.get('server', {}).get('hostname') == 'lucid-aethon.pages.dev', 'the app origin was changed: %s' % d.get('server')
print('harness: packaged config appId=com.aethon.lucidprobe hostname=%s mixed content allowed'
      % d['server']['hostname'])
PY
mkdir -p android/app/src/main/assets/shared
cp "$SHARED/datum-oauth.v1.js" "$SHARED/datum-account.js" android/app/src/main/assets/shared/
# The whole sign-in surface, not just the handler: the page's own account control opens the shared auth
# modal, which loads auth-modal.v1.js and asks /api/auth/providers. Until 49567127026 those went to the
# real provider, so the stub was never the provider for the calls that mattered. The modal is served
# from these bytes, fetched once here and recorded, and the provider list is answered by the probe.
curl -fsS --max-time 30 'https://datumhq.pages.dev/auth-modal.v1.js' -o "$SHARED/auth-modal.v1.js" \
  || { echo "FAIL: the shared auth modal could not be fetched, so the sign-in surface cannot be kept local"; exit 1; }
cp "$SHARED/auth-modal.v1.js" android/app/src/main/assets/shared/
echo "harness: auth-modal.v1.js $(sha256sum "$SHARED/auth-modal.v1.js" | cut -d' ' -f1) ($(stat -c%s "$SHARED/auth-modal.v1.js") bytes)"
test -f android/app/src/main/assets/public/index.html || { echo "FAIL: the web tree did not reach the APK's assets"; exit 1; }
grep -q '127.0.0.1:8787' android/app/src/main/assets/public/index.html \
  || { echo "FAIL: the packaged page does not carry the stub shim"; exit 1; }

echo "sdk.dir=${ANDROID_SDK_ROOT}" > android/local.properties
cd android
# The shipped build is the `direct` flavour (the one with the self-updater), so the probe is built
# from the same flavour. The output path carries the flavour and the build type, which is why a
# hard-coded app/build/outputs/apk/debug finds nothing - run 49510369366 stopped exactly there.
# A RATE LIMIT IS NOT A VERDICT ABOUT THE APK. On 2026-12-23 the control gate for LUCID 1.10.140 failed at this
# build with "Could not GET .../jsr305-3.0.2.pom. Received status code 429 from server: Too Many Requests" and
# "Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.0" - the probe never compiled, so the gate never
# reached the app, and the job read as a build failure. Maven Central throttles shared runner IPs and will keep
# doing it. So the resolve is retried a bounded number of times with a wait, and ONLY on the rate-limit signature:
# anything else still fails on the first try with gradle's own message, because a real resolution failure retried
# three times is a slower way of saying the same thing.
_gradle_try() {
  local log="$1" attempt=1 rc=0
  while :; do
    set +e
    ./gradlew --no-daemon -q assembleDirectDebug > "$log" 2>&1
    rc=$?
    set -e
    [ "$rc" -eq 0 ] && { cat "$log"; return 0; }
    if grep -qiE 'status code 429|Too Many Requests|rate.?limit' "$log" && [ "$attempt" -lt 4 ]; then
      echo "the probe's dependency resolve was rate limited (attempt $attempt of 3); waiting $((attempt * 45))s and asking again"
      grep -iE 'status code 429|Too Many Requests' "$log" | head -2
      sleep $((attempt * 45)); attempt=$((attempt + 1)); continue
    fi
    cat "$log"
    if grep -qiE 'status code 429|Too Many Requests|rate.?limit' "$log"; then
      echo "COULD-NOT-RUN: the probe's dependencies were rate limited three times, so the probe never compiled and this gate says nothing about the app."
      return 3
    fi
    return "$rc"
  done
}
_gradle_try "${RUNNER_TEMP:-/tmp}/probe-gradle.log" || exit $?
APK=$(find app/build/outputs/apk -name '*.apk' -path '*direct*debug*' 2>/dev/null | head -1 || true)
[ -n "$APK" ] || APK=$(find app/build/outputs/apk -name '*.apk' -path '*debug*' | head -1)
if [ -z "$APK" ] || [ ! -f "$APK" ]; then
  echo "FAIL: the build wrote no debug APK; what is under app/build/outputs/apk:"
  find app/build/outputs/apk -name '*.apk' -printf '  %p\n' 2>/dev/null || echo "  (nothing)"
  exit 1
fi
echo "harness: the build wrote $APK"
cp "$APK" "$OUT"

# Read the artifact back rather than trusting the build: its own id, the pinned bytes inside it.
AAPT=$(ls "$ANDROID_SDK_ROOT"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1 || true)
"$AAPT" dump badging "$OUT" > "$WORK/badging.txt"
grep -q "package: name='com.aethon.lucidprobe'" "$WORK/badging.txt" \
  || { echo "FAIL: the APK does not carry the probe applicationId: $(head -1 "$WORK/badging.txt")"; exit 1; }
unzip -p "$OUT" assets/shared/datum-oauth.v1.js > "$WORK/in-apk.js"
INAPK=$(sha256sum "$WORK/in-apk.js" | cut -d' ' -f1)
[ "$INAPK" = "$PIN" ] || { echo "FAIL: the handler inside the APK is $INAPK, not the pinned $PIN"; exit 1; }
echo "harness APK: $OUT ($(stat -c%s "$OUT") bytes, applicationId com.aethon.lucidprobe, handler $INAPK)"
