#!/usr/bin/env bash
# THE PHONE PROOF: the sign-in survives a force-stop, and signing out clears the kept copy.
#
# WHY THIS EXISTS. The complaint was «البرنامج لما اسجل مرة يبق خلاص التسجيل تتحفظ مش لازم ادخل اسجل تاني» - once
# signed in, it should stay signed in. Two things were missing and both are now in: the page mirrors four keys into
# the shell (AlHayatNative.keep/kept) and the Bridge class implements them over SharedPreferences. A browser test
# (alhayat-room/check/kept-bridge.test.mjs) proves the page's half. THIS proves the half he actually uses, on a
# phone: sign in, kill the app the way Android kills it, open it again, and the door must not be there.
#
# WHAT IT DOES NOT PROVE, said here rather than discovered later: it drives the page through the accessibility tree,
# so it proves the account and the kept copy, not the container's rendering. And when --kind debug is used, the
# origin is a debug build's: the release build carries no devtools socket (tools/android/devtools-gate.py), which is
# why this proof does not use one.
#
# usage: bash tools/alhayat-room/kept-on-device.sh --apk PATH [--base http://10.0.2.2:8100] [--kind debug|release]
#        [--name saeed] [--pin 1234]
#
# Exit: 0 every claim proved, 1 a claim was measured and false, 3 COULD-NOT-RUN (an instrument was missing) - the
# three states this repository uses everywhere, because "the harness could not ask" is not "the app is fine".
set -uo pipefail

# ---------------------------------------------------------------- the decisions, on their own
# THE THREE-STATE LOGIC IS THE PART THAT CAN BE WRONG WITHOUT A PHONE. Every verdict below is a function of one
# observation - what the glass showed - and each has exactly three outcomes, so each can be put through a table in
# --selftest. A refusal nobody has watched fire is a refusal that may not work, and this script has fourteen of them.
verdict_first_launch() {   # $1 = on_glass rc on a fresh install
  case "$1" in
    0) echo "proceed: the door is up on a fresh install, which is where this proof starts" ;;
    3) echo "could-not-run: the accessibility tree never came from the app, so the door was never read" ;;
    *) echo "could-not-run: the app launched but neither door label was on the glass, so there is no door to sign in at" ;;
  esac
}
verdict_after_signin() {   # $1 = on_glass rc for the door after the sign-in
  case "$1" in
    1) echo "pass: signed in: the door is gone after typing the name and the PIN" ;;
    0) echo "fail: the door is still on the glass after a sign-in, so no account was made and the rest of this run would prove nothing" ;;
    *) echo "could-not-run: after the sign-in the tree never came from the app, so whether the door left was not measured" ;;
  esac
}
verdict_after_force_stop() {   # $1 = on_glass rc for the door after force-stop and relaunch
  case "$1" in
    1) echo "pass: AFTER A FORCE-STOP AND A RELAUNCH THE DOOR IS GONE: the kept copy brought the session back with nothing typed" ;;
    0) echo "fail: the door came back after a force-stop, so the kept copy did not survive the process being killed - this is the complaint, unfixed" ;;
    *) echo "could-not-run: after the relaunch the tree never came from the app, so whether the door came back was not measured" ;;
  esac
}
verdict_after_signout() {   # $1 = on_glass rc for the door after the sign-out
  case "$1" in
    0) echo "pass: signing out put the door back on the glass" ;;
    1) echo "fail: signing out left the room open, so the sign-out never went through and the next step would prove nothing" ;;
    *) echo "could-not-run: after the sign-out the tree never came from the app, so the door was not read" ;;
  esac
}
verdict_after_signout_relaunch() {   # $1 = on_glass rc for the door after a relaunch that followed a sign-out
  case "$1" in
    0) echo "pass: and it is still there after a relaunch: signing out cleared the kept copy, so the last student is not signed back in" ;;
    1) echo "fail: the door was gone after a relaunch that followed a sign-out, so a kept copy outlived the sign-out - the next person on this phone would be signed in as the last one" ;;
    *) echo "could-not-run: after the post-sign-out relaunch the tree never came from the app" ;;
  esac
}
verdict_exit() {   # $1 = fails, $2 = could-not-run
  if [ "${1:-0}" -gt 0 ]; then echo 1; elif [ "${2:-0}" -gt 0 ]; then echo 3; else echo 0; fi
}

