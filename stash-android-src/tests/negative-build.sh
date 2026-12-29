#!/bin/bash
# Proves the build refuses broken input instead of signing it.
#
# A green build cannot show this: only a build that must fail can. Every case here is a way this
# project has been broken or could be, and each one asserts both that the build stops and that it
# stops for the stated reason - a build that fails for the wrong reason is a build that will pass
# for the wrong reason later.
#
# Run from anywhere; it works out the tree from its own path and needs no $HOME layout.
#   tests/negative-build.sh
#   RUN_SHIPPING=1 tests/negative-build.sh   # adds the cert-pinning case, which costs a full build
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
SRC=$(cd "$HERE/.." && pwd)
BUILD="$SRC/build.sh"
APP="$SRC/app"
AAR=${AAR:-/tmp/aar}
fails=0
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

[ -d "$APP" ] || { echo "no app at $APP"; exit 2; }
[ -d "$AAR" ] || { echo "no engine jars at $AAR (the build needs them; see README)"; exit 2; }

# A throwaway key for the cases that get as far as signing. Never the shipping key: this harness is
# not allowed to produce anything that could be mistaken for a release.
KS=${KS:-$TMP/gate.jks}
KS_PASS_FILE=${KS_PASS_FILE:-$TMP/ks.pass}
if [ ! -f "$KS" ]; then
  printf 'gatepass\n' > "$KS_PASS_FILE"
  KEYTOOL=$(command -v keytool || true)
  [ -n "$KEYTOOL" ] || KEYTOOL="${JAVA_HOME:-}/bin/keytool"
  "$KEYTOOL" -genkeypair -keystore "$KS" -storepass gatepass -keypass gatepass -alias stash \
    -keyalg RSA -keysize 2048 -validity 365 -dname "CN=STASH negative-build" >/dev/null 2>&1 \
    || { echo "could not generate a throwaway keystore with $KEYTOOL"; exit 2; }
fi

check() { # name, condition-exit-code(0=pass), message
  if [ "$2" -eq 0 ]; then echo "PASS $1"; else
    echo "FAIL $1 - $3"; fails=$((fails+1))
    # THE LOG THE CHECK JUDGED, so "it did not name X" is answerable from the run instead of from another
    # dispatch. Measured 2026-12-29: K and K2 failed this way twice, both times because the build had refused
    # EARLIER for a reason the fixture could not see, and nothing in the run said which.
    if [ -n "${LASTLOG:-}" ] && [ -f "$LASTLOG" ]; then echo "  --- the last 12 lines of $LASTLOG:"; tail -12 "$LASTLOG" | sed 's/^/  /'; fi
  fi
}
present() { grep -q -- "$2" "$1" && echo 0 || echo 1; }
absent() { grep -q -- "$2" "$1" && echo 1 || echo 0; }

run() { # log, then env assignments...
  local log=$1; shift
  LASTLOG="$log"
  env "$@" > "$log" 2>&1
  echo $?
}

