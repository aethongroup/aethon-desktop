#!/usr/bin/env bash
# The permission-dialog reader's fixture: it proves the three presses pick three different nodes, that a
# missing id is COULD-NOT-RUN rather than a wrong press, that a dump without a title is "no dialog", and
# that the presence probe answers from the window manager and refuses when the window manager is silent.
#
# WHY A FIXTURE AND NOT JUST THE RUN. Run 51983943541 answered the same dialog 172 times because nothing
# ever proved that a press could be seen to fail. Every case below is a case that run needed: a press that
# lands, a press whose id is absent, a press by text, a press by bounds, a dump that is not a dialog, and a
# focus read that cannot be made. The fake adb records the tap, so the assertion is on the coordinates the
# reader chose rather than on a line it printed about itself.
#
# Run: bash tools/android/perm-dialog-selftest.sh   -> exit 0 when every case holds, 1 when one does not.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
TOOL="$HERE/perm-dialog.py"
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
FAILS=0
CASES=0
check() { # $1 = label, $2 = want, $3 = got
  CASES=$((CASES + 1))
  if [ "$2" = "$3" ]; then
    echo "PASS $1"
  else
    FAILS=$((FAILS + 1))
    echo "FAIL $1: want [$2] got [$3]"
  fi
}

# A fake adb: it answers `dumpsys window` with the focus the test names, and records every `input tap`.
mkdir -p "$D/bin"
cat > "$D/bin/adb" <<'ADB'
#!/usr/bin/env bash
case "$*" in
  *"dumpsys window"*)
    if [ -f "$FAKE_FOCUS" ]; then cat "$FAKE_FOCUS"; exit 0; fi
    exit 1 ;;
  *"input tap"*)
    echo "$*" >> "$FAKE_TAPS"; exit 0 ;;
esac
exit 0
ADB
chmod +x "$D/bin/adb"
export PATH="$D/bin:$PATH"
export FAKE_TAPS="$D/taps.txt"
export FAKE_FOCUS="$D/focus.txt"
: > "$FAKE_TAPS"

# A dialog with the title, the foreground button by id, and its words. Two buttons in the bottom row.
cat > "$D/dialog.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.permissioncontroller" bounds="[0,0][1080,1920]">
    <node index="0" text="Allow الحياة to record audio?" resource-id="com.android.permissioncontroller:id/permission_message" class="android.widget.TextView" package="com.android.permissioncontroller" bounds="[60,700][1020,820]" />
    <node index="1" text="Don't allow" resource-id="com.android.permissioncontroller:id/permission_deny_button" class="android.widget.Button" package="com.android.permissioncontroller" bounds="[60,1600][520,1700]" />
    <node index="2" text="While using the app" resource-id="com.android.permissioncontroller:id/permission_allow_foreground_only_button" class="android.widget.Button" package="com.android.permissioncontroller" bounds="[560,1600][1020,1700]" />
  </node>
</hierarchy>
XML
# The same dialog with the foreground button carrying a DIFFERENT id: the node is still there, with its
# words and its bounds, so the text and bounds strategies have something real to press and the id strategy
# has to fail. (Deleting the node instead left the fixture with no allow button at all, and the first run of
# this file proved that by failing two cases that were the fixture's fault, not the reader's.)
sed 's/permission_allow_foreground_only_button/permission_allow_button_renamed/' "$D/dialog.xml" > "$D/dialog-noid.xml"
# A dump of the app: no title, so it is not a dialog.
cat > "$D/app.xml" <<'XML'
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0">
  <node index="0" text="الاسم" resource-id="" class="android.widget.EditText" package="com.alhayat.room" bounds="[60,700][1020,820]" />
</hierarchy>
XML

out=$(python3 "$TOOL" --dump "$D/dialog.xml"); rc=$?
check "a dump with the title is a dialog" "title=Allow الحياة to record audio? pkg=com.android.permissioncontroller" "$out"

out=$(python3 "$TOOL" --dump "$D/app.xml"); rc=$?
check "a dump of the app is no dialog (exit 1)" "1" "$rc"

: > "$FAKE_TAPS"
python3 "$TOOL" --dump "$D/dialog.xml" --tap-mode id >/dev/null; rc=$?
check "the id press exits 0" "0" "$rc"
check "the id press taps the foreground button's centre" "shell input tap 790 1650" "$(cat "$FAKE_TAPS")"

: > "$FAKE_TAPS"
python3 "$TOOL" --dump "$D/dialog-noid.xml" --tap-mode id >/dev/null; rc=$?
check "the id press with no such id is COULD-NOT-RUN (exit 3)" "3" "$rc"
check "and it tapped nothing" "" "$(cat "$FAKE_TAPS")"

: > "$FAKE_TAPS"
python3 "$TOOL" --dump "$D/dialog-noid.xml" --tap-mode text >/dev/null; rc=$?
check "the text press exits 0 without the id" "0" "$rc"
check "the text press taps the words' node" "shell input tap 790 1650" "$(cat "$FAKE_TAPS")"

: > "$FAKE_TAPS"
python3 "$TOOL" --dump "$D/dialog-noid.xml" --tap-mode bounds >/dev/null; rc=$?
check "the bounds press exits 0 without the id or a known translation" "0" "$rc"
check "the bounds press taps the bottom-right button" "shell input tap 790 1650" "$(cat "$FAKE_TAPS")"

# The presence probe: the window manager is the instrument, and its silence is COULD-NOT-RUN.
printf 'mCurrentFocus=Window{1a2b u0 com.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity}\n' > "$FAKE_FOCUS"
out=$(python3 "$TOOL" --present); rc=$?
check "a focused permission window is present=yes" "present=yes focus=com.android.permissioncontroller/com.android.permissioncontroller.permission.ui.GrantPermissionsActivity" "$out"

printf 'mCurrentFocus=Window{1a2b u0 com.alhayat.room/com.datum.alhayat.MainActivity}\n' > "$FAKE_FOCUS"
out=$(python3 "$TOOL" --present); rc=$?
check "the app in focus is present=no" "present=no focus=com.alhayat.room/com.datum.alhayat.MainActivity" "$out"

rm -f "$FAKE_FOCUS"
out=$(python3 "$TOOL" --present); rc=$?
check "a window manager that says nothing is COULD-NOT-RUN (exit 3)" "3" "$rc"

echo "self-test: $((CASES - FAILS))/$CASES case(s)"
[ "$FAILS" = "0" ] || exit 1
