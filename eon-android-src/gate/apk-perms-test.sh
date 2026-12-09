#!/usr/bin/env bash
# Proves the manifest check on dumps we can reproduce, with no APK and no SDK.
#
# The one that matters is the second: the exact manifest 1.12.8 shipped, six permissions with camera,
# microphone and location, has to fail. A check that has never been shown to fail on the real defect is
# not a check, and this defect is the reason the file exists.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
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

mk two "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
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
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='com.aethon.eon.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'"

mk foreign "Package 'com.aethon.eon' (abc):
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='com.somebody.else.READ_THEIR_DATA'"

mk empty "Package 'com.aethon.eon' (abc):"

fail=0
t() { # name expected-rc dump
  out=$(AAPT="$WORK/$3.aapt" bash "$CHECK" "$WORK/fake.apk" 2>&1); rc=$?
  if [ "$rc" = "$2" ]; then printf 'ok   %-42s rc=%s\n' "$1" "$rc"
  else printf 'FAIL %-42s rc=%s (want %s)\n     %s\n' "$1" "$rc" "$2" "$(printf '%s' "$out" | grep -E 'FAIL|PASS' | head -2 | tr '\n' ' ')"; fail=1; fi
}
t "two permissions plus library merges pass" 0 two
t "the six 1.12.8 shipped are refused"        1 six
t "a permission EON needs cannot go missing"  1 lostnotif
t "a permission in the app's own namespace passes" 0 namespace
t "a foreign namespace permission is refused" 1 foreign
t "an empty dump is not a pass"               2 empty
[ "$fail" = 0 ] && echo "apk-perms: all six cases behave - the shipped six are refused, an empty read is its own failure"
exit "$fail"
