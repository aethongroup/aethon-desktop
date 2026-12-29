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

STAGE=startup
stage() { STAGE="$*"; echo "=== stage: $STAGE"; }
die() { echo "FAILED: $*"; exit 1; }
# A stage that fails says which stage it was. A log that ends in a bare exit status is a log somebody
# has to read line by line to find out what stopped, and that is the cost this line removes.
trap 'rc=$?; if [ "$rc" -ne 0 ]; then echo "FAILED in stage: $STAGE (exit $rc) - the last message above says why"; fi' EXIT
# Every timestamp this build writes comes from one clock, in one zone, so a second build of the same
# tree is the same bytes rather than the same code.
export TZ=UTC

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

# A test build must never be mistakable for a shipping artifact: it may not be
# written to the shipping output dir, it gets its own file name, and it drops a
# marker next to itself. Test builds go out on a test tag, never as a normal
# release next to the real one.
TESTBUILD=0
case "$VNAME" in
  *test*|*TEST*)
    TESTBUILD=1
    echo "=== TEST BUILD $VNAME - never publish this as a normal release ===";;
esac

# A shipping build's two numbers have to agree, because the in-app updater compares the feed's versionCode
# with the installed one and the APK's own with both. tools/make-update-json.sh derives the code as
# major*10000+minor*100+patch, so a shipping build whose code disagrees with its name is a release that can
# never be offered. A test build is exempt: its name is not a release.
if [ "$TESTBUILD" = 0 ]; then
  WANT=$(echo "$VNAME" | awk -F. '{ if (NF!=3 || $1 !~ /^[0-9]+$/ || $2 !~ /^[0-9]+$/ || $3 !~ /^[0-9]+$/) exit 1; printf "%d", $1*10000+$2*100+$3 }') \
    || die "a shipping versionName must be major.minor.patch, got '$VNAME': the feed's versionCode is derived from it"
  [ "$VCODE" = "$WANT" ] || die "VCODE $VCODE disagrees with versionName $VNAME, which the feed derives as $WANT - the updater compares the APK's own code against that number"
fi

# Every input the build is about to act on, checked before it acts on any of them. The output directory is
# deleted two stages below, so an OUT that is a home directory, a filesystem root, the source tree, or a
# directory this build did not make is refused here - not discovered afterwards, when it cannot be undone.
stage "inputs (paths)"
SRC_ROOT=$(cd "$HERE/.." && pwd)
python3 "$HERE/tools/build-inputs.py" check --out "$OUT" --src "$SRC_ROOT" --app "$APP" --aar "$AAR" ${KS:+--ks "$KS"} \
  || die "the build refused its inputs (see the REFUSED line above): nothing was deleted, nothing was compiled"

# THE PREMISES RUN BEFORE ANYTHING IS COMPILED, and they are the same list the workflow runs because both
# call premises.sh. Until 2026-12-29 they lived only in the workflow: this lane built five times, ran its
# unit tests, reported green, and CI then failed the push on two empty catch blocks. A build that does not
# check the tree's premises is a build whose "green" is a claim about a subset.
stage "premises"
if [ "${PREMISES:-1}" = "1" ]; then
  bash "$HERE/premises.sh" || die "a premise failed - the checks are named above, and nothing was compiled"
else
  echo "=== premises SKIPPED (PREMISES=0) - this build proves nothing about the tree it came from"
fi

stage "clean"
rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/gen"
# The marker is what lets the next build know this directory is one a build made, and so one it may delete.
# Without it, an OUT pointing at a folder of somebody else's work is refused by tools/build-inputs.py.
: > "$OUT/.stash-out"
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
# The dex target is the manifest's own minSdk, read from the file the APK is built from. It used to be a
# constant 24 two stages away from a manifest that says 26, so the two could drift without anything noticing.
MINSDK=$(sed -n 's/.*android:minSdkVersion="\([0-9][0-9]*\)".*/\1/p' AndroidManifest.xml | head -1)
[ -n "$MINSDK" ] || die "AndroidManifest.xml states no android:minSdkVersion, and d8's --min-api must not be a constant that disagrees with it"
echo "dex target: --min-api $MINSDK (the manifest's minSdkVersion)"

