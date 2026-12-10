#!/usr/bin/env bash
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install adb \
  || { echo "FAIL: this gate cannot measure anything without adb"; exit 3; }
# The origin-migration proof, for a wrapper that moved its page from file:///android_asset to
# https://appassets.androidplatform.net.
#
# Why it exists: a WebView refuses getUserMedia on a file:// page before Android is asked, so the shell had to
# move to the https origin androidx.webkit reserves. The page's localStorage lives per origin, so the move
# leaves every saved setting behind unless the wrapper carries it across on the first launch after the update.
# An update that empties someone's settings is worse than the bug it fixes, so this is a gate, not a note.
#
# What it measures:
#   A. the migration code path: known keys written on the old file:// origin, the shell moved to the https
#      origin, the keys written there, and read back on https in the same launch.
#   B. the real update: the published APK installed, opened, then the new APK installed over it, and the
#      migration line present on the launch after the update.
#
# env: PKG (required), ACT (required, full component pkg/.Activity), KEYS (default two known keys,
#      and a blank one is refused rather than restored),
#      APK (default: the only *.apk in the workspace), VCODE (versionCode the APK must carry),
#      OLDAPK (optional: the published APK to update from), TIMEOUT (default 90 s per line)
#
# One script serves every product's migration gate. android-migration-gate.yml passes PKG, ACT, VCODE and
# the APK pair and nothing else, so the KEYS default below is what ORION, PRISM, ALMAHDY and EON all get,
# and the guard under it protects every one of those updates - not just the product whose tree this file
# happens to live in. The list cannot be empty: the carry loop would run zero times and the gate would
# report a migration that carried nothing.
set -uo pipefail
: "${PKG:?migration.sh needs PKG}"
: "${ACT:?migration.sh needs ACT}"
# A default is right here (the two keys this migration knows), but a caller that blanks KEYS would make
# the carry loop below run zero times and pass having carried nothing. Blank is refused, not restored.
# defaulted-input-ok: the default is the two keys this migration knows, and the guard on the next line refuses a blank one rather than restoring it
KEYS=${KEYS-aethon.mig=aethon-mig-1;aethon.mig2=aethon-mig-2}
[ -n "$KEYS" ] || { echo "FAIL: KEYS was given but is empty, so the migration would carry nothing and still pass"; exit 1; }
TIMEOUT=${TIMEOUT:-90}
FAILS=0
fail() { echo "FAIL: $1"; FAILS=$((FAILS+1)); }
unmeasured() { echo "NOT MEASURED: $1"; FAILS=$((FAILS+1)); }
pass() { echo "PASS: $1"; }
note() { echo "  $*"; }
mkdir -p ev

  # defaulted-input-ok: the glob is a convenience; the guard on the next line stops the run when it finds nothing
