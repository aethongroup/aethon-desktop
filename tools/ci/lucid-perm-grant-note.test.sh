#!/usr/bin/env bash
# The harness's own permission noise must not read like the app's crash.
#
# On 2027-01-02 the device gate's log carried four SecurityException lines and one IllegalArgumentException
# at 09:42:24, all from `pm grant` on permissions Android 33 will not let adb change, printed verbatim next to
# the app's own output. A reader - and I did - takes them for LUCID failing. This fixture pins the rule: a
# permission the platform will not let the harness set is reported as the harness's limitation, while a grant
# that was REFUSED for any other reason keeps its text and stays a finding.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 3
NOTE=tools/release/perm-grant-note.sh
PKG=com.aethon.lucid
bad=0
ok(){ printf '%s %s\n' "$( [ "$1" = 0 ] && echo ok || echo FAIL )" "$2"; [ "$1" = 0 ] || bad=$((bad+1)); }

if [ ! -f "$NOTE" ]; then
  ok 1 "there is a perm-grant note to call ($NOTE is missing)"
  echo; echo "$bad case(s) failed"; exit 1
fi

# 1. A grant that worked says so, quietly.
OUT=$(bash "$NOTE" "$PKG.permission.CAMERA" "" 2>&1)
ok $([ "$OUT" = "granted $PKG.permission.CAMERA" ] && echo 0 || echo 1) "a clean grant reads 'granted' (got: $OUT)"

# 2. THE CASE THIS WAS WRITTEN FOR: the platform saying the permission is not changeable.
OUT=$(bash "$NOTE" "android.permission.FOREGROUND_SERVICE" "java.lang.SecurityException: Permission android.permission.FOREGROUND_SERVICE requested by $PKG is not a changeable permission type" 2>&1)
case "$OUT" in *"not settable by adb"*) ok 0 "an unchangeable permission is named as the harness's limit";; *) ok 1 "an unchangeable permission is named as the harness's limit: $OUT";; esac
case "$OUT" in *SecurityException*|*"java.lang"*) ok 1 "and the Java stack text is not passed through: $OUT";; *) ok 0 "and the Java stack text is not passed through";; esac

# 3. A permission this API level has never heard of.
OUT=$(bash "$NOTE" "android.permission.FOREGROUND_SERVICE_SPECIAL_USE" "java.lang.IllegalArgumentException: Unknown permission: android.permission.FOREGROUND_SERVICE_SPECIAL_USE" 2>&1)
case "$OUT" in *"not settable by adb"*) ok 0 "an unknown permission is the same class";; *) ok 1 "an unknown permission is the same class: $OUT";; esac
case "$OUT" in *IllegalArgumentException*|*"java.lang"*) ok 1 "and its stack text is not passed through: $OUT";; *) ok 0 "and its stack text is not passed through";; esac

# 4. A REAL REFUSAL KEEPS ITS TEXT. Quietening must not swallow the finding.
OUT=$(bash "$NOTE" "$PKG.permission.CAMERA" "java.lang.SecurityException: Permission Denial: targetSdk 33 does not allow granting CAMERA" 2>&1)
case "$OUT" in "NOT GRANTED "*) ok 0 "a genuine refusal is still NOT GRANTED";; *) ok 1 "a genuine refusal is still NOT GRANTED: $OUT";; esac
case "$OUT" in *"targetSdk 33 does not allow granting"*) ok 0 "and keeps the platform's words";; *) ok 1 "and keeps the platform's words: $OUT";; esac

# 5. DISCRIMINATION: the classification is the phrase, not the exception name. A SecurityException that is not
#    about changeability must not be quietened - otherwise case 2 would pass on any SecurityException at all.
OUT=$(bash "$NOTE" "android.permission.RECORD_AUDIO" "java.lang.SecurityException: Operation not allowed" 2>&1)
case "$OUT" in *"not settable by adb"*) ok 1 "a SecurityException that is not about changeability is NOT quietened: $OUT";; *) ok 0 "a SecurityException that is not about changeability is NOT quietened";; esac

# 6. THE GATE CALLS IT.
grep -q 'perm-grant-note.sh' lucid-android-src/gate/device-gate.sh \
  && ok 0 "the device gate calls the note" || ok 1 "the device gate calls the note"

if [ "$bad" -eq 0 ]; then echo; echo "all cases pass"; else echo; echo "$bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)