# Every decision above, put through every shape it can see. No phone, no adb, no page: the table is the whole point.
selftest() {
  bad=0; n=0
  case_of() { # $1 function, $2 input, $3 expected prefix
    n=$((n+1))
    got=$("$1" "$2")
    case "$got" in
      "$3"*) printf 'PASS: %s(%s) -> %s\n' "$1" "$2" "$got" ;;
      *) printf 'FAIL: %s(%s) -> %s, expected it to start with "%s"\n' "$1" "$2" "$got" "$3"; bad=$((bad+1)) ;;
    esac
  }
  case_of verdict_first_launch 0 proceed
  case_of verdict_first_launch 3 could-not-run
  case_of verdict_first_launch 1 could-not-run
  case_of verdict_after_signin 1 pass
  case_of verdict_after_signin 0 fail
  case_of verdict_after_signin 3 could-not-run
  case_of verdict_after_force_stop 1 pass
  case_of verdict_after_force_stop 0 fail
  case_of verdict_after_force_stop 3 could-not-run
  case_of verdict_after_signout 0 pass
  case_of verdict_after_signout 1 fail
  case_of verdict_after_signout 3 could-not-run
  case_of verdict_after_signout_relaunch 0 pass
  case_of verdict_after_signout_relaunch 1 fail
  case_of verdict_after_signout_relaunch 3 could-not-run
  # THE ROLL-UP IS THE ONE PLACE A FAIL CAN BE LOST: a run with one false claim and one missing instrument must read
  # as false, not as could-not-run, or the phone would be blamed on the harness.
  for pair in "0 0 0" "1 0 1" "0 1 3" "2 3 1" "0 2 3"; do
    set -- $pair; n=$((n+1))
    got=$(verdict_exit "$1" "$2")
    if [ "$got" = "$3" ]; then printf 'PASS: verdict_exit(%s,%s) -> %s\n' "$1" "$2" "$got"
    else printf 'FAIL: verdict_exit(%s,%s) -> %s, expected %s\n' "$1" "$2" "$got" "$3"; bad=$((bad+1)); fi
  done
  if [ "$bad" -gt 0 ]; then echo "FAIL: kept-on-device: $bad of $n cases did not behave"; return 1; fi
  echo "kept-on-device: $n cases, all as expected"
  return 0
}


APK=""; BASE=""; KIND="debug"; NAME="saeed"; PIN="1234"; PACKAGE="${APP_PACKAGE:-com.alhayat.room}"; SELFTEST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --selftest) SELFTEST=1; shift ;;
    --apk) APK="$2"; shift 2 ;;
    --base) BASE="$2"; shift 2 ;;
    --kind) KIND="$2"; shift 2 ;;
    --name) NAME="$2"; shift 2 ;;
    --pin) PIN="$2"; shift 2 ;;
    *) echo "unknown argument $1"; exit 2 ;;
  esac
done
[ "$SELFTEST" = "1" ] && { selftest; exit $?; }
[ -n "$APK" ] || { echo "usage: kept-on-device.sh --apk PATH [--base URL] [--kind debug|release] | --selftest"; exit 2; }

fails=0; could=0
say() { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; }
fail() { say "::error::FAIL: $*"; fails=$((fails+1)); }
could_not() { say "COULD-NOT-RUN: $*"; could=$((could+1)); }

# A verdict line carries its own state in its first word, so the counters and the sentence can never disagree.
report() {
  case "$1" in
    pass:*) pass "${1#pass: }" ;;
    fail:*) fail "${1#fail: }" ;;
    could-not-run:*) could_not "${1#could-not-run: }" ;;
    *) say "$1" ;;
  esac
}

TAP="python3 tools/android/tap-text.py"
# 0 the label is on the glass, 1 it is not, 3 the tree never came from the app. All three are kept apart: a gate that
# treats 3 as 1 passes on a phone that never drew anything.
on_glass() { $TAP --has "$1" --timeout "${2:-15}" >/dev/null 2>&1; return $?; }
press() { $TAP "$1" --timeout "${2:-20}" >/dev/null 2>&1; return $?; }

# ---------------------------------------------------------------- the instruments
if [ ! -f "$APK" ]; then could_not "there is no APK at $APK, so no phone was asked to install anything"; say "kept-on-device: 0 proved, $could could not run"; exit 3; fi
state=$(adb get-state 2>/dev/null || true)
if [ "$state" != "device" ]; then could_not "adb is not answering ($state), so nothing below is a measurement of the app"; say "kept-on-device: 0 proved, $could could not run"; exit 3; fi

# ---------------------------------------------------------------- the room this phone talks to
# The app is a page and the page needs an account. In a debug build the base is passed in, which is what the frames
# walk does; a release build carries its own and needs nothing here.
if [ "$KIND" = "debug" ] && [ -n "$BASE" ]; then
  PORT_FROM_BASE="${BASE##*:}"
  if ! (exec 3<>/dev/tcp/127.0.0.1/"$PORT_FROM_BASE") 2>/dev/null; then
    could_not "nothing is listening on 127.0.0.1:$PORT_FROM_BASE, so the phone has no room to sign in to and no account can be made"
    say "kept-on-device: 0 proved, $could could not run"; exit 3
  fi