APK=${APK:-$(ls ./*.apk 2>/dev/null | head -1)}
[ -n "${APK:-}" ] || { echo "FAIL: no APK in the workspace"; exit 1; }
echo "=== the file"
ls -l "$APK"; sha256sum "$APK"
[ -n "${OLDAPK:-}" ] && { echo "=== the published APK this updates from"; ls -l "$OLDAPK"; sha256sum "$OLDAPK"; }

adb shell svc power stayon true >/dev/null 2>&1 || true
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1 || true
adb shell settings put global stay_on_while_plugged_in 7 >/dev/null 2>&1 || true
for i in 1 2 3; do
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
  adb shell input keyevent 82 >/dev/null 2>&1 || true
  sleep 1
done

logcat_to() { adb logcat -d > "$1" 2>/dev/null || true; }

# wait_line PATTERN FILE-STEM SECONDS: poll logcat until the pattern is there.
wait_line() {
  local pat=$1 stem=$2 t=${3:-$TIMEOUT} i=0
  while [ "$i" -lt "$t" ]; do
    logcat_to "ev/$stem.txt"
    if grep -qE "$pat" "ev/$stem.txt"; then return 0; fi
    sleep 2; i=$((i+2))
  done
  return 1
}

# A timeout that prints only NOT MEASURED cannot be told apart from "the line never came" when the
# truth is "this stopped listening early". On 9 Dec the readback landed at 14:44:26 and the wait gave
# up at 14:44:14, and the two read the same in the evidence. So a timeout prints the last storage line
# the device logged, and the wait it used, beside the NOT MEASURED.
last_storage() {  # last_storage <stem> - what the device last said about storage
  local stem=$1 seen n
  seen=$(grep -E "storage (wrote|migrated|readback)" "ev/$stem.txt" 2>/dev/null | tail -2 | tr '\n' '|' || true)
  if [ -n "$seen" ]; then
    printf '%s' "$seen"
  else
    n=$(wc -l < "ev/$stem.txt" 2>/dev/null || echo 0)
    printf '%s' "nothing - no storage line at all in $n line(s) of logcat"
  fi
}
# 180 s, not the 90 s default: the launch this waits on is known to be slow (the first launch logged
# "no page paint in 2.5 s, releasing the splash (migration still running)"), so the gate was racing a
# page it could see was still working. A readback that never comes still ends here, with its reason.
RB_WAIT=${RB_WAIT:-180}

# The device shell re-parses what adb shell sends, so a ';' in a value would end the command and
# silently drop every key after the first. The whole am command goes over as one quoted string.
KEYS_LIST=$(printf '%s' "$KEYS" | sed 's/=[^;]*//g')
launch() { adb shell "am start -W -n $ACT $*" >/dev/null 2>&1 || true; }
launch_write() { launch "--es aethon_storage_write '$KEYS' --ez aethon_migtest true"; }
launch_read() { launch "--es aethon_storage_read '$KEYS_LIST'"; }

# ---------------------------------------------------------------- A. the migration code path
echo
echo "=== A. keys written on file://, carried to appassets, read back there"
adb uninstall "$PKG" >/dev/null 2>&1 || true
if adb install -r "$APK" > ev/install.txt 2>&1; then
  pass "the new APK installed"
else
  fail "the new APK would not install: $(tail -2 ev/install.txt | tr '\n' ' ')"
fi

GOT_VCODE=$(adb shell dumpsys package "$PKG" 2>/dev/null | tr -d '\r' | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1)
if [ -z "${VCODE:-}" ]; then
  # defaulted-input-ok: empty means the device could not be read, and the comparison then fails against the expected code rather than passing
  unmeasured "no VCODE was given, so the installed versionCode cannot be checked (device says ${GOT_VCODE:-nothing})"
elif [ "${GOT_VCODE:-}" = "$VCODE" ]; then
  pass "the installed app carries versionCode $VCODE"
else
  fail "the installed app carries versionCode ${GOT_VCODE:-nothing}, not $VCODE"
fi

adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
launch_write
if wait_line "storage wrote keys=[0-9]" mig-write; then
  WROTE=$(grep -oE "storage wrote keys=[0-9]+" ev/mig-write.txt | tail -1 | grep -oE "[0-9]+")
  ON_OLD=$(grep -E "storage wrote keys=[0-9]" ev/mig-write.txt | grep -c "on file:///android_asset")
  if [ "${WROTE:-0}" -ge 1 ] 2>/dev/null && [ "${ON_OLD:-0}" -ge 1 ]; then
    pass "the wrapper wrote $WROTE key(s) on the old file:// origin"
  else
    fail "the write landed on the wrong origin or set nothing: $WROTE key(s), $ON_OLD line(s) naming file:///android_asset"
  fi
else
  unmeasured "the wrapper never logged a storage write on the old origin (see ev/mig-write.txt)"
fi

if wait_line "storage migrated keys=" mig-migrate; then
  MIG=$(grep -oE "storage migrated keys=[0-9-]+" ev/mig-migrate.txt | tail -1 | grep -oE "[0-9-]+")
  if [ "${MIG:-0}" -gt 0 ] 2>/dev/null; then
    pass "the migration reported $MIG key(s) carried to the https origin"
  else
    fail "the migration reported keys=${MIG:-nothing}; the old origin's settings were not carried"
  fi
else
  unmeasured "no 'storage migrated keys=' line at all (see ev/mig-migrate.txt)"
fi

if wait_line "storage readback .*appassets" mig-readback "$RB_WAIT"; then
  RB=$(grep -E "storage readback .*appassets" ev/mig-readback.txt | tail -1)
  echo "$RB" > ev/readback-after-migration.txt
  MISSING=""
  for kv in ${KEYS//;/ }; do
    v=${kv#*=}
    echo "$RB" | grep -q -- "$v" || MISSING="$MISSING $v"
  done
  if [ -z "$MISSING" ]; then
    pass "every key read back on https://appassets.androidplatform.net"
  else
    fail "these values were not found in the readback on the https origin:$MISSING"
  fi
else
  unmeasured "no readback on the https origin in ${RB_WAIT}s (see ev/mig-readback.txt); the last storage line the device logged was: $(last_storage mig-readback)"
fi

# ---------------------------------------------------------------- A2. the migration does not run twice
echo
echo "=== A2. the second launch does not migrate again"
adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
launch_read
if wait_line "storage readback .*appassets" mig-second "$RB_WAIT"; then
  if grep -qE "storage migrated keys=" ev/mig-second.txt; then
    fail "the migration ran again on the second launch; it must run once"
  else
    pass "the second launch went straight to the https origin and did not migrate again"
  fi
  RB2=$(grep -E "storage readback .*appassets" ev/mig-second.txt | tail -1)
  echo "$RB2" > ev/readback-second-launch.txt
  MISSING2=""
  for kv in ${KEYS//;/ }; do
    v=${kv#*=}
    echo "$RB2" | grep -q -- "$v" || MISSING2="$MISSING2 $v"
  done
  if [ -z "$MISSING2" ]; then
    pass "the carried keys are still there on the next launch"
  else
    fail "the carried keys did not survive to the next launch:$MISSING2"
  fi
else
  unmeasured "the second launch logged no readback on the https origin in ${RB_WAIT}s (see ev/mig-second.txt); the last storage line the device logged was: $(last_storage mig-second)"
fi

# ---------------------------------------------------------------- B. the real update
echo
echo "=== B. the published APK updated to this one"
if [ -z "${OLDAPK:-}" ] || [ ! -f "${OLDAPK:-}" ]; then
  unmeasured "no published APK was given, so the update path was not measured"
else
  adb uninstall "$PKG" >/dev/null 2>&1 || true
  if adb install -r "$OLDAPK" > ev/install-old.txt 2>&1; then
    pass "the published APK installed"
    adb logcat -c >/dev/null 2>&1 || true
    launch
    sleep 12
    logcat_to ev/old-launch.txt
    OLD_ORIGIN=$(grep -cE "on file:///android_asset|file:///android_asset/www" ev/old-launch.txt || true)
    note "the published APK's launch logged $OLD_ORIGIN line(s) naming the old origin"
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    if adb install -r "$APK" > ev/install-update.txt 2>&1; then
      pass "the new APK installed over the published one"
      adb logcat -c >/dev/null 2>&1 || true
      launch_read
      if wait_line "storage migrated keys=" mig-update; then
        UPMIG=$(grep -oE "storage migrated keys=[0-9-]+" ev/mig-update.txt | tail -1 | grep -oE "[0-9-]+")
        pass "the update ran the migration (storage migrated keys=${UPMIG:-nothing}); a fresh install has nothing to carry, so the count is reported, not required"
        if wait_line "storage readback .*appassets" mig-update-read; then
          pass "after the update the shell is on https://appassets.androidplatform.net"
        else
          unmeasured "after the update no readback on the https origin (see ev/mig-update-read.txt)"
        fi
      else
        fail "the update logged no migration line; the shell either did not move or lost its old storage"
      fi
    else
      fail "the new APK would not install over the published one: $(tail -2 ev/install-update.txt | tr '\n' ' ')"
    fi
  else
    fail "the published APK would not install: $(tail -2 ev/install-old.txt | tr '\n' ' ')"
  fi
fi

echo
echo "=== verdict"
if [ "$FAILS" -eq 0 ]; then
  echo "ALL PASS"
else
  echo "$FAILS check(s) failed or were not measured"
fi
exit $([ "$FAILS" -eq 0 ] && echo 0 || echo 1)
