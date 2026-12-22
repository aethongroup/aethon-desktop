#!/usr/bin/env bash
# DOES THIS BUILD COME BACK WHEN ITS OWN PACKAGE IS REPLACED? One verdict, one line, per run.
#
#   bash reopen-check.sh --package com.aethon.lucid --older old.apk --newer new.apk \
#                        [--expect reopened|notified|tap] [--label LUCID]
#
# What it does on the guest, in this order:
#   1. install the older build, open it, wait until it is really in front (that is the state a person is in
#      when they tap Update);
#   2. clear the log, replace the package with the newer build - the same replacement an in-app update makes,
#      which kills the app's process and delivers ACTION_MY_PACKAGE_REPLACED to the new build;
#   3. read, with nothing touching the guest, whether the app came back by itself, what is in the shade, and
#      the system's own sentence when it refused a start;
#   4. if it did not come back, take the one route a person has - tap the notice if there is one, else the
#      app's own icon - and say whether that opened it.
#
# THE LINE. One per run, and it cannot be read as a pass by accident: it starts with the verdict word.
#   updated           THE DESIGN'S EXPECTATION: the package moved to the newer build, the app's data directory
#                     survived it, nothing of ours is in the shade, and the app opens as the new version when
#                     the person opens it. This is what "comes back" can honestly mean on Android 13+, where a
#                     background activity start is refused and a notice is a thing in the shade the owner of
#                     these apps has ruled out.
#   reopened          the app was the resumed activity after the replacement, with no tap (the promise the
#                     update sheets used to make; kept, because it is the evidence for the design)
#   notified          it did not reopen, and what the app left in the shade is a way back in (tap measured)
#   did-not-come-back nothing brought it back; the line carries the system's reason, or says there was none
#
# exit 0  the build did what --expect says it should
# exit 1  it did not (this is the red, and the line says which part failed)
# exit 3  could not measure - the line names the instrument, and this is never a verdict on the product
# exit 78 not run - the guest would not bring the app to the front, so the state a person updates from was
#         never reached and nothing about the product was looked at. It is its own code because the answer is
#         another run, not a repair: on 2026-12-15 this case arrived as a red that read like a product
#         failure on three products in one afternoon (ALMAHDY's 90 s open, STASH's 1.1.2 pair that passed on
#         the retry with the same APK), and each red cost time spent reading a verdict that did not exist.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "$0")" && pwd)
[ "${1:-}" = "--selftest" ] && { exec bash "$HERE/selftest.sh"; }
. "$HERE/device-read.sh"

PKG=${PKG:-}; OLDER=${OLDER:-}; NEWER=${NEWER:-}; EXPECT=${EXPECT:-updated}; LABEL=${LABEL:-}
while [ $# -gt 0 ]; do
  case "$1" in
    --package) PKG=${2:-}; shift 2 ;;
    --older) OLDER=${2:-}; shift 2 ;;
    --newer) NEWER=${2:-}; shift 2 ;;
    --expect) EXPECT=${2:-}; shift 2 ;;
    --label) LABEL=${2:-}; shift 2 ;;
    *) echo "usage: reopen-check.sh --package PKG --older APK --newer APK [--expect reopened|notified|tap] [--label NAME]" >&2; exit 3 ;;
  esac
done
[ -n "$PKG" ] && [ -f "$OLDER" ] && [ -f "$NEWER" ] || { printf 'REOPEN %s: did-not-come-back - the check was not given a package and two APKs, so nothing was measured (harness fault)\n' "${LABEL:-?}"; exit 3; }
case "$EXPECT" in updated|reopened|notified|tap) : ;; *) echo "COULD-NOT-RUN: --expect must be updated, reopened, notified or tap" >&2; exit 3 ;; esac
[ -n "$LABEL" ] || LABEL="$PKG"

OUT=ev/reopen-$LABEL
mkdir -p "$OUT"
say() { printf '%s\n' "$*" >> "$OUT/check.txt"; }
line() { printf '%s\n' "$*" | tee "$OUT/verdict.txt"; }

