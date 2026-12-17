#!/usr/bin/env bash
# WHICH REOPEN MECHANISM SURVIVES A PACKAGE REPLACEMENT - measured, not reasoned about.
#
# Android kills the app when its package is replaced. What a build can do about it is the question this
# answers, one behaviour per run, on a real guest:
#
#   start    open the app from the receiver (what nine of the products do today)
#   notify   post a notice whose tap opens the app, and start nothing
#   fsi      ask the system for a full-screen launch from that notice, and start nothing
#   none     write the broadcast down and do nothing (what Al-Hayat does today)
#
# The four builds are the same app: same package, same key, same activity, one constant apart. Each run
# installs one build, opens it, replaces the package with the next build, and then reads what the guest did
# without being touched - the resumed activity, the shade, and the system's own words in the log.
#
# ONE LINE PER RUN, and it cannot be read as a pass by accident: it starts with the verdict word.
#
#   exit 0  measured (whatever the verdict)
#   exit 3  could not measure, and the line says which instrument failed
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/device-read.sh"

MODE=${MODE:-}
GRANT=${GRANT:-n/a}
API=${API_LEVEL:-?}
OLDER=${OLDER_APK:-old.apk}
NEWER=${NEWER_APK:-new.apk}
PKG=${PKG:-com.datum.reopenprobe}
OUT=ev
mkdir -p "$OUT"
say() { printf '%s\n' "$*" | tee -a "$OUT/mechanism.txt"; }
line() { printf '%s\n' "$*" | tee "$OUT/mechanism-verdict.txt"; }

case "$MODE" in start|notify|fsi|none) : ;; *) line "MECHANISM mode='$MODE' api=$API: did-not-come-back - the probe was never told which behaviour to build, so nothing was measured (this is a harness fault, not a result)"; exit 3 ;; esac
say "MECHANISM PROBE mode=$MODE api=$API notice-permission=$GRANT pkg=$PKG older=$OLDER newer=$NEWER"

wait_boot || { line "MECHANISM mode=$MODE api=$API: did-not-come-back - the guest never finished booting, so nothing was measured (harness fault, not a result)"; exit 3; }
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true

adb uninstall "$PKG" >/dev/null 2>&1 || true
if ! adb install -r "$OLDER" > "$OUT/install-older.txt" 2>&1; then
  line "MECHANISM mode=$MODE api=$API: did-not-come-back - the older build would not install: $(tr '\n' ' ' < "$OUT/install-older.txt" | cut -c1-140) (harness fault, not a result)"; exit 3
fi
BEFORE=$(pkg_version "$PKG")
say "installed versionName before: ${BEFORE:-unread}"

launch_app "$PKG"
BEFORE_FRONT=$(wait_front "$PKG" 60)
say "the app was in front before the replacement: $BEFORE_FRONT"
case "$BEFORE_FRONT" in yes*) : ;; *) line "MECHANISM mode=$MODE api=$API: did-not-come-back - the app never came to the front before the replacement ($BEFORE_FRONT), so what happens after it was not measured (harness fault, not a result)"; exit 3 ;; esac
sleep 8

case "$GRANT" in
  granted) adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/grant.txt" 2>&1 || say "grant: $(tr '\n' ' ' < "$OUT/grant.txt" | cut -c1-120)" ;;
  denied)  adb shell pm revoke "$PKG" android.permission.POST_NOTIFICATIONS > "$OUT/grant.txt" 2>&1 || say "revoke: $(tr '\n' ' ' < "$OUT/grant.txt" | cut -c1-120)" ;;
  *)       say "notice permission left as the install left it ($GRANT)" ;;
esac
PERM=$(notice_permission "$PKG")
say "POST_NOTIFICATIONS on this guest: $PERM"