echo "== case A: a compile error must stop the build before it signs"
cp -a "$APP" "$TMP/appA"
cat > "$TMP/appA/src/com/aethon/stash/NegativeCase.java" <<'JAVA'
package com.aethon.stash;
public final class NegativeCase { static void x() { com.aethon.stash.Verify.methodThatDoesNotExist(1); } }
JAVA
codeA=$(run "$TMP/a.log" VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" \
  "$BUILD" "$TMP/appA" "$TMP/outA" "$AAR")
check "A-exit-nonzero" "$([ "$codeA" -ne 0 ] && echo 0 || echo 1)" "exit was $codeA"
check "A-said-javac-failed" "$(present "$TMP/a.log" 'JAVAC FAILED')" "no JAVAC FAILED line"
check "A-named-the-stage" "$(present "$TMP/a.log" 'FAILED in stage: compile')" "the failure did not name its stage"
check "A-signed-nothing" "$(ls "$TMP"/outA/stash*.apk "$TMP"/outA/aligned.apk >/dev/null 2>&1 && echo 1 || echo 0)" "an APK exists"
check "A-never-reached-sign" "$(absent "$TMP/a.log" 'stage: sign')" "the signing stage ran"
check "A-never-said-ok" "$(absent "$TMP/a.log" 'BUILD OK')" "it printed OK"

echo "== case B: an engine directory missing one ABI's ffmpeg libraries must stop the build"
mkdir -p "$TMP/aarB"
for f in "$AAR"/*; do ln -s "$f" "$TMP/aarB/"; done
rm -f "$TMP/aarB/ffm"
cp -a "$AAR/ffm" "$TMP/aarB/ffm"
rm -rf "$TMP/aarB/ffm/jni/armeabi-v7a"
codeB=$(run "$TMP/b.log" VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" \
  "$BUILD" "$APP" "$TMP/outB" "$TMP/aarB")
check "B-exit-nonzero" "$([ "$codeB" -ne 0 ] && echo 0 || echo 1)" "exit was $codeB"
check "B-named-the-missing-libs" "$(present "$TMP/b.log" 'no ffmpeg libraries')" "it did not name the missing libraries"
check "B-signed-nothing" "$(ls "$TMP"/outB/stash*.apk "$TMP"/outB/aligned.apk >/dev/null 2>&1 && echo 1 || echo 0)" "an APK exists"

echo "== case C: a build with no versionName must stop by name, before it compiles"
codeC=$(run "$TMP/c.log" -u VNAME VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$TMP/outC" "$AAR")
check "C-exit-nonzero" "$([ "$codeC" -ne 0 ] && echo 0 || echo 1)" "exit was $codeC"
check "C-named-VNAME" "$(present "$TMP/c.log" 'VNAME')" "it did not name VNAME"
check "C-compiled-nothing" "$(absent "$TMP/c.log" 'stage: compile')" "it compiled before refusing"

echo "== case D: a build with no keystore must stop by name"
codeD=$(run "$TMP/d.log" -u KS VNAME=1.0.5-test VCODE=6 KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$TMP/outD" "$AAR")
check "D-exit-nonzero" "$([ "$codeD" -ne 0 ] && echo 0 || echo 1)" "exit was $codeD"
check "D-named-KS" "$(present "$TMP/d.log" 'KS is not set')" "it did not name KS"

echo "== case E: a versionCode that is not a whole number must stop by name"
codeE=$(run "$TMP/e.log" VNAME=1.0.5-test VCODE=six KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$TMP/outE" "$AAR")
check "E-exit-nonzero" "$([ "$codeE" -ne 0 ] && echo 0 || echo 1)" "exit was $codeE"
check "E-named-VCODE" "$(present "$TMP/e.log" "VCODE 'six' is not a whole number")" "it did not name VCODE"

# The cases below exist because the build deletes its output directory and signs with a key it is handed.
# Each of them is unrecoverable if it goes wrong, so each is proved to be refused before it acts.
echo "== case F: an OUT that is a home directory must be refused, and nothing deleted"
FAKEHOME="$TMP/home"
mkdir -p "$FAKEHOME/keepme"
echo "irreplaceable" > "$FAKEHOME/keepme/file.txt"
codeF=$(run "$TMP/f.log" HOME="$FAKEHOME" VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" \
  "$BUILD" "$APP" "$FAKEHOME" "$AAR")
check "F-exit-nonzero" "$([ "$codeF" -ne 0 ] && echo 0 || echo 1)" "exit was $codeF"
check "F-refused-by-name" "$(present "$TMP/f.log" 'REFUSED OUT')" "no REFUSED OUT line"
check "F-left-the-files" "$([ -f "$FAKEHOME/keepme/file.txt" ] && echo 0 || echo 1)" "the home directory was deleted"
check "F-compiled-nothing" "$(absent "$TMP/f.log" 'stage: compile')" "it compiled before refusing"

echo "== case G: an OUT that is the source tree must be refused"
codeG=$(run "$TMP/g.log" VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$SRC" "$AAR")
check "G-exit-nonzero" "$([ "$codeG" -ne 0 ] && echo 0 || echo 1)" "exit was $codeG"
check "G-refused-by-name" "$(present "$TMP/g.log" 'REFUSED OUT')" "no REFUSED OUT line"
check "G-left-the-source" "$([ -f "$SRC/build.sh" ] && echo 0 || echo 1)" "the source tree was touched"

echo "== case H: an OUT full of somebody else's files must be refused"
mkdir -p "$TMP/notours"
echo "work" > "$TMP/notours/thesis.txt"
codeH=$(run "$TMP/h.log" VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$TMP/notours" "$AAR")
check "H-exit-nonzero" "$([ "$codeH" -ne 0 ] && echo 0 || echo 1)" "exit was $codeH"
check "H-refused-by-name" "$(present "$TMP/h.log" 'REFUSED OUT')" "no REFUSED OUT line"
check "H-left-the-files" "$([ -f "$TMP/notours/thesis.txt" ] && echo 0 || echo 1)" "the directory was deleted"

echo "== case I: a keystore inside the source tree must be refused"
cp "$KS" "$TMP/inside.jks"
cp "$KS" "$SRC/.negative-build-keystore.jks"
codeI=$(run "$TMP/i.log" VNAME=1.0.5-test VCODE=6 KS="$SRC/.negative-build-keystore.jks" KS_PASS_FILE="$KS_PASS_FILE" \
  "$BUILD" "$APP" "$TMP/outI" "$AAR")
rm -f "$SRC/.negative-build-keystore.jks"
check "I-exit-nonzero" "$([ "$codeI" -ne 0 ] && echo 0 || echo 1)" "exit was $codeI"
check "I-refused-by-name" "$(present "$TMP/i.log" 'REFUSED KS')" "no REFUSED KS line"

echo "== case J: a shipping build whose versionCode disagrees with its versionName must be refused"
codeJ=$(run "$TMP/j.log" VNAME=1.1.5 VCODE=10106 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$BUILD" "$APP" "$TMP/outJ" "$AAR")
check "J-exit-nonzero" "$([ "$codeJ" -ne 0 ] && echo 0 || echo 1)" "exit was $codeJ"
check "J-named-the-mismatch" "$(present "$TMP/j.log" 'disagrees with versionName')" "it did not name the mismatch"

# A FIXTURE THAT IS A REAL TREE, because the build now checks the tree's premises before it compiles.
# Case K used to plant build.sh, tools/ and deps.sha256 alone, which was enough when the first thing the
# build did was compile: on 2026-12-29 the premises stage landed and that fixture stopped at the tree-root
# precondition, so K passed its exit-code check and failed the one that matters - "it did not name
# STASH_COMMIT". A case whose subject is the commit check has to stand in a tree where the commit check is
# the first thing that can fail, so this copies what the premises read: the source tree, the repository
# root's tools/release, .gitignore and .github (the AAR selftest reads the workflow). Everything else stays
# out, and no .git is copied, which is the whole point of the case.
mktree() { # dest
  local d="$1"
  rm -rf "$d"; mkdir -p "$d/tools"
  cp -a "$SRC" "$d/stash-android-src"
  # THE WHOLE tools/ TREE, NOT THE PART A PREMISE HAPPENED TO READ THAT DAY. It copied tools/release, which was what
  # the premises read when the line was written; then a premise learned to read tools/i18n and the fixture tree
  # could not run it. Measured 2026-12-29: run 52562684473 on 72ad7de306 failed K and K2 with "it did not name
  # STASH_COMMIT" and "it did not name the missing stamp tool" - the build refused, but for the wrong reason, because
  # premises.sh runs before the commit and stamp checks and its pack-provenance check died on "can't open file
  # '/tmp/.../tools/i18n/pack-provenance.py'". A fixture tree that cannot get PAST the earlier stages cannot say
  # anything about a later refusal: it reports the first thing that went wrong, which was the fixture's own
  # incompleteness. A copy list that has to be updated every time the premises grow will be forgotten; copying the
  # tree they all live in will not.
  #
  # WHAT MAKES THE WHOLE-TREE COPY SAFE: no case here asserts an ABSENCE inside tools/. They all assert the presence
  # of a refusal and the sentence naming it. The nearest is K2, which removes the stamp tool with `rm -f` AFTER the
  # copy - the case establishes its own absence instead of trusting the tree not to have it. A premise that ever
  # asserts an absence inside tools/ must be written that way, because this copy cannot establish it.
  cp -a "$(cd "$SRC/.." && pwd)/tools" "$d/tools-copy" && rm -rf "$d/tools" && mv "$d/tools-copy" "$d/tools"
  cp -a "$(cd "$SRC/.." && pwd)/.gitignore" "$d/" 2>/dev/null
  cp -a "$(cd "$SRC/.." && pwd)/.github" "$d/" 2>/dev/null
  rm -rf "$d/stash-android-src/out"
}

echo "== case K: a build with no commit to stamp must be refused"
mktree "$TMP/noGit"
# PREMISES=0 ON PURPOSE: this case is about the commit check, and a premise that fails first makes the build
# refuse for a reason that has nothing to do with the commit. The premises have their own coverage in
# premises.sh and in the workflow; here they would only stand between the fixture and its subject.
codeK=$(run "$TMP/k.log" -u STASH_COMMIT -u GITHUB_SHA PREMISES=0 VNAME=1.0.5-test VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" \
  "$TMP/noGit/stash-android-src/build.sh" "$APP" "$TMP/outK" "$AAR")
check "K-exit-nonzero" "$([ "$codeK" -ne 0 ] && echo 0 || echo 1)" "exit was $codeK"
check "K-named-STASH_COMMIT" "$(present "$TMP/k.log" 'STASH_COMMIT')" "it did not name STASH_COMMIT"

echo "== case K2: an archive with no stamp tool must be refused by name, not by a python traceback"
# The stamp tool is removed from the fixture rather than the fixture being built without it: the case is
# about the build naming a missing input, not about a tree that never had one.
rm -f "$TMP/noGit/tools/release/stash-payload-stamp.py"
codeK2=$(run "$TMP/k2.log" PREMISES=0 STASH_COMMIT=0123456789abcdef0123456789abcdef01234567 VNAME=1.0.5-test VCODE=6 \
  KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$TMP/noGit/stash-android-src/build.sh" "$APP" "$TMP/outK2" "$AAR")
check "K2-exit-nonzero" "$([ "$codeK2" -ne 0 ] && echo 0 || echo 1)" "exit was $codeK2"
check "K2-named-the-stamp-tool" "$(present "$TMP/k2.log" 'no payload stamp tool')" "it did not name the missing stamp tool"
check "K2-no-traceback" "$(absent "$TMP/k2.log" 'Traceback')" "it failed inside python instead of naming the input"

if [ "${RUN_SHIPPING:-0}" = "1" ]; then
  echo "== case L: a shipping build signed with a key that is not the shipping key must be refused"
  codeL=$(run "$TMP/l.log" VNAME=1.1.5 VCODE=10105 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" \
    "$BUILD" "$APP" "$TMP/outL" "$AAR")
  check "L-exit-nonzero" "$([ "$codeL" -ne 0 ] && echo 0 || echo 1)" "exit was $codeL"
  check "L-named-the-key" "$(present "$TMP/l.log" 'not the shipping key')" "it did not name the key"
  check "L-shipped-nothing" "$(ls "$TMP"/outL/stash.apk >/dev/null 2>&1 && echo 1 || echo 0)" "a shipping APK was left behind"
fi

echo
if [ "$fails" -eq 0 ]; then echo "NEGATIVE BUILD RESULT: all checks passed - the build refuses broken input"; else echo "NEGATIVE BUILD RESULT: $fails check(s) failed"; fi
exit "$fails"