# The build's own manifest, read before the device is touched: a build that declares no receiver cannot come
# back, and that is a fact about the artifact rather than a result about the mechanism. It changes what the
# verdict MEANS, so it is read first and printed in the line.
FACTS_RAW=$(python3 "$HERE/apk-facts.py" --json "$NEWER" 2>/dev/null || true)
FACTS=""
# A reader that refused prints a sentence, not a document. Taking that sentence as facts would turn "this
# artifact could not be read" into "this build declares no receiver", which are different findings.
if printf '%s' "$FACTS_RAW" | python3 -c 'import json,sys; json.load(sys.stdin)' >/dev/null 2>&1; then FACTS="$FACTS_RAW"; fi
RECV=""; APKLABEL=""; UPDATER=""
if [ -n "$FACTS" ]; then
  RECV=$(printf '%s' "$FACTS" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("my_package_replaced_receiver",""))' 2>/dev/null || true)
  APKLABEL=$(printf '%s' "$FACTS" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("label",""))' 2>/dev/null || true)
  UPDATER=$(printf '%s' "$FACTS" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(",".join(d.get("installer_in_dex",[])))' 2>/dev/null || true)
fi
say "newer build: $NEWER"
if [ -z "$FACTS" ]; then
  say "  receiver for MY_PACKAGE_REPLACED: <the artifact could not be read>"
else
  say "  receiver for MY_PACKAGE_REPLACED: ${RECV:-NONE DECLARED}"
fi
say "  installer markers in dex: ${UPDATER:-none}"
say "  label: ${APKLABEL:-<none>}"

wait_boot || { line "REOPEN $LABEL $PKG: did-not-come-back - the guest never finished booting, so nothing was measured (harness fault)"; exit 3; }
adb root >/dev/null 2>&1 || true
sleep 2
adb wait-for-device >/dev/null 2>&1 || true
adb shell settings put global window_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global transition_animation_scale 0 >/dev/null 2>&1 || true
adb shell settings put global animator_duration_scale 0 >/dev/null 2>&1 || true

# WHICH MACHINE THIS VERDICT WAS TAKEN ON, read from the guest and written into the evidence.
# A row that cannot name its machine is not a measurement: the same APK opened in 2 s on an idle host and in
# 90 s on a loaded one on 15 Dec, and four runs that afternoon were read as product failures when the guest
# was the thing that would not start. The launch line is a claim (what was asked for); this is the reading
# (what booted), and it is the one the row cites. Unreadable values say "unread" rather than a plausible
# number, because a guess here would be worse than a gap.
M_ABI=$(adb shell getprop ro.product.cpu.abi 2>/dev/null | tr -d '\r')
M_SDK=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
M_CORES=$(adb shell nproc 2>/dev/null | tr -d '\r')
M_RAM=$(adb shell cat /proc/meminfo 2>/dev/null | awk '/^MemTotal:/ {printf "%d MB", $2/1024}' | tr -d '\r')
M_EGL=$(adb shell getprop ro.hardware.egl 2>/dev/null | tr -d '\r')
say "the machine this was measured on: ${M_ABI:-unread}, API ${M_SDK:-unread}, ${M_CORES:-unread} core(s), ${M_RAM:-unread} RAM, egl ${M_EGL:-unread}"

adb uninstall "$PKG" >/dev/null 2>&1 || true
if ! adb install -r "$OLDER" > "$OUT/install-older.txt" 2>&1; then
  line "REOPEN $LABEL $PKG: did-not-come-back - the older build would not install: $(tr '\n' ' ' < "$OUT/install-older.txt" | cut -c1-140) (harness fault, not a verdict)"
  exit 3
fi
BEFORE=$(pkg_version "$PKG")
say "installed versionName before: ${BEFORE:-unread}"
DATA_BEFORE=$(data_size "$PKG")
say "the app's data directory before the replacement: ${DATA_BEFORE} KB"

adb logcat -c >/dev/null 2>&1 || true
T_LAUNCH=$(date +%s)
launch_app "$PKG"
BEFORE_FRONT=$(wait_front "$PKG" ${LAUNCH_SECONDS:-90})
LAUNCH_TOOK=$(( $(date +%s) - T_LAUNCH ))
say "the app in front before the replacement: $BEFORE_FRONT (watched for ${LAUNCH_TOOK}s)"
case "$BEFORE_FRONT" in
  yes*) : ;;
  *)
    # A launch that did not happen is the one case where the seconds are the whole evidence: keep the log of
    # them, and what the launcher was told, so the next reader does not have to guess whether the guest was
    # slow, blind, or told to start something that is not there.
    logcat_now "$OUT/logcat-launch.txt"
    say "the launch window's log: logcat-launch.txt ($(wc -l < "$OUT/logcat-launch.txt" 2>/dev/null || echo 0) line(s))"
    say "what the launcher was told: $(tr '\n' ' ' < "$OUT/launch-monkey.txt" 2>/dev/null | cut -c1-200)"
    line "NOT RUN: REOPEN $LABEL $PKG ${BEFORE:-?} - the app never came to the front before the replacement ($BEFORE_FRONT, watched for ${LAUNCH_TOOK}s), so the state a person updates from was never reached and nothing about the product was measured (the guest, not the app: run it again; logcat-launch.txt in this run's evidence is what the guest logged while it was watched)"
    exit 78 ;;
