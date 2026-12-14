#!/bin/bash
# Build STASH.
#
# Every stage prints that it ran, and every stage can fail the build. A stage whose
# exit status is discarded is not a stage: 1.0.4's first compile had two errors that a
# `| grep ... || true` threw away, and the script signed a 95 MB APK and printed BUILD OK.
set -euo pipefail

# VNAME decides whether this is a test build, and an unset VNAME used to fall through the case below as
# if it were a shipping build - fail-open in the direction that matters, because an unnamed build would
# look shippable. It is required here rather than at the case so no path can skip the check.
VNAME="${VNAME:?stash build needs VNAME - a build with no name cannot be told apart from a shipping one}"

stage() { echo "=== stage: $*"; }
die() { echo "FAILED: $*"; exit 1; }

stage "toolchain"
# Resolve everything relative to this script, so a checkout anywhere builds the same way.
HERE=$(cd "$(dirname "$0")" && pwd)
JDK=$(ls -d "$HOME"/sdk/jdk-17* 2>/dev/null | head -1 || true)
[ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/javac" ] && JDK="$JAVA_HOME"
[ -n "${JDK:-}" ] || die "no JDK 17 under $HOME/sdk"
[ -x "$JDK/bin/javac" ] || die "no javac in $JDK"
export JAVA_HOME="$JDK"
export PATH="$JAVA_HOME/bin:$PATH"
SDK=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/sdk/android-sdk}}
# `|| true` because `ls` exits 2 when the glob matches nothing, and under set -e with pipefail that
# killed the build before the fallback on the next line could choose a build-tools directory.
BT=$(ls -d "$SDK"/build-tools/34.* 2>/dev/null | sort -V | tail -1 || true)
[ -n "$BT" ] || BT=$SDK/build-tools/34.0.0
PLAT=$SDK/platforms/android-34/android.jar
for t in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$PLAT"; do
  [ -e "$t" ] || die "missing $t"
done
JAVACV=$(javac -version 2>&1 | tail -1)
echo "javac $JAVACV ($(command -v javac)), build-tools $(basename "$BT"), platform $(basename "$(dirname "$PLAT")")"
case "$JAVACV" in
  javac\ 17*) : ;;
  *) die "javac is not 17 ($JAVACV from $(command -v javac)); a newer javac silently changes what -source 8 -bootclasspath produce" ;;
esac

# The version and the signer are inputs, never defaults. A defaulted versionName is a build
# nobody can describe afterwards, and a defaulted keystore path is a build that signs with
# whatever happens to sit next to this script. Both are stated by the caller or the build
# stops here, by name.
stage "inputs"
[ -n "$VNAME" ] || die "VNAME is not set: state the versionName this build carries (VNAME=1.0.6 or VNAME=1.0.6-test)"
[ -n "${VCODE:-}" ] || die "VCODE is not set: state the versionCode this build carries (VCODE=7)"
case "$VNAME" in
  *[!A-Za-z0-9._-]*) die "VNAME '$VNAME' carries characters a versionName cannot: letters, digits, dot, dash, underscore";;
esac
case "$VCODE" in
  *[!0-9]*) die "VCODE '$VCODE' is not a whole number";;
esac
[ "$VCODE" -ge 1 ] || die "VCODE must be 1 or more, got $VCODE"
echo "version: versionName $VNAME versionCode $VCODE (as stated by the caller)"
[ -n "${KS:-}" ] || die "KS is not set: state the keystore this build signs with (KS=/path/to/keystore.jks)"
[ -f "$KS" ] || die "no keystore at $KS - set KS to the signing keystore"

APP=${1:-$HERE/app}
OUT=${2:-$HERE/out}
AAR=${3:-/tmp/aar}
[ -d "$APP" ] || die "no app at $APP"
[ -d "$AAR" ] || die "no engine jars at $AAR"

# A test build must never be mistakable for a shipping artifact: it may not be
# written to the shipping output dir, it gets its own file name, and it drops a
# marker next to itself. Test builds go out on a test tag, never as a normal
# release next to the real one.
TESTBUILD=0
case "$VNAME" in
  *test*|*TEST*)
    TESTBUILD=1
    case "$OUT" in
      "$HOME/mavix/out"|"$HOME/mavix/out/") die "a test build cannot use the shipping output dir $OUT";;
    esac
    echo "=== TEST BUILD $VNAME - never publish this as a normal release ===";;
esac

stage "clean"
rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/gen"
cd "$APP"