# The APK names its own build, before anything is linked into it. STASH packages no page, so the document
# says that rather than leaving the field out: a reader that finds no stamp at all cannot tell "no web build"
# from "the build forgot", and those are the two things the fleet check most needs to tell apart.
#
# The commit is an input, not a guess. An archive with no .git cannot answer `git rev-parse`, and the old
# line died inside the stamp tool with a message about neither the commit nor the archive. STASH_COMMIT says
# it explicitly; GITHUB_SHA is what CI knows; a git checkout is the fallback.
COMMIT=${STASH_COMMIT:-${GITHUB_SHA:-}}
if [ -z "$COMMIT" ]; then COMMIT=$(git -C "$HERE/.." rev-parse HEAD 2>/dev/null || true); fi
[ -n "$COMMIT" ] || die "this build cannot say which commit it is built from: pass STASH_COMMIT=<sha> (an archive with no .git has nothing else to offer, and an APK that cannot name its own source must not ship)"
case "$COMMIT" in
  *[!0-9a-fA-F]*) die "STASH_COMMIT/GITHUB_SHA '$COMMIT' is not a commit id: letters a-f and digits only";;
esac
[ ${#COMMIT} -ge 7 ] || die "commit '$COMMIT' is shorter than 7 characters and does not identify a commit"
echo "commit: $COMMIT (stamped into the APK's own identity document)"
STAMP=${STASH_STAMP:-$HERE/../tools/release/stash-payload-stamp.py}
[ -f "$STAMP" ] || die "no payload stamp tool at $STAMP - it lives at tools/release/stash-payload-stamp.py in the repository root, so an archive of stash-android-src alone cannot stamp a build: ship the repository root or pass STASH_STAMP=<path>"
python3 "$STAMP" --assets assets --version "$VNAME" --commit "$COMMIT"
python3 "$HERE/../tools/release/stash-payload-stamp.py" --assets assets --show > "$OUT/version-json.txt" \
  || die "the APK's own identity document could not be read back after it was written"
echo "identity: $(grep -o '\"payload\": *\"[^\"]*\"' "$OUT/version-json.txt" | head -1)"
$BT/aapt2 link -o "$OUT/base.apk" -I $PLAT --manifest "$MANIFEST" $DEBUG_FLAG \
  --java "$OUT/gen" --extra-packages com.yausername.youtubedl_android \
  -A assets --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$VCODE" --version-name "$VNAME" "$OUT/res.zip"
[ -s "$OUT/base.apk" ] || die "aapt2 produced no base.apk"
echo "resources: $(stat -c%s "$OUT/base.apk") bytes of base.apk"

stage "dependencies (pinned digests)"
# A jar is compiled into the APK, so the bytes matter and a version number is not the bytes. deps.sha256
# records the sha256 of every jar this build links against; a mismatch is a different artifact than the one
# that was reviewed, and it stops here rather than in an APK nobody can explain.
DEPS=$HERE/deps.sha256
if [ -f "$DEPS" ] && [ "${DEPS_CHECK:-1}" = "1" ]; then
  n=0
  while read -r want rel; do
    case "$want" in ""|\#*) continue;; esac
    f="$AAR/$rel"
    [ -f "$f" ] || die "pinned dependency $rel is missing from $AAR - the build will not substitute a jar it cannot identify"
    got=$(sha256sum "$f" | cut -d' ' -f1)
    [ "$got" = "$want" ] || die "$rel has sha256 $got but deps.sha256 pins $want - these are not the bytes this build was reviewed with"
    n=$((n+1))
  done < "$DEPS"
  echo "dependencies: $n jars match their pinned sha256"
else
  echo "=== dependencies NOT verified (DEPS_CHECK=$DEPS_CHECK, deps.sha256 present: $([ -f "$DEPS" ] && echo yes || echo no)) - this build links jars nobody pinned"
fi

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
if ! $BT/d8 --lib $PLAT --min-api "$MINSDK" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class') $LIBS > "$OUT/d8.log" 2>&1; then
  echo "D8 FAILED"
  grep -vE '^Warning|Proguard' "$OUT/d8.log" | tail -30
  exit 1
fi
[ -s "$OUT/dex/classes.dex" ] || die "d8 produced no classes.dex"
echo "dex: $(stat -c%s "$OUT/dex/classes.dex") bytes, sha256 $(sha256sum "$OUT/dex/classes.dex" | cut -d' ' -f1)"

stage "package (zip dex + libraries)"
cp "$OUT/base.apk" "$OUT/unaligned.apk"
# Reproducibility, before the first entry is written rather than after it: the dex and the libraries enter
# the APK with one timestamp and in sorted order, so a second build of the same tree is the same bytes.
# Measured before this change: two builds of one tree produced identical classes.dex and identical
# base.apk, and two different APKs - the only difference was the mtime zip recorded for the entries it
# added, which made "is this the APK we built?" unanswerable without the file itself.
if [ -z "${SOURCE_DATE_EPOCH:-}" ]; then
  SOURCE_DATE_EPOCH=$(git -C "$SRC_ROOT" show -s --format=%ct "$COMMIT" 2>/dev/null || true)
fi
[ -n "${SOURCE_DATE_EPOCH:-}" ] || SOURCE_DATE_EPOCH=1700000000
export SOURCE_DATE_EPOCH
find "$OUT/dex" -exec touch -d "@$SOURCE_DATE_EPOCH" {} +
echo "reproducibility: entry timestamps fixed at $SOURCE_DATE_EPOCH"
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
# The libraries are copied after the block above, so they get the same timestamp here, after the copies and
# before the entry is written. Fixing it before the copy is what made the first attempt at this still differ.
find "$OUT/lib" -exec touch -d "@$SOURCE_DATE_EPOCH" {} +
(cd "$OUT" && find lib -type f | LC_ALL=C sort | zip -q -X unaligned.apk -@)

stage "gate (class resolution + engine payloads)"
# The gate is told the ABIs this build actually packed, not a default. With the default, a build asked for
# one ABI was failed by a check for two, and a build that packed fewer ABIs than the app needs was measured
# against a list that agreed with itself rather than with the artifact.
export GATE_ABIS="$PACKED_ABIS"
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
# The passphrase reaches apksigner through its environment, never through its argument list: an argument
# list is world-readable in /proc for as long as the process lives, and CI logs a command line more often
# than anybody expects. apksigner's env: form reads it from the variable named here, and it is unset again
# as soon as the signing process has it.
export STASH_KS_PASS="$KS_PASS"
unset KS_PASS
$BT/apksigner sign --ks "$KS" --ks-key-alias "$KS_ALIAS" --ks-pass env:STASH_KS_PASS --key-pass env:STASH_KS_PASS \
  --out "$OUT/stash.apk" "$OUT/aligned.apk"
unset STASH_KS_PASS
[ -s "$OUT/stash.apk" ] || die "apksigner produced nothing"

stage "verify the build states what it was told"
BADGE=$($BT/aapt2 dump badging "$OUT/stash.apk")
# The package name is the one thing a build must never change by accident: a different name is a different
# app, and every installed copy stops receiving updates. It is read back from the signed artifact, not from
# the manifest that was asked for.
GOTPKG=$(echo "$BADGE" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -1)
[ "$GOTPKG" = "com.aethon.stash" ] || die "the signed APK declares package '$GOTPKG', not com.aethon.stash: an update would install as a different app"
echo "package: $GOTPKG (unchanged, so an update installs over the app on people's phones)"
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
# Signing must not undo the alignment: an unaligned package installs and then pages slower on every launch.
$BT/zipalign -c -p 4 "$OUT/stash.apk" || die "the signed APK is not 4-byte aligned on uncompressed entries - signing moved what zipalign fixed"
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
  printf '%s  %s\n' "$H" "stash-test-$VNAME.apk" > "$OUT/stash-test-$VNAME.apk.sha256"
  { echo "TEST BUILD ONLY - not a shipping artifact."; echo "versionName $VNAME versionCode $VCODE"; echo "sha256 $H"; echo "signer certificate $CERT"; echo "Publish on a test tag marked pre-release, never as a normal release next to the shipping app."; } > "$OUT/TEST-ONLY.txt"
  echo "TEST BUILD OK -> $OUT/stash-test-$VNAME.apk"; ls -lh "$OUT/stash-test-$VNAME.apk"; cat "$OUT/TEST-ONLY.txt"
else
  H=$(sha256sum "$OUT/stash.apk" | cut -d" " -f1)
  [ ${#H} -eq 64 ] || die "could not hash the build"
  # The digest file the release carries next to the APK, written from the bytes that were just signed rather
  # than typed into a release body later.
  printf '%s  %s\n' "$H" "stash.apk" > "$OUT/stash.apk.sha256"
  echo "BUILD OK -> $OUT/stash.apk sha256 $H"; ls -lh "$OUT/stash.apk"; cat "$OUT/stash.apk.sha256"
fi