esac
sleep "${SETTLE_SECONDS:-8}"

adb logcat -c >/dev/null 2>&1 || true
adb install -r "$NEWER" > "$OUT/install-newer.txt" 2>&1
IRC=$?
AFTER=$(pkg_version "$PKG")
UID_APP=$(pkg_uid "$PKG")
say "adb install -r newer: exit $IRC; versionName after: ${AFTER:-unread}; uid: ${UID_APP:-unread}"
if [ "$IRC" != 0 ] || [ -z "$AFTER" ] || [ "$AFTER" = "$BEFORE" ]; then
  # Some install failures are facts about the artifact, not about the machine: a newer build whose versionCode
  # is older than the one installed, a signature that does not match the published build, an ABI the artifact
  # does not carry. Those mean the person's app cannot update at all, which is a finding about the build, and
  # calling them "the harness" would file a real defect as nothing. Measured on 2026-12-15: STASH 1.1.3 shipped
  # versionCode 10013 over 1.1.2's 10102, and this line used to call that a harness fault.
  ARTIFACT_FAULT=$(tr '\n' ' ' < "$OUT/install-newer.txt" 2>/dev/null | grep -oE 'INSTALL_FAILED_(VERSION_DOWNGRADE|UPDATE_INCOMPATIBLE|NO_MATCHING_ABIS|INVALID_APK|PARSE_FAILED[A-Z_]*)' | head -1)
  if [ -n "$ARTIFACT_FAULT" ]; then
    line "REOPEN $LABEL $PKG ${BEFORE:-?}->${AFTER:-unread}: did-not-come-back - the newer build cannot replace the one installed ($ARTIFACT_FAULT: $(tr '\n' ' ' < "$OUT/install-newer.txt" | sed 's/.*Failure \[//; s/\].*//' | cut -c1-160)), so nothing could come back. This is the artifact's, not the machine's"
    exit 1
  fi
  line "REOPEN $LABEL $PKG ${BEFORE:-?}->${AFTER:-unread}: did-not-come-back - the package was not replaced (install exit $IRC), so coming back was not measured (harness fault, not a verdict)"
  exit 3
fi

CAME=$(wait_front "$PKG" ${REOPEN_SECONDS:-45})
adb logcat -d -b all -v threadtime > "$OUT/logcat-all.txt" 2>/dev/null || say "the log could not be read"
NOTIFS=$(notif_count "$PKG")
BAL=$(bal_reason "$OUT/logcat-all.txt" "$UID_APP")
FSI=$(fsi_reason "$OUT/logcat-all.txt")
RECVLINE=$(receiver_delivered "$OUT/logcat-all.txt")
PERM=$(notice_permission "$PKG")
DATA_AFTER=$(data_size "$PKG")
say "the app's data directory after the replacement: ${DATA_AFTER} KB (was ${DATA_BEFORE})"
say "resumed activity with nothing touching the guest: $CAME"
say "shade: $NOTIFS from the package ($(notif_shade "$PKG"))"
say "the receiver's own line: ${RECVLINE:-none}"
say "the system's reason, if it refused a start: ${BAL:-none}"
say "the system on a full-screen intent: ${FSI:-none}"
say "POST_NOTIFICATIONS: $PERM"

VERDICT=""; EVIDENCE=""
case "$CAME" in
  yes*)
    VERDICT="reopened"
    EVIDENCE="the app was the resumed activity $CAME after the replacement, with nothing touching the guest"
    ;;
  *)
    if [ "${NOTIFS:-}" != "<unread>" ] && [ "${NOTIFS:-0}" != "0" ]; then
      expand_shade
      TAP=$(tap_node "$PKG" "updated" shade "$OUT/shade.xml")
      collapse_shade
      case "$TAP" in tapped*) TAP_FRONT=$(wait_front "$PKG" ${TAP_SECONDS:-20}) ;; *) TAP_FRONT="not tried ($TAP)" ;; esac
      say "tap on the notice: $TAP; the app in front after it: $TAP_FRONT"
      VERDICT="notified"
      EVIDENCE="it did not reopen by itself ($CAME); $NOTIFS notice from the package in the shade, tap: $TAP, the app in front after the tap: $TAP_FRONT"
      [ -n "$BAL" ] && EVIDENCE="$EVIDENCE; the system refused the receiver's start: $BAL"
    else
      VERDICT="did-not-come-back"
      EVIDENCE="nothing brought it back ($CAME); nothing from the package was in the shade (${NOTIFS})"
      if [ -n "$BAL" ]; then EVIDENCE="$EVIDENCE; the system refused the receiver's start: $BAL"
      elif [ -n "$FSI" ]; then EVIDENCE="$EVIDENCE; the system on the full-screen intent: $FSI"
      elif [ -z "$RECVLINE" ]; then EVIDENCE="$EVIDENCE; the receiver logged nothing at all"
      else EVIDENCE="$EVIDENCE; the system logged no refusal, so the receiver ran and asked for nothing the system would start"; fi
    fi
    ;;