stage "resources (aapt2)"
$BT/aapt2 compile --dir res -o "$OUT/res.zip"
# A test build is the only build anything can look inside: run-as needs a debuggable app to read its own
# files, and the runtime style layer reads a token file only in a debuggable build (a release build ignores
# the file entirely, so a stray one on a person's phone cannot move the look). So the test build carries
# android:debuggable and the shipping build does not - written into a copy of the manifest rather than
# relying on an aapt2 flag, and asserted from the signed APK's own badging further down.
MANIFEST=AndroidManifest.xml
if [ "$TESTBUILD" = 1 ]; then
  MANIFEST="$OUT/AndroidManifest.test.xml"
  sed 's|package="com.aethon.stash">|package="com.aethon.stash" android:debuggable="true">|' AndroidManifest.xml > "$MANIFEST"
  grep -q 'android:debuggable="true"' "$MANIFEST" || die "the test manifest was written without android:debuggable, so the build would not be one anything can look inside"
  echo "test manifest: android:debuggable=\"true\" (a shipping build never carries it)"
  DEBUG_FLAG="--debug-mode"
else
  DEBUG_FLAG=""
fi
# The APK names its own build, before anything is linked into it. STASH packages no page, so the document
# says that rather than leaving the field out: a reader that finds no stamp at all cannot tell "no web build"
# from "the build forgot", and those are the two things the fleet check most needs to tell apart.
python3 "$HERE/../tools/release/stash-payload-stamp.py" --assets assets \
  --version "$VNAME" --commit "${GITHUB_SHA:-$(git -C "$HERE/.." rev-parse HEAD)}"
python3 "$HERE/../tools/release/stash-payload-stamp.py" --assets assets --show > "$OUT/version-json.txt" \
  || die "the APK's own identity document could not be read back after it was written"
echo "identity: $(grep -o '\"payload\": *\"[^\"]*\"' "$OUT/version-json.txt" | head -1)"
$BT/aapt2 link -o "$OUT/base.apk" -I $PLAT --manifest "$MANIFEST" $DEBUG_FLAG \
  --java "$OUT/gen" --extra-packages com.yausername.youtubedl_android \
  -A assets --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$VCODE" --version-name "$VNAME" "$OUT/res.zip"
[ -s "$OUT/base.apk" ] || die "aapt2 produced no base.apk"
echo "resources: $(stat -c%s "$OUT/base.apk") bytes of base.apk"

stage "compile (javac)"
CP="$AAR/lib/classes.jar:$AAR/ffmpeg-classes.jar:$AAR/kotlin-stdlib.jar:$AAR/jackson-databind.jar:$AAR/jackson-core.jar:$AAR/jackson-annotations.jar:$AAR/commons-io.jar"
if ! javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath $PLAT -classpath "$CP" -d "$OUT/classes" \
  $(find "$OUT/gen" -name '*.java') $(find src -name '*.java') > "$OUT/javac.log" 2>&1; then
  echo "JAVAC FAILED - not dexing, not signing"
  grep -v '^Note:' "$OUT/javac.log" | tail -40
  exit 1
fi
[ -f "$OUT/classes/com/aethon/stash/MainActivity.class" ] || die "javac produced no MainActivity.class"
echo "compile: $(find "$OUT/classes" -name '*.class' | wc -l) classes"

stage "dex (d8)"
LIBS="$AAR/lib/classes.jar $AAR/ffmpeg-classes.jar $AAR/youtubedl-common.jar $AAR/kotlin-stdlib.jar $AAR/jackson-databind.jar $AAR/jackson-core.jar $AAR/jackson-annotations.jar $AAR/commons-io.jar $AAR/commons-compress.jar"
for j in $LIBS; do [ -f "$j" ] || die "missing jar $j"; done
if ! $BT/d8 --lib $PLAT --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class') $LIBS > "$OUT/d8.log" 2>&1; then
  echo "D8 FAILED"
  grep -vE '^Warning|Proguard' "$OUT/d8.log" | tail -30
  exit 1
fi
[ -s "$OUT/dex/classes.dex" ] || die "d8 produced no classes.dex"
echo "dex: $(stat -c%s "$OUT/dex/classes.dex") bytes, sha256 $(sha256sum "$OUT/dex/classes.dex" | cut -d' ' -f1)"