adb logcat -c >/dev/null 2>&1 || true
T0=$(date +%s)
adb install -r "$NEWER" > "$OUT/install-newer.txt" 2>&1
IRC=$?
AFTER=$(pkg_version "$PKG")
UID_APP=$(pkg_uid "$PKG")
say "adb install -r newer: exit $IRC; versionName after: ${AFTER:-unread}; app uid: ${UID_APP:-unread}"
if [ "$IRC" != 0 ] || [ -z "$AFTER" ] || [ "$AFTER" = "$BEFORE" ]; then
  line "MECHANISM mode=$MODE api=$API: did-not-come-back - the package was not replaced ($BEFORE -> ${AFTER:-unread}, install exit $IRC), so nothing about coming back was measured (harness fault, not a result)"; exit 3
fi

# The one reading that matters, taken with nothing touching the guest: is the app in front?
CAME=$(wait_front "$PKG" 45)
say "the app was the resumed activity with nothing touching the guest: $CAME"
adb logcat -d -b all -v threadtime > "$OUT/logcat-all.txt" 2>/dev/null || say "the log could not be read"
NOTIFS=$(notif_count "$PKG")
SHADE=$(notif_shade "$PKG")
BAL=$(bal_reason "$OUT/logcat-all.txt" "$UID_APP")
FSI=$(fsi_reason "$OUT/logcat-all.txt")
RECV=$(receiver_delivered "$OUT/logcat-all.txt")
say "shade: $NOTIFS from $PKG${SHADE:+ ($SHADE)}"
say "the receiver's own line: ${RECV:-none}"
say "the system's reason, when it refused a start: ${BAL:-none}"
say "what the system said about a full-screen intent: ${FSI:-none}"

VERDICT=""; EVIDENCE=""
case "$CAME" in
  yes*)
    VERDICT="reopened"
    EVIDENCE="the app was the resumed activity $CAME after the replacement, with nothing touching the guest"
    ;;
  *)
    # Not in front. A notice in the shade is a way in, and only if a tap on it works - so the tap is taken
    # rather than assumed. Without a notice, the verdict is the plain one and the OS reason goes with it.
    if [ "${NOTIFS:-0}" != "0" ] && [ "${NOTIFS:-}" != "<unread>" ]; then
      expand_shade
      TAP=$(tap_node "$PKG" "Probe updated" shade "$OUT/shade.xml")
      collapse_shade
      say "tap on the notice: $TAP"
      case "$TAP" in
        tapped*) AFTER_TAP=$(wait_front "$PKG" 20) ;;
        *) AFTER_TAP="not tried ($TAP)" ;;
      esac
      say "after the tap on the notice, the app in front: $AFTER_TAP"
      case "$AFTER_TAP" in
        yes*) VERDICT="notified"
              EVIDENCE="the app did not reopen by itself ($CAME); $NOTIFS notice from the package was in the shade and tapping it opened the app" ;;
        *)    VERDICT="notified"
              EVIDENCE="the app did not reopen by itself ($CAME); $NOTIFS notice from the package was in the shade but the tap did not open it ($AFTER_TAP)" ;;
      esac
      [ -n "$BAL" ] && EVIDENCE="$EVIDENCE; the system refused the receiver's own start: $BAL"
    else
      VERDICT="did-not-come-back"
      EVIDENCE="nothing brought it back ($CAME) and nothing from the package was in the shade (${NOTIFS})"
      if [ -n "$BAL" ]; then EVIDENCE="$EVIDENCE; the system refused the receiver's start: $BAL"
      elif [ -n "$FSI" ]; then EVIDENCE="$EVIDENCE; the system on the full-screen intent: $FSI"
      elif [ -z "$RECV" ]; then EVIDENCE="$EVIDENCE; the receiver logged nothing, so the broadcast may not have been delivered"
      else EVIDENCE="$EVIDENCE; the system logged no refusal, so the receiver ran and asked for nothing the system would start"; fi
    fi
    ;;
esac

LINE="MECHANISM mode=$MODE api=$API notice-permission=$PERM: $VERDICT - $EVIDENCE"
line "$LINE"
say ""
say "which claim this is: the mechanism, on this guest, with the package replaced by adb. It is not the in-app"
say "installer path (no Update button, no PackageInstaller session) - that is apk-in-app-update.yml's job."
if [ "$VERDICT" = "did-not-come-back" ] && [ -z "$RECV" ]; then exit 3; fi
exit 0
