#!/usr/bin/env bash
# Proves the permission check on screens we can replay, with no emulator.
#
# The cases are the ones that matter: the notification dialog passes, a camera dialog fails, no dialog
# at all fails, a dialog whose words cannot be read fails as unreadable rather than passing, an answer
# that did not take fails, and a dialog that comes back on the next open fails. The second is the one
# 1.12.8 would have hit; the fourth is the one that would otherwise be a green for the wrong reason.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
# The verdict codes are read from tools/gate/codes.json, not typed here: this file proves the
# checker, and a test that hard-codes the contract goes red when the contract moves while the
# checker is right.
. "$HERE/../../tools/gate/verdict.sh" || { echo "COULD-NOT-RUN: tools/gate/codes.json could not be read, so this test does not know the verdict codes"; exit 3; }
CHECK="$HERE/perms.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin" "$WORK/state"

cat > "$WORK/bin/adb" <<'ADB'
#!/usr/bin/env bash
state=$FAKE_STATE
case "${1:-}" in
  shell)
    shift
    case "$*" in
      dumpsys\ window*)
        n=$(cat "$state/w" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$state/w"
        if [ -n "${FAKE_DIALOG_UNTIL:-}" ] && [ "$n" -le "$FAKE_DIALOG_UNTIL" ]; then
          echo "  mCurrentFocus=Window{1 u0 com.google.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity}"
        elif [ -n "${FAKE_DIALOG_FROM:-}" ] && [ "$n" -ge "$FAKE_DIALOG_FROM" ]; then
          echo "  mCurrentFocus=Window{1 u0 com.google.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity}"
        else
          echo "  mCurrentFocus=Window{2 u0 com.aethon.eon/com.aethon.eon.MainActivity}"
        fi ;;
      dumpsys\ package*) cat "$FAKE_PACKAGE" ;;
      uiautomator\ dump*) : ;;
      input\ tap*) : ;;
      *) : ;;
    esac ;;
  pull)
    # pull /sdcard/eon-perms.xml <local>
    cp "$FAKE_DUMP" "$3" 2>/dev/null || : ;;
  *) : ;;
esac
ADB
chmod +x "$WORK/bin/adb"

xml() { # file, then the nodes
  cat > "$WORK/$1" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
$2
</hierarchy>
XML
}
xml notif.xml '  <node text="Allow EON to send you notifications?" bounds="[40,900][1040,1000]" />
  <node text="Allow" bounds="[600,1400][900,1500]" />
  <node text="Don&#39;t allow" bounds="[100,1400][500,1500]" />'
xml camera.xml '  <node text="Allow EON to take pictures and record video?" bounds="[40,900][1040,1000]" />
  <node text="Allow" bounds="[600,1400][900,1500]" />'
xml other.xml '  <node text="Allow EON to access photos and media on your device?" bounds="[40,900][1040,1000]" />'
: > "$WORK/empty.xml"

pkg() { # file, granted, then permission lines
  cat > "$WORK/$1" <<PKG
Packages:
  Package [com.aethon.eon] (abc):
    requested permissions:
$3
    install permissions:
      android.permission.INTERNET: granted=true
    runtime permissions:
      android.permission.POST_NOTIFICATIONS: granted=$2
PKG
}
pkg ok.pkg true '      android.permission.INTERNET
      android.permission.POST_NOTIFICATIONS
      android.permission.RECEIVE_BOOT_COMPLETED
      android.permission.WAKE_LOCK'
pkg notgranted.pkg false '      android.permission.INTERNET
      android.permission.POST_NOTIFICATIONS'
pkg six.pkg true '      android.permission.INTERNET
      android.permission.CAMERA
      android.permission.POST_NOTIFICATIONS'

fail=0
t() { # name expected-rc dump package "ENV=.. .."
  local name=$1 want=$2 dumpf=$3 pkgf=$4; shift 4
  rm -rf "$WORK/state"; mkdir -p "$WORK/state"
  out=$(env PATH="$WORK/bin:$PATH" FAKE_STATE="$WORK/state" FAKE_DUMP="$WORK/$dumpf" FAKE_PACKAGE="$WORK/$pkgf" \
        "$@" PKG=com.aethon.eon ACT=com.aethon.eon/.MainActivity EV="$WORK/ev" \
        DIALOG_WAIT=3 BACK_WAIT=2 bash "$CHECK" 2>&1); rc=$?
  if [ "$rc" = "$want" ]; then printf 'ok   %-44s rc=%s\n' "$name" "$rc"
  else printf 'FAIL %-44s rc=%s (want %s)\n     %s\n' "$name" "$rc" "$want" "$(printf '%s' "$out" | grep -E 'FAIL|PASS' | head -2 | tr '\n' ' ')"; fail=1; fi
}
t "the notification dialog passes" "$GATE_PASS" notif.xml      ok.pkg         FAKE_DIALOG_UNTIL=1
t "a camera dialog fails" "$GATE_FAIL" camera.xml     ok.pkg         FAKE_DIALOG_UNTIL=1
t "a photos dialog fails" "$GATE_FAIL" other.xml      ok.pkg         FAKE_DIALOG_UNTIL=1
t "no dialog at all fails" "$GATE_FAIL" notif.xml      ok.pkg         FAKE_DIALOG_UNTIL=0
# 3, not 2: an unreadable screen is could-not-run, which is what tools/gate/codes.json calls it, and
# 2 is the argument-error convention that belongs to the caller. The checker moved onto the shared
# codes and this expectation did not, so the run went red on a test that was wrong rather than on a
# gate that was: the first thing it proved was that the case can fail.
t "an unreadable dialog is not a pass" "$GATE_COULD_NOT_RUN" empty.xml      ok.pkg         FAKE_DIALOG_UNTIL=1
t "an answer that did not take fails" "$GATE_FAIL" notif.xml      notgranted.pkg FAKE_DIALOG_UNTIL=1
t "a dialog that comes back fails" "$GATE_FAIL" notif.xml      ok.pkg         FAKE_DIALOG_UNTIL=1 FAKE_DIALOG_FROM=2
t "six permissions in the app fail" "$GATE_FAIL" notif.xml      six.pkg        FAKE_DIALOG_UNTIL=1
[ "$fail" = 0 ] && echo "perms: all eight cases behave - a camera or photos dialog is refused, and an unreadable screen is its own failure"
exit "$fail"
