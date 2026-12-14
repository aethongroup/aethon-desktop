#!/usr/bin/env bash
# Proves the permission check on screens we can replay, with no emulator.
#
# The contract changed on 2026-12-14: a first run asks for NOTHING, and the notification dialog is
# expected at the moment of use - the About screen's notification row. So the cases are:
#   - nothing at launch, the dialog when the row asks           -> passes
#   - a dialog at launch                                        -> fails (the old behaviour coming back)
#   - nothing at the moment of use either                       -> fails (the permission is asked nowhere)
#   - a camera or photos dialog at the moment of use            -> fails
#   - a dialog whose words cannot be read                       -> could-not-run, never a pass
#   - an answer that did not take                               -> fails
#   - the dialog coming back on the next open                   -> fails
#   - six permissions in the app                                -> fails
# Each case is a screen the gate reads, not a claim about the source.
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
# The dialog is up only on the dumps named in FAKE_DIALOG_AT ("4", "1", "4,7"), because the moment of
# use and the launch are different moments and a fake that shows one dialog everywhere cannot tell
# them apart. The counter is the number of dumpsys window calls made so far.
dialog_up_now() {
  local n
  n=$(cat "$state/w" 2>/dev/null || echo 0)
  [ -n "${FAKE_DIALOG_AT:-}" ] || return 1
  case ",${FAKE_DIALOG_AT}," in
    *",$n,"*) return 0 ;;
    *) return 1 ;;
  esac
}
case "${1:-}" in
  shell)
    shift
    case "$*" in
      dumpsys\ window*)
        n=$(cat "$state/w" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$state/w"
        if dialog_up_now; then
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
    # FAKE_DUMP_FIRST lets one case hand back a screen with no labels on the first read only, which is
    # what a WebView looks like to uiautomator before its DOM is exposed.
    n=$(cat "$state/p" 2>/dev/null || echo 0); n=$((n+1)); echo "$n" > "$state/p"
    if dialog_up_now; then cp "$FAKE_DIALOG_DUMP" "$3" 2>/dev/null || :
    elif [ "$n" = 1 ] && [ -n "${FAKE_DUMP_FIRST:-}" ]; then cp "$FAKE_DUMP_FIRST" "$3" 2>/dev/null || :
    else cp "$FAKE_DUMP" "$3" 2>/dev/null || :; fi ;;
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
# The first screen: an About tab to walk to, and a notification row on it. No permission words at all -
# if this file classified as a dialog, every case would pass for the wrong reason.
xml screen.xml '  <node text="Starter EONs" bounds="[40,300][1040,400]" />
  <node text="About" bounds="[700,1290][804,1400]" clickable="true" />
  <node text="Notifications" bounds="[40,900][1040,1000]" clickable="true" />'
# A WebView that exposes no labels at all, only its size: the walk falls back to the computed tab
# position and the About screen still has to carry the notification row.
xml screenless.xml '  <node bounds="[0,0][1080,2220]" />'
xml dlg-notif.xml '  <node text="Allow EON to send you notifications?" bounds="[40,900][1040,1000]" />
  <node text="Allow" bounds="[600,1400][900,1500]" />
  <node text="Don&#39;t allow" bounds="[100,1400][500,1500]" />'
xml dlg-camera.xml '  <node text="Allow EON to take pictures and record video?" bounds="[40,900][1040,1000]" />
  <node text="Allow" bounds="[600,1400][900,1500]" />'
xml dlg-photos.xml '  <node text="Allow EON to access photos and media on your device?" bounds="[40,900][1040,1000]" />
  <node text="Allow" bounds="[600,1400][900,1500]" />'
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
t() { # name expected-rc dialog-dump package "ENV=.. .."
  local name=$1 want=$2 dlgf=$3 pkgf=$4; shift 4
  rm -rf "$WORK/state"; mkdir -p "$WORK/state"
  out=$(env PATH="$WORK/bin:$PATH" FAKE_STATE="$WORK/state" FAKE_DUMP="$WORK/screen.xml" \
        FAKE_DIALOG_DUMP="$WORK/$dlgf" FAKE_PACKAGE="$WORK/$pkgf" \
        "$@" PKG=com.aethon.eon ACT=com.aethon.eon/.MainActivity EV="$WORK/ev" \
        DIALOG_WAIT=3 BACK_WAIT=2 bash "$CHECK" 2>&1); rc=$?
  if [ "$rc" = "$want" ]; then printf 'ok   %-46s rc=%s\n' "$name" "$rc"
  else printf 'FAIL %-46s rc=%s (want %s)\n     %s\n' "$name" "$rc" "$want" "$(printf '%s' "$out" | grep -E 'FAIL|PASS|COULD-NOT' | head -2 | tr '\n' ' ')"; fail=1; fi
}
t "nothing at launch, the dialog when asked" "$GATE_PASS" dlg-notif.xml ok.pkg         FAKE_DIALOG_AT=4
t "a dialog at launch fails" "$GATE_FAIL" dlg-notif.xml ok.pkg         FAKE_DIALOG_AT=1
t "nothing at the moment of use fails" "$GATE_FAIL" dlg-notif.xml ok.pkg         FAKE_DIALOG_AT=
t "a dump with no labels still walks" "$GATE_PASS" dlg-notif.xml ok.pkg         FAKE_DUMP_FIRST="$WORK/screenless.xml" FAKE_DIALOG_AT=4
t "a camera dialog fails" "$GATE_FAIL" dlg-camera.xml ok.pkg         FAKE_DIALOG_AT=4
t "a photos dialog fails" "$GATE_FAIL" dlg-photos.xml ok.pkg         FAKE_DIALOG_AT=4
# 3, not 2: an unreadable screen is could-not-run, which is what tools/gate/codes.json calls it, and
# 2 is the argument-error convention that belongs to the caller.
t "an unreadable dialog is not a pass" "$GATE_COULD_NOT_RUN" empty.xml     ok.pkg         FAKE_DIALOG_AT=4
t "an answer that did not take fails" "$GATE_FAIL" dlg-notif.xml notgranted.pkg FAKE_DIALOG_AT=4
t "a dialog that comes back fails" "$GATE_FAIL" dlg-notif.xml ok.pkg         FAKE_DIALOG_AT=4,5
t "six permissions in the app fail" "$GATE_FAIL" dlg-notif.xml six.pkg        FAKE_DIALOG_AT=4
[ "$fail" = 0 ] && echo "perms: all ten cases behave - a first run asks nothing, the ask at the About row passes, and a launch dialog, a camera or photos dialog, a missing ask, an unreadable screen and a repeat all fail"
exit "$fail"
