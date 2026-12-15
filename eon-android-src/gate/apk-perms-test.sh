#!/usr/bin/env bash
# Proves the manifest check on dumps we can reproduce, with no APK and no SDK.
#
# The one that matters is the second: the exact manifest 1.12.8 shipped, six permissions with camera,
# microphone and location, has to fail. A check that has never been shown to fail on the real defect is
# not a check, and this defect is the reason the file exists.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
# The verdict codes are read from tools/gate/codes.json, not typed here: this file proves the
# checker, and a test that hard-codes the contract goes red when the contract moves while the
# checker is right.
. "$HERE/../../tools/gate/verdict.sh" || { echo "COULD-NOT-RUN: tools/gate/codes.json could not be read, so this test does not know the verdict codes"; exit 3; }
CHECK="$HERE/apk-perms.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
: > "$WORK/fake.apk"

mk() { # name, dump body
  printf '%s\n' "$2" > "$WORK/$1.txt"
  cat > "$WORK/$1.aapt" <<AAPT
#!/usr/bin/env bash
cat "$WORK/$1.txt"
AAPT
  chmod +x "$WORK/$1.aapt"
}

# The passing fixtures carry REQUEST_INSTALL_PACKAGES because the app declares it for its own updater
# (gate/permissions.json, added with the feature on 15 December). They were written when INTERNET was the
# only declared permission, so they described an APK the app no longer builds and the two passing cases
# went red the first time this self-test ran after that permission landed.
mk two "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.REQUEST_INSTALL_PACKAGES'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='android.permission.RECEIVE_BOOT_COMPLETED'
uses-permission: name='android.permission.WAKE_LOCK'"

mk six "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.CAMERA'
uses-permission: name='android.permission.RECORD_AUDIO'
uses-permission: name='android.permission.ACCESS_FINE_LOCATION'
uses-permission: name='android.permission.ACCESS_COARSE_LOCATION'
uses-permission: name='android.permission.POST_NOTIFICATIONS'"

mk lostnotif "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'"

mk namespace "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.REQUEST_INSTALL_PACKAGES'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='com.aethon.eon.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'"

mk foreign "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='com.somebody.else.READ_THEIR_DATA'"

mk empty "Package 'com.aethon.eon' (abc):"

mk none "Package 'com.aethon.eon' (abc):
install permissions:"

fail=0
t() { # name expected-rc dump [phrase the output must contain]
  out=$(AAPT="$WORK/$3.aapt" bash "$CHECK" "$WORK/fake.apk" 2>&1); rc=$?
  if [ "$rc" != "$2" ]; then
    printf 'FAIL %-46s rc=%s (want %s)\n     %s\n' "$1" "$rc" "$2" "$(printf '%s' "$out" | grep -E 'FAIL|PASS' | head -2 | tr '\n' ' ')"; fail=1; return
  fi
  if [ -n "${4:-}" ] && ! printf '%s' "$out" | grep -q "$4"; then
    printf 'FAIL %-46s right rc, wrong reason: wanted "%s"\n     %s\n' "$1" "$4" "$(printf '%s' "$out" | grep -E 'FAIL|PASS' | head -2 | tr '\n' ' ')"; fail=1; return
  fi
  printf 'ok   %-46s rc=%s\n' "$1" "$rc"
}
t "two permissions plus library merges pass" "$GATE_PASS" two
t "the six 1.12.8 shipped are refused" "$GATE_FAIL" six
t "a permission EON needs cannot go missing" "$GATE_FAIL" lostnotif
t "a permission in the app's own namespace passes" "$GATE_PASS" namespace
t "a foreign namespace permission is refused" "$GATE_FAIL" foreign
t "an empty dump is not a pass"               "$GATE_COULD_NOT_RUN" empty "nothing was compared"
t "an APK that declares nothing fails"        "$GATE_COULD_NOT_RUN" none "nothing was compared"
# Nothing expected is not a pass either: the same vacuity one level up.
out=$(EXPECTED="" AAPT="$WORK/two.aapt" bash "$CHECK" "$WORK/fake.apk" 2>&1); rc=$?
if [ "$rc" = 2 ] && printf '%s' "$out" | grep -q "no expected permissions"; then
  printf 'ok   %-46s rc=%s\n' "an empty expected list is refused" "$rc"
else
  # 2 is not a verdict: codes.json keeps it for the caller's bad input, and the checker must not
  # decide a pass, a failure or a could-not-run for input it cannot use. That is why it stays a literal.
  printf 'FAIL %-46s rc=%s (want 2, with its own words)\n' "an empty expected list is refused" "$rc"; fail=1
fi

# A blank namespace filter would drop every permission and report a clean sheet.
out=$(PRIVATE_NS="" AAPT="$WORK/two.aapt" bash "$CHECK" "$WORK/fake.apk" 2>&1); rc=$?
if [ "$rc" = 2 ] && printf '%s' "$out" | grep -q "namespace filter would drop"; then
  printf 'ok   %-46s rc=%s\n' "a blank namespace filter is refused" "$rc"
else
  printf 'FAIL %-46s rc=%s (want 2, with its own words)\n' "a blank namespace filter is refused" "$rc"; fail=1
fi

[ "$fail" = 0 ] && echo "apk-perms: all nine cases behave - the shipped six are refused, and every empty read - no dump, no declared permissions, no expected list, no namespace - is its own failure"
exit "$fail"
