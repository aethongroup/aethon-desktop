#!/usr/bin/env bash
# The QA patch, proved against the shape that actually broke it.
#
# On 2026-12-19 the patch substituted the first "versionCode 0" in build.gradle - which is inside the
# comment that explains why it is 0 - printed success, and left the real line at 0. Gradle went on
# refusing to configure and the gate read as a product red. A check that greps for a value finds the
# explanation as readily as the assignment, so this fixture carries both and requires the patch to move
# the assignment and leave the comment alone.
#
# usage: bash lucid-android-src/gate/qa-patch-selftest.sh
# exit: 0 every case behaved, 1 one did not
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PATCH="$HERE/qa-patch.py"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
FAILS=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
ok() { echo "ok: $*"; }

mk() { # dir  gradle-body
  local d="$1"
  mkdir -p "$d/android/app/src/main/java/com/aethon/lucid"
  printf '%s\n' "$2" > "$d/android/app/build.gradle"
  printf 'public class MainActivity {\n    protected void onCreate(Bundle b) {\n        super.onCreate(savedInstanceState);\n    }\n}\n' \
    > "$d/android/app/src/main/java/com/aethon/lucid/MainActivity.java"
}

REAL='android {
    defaultConfig {
        // The values here are not the version: versionCode 0 cannot install over anything, so a build
        // that forgets to stamp cannot be installed as a release.
        versionCode 0
        versionName "0.0.0-stamped-at-build"
    }
    buildTypes {
        release {
            minifyEnabled false
        }
    }
}'

# 1. the real shape: a comment mentioning versionCode 0 above the assignment
mk "$T/a" "$REAL"
if python3 "$PATCH" "$T/a" > "$T/a.log" 2>&1; then
  ok "the patch applied to the real shape"
else
  fail "the patch refused the real shape: $(tail -1 "$T/a.log")"
fi
grep -qE '^[[:space:]]*versionCode 1[[:space:]]*$' "$T/a/android/app/build.gradle" \
  && ok "the assignment moved to 1" || fail "the assignment did not move to 1"
grep -q 'versionCode 0 cannot install' "$T/a/android/app/build.gradle" \
  && ok "the comment that explains the zero is untouched" || fail "the patch edited the comment"
grep -qE '^[[:space:]]*versionName "0.0.0-qa"[[:space:]]*$' "$T/a/android/app/build.gradle" \
  && ok "the QA name landed" || fail "the QA name did not land"
grep -q "applicationIdSuffix '.qa'" "$T/a/android/app/build.gradle" \
  && ok "the QA applicationId suffix landed" || fail "the QA applicationId suffix did not land"
grep -q 'setWebContentsDebuggingEnabled' "$T/a/android/app/src/main/java/com/aethon/lucid/MainActivity.java" \
  && ok "WebView debugging is enabled in the copy" || fail "WebView debugging was not enabled"

# 2. the case that must refuse: a mention in a comment and no assignment at all
mk "$T/b" 'android {
    defaultConfig {
        // versionCode 0 cannot install over anything, so a build that forgets to stamp is refused.
    }
    buildTypes {
        release {
        }
    }
}'
if python3 "$PATCH" "$T/b" > "$T/b.log" 2>&1; then
  fail "the patch accepted a tree with no versionCode line - it would build as 0 and be refused"
else
  grep -q 'no versionCode line\|still sets versionCode 0' "$T/b.log" \
    && ok "the patch refuses a tree whose only zero is in a comment" \
    || fail "the patch refused for a reason it did not name: $(tail -1 "$T/b.log")"
fi

# 3. a tree that is already patched is not patched twice
if python3 "$PATCH" "$T/a" > "$T/a2.log" 2>&1; then
  [ "$(grep -cE '^[[:space:]]*versionCode 1[[:space:]]*$' "$T/a/android/app/build.gradle")" = 1 ] \
    && ok "a second run leaves exactly one versionCode 1" || fail "a second run produced two versionCode lines"
else
  fail "a second run refused a tree it had already patched"
fi

if [ "$FAILS" -gt 0 ]; then echo "RESULT: $FAILS case(s) failed"; exit 1; fi
echo "RESULT: qa-patch-selftest PASS"