stage "package (zip dex + libraries)"
cp "$OUT/base.apk" "$OUT/unaligned.apk"
(cd "$OUT/dex" && zip -q -X "$OUT/unaligned.apk" classes.dex)
# The ABIs this build actually packed, written from the same expansion the loop below iterates - not from
# a constant somewhere else that happens to equal it. The release reads this file as the claim it measures
# the APK against, so a file written from anything but the expansion that packed would make the gate prove
# its own copy of the answer instead of the build's.
PACKED_ABIS=""
for abi in ${ABIS:-arm64-v8a armeabi-v7a}; do
  mkdir -p "$OUT/lib/$abi"
  n1=0; for f in "$AAR"/lib/jni/"$abi"/*.so; do [ -e "$f" ] && n1=$((n1+1)); done
  n2=0; for f in "$AAR"/ffm/jni/"$abi"/*.so; do [ -e "$f" ] && n2=$((n2+1)); done
  [ "$n1" -ge 1 ] || die "no engine libraries for $abi under $AAR/lib/jni"
  [ "$n2" -ge 1 ] || die "no ffmpeg libraries for $abi under $AAR/ffm/jni"
  cp "$AAR"/lib/jni/"$abi"/*.so "$OUT/lib/$abi/"
  cp "$AAR"/ffm/jni/"$abi"/*.so "$OUT/lib/$abi/"
  echo "libraries $abi: $n1 engine + $n2 ffmpeg"
  PACKED_ABIS="$PACKED_ABIS $abi"
done
PACKED_ABIS=${PACKED_ABIS# }
printf '%s\n' "$PACKED_ABIS" > "$OUT/stash-abis.txt"
echo "this build packed: $PACKED_ABIS (recorded in $OUT/stash-abis.txt)"
(cd "$OUT" && zip -q -r -X unaligned.apk lib)

stage "gate (class resolution + engine payloads)"
"$HERE/check-links.sh" "$OUT/unaligned.apk" $LIBS || die "gate refused this build - not signing"

if [ "${RUN_TESTS:-1}" = "1" ]; then
  stage "unit tests"
  [ -f "$AAR/json.jar" ] || die "$AAR/json.jar missing; cannot run the tests (set RUN_TESTS=0 to skip, and then say the build proves nothing about behaviour)"
  TCP="$OUT/classes:$AAR/lib/classes.jar:$AAR/ffmpeg-classes.jar:$AAR/youtubedl-common.jar:$AAR/kotlin-stdlib.jar:$AAR/jackson-databind.jar:$AAR/jackson-core.jar:$AAR/jackson-annotations.jar:$AAR/commons-io.jar:$AAR/json.jar"
  mkdir -p "$OUT/tests"
  javac -nowarn -encoding UTF-8 -source 8 -target 8 -classpath "$TCP" -d "$OUT/tests" "$HERE/tests/Tests.java" || die "the tests did not compile"
  if ! ( cd "$HERE" && java -cp "$OUT/tests:$TCP" Tests ) > "$OUT/tests.log" 2>&1; then
    echo "TESTS FAILED"
    grep -E '^FAIL|^RESULT' "$OUT/tests.log" | head -30
    exit 1
  fi
  grep '^RESULT' "$OUT/tests.log"
else
  echo "=== stage: unit tests SKIPPED (RUN_TESTS=0) - this build proves nothing about behaviour"
fi

stage "align"
$BT/zipalign -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"
[ -s "$OUT/aligned.apk" ] || die "zipalign produced nothing"

stage "sign"
# The keystore passphrase is never kept in this script or in the repo: a public repo would
# publish it. Set KS_PASS_FILE (a file only the build can read) or KS_PASS.
[ -n "${KS:-}" ] || die "KS is not set: state the keystore this build signs with (KS=/path/to/keystore.jks)"
KS_ALIAS=${KS_ALIAS:-stash}
[ -f "$KS" ] || die "no keystore at $KS - set KS to the signing keystore"
if [ -n "${KS_PASS_FILE:-}" ]; then
  [ -f "$KS_PASS_FILE" ] || die "KS_PASS_FILE is set but $KS_PASS_FILE does not exist"
  KS_PASS=$(tr -d '\r\n' < "$KS_PASS_FILE")
elif [ -z "${KS_PASS:-}" ]; then
  die "no keystore passphrase: set KS_PASS_FILE or KS_PASS. It is deliberately not stored here."
fi
[ -n "$KS_PASS" ] || die "the keystore passphrase is empty"
$BT/apksigner sign --ks "$KS" --ks-key-alias "$KS_ALIAS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out "$OUT/stash.apk" "$OUT/aligned.apk"
[ -s "$OUT/stash.apk" ] || die "apksigner produced nothing"

stage "verify the build states what it was told"
BADGE=$($BT/aapt2 dump badging "$OUT/stash.apk")
GOTNAME=$(echo "$BADGE" | sed -n "s/^package: name='[^']*' versionCode='[0-9]*' versionName='\([^']*\)'.*/\1/p" | head -1)
GOTCODE=$(echo "$BADGE" | sed -n "s/^package: name='[^']*' versionCode='\([0-9]*\)'.*/\1/p" | head -1)
[ -n "$GOTNAME" ] || die "the signed APK states no versionName"
[ -n "$GOTCODE" ] || die "the signed APK states no versionCode"
[ "$GOTNAME" = "$VNAME" ] || die "the APK says versionName '$GOTNAME' but VNAME is '$VNAME'"
[ "$GOTCODE" = "$VCODE" ] || die "the APK says versionCode '$GOTCODE' but VCODE is '$VCODE'"
echo "version: the APK carries versionName $GOTNAME versionCode $GOTCODE, as stated"
# The debuggable flag is asserted in both directions from the artifact itself, not from the manifest that was
# asked for: a test build that came out not debuggable cannot be read by run-as and cannot load a style, and a
# shipping build that came out debuggable is a shipping build anyone can attach to.
case "$BADGE" in
  *application-debuggable*)
    if [ "$TESTBUILD" != 1 ]; then die "the APK says application-debuggable and this is not a test build: a shipping build must not be debuggable"; fi
    echo "debuggable: yes, as a test build should be";;
  *)
    if [ "$TESTBUILD" = 1 ]; then
      echo "the badging this verdict was read from:"
      echo "$BADGE" | head -20 | sed 's/^/    /'
      die "this is a test build and the APK is not debuggable, so run-as cannot read its files and a style could not be photographed"
    fi
    echo "debuggable: no, as a shipping build must be";;
