#!/bin/bash
# Proves the build refuses a broken tree instead of signing it.
# Two cases: a compile error, and an engine AAR that has no ffmpeg libraries for the ABI.
# A green build cannot show this; only a build that must fail can.
set -uo pipefail
# build.sh takes its version and its keystore from the caller now, so the harness states them.
export VNAME=1.0.5-test VCODE=6 KS="$HOME/mavix/keystore.jks" KS_PASS_FILE="$HOME/.stash-ks-pass"
fails=0
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

check() { # name, condition-exit-code, message
  if [ "$2" -eq 0 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; fails=$((fails+1)); fi
}

echo "== case A: a compile error must stop the build before it signs"
cp -a "$HOME/mavix/app" "$TMP/app"
cat > "$TMP/app/src/com/aethon/stash/NegativeCase.java" <<'JAVA'
package com.aethon.stash;
public final class NegativeCase { static void x() { com.aethon.stash.Verify.methodThatDoesNotExist(1); } }
JAVA
set +e
"$HOME/mavix/build.sh" "$TMP/app" "$TMP/outA" /tmp/aar > "$TMP/a.log" 2>&1
codeA=$?
set -e
check "A-exit-nonzero" "$([ "$codeA" -ne 0 ] && echo 0 || echo 1)" "exit was $codeA"
check "A-said-javac-failed" "$(grep -q 'JAVAC FAILED' "$TMP/a.log" && echo 0 || echo 1)" "no JAVAC FAILED line"
check "A-signed-nothing" "$(ls "$TMP"/outA/stash*.apk "$TMP"/outA/aligned.apk >/dev/null 2>&1 && echo 1 || echo 0)" "an APK exists"
check "A-never-reached-sign" "$(grep -q 'stage: sign' "$TMP/a.log" && echo 1 || echo 0)" "the signing stage ran"
check "A-never-said-ok" "$(grep -qE 'BUILD OK|TEST BUILD OK' "$TMP/a.log" && echo 1 || echo 0)" "it printed OK"

echo "== case B: an AAR with no ffmpeg libraries for the ABI must stop the build"
mkdir -p "$TMP/aar/ffm"
for f in /tmp/aar/*; do
  case "$(basename "$f")" in ffm) continue;; esac
  ln -s "$f" "$TMP/aar/"
done
for f in /tmp/aar/ffm/*; do
  case "$(basename "$f")" in jni) continue;; esac
  ln -s "$f" "$TMP/aar/ffm/"
done
set +e
"$HOME/mavix/build.sh" "$HOME/mavix/app" "$TMP/outB" "$TMP/aar" > "$TMP/b.log" 2>&1
codeB=$?
set -e
check "B-exit-nonzero" "$([ "$codeB" -ne 0 ] && echo 0 || echo 1)" "exit was $codeB"
check "B-named-the-missing-libs" "$(grep -q 'no ffmpeg libraries' "$TMP/b.log" && echo 0 || echo 1)" "it did not name the missing libraries"
check "B-signed-nothing" "$(ls "$TMP"/outB/stash*.apk "$TMP"/outB/aligned.apk >/dev/null 2>&1 && echo 1 || echo 0)" "an APK exists"

echo "== case C: a build with no versionName must stop by name, before it compiles"
set +e
env -u VNAME VCODE=6 KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$HOME/mavix/build.sh" "$HOME/mavix/app" "$TMP/outC" /tmp/aar > "$TMP/c.log" 2>&1
codeC=$?
set -e
check "C-exit-nonzero" "$([ "$codeC" -ne 0 ] && echo 0 || echo 1)" "exit was $codeC"
check "C-named-VNAME" "$(grep -q 'VNAME is not set' "$TMP/c.log" && echo 0 || echo 1)" "it did not name VNAME"
check "C-compiled-nothing" "$(grep -q 'stage: compile' "$TMP/c.log" && echo 1 || echo 0)" "it compiled before refusing"

echo "== case D: a build with no keystore must stop by name"
set +e
env -u KS VNAME=1.0.5-test VCODE=6 KS_PASS_FILE="$KS_PASS_FILE" "$HOME/mavix/build.sh" "$HOME/mavix/app" "$TMP/outD" /tmp/aar > "$TMP/d.log" 2>&1
codeD=$?
set -e
check "D-exit-nonzero" "$([ "$codeD" -ne 0 ] && echo 0 || echo 1)" "exit was $codeD"
check "D-named-KS" "$(grep -q 'KS is not set' "$TMP/d.log" && echo 0 || echo 1)" "it did not name KS"

echo "== case E: a versionCode that is not a whole number must stop by name"
set +e
VNAME=1.0.5-test VCODE=six KS="$KS" KS_PASS_FILE="$KS_PASS_FILE" "$HOME/mavix/build.sh" "$HOME/mavix/app" "$TMP/outE" /tmp/aar > "$TMP/e.log" 2>&1
codeE=$?
set -e
check "E-exit-nonzero" "$([ "$codeE" -ne 0 ] && echo 0 || echo 1)" "exit was $codeE"
check "E-named-VCODE" "$(grep -q "VCODE 'six' is not a whole number" "$TMP/e.log" && echo 0 || echo 1)" "it did not name VCODE"

echo
if [ "$fails" -eq 0 ]; then echo "NEGATIVE BUILD RESULT: all checks passed - the build refuses broken input"; else echo "NEGATIVE BUILD RESULT: $fails check(s) failed"; fi
exit "$fails"
