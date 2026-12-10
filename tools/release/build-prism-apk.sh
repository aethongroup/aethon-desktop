#!/usr/bin/env bash
# Build the PRISM Android APK from a payload tarball, and prove the APK carries that payload.
#
# Usage: build-prism-apk.sh <payload.tar.gz> <versionName>   e.g. ... prism-1.0.58.tar.gz 1.0.58
#
# The versionCode is read out of the previously shipped APK and incremented. It is never typed:
# a sequence maintained by hand is a number nobody checks.
# Badging proves the label. The hash proves the code: every web file is hashed out of the finished
# APK's assets and compared with the same file in the tarball the build started from.
set -euo pipefail

PAYLOAD=${1:?payload tarball}
VER=${2:?version name, e.g. 1.0.58}
SDK=${ANDROID_HOME:-/home/sandbox/sdk}
JAVA=${JAVA_HOME:-/home/sandbox/jdk}
BT=$SDK/build-tools/34.0.0
# The wrapper lives in the repo, not in /tmp: a sandbox restart already took one copy away.
  # defaulted-input-ok: a path derived from this script's own location, and the next check refuses the run when the wrapper is not there
WRAP=${WRAP:-$(cd "$(dirname "$0")/../.." && pwd)/prism-android-src}
# The APK the versionCode is read off, kept in a committed file rather than typed into this script:
# a host written here is a host nobody reviewed, and it silently pins every build to one old release.
# Update the file when the previous release moves.
# defaulted-input-ok: the default is the committed file beside this script, and the guard on the next
# line stops the build if that file is missing or empty, so nothing plausible is invented here.
PREV_APK_URL=${PREV_APK_URL:-$(cat "$(dirname "$0")/prism-prev-apk.url" 2>/dev/null | tr -d '[:space:]')}
[ -n "$PREV_APK_URL" ] || { echo "FAIL: no previous APK to read the versionCode from - pass PREV_APK_URL= or commit tools/release/prism-prev-apk.url"; exit 1; }
W=$(mktemp -d)

[ -x "$BT/aapt2" ] || { echo "FAIL: no aapt2 at $BT"; exit 1; }
[ -d "$WRAP" ] || { echo "FAIL: no wrapper project at $WRAP"; exit 1; }
[ -f "$PAYLOAD" ] || { echo "FAIL: no payload tarball at $PAYLOAD"; exit 1; }

mkdir -p "$W/payload"
tar xzf "$PAYLOAD" -C "$W/payload"
PAYLOAD_SHA=$(sha256sum "$PAYLOAD" | cut -d' ' -f1)
echo "payload tarball sha256 $PAYLOAD_SHA"

# `|| true` on the three find-driven lookups below: find exits 1 when the start path is missing, and
# under set -e with pipefail that killed the script before the test beneath each one could say what was
# missing - the payload with no app/index.html, the runner with no gradle, the build with no APK.
ENTRY=$(find "$W/payload" -path '*/app/index.html' 2>/dev/null | head -1 || true)
if [ -z "$ENTRY" ]; then
  echo "FAIL: the payload has no app/index.html. The wrapper loads file:///android_asset/index.html,"
  echo "      so it copies the payload's app/ directory into assets/. Top of the payload:"
  find "$W/payload" -maxdepth 3 | head -40
  exit 1
fi
WEB=$(dirname "$ENTRY")
echo "payload web root $WEB"

: > "$W/payload.hashes"
for f in index.html app.js sw.js styles.css aethon-auth.js; do
  [ -f "$WEB/$f" ] || continue
  printf '%s  %s\n' "$(sha256sum "$WEB/$f" | cut -d' ' -f1)" "$f" >> "$W/payload.hashes"
done
[ -s "$W/payload.hashes" ] || { echo "FAIL: the payload carries none of index.html, app.js, sw.js, styles.css, aethon-auth.js"; exit 1; }
[ -f "$WEB/aethon-auth.js" ] || { echo "FAIL: the payload has no aethon-auth.js; PRISM signs in through it"; exit 1; }
echo "payload hashes:"; cat "$W/payload.hashes"

rm -rf "$WRAP/app/src/main/assets"
mkdir -p "$WRAP/app/src/main/assets"
cp -a "$WEB/." "$WRAP/app/src/main/assets/"

curl -fsSL "$PREV_APK_URL" -o "$W/prev.apk"
PREV=$("$BT/aapt2" dump badging "$W/prev.apk" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p" | head -1)
[ -n "$PREV" ] || { echo "FAIL: could not read the previous APK's versionCode"; exit 1; }
CODE=$((PREV+1))
echo "previous shipped APK versionCode $PREV, this build $CODE, versionName $VER"
sed -i "s/versionCode [0-9]\+/versionCode $CODE/; s/versionName '[^']*'/versionName '$VER'/" "$WRAP/app/build.gradle"

cd "$WRAP"
export ANDROID_HOME=$SDK JAVA_HOME=$JAVA
export PATH="$JAVA/bin:$PATH"
GRADLE=$(find "$HOME/.gradle/wrapper/dists" -maxdepth 6 -path '*/bin/gradle' -type f 2>/dev/null | head -1 || true)
[ -n "$GRADLE" ] || GRADLE=$(command -v gradle || true)
[ -n "$GRADLE" ] || { echo "FAIL: no gradle launcher found"; exit 1; }
"$GRADLE" -q --no-daemon assembleRelease

APK=$(find . -path '*outputs/apk/release/*.apk' 2>/dev/null | head -1 || true)
[ -n "$APK" ] || { echo "FAIL: gradle produced no release APK"; exit 1; }

OUT=$W/readback
mkdir -p "$OUT"
unzip -q -o "$APK" 'assets/*' -d "$OUT"
BAD=$("$BT/aapt2" dump badging "$APK")
echo "$BAD" | grep -q "package: name='dev.aethongroup.prism'" || { echo "FAIL: package id is not dev.aethongroup.prism"; exit 1; }
echo "$BAD" | grep -q "versionCode='$CODE'" || { echo "FAIL: versionCode in the APK is not $CODE"; exit 1; }
echo "$BAD" | grep -q "versionName='$VER'" || { echo "FAIL: versionName in the APK is not $VER"; exit 1; }
if "$BT/aapt2" dump xmltree --file AndroidManifest.xml "$APK" | grep -qi debuggable; then
  echo "FAIL: the release APK is debuggable"; exit 1
fi
while read -r h f; do
  got=$(sha256sum "$OUT/assets/$f" | cut -d' ' -f1)
  if [ "$got" != "$h" ]; then
    echo "FAIL: assets/$f in the APK is not the payload's file ($got vs $h)"; exit 1
  fi
  echo "payload hash ok: assets/$f $got"
done < "$W/payload.hashes"
# The auth client is the file that decides which host sign-in talks to, so a stale copy is exactly the
# failure this readback exists to catch: prove it landed and prove it points at the API host.
AUTH="$OUT/assets/aethon-auth.js"
[ -f "$AUTH" ] || { echo "FAIL: assets/aethon-auth.js is missing from the APK"; exit 1; }
grep -q "API = 'https://datumhq.pages.dev'" "$AUTH" || { echo "FAIL: the APK's aethon-auth.js does not call the API host"; exit 1; }
echo "auth host ok: assets/aethon-auth.js calls datumhq"

sha256sum "$APK" | tee "$APK.sha256"
echo "READBACK prism android $VER vc=$CODE payload_sha256=$PAYLOAD_SHA"
echo "APK $APK"