esac
if [ -z "$FACTS" ]; then
  EVIDENCE="$EVIDENCE; the newer build's manifest could not be read, so whether it declares a receiver is unknown"
elif [ -z "$RECV" ]; then
  EVIDENCE="$EVIDENCE; this build declares NO receiver for MY_PACKAGE_REPLACED, so nothing could have come back"
fi

# The route a person has, measured rather than assumed: home, then their own icon. Only when nothing came
# back by itself, because that is the case the fallback exists for.
TAPWAY="not needed"
if [ "$VERDICT" != "reopened" ]; then
  go_home
  ICON=""
  if [ -n "$APKLABEL" ]; then ICON=$(tap_node "" "$APKLABEL" launcher "$OUT/launcher.xml"); else ICON="the build's label is not a literal, so its icon cannot be found by name"; fi
  case "$ICON" in
    tapped*)
      ICON_FRONT=$(wait_front "$PKG" ${TAP_SECONDS:-25})
      TAPWAY="the icon tap $ICON opened it: $ICON_FRONT" ;;
    *)
      launch_app "$PKG"
      ICON_FRONT=$(wait_front "$PKG" ${TAP_SECONDS:-25})
      TAPWAY="the app's icon was not found by name ($ICON), so it was opened with monkey instead - opened it: $ICON_FRONT" ;;
  esac
  say "$TAPWAY"
fi

case "$EXPECT" in
  updated)
    # The design: the package moved, the data survived, the shade is empty, and the person's own route opens
    # the new version. Every part is measured; a part that could not be measured is named, never assumed.
    GRADE="PASS"
    case "$VERDICT" in
      reopened|notified|did-not-come-back) : ;;
    esac
    case "${NOTIFS:-}" in 0) : ;; *) GRADE="FAIL"; EVIDENCE="$EVIDENCE; the design keeps the shade empty and this build left ${NOTIFS} in it" ;; esac
    case "$TAPWAY" in *"opened it: yes"*) : ;; *) GRADE="FAIL" ;; esac
    case "${DATA_AFTER:-<unread>}" in
      "<unread>") GRADE="FAIL"; EVIDENCE="$EVIDENCE; the app's data directory could not be read after the replacement, so 'everything intact' was not measured" ;;
      0) GRADE="FAIL"; EVIDENCE="$EVIDENCE; the app's data directory is empty after the replacement" ;;
    esac
    case "${DATA_BEFORE:-<unread>}" in
      "<unread>") GRADE="FAIL"; EVIDENCE="$EVIDENCE; the data directory could not be read before the replacement, so the pair could not be compared" ;;
    esac
    VERDICT="updated"
    EVIDENCE="the package moved to $AFTER; the data directory went ${DATA_BEFORE} KB -> ${DATA_AFTER} KB; ${NOTIFS} from the package in the shade; the person's route opened it: $(printf '%s' "$TAPWAY" | sed -e 's/^.*opened it: //')"
    ;;
  reopened) case "$VERDICT" in reopened) GRADE="PASS" ;; *) GRADE="FAIL" ;; esac ;;
  notified) case "$VERDICT" in reopened|notified) GRADE="PASS" ;; *) GRADE="FAIL" ;; esac ;;
  tap)      case "$TAPWAY" in *"opened it: yes"*) GRADE="PASS" ;; *) GRADE="FAIL" ;; esac
            case "${NOTIFS:-}" in 0) : ;; *) [ "$GRADE" = "PASS" ] && GRADE="FAIL"; EVIDENCE="$EVIDENCE; the design keeps the shade empty and this build left ${NOTIFS} in it" ;; esac ;;
esac

line "REOPEN $LABEL $PKG ${BEFORE:-?}->${AFTER:-?}: $VERDICT - $EVIDENCE | shade: ${NOTIFS:-<unread>} | person's route: $TAPWAY | expected $EXPECT -> $GRADE"
case "$GRADE" in PASS) exit 0 ;; FAIL) exit 1 ;; esac
exit 3