esac

stage "verify signature"
$BT/apksigner verify "$OUT/stash.apk" || die "the signed APK does not verify"
CERT=$($BT/apksigner verify --print-certs "$OUT/stash.apk" | grep -m1 'SHA-256 digest' | sed 's/.*digest: *//')
[ -n "$CERT" ] || die "no certificate digest"
# The one failure nobody sees until an update is refused: a build signed with a different key
# installs fine on a fresh phone and refuses to install over anything already there. A shipping
# build is held to the recorded certificate; a gate build may use another key but says so loudly.
EXPECTED_CERT=6d1a0123f59c6dd0b1e7075ce2269e92b830992e04ec5a7aafe9131b0221d1fb
if [ "$TESTBUILD" = "1" ]; then
  if [ "$CERT" = "$EXPECTED_CERT" ]; then
    echo "signer: $CERT (the shipping key)"
  else
    echo "GATE KEY: signed with $CERT, not the shipping key $EXPECTED_CERT"
    echo "          this build cannot install over an install signed with the shipping key"
  fi
else
  [ "$CERT" = "$EXPECTED_CERT" ] || die "signed with $CERT, not the shipping key $EXPECTED_CERT - a build signed with another key cannot install over an existing install, so it must not ship"
  echo "signer: $CERT (matches the shipping key)"
fi

if [ "$TESTBUILD" = "1" ]; then
  mv "$OUT/stash.apk" "$OUT/stash-test-$VNAME.apk"
  H=$(sha256sum "$OUT/stash-test-$VNAME.apk" | cut -d" " -f1)
  [ ${#H} -eq 64 ] || die "could not hash the test build"
  { echo "TEST BUILD ONLY - not a shipping artifact."; echo "versionName $VNAME versionCode $VCODE"; echo "sha256 $H"; echo "signer certificate $CERT"; echo "Publish on a test tag marked pre-release, never as a normal release next to the shipping app."; } > "$OUT/TEST-ONLY.txt"
  echo "TEST BUILD OK -> $OUT/stash-test-$VNAME.apk"; ls -lh "$OUT/stash-test-$VNAME.apk"; cat "$OUT/TEST-ONLY.txt"
else
  H=$(sha256sum "$OUT/stash.apk" | cut -d" " -f1)
  [ ${#H} -eq 64 ] || die "could not hash the build"
  echo "BUILD OK -> $OUT/stash.apk sha256 $H"; ls -lh "$OUT/stash.apk"
fi