fi

# ---------------------------------------------------------------- a fresh phone, and the door
adb uninstall "$PACKAGE" >/dev/null 2>&1 || true
adb install -r "$APK" >/tmp/kept-install.txt 2>&1 || { could_not "the APK did not install: $(tail -2 /tmp/kept-install.txt | tr '\n' ' ')"; say "kept-on-device: 0 proved, $could could not run"; exit 3; }
adb shell pm grant "$PACKAGE" android.permission.INTERNET >/dev/null 2>&1 || true
ACT=$(adb shell cmd package resolve-activity --brief "$PACKAGE" 2>/dev/null | tail -1 | tr -d '\r')
[ -n "$ACT" ] || { could_not "the phone resolves no launchable activity for $PACKAGE, so nothing was opened"; say "kept-on-device: 0 proved, $could could not run"; exit 3; }
launch() {
  if [ "$KIND" = "debug" ] && [ -n "$BASE" ]; then
    adb shell am start -n "$ACT" --es base "$BASE" >/dev/null 2>&1
  else
    adb shell am start -n "$ACT" >/dev/null 2>&1
  fi
}
launch; sleep 6

on_glass "اكتب اسمك" 25 || on_glass "Type your name" 5
door_rc=$?
first=$(verdict_first_launch "$door_rc")
case "$first" in
  proceed:*) say "${first#proceed: }" ;;
  *) could_not "${first#could-not-run: }"
     adb exec-out screencap -p > /tmp/kept-1-no-door.png 2>/dev/null || true
     say "kept-on-device: 0 proved, $could could not run"; exit 3 ;;
esac

# ---------------------------------------------------------------- sign in, the way a person does
press "حساب جديد" 8 || press "New account" 4 || say "note: no account-mode switch on the glass - the door may already be in create mode"
press "اسمك إيه؟" 8 || press "Your name" 4 || press "اكتب اسمك" 4
adb shell input text "$NAME"; sleep 1
adb shell input keyevent 4; sleep 1            # the keyboard away, or the next tap lands in the name field
press "PIN" 8 || press "pin" 4
adb shell input text "$PIN"; sleep 1
adb shell input keyevent 4; sleep 1
press "ادخل الغرفة" 8 || press "Enter the room" 8 || press "ادخل" 4
sleep 6

# The room is open when the door is gone. That is the one signal that cannot be confused with a decoration.
if on_glass "اكتب اسمك" 20; then door_after_signin=0; else door_after_signin=$?; fi
if on_glass "Type your name" 3; then door_after_signin=0; fi
report "$(verdict_after_signin "$door_after_signin")"
[ "$door_after_signin" = "0" ] && { adb exec-out screencap -p > /tmp/kept-2-still-door.png 2>/dev/null || true; }

# ---------------------------------------------------------------- THE PROOF: force-stop, relaunch, no typing
if [ "$fails" -eq 0 ]; then
  adb shell am force-stop "$PACKAGE"; sleep 2
  launch; sleep 8
  if on_glass "اكتب اسمك" 20; then still_door=0; else still_door=$?; fi
  if on_glass "Type your name" 3; then still_door=0; fi
  report "$(verdict_after_force_stop "$still_door")"
  [ "$still_door" = "0" ] && { adb exec-out screencap -p > /tmp/kept-3-door-came-back.png 2>/dev/null || true; }
fi

# ---------------------------------------------------------------- the other half: sign-out clears it
if [ "$fails" -eq 0 ]; then
  opened=1
  press "الملف الشخصي" 10 && opened=0
  [ "$opened" = 0 ] || { press "$NAME" 6 && opened=0; }
  if [ "$opened" != 0 ]; then
    could_not "no profile control was on the glass, so the sign-out could not be pressed and the kept copy was not asked to be cleared"
  else
    sleep 2
    press "تسجيل الخروج" 8 || press "Sign out" 8
    sleep 1
    press "متأكد؟ دوس تاني للخروج" 8 || press "Sure? Tap again to sign out" 8
    sleep 4
    if on_glass "اكتب اسمك" 15; then after_out=0; else after_out=$?; fi
    if on_glass "Type your name" 3; then after_out=0; fi
    report "$(verdict_after_signout "$after_out")"
    if [ "$after_out" = 0 ]; then
      adb shell am force-stop "$PACKAGE"; sleep 2
      launch; sleep 8
      if on_glass "اكتب اسمك" 20; then after_out_relaunch=0; else after_out_relaunch=$?; fi
      if on_glass "Type your name" 3; then after_out_relaunch=0; fi
      report "$(verdict_after_signout_relaunch "$after_out_relaunch")"
    fi
  fi
fi

say "kept-on-device: $fails claim(s) false, $could could not run"
exit "$(verdict_exit "$fails" "$could")"
