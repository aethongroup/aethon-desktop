#!/usr/bin/env bash
# Does a sign-in that starts inside the LUCID app finish inside it, and does it survive a cold start?
#
# The sign-in gate (signin-gate.sh) answers a narrower question: the account control opens the sheet and no
# browser comes to the front. It stops there by design, because it has no credential. This gate takes the
# next three steps, on the PUBLISHED asset, with a throwaway account it creates itself:
#
#   check 1  the origin the page reports, printed next to the frame of the sheet. Read from the WebView's
#            own devtools when this build exposes one; otherwise from the page's own console, and the gate
#            says which instrument answered. The value is never taken from capacitor.config.json: what the
#            app was configured with is not what the page reports.
#   check 2  the app signs a person in through its own sheet: email typed, password typed, Enter pressed,
#            and the account control then carries the account's address instead of the sign-in label.
#   check 3  the two schemes the manifest declares (lucid://auth, aethonlucid://auth) fired at the RUNNING
#            app: what the app does with them, printed as what was seen - a handler that signs in, a handler
#            that does nothing, or an app that never receives them. A scheme that is declared but not
#            handled is a finding, and this gate reports it as one rather than as a failure of the build.
#   check 4  a cold start: force-stop, relaunch, and the account control still carries the address.
#
# The password is generated here and never printed, never written to the evidence, and never passed in.
# The account is one row per run, named by the run id, and it is left standing: it is the record of what
# was tested.
#
# Exit codes, the fleet's: 0 pass, 1 fail, 3 could not measure. A tree or a frame that could not be read is
# 3, never a FAIL: a red that is really a blind instrument teaches everyone to ignore red.
set -uo pipefail

PKG=com.aethon.lucid
API=${DATUM_API:-https://datumhq.pages.dev}
GATE_DIR=$(cd "$(dirname "$0")" && pwd)
OUT="${OUT:-/tmp/lucid-return}"
APK=${APK:-}
mkdir -p "$OUT"

# Everything this gate says, kept in a file as well as printed: the emulator action does not surface the
# inner script's stdout in the job log, and a gate that cannot say why it failed is the same defect as a
# gate that cannot fail.
exec > >(tee "$OUT/gate.log") 2>&1

FAILS=0
fail() { echo "FAIL: $*"; FAILS=$((FAILS+1)); }
ok() { echo "PASS: $*"; }
note() { echo "  $*"; }
ADB=${ADB:-adb}
adb_t() { timeout 90 "$ADB" "$@"; }
shot() { adb_t exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; local sz; sz=$(stat -c%s "$OUT/$1.png" 2>/dev/null || echo 0); note "frame $1.png ($sz bytes)"; }
dump_tree() { adb_t shell uiautomator dump /sdcard/lucid-return-ui.xml >/dev/null 2>&1; adb_t shell cat /sdcard/lucid-return-ui.xml 2>/dev/null | tr -d '\r'; }
resumed() { adb_t shell dumpsys activity activities 2>/dev/null | grep -E "mResumedActivity|topResumedActivity" | head -2 | tr -d '\r'; }
focused() { adb_t shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1 | tr -d '\r'; }

# The control reader, shared with the sign-in gate and its self-test.
# shellcheck source=/dev/null
. "$GATE_DIR/acct-label.sh"

# The settle rule, the same one the sign-in gate applies: a splash carries no control, so it never settles;
# a screen that animates does. Kept here rather than copied from signin-gate.sh because that file runs its
# own measurement on its own lines when sourced.
settle_walk() {  # settle_walk <previous dump> <current dump>: prints the settled bounds, 1 when it did not
  local prev=$1 cur=$2 n b pb
  n=$(acct_label_nodes "$cur")
  [ "${n:-0}" -ge 15 ] || return 1
  b=$(acct_label_find "$cur" | sed -n 's/.*BOUNDS="\([^"]*\)".*/\1/p')
  [ -n "$b" ] || return 1
  pb=$(acct_label_find "$prev" 2>/dev/null | sed -n 's/.*BOUNDS="\([^"]*\)".*/\1/p')
  [ "$b" = "$pb" ] || return 1
  printf '%s' "$b"
  return 0
}

echo "== what this run is"
echo "  package: $PKG"
[ -n "$APK" ] || { echo "COULD-NOT-RUN: no APK was given, so there is nothing to install and nothing was measured."; exit 3; }
[ -f "$APK" ] || { echo "COULD-NOT-RUN: $APK does not exist, so nothing was measured."; exit 3; }
echo "  apk: $APK ($(stat -c%s "$APK") bytes, sha256 $(sha256sum "$APK" | cut -d' ' -f1))"

# ---------------------------------------------------------------------------------------------------
echo "== install"
adb_t install -r "$APK" > "$OUT/install.txt" 2>&1 || { echo "FAIL: the APK would not install ($(tail -2 "$OUT/install.txt" | tr '\n' ' '))"; exit 1; }
adb_t shell pm list packages | grep -q "$PKG" || { echo "FAIL: $PKG is not installed after install"; exit 1; }

# The launch helper the fleet shares: it waits for the guest, retries a start the system refused, and
# requires the app to be in front. A gate with no subject has nothing to say.
# shellcheck source=/dev/null
. "$GATE_DIR/../../gate-common/launch-app.sh"
command -v aethon_launch >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gate-common/launch-app.sh could not be sourced, so no launch could be made and nothing was measured about this build."; exit 3; }
aethon_wait_for_boot 180 || { echo "COULD-NOT-RUN: the guest never finished booting (sys.boot_completed was not 1 after 180s), so nothing about this build was measured."; exit 3; }
aethon_launch "$PKG" "$PKG/.MainActivity" "$OUT/launch.txt"
case $? in
  0) ;;
  2) echo "COULD-NOT-RUN: the system refused every start with \"Too early to start activity\", so nothing about this build was measured. This is the emulator, not the app."; exit 3 ;;
  *) echo "FAIL: the app did not come to the front in three launches (the launches' own words are in $OUT/launch.txt)"; exit 1 ;;
esac
sleep 8

# The notification sheet 1.10.47 asks for on first launch sits over the app; answered the way the sign-in
# gate answers it, because a tap that never reaches the app is not evidence about the app.
if printf '%s' "$(focused)" | grep -q 'GrantPermissionsActivity'; then
  shot return-00b-permission-sheet
  adb_t shell uiautomator dump /sdcard/lucid-perm.xml >/dev/null 2>&1
  PERM=$(adb_t shell cat /sdcard/lucid-perm.xml 2>/dev/null)
  BOUNDS=$(printf '%s' "$PERM" | tr '>' '\n' | grep -iE 'text="(Allow|While using the app)"' | head -1 \
            | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' ')
  if [ -z "$BOUNDS" ]; then
    echo "COULD-NOT-MEASURE: the notification sheet is in front and its Allow button was not in the tree, so it could not be answered (focused: $(focused))"; exit 3
  else
    set -- $BOUNDS
    adb_t shell input tap "$(( ($1 + $3) / 2 ))" "$(( ($2 + $4) / 2 ))"
    sleep 3
  fi
fi
case "$(focused)" in *"$PKG"*) ok "the app is in front after launch";; *) fail "the app is not in front after launch ($(focused))";; esac
shot return-00-home

# ---------------------------------------------------------------------------------------------------
echo "== check 1: the origin the page reports, and the sheet it draws"

# The control must be on a screen that has stopped moving before anything is tapped, on the same rule the
# sign-in gate uses: the control is in the tree and its bounds are the same on two reads two seconds apart.
SETTLED=""; UI=""; PREV_UI=""
for i in $(seq 1 30); do
  UI=$(dump_tree)
  if [ -n "$PREV_UI" ]; then
    SB=$(settle_walk "$PREV_UI" "$UI" 2>/dev/null || true)
    if [ -n "$SB" ]; then SETTLED=1; break; fi
  fi
  PREV_UI=$UI
  sleep 2
done
if [ -z "$SETTLED" ]; then
  echo "COULD-NOT-MEASURE: the account control never held still within about two minutes, so there is no screen to tap on and nothing about the return leg was measured."
  exit 3
fi
note "the account control settled at [$SB]"

# THE ORIGIN, FROM THE WEBVIEW. Two instruments, in order of how directly they answer:
#   devtools  the WebView's own debugging socket, if this build exposes one: it names the page it draws
#   console   the page's own console lines, which the WebView prints with the document's URL
# Neither is the config file. What the app was configured with is not what the page reports.
ORIGIN=""; ORIGIN_SRC=""
SOCK=$(adb_t shell cat /proc/net/unix 2>/dev/null | grep -o 'webview_devtools_remote[^ ]*' | head -1 | tr -d '\r')
if [ -n "$SOCK" ]; then
  adb_t forward tcp:9333 "localabstract:$SOCK" >/dev/null 2>&1 || true
  PAGE=$(curl -s --max-time 10 http://127.0.0.1:9333/json/list 2>/dev/null | jq -r '[.[]|select(.type=="page")][0].url // empty' 2>/dev/null)
  adb_t forward --remove tcp:9333 >/dev/null 2>&1 || true
  if [ -n "${PAGE:-}" ]; then
    ORIGIN=$(printf '%s' "$PAGE" | sed -E 's#^([a-zA-Z][a-zA-Z0-9+.-]*://[^/]+).*#\1#')
    ORIGIN_SRC="the WebView's devtools"
    note "the WebView is drawing $PAGE"
  fi
else
  note "this build exposes no WebView devtools socket, so the page was asked through its own console instead"
fi
if [ -z "$ORIGIN" ]; then
  CLINE=$(adb_t logcat -d 2>/dev/null | grep -o 'Capacitor/Console: File: [^ ]*' | head -1)
  if [ -n "$CLINE" ]; then
    CURL_=$(printf '%s' "$CLINE" | sed -E 's#^Capacitor/Console: File: ##')
    ORIGIN=$(printf '%s' "$CURL_" | sed -E 's#^([a-zA-Z][a-zA-Z0-9+.-]*://[^/]+).*#\1#')
    ORIGIN_SRC="the page's own console line ($CURL_)"
  fi
fi
if [ -n "$ORIGIN" ]; then
  ok "the page reports its origin as $ORIGIN (read from $ORIGIN_SRC)"
  echo "ORIGIN: $ORIGIN"
else
  echo "COULD-NOT-MEASURE: neither the devtools socket nor the page's console gave a URL, so the origin the page reports was not read. Nothing below depends on it."
fi

FOUND=$(acct_label_find "$UI"); RC=$?
case "$RC" in
  0)
    BOUNDS=$(printf '%s' "$FOUND" | sed -n 's/.*BOUNDS="\(.*\)".*/\1/p')
    LABEL=$(printf '%s' "$FOUND" | sed -n 's/^LABEL=\(.*\) SRC=.*/\1/p')
    POINT=$(acct_label_point "$FOUND")
    set -- $POINT
    X=$1; Y=$2
    ok "the account control is in the accessibility tree: \"$LABEL\" at [$BOUNDS], tap goes at $X,$Y"
    ;;
  *) echo "COULD-NOT-MEASURE: the account control is not in the tree under a name this gate can carry, so the sheet was not opened and nothing about the return leg was measured."
     echo "NOT VERIFIED: the sheet, the return, the cold start."
     echo "RESULT: COULD-NOT-RUN"
     exit 3 ;;
esac

BEFORE_LABELS=$(acct_label_list "$UI")
SIZE=$(adb_t shell wm size | tr -d '\r' | awk -F'[: x]+' '{print $(NF-1)" "$NF}')
W=$(echo "$SIZE" | awk '{print $1}'); H=$(echo "$SIZE" | awk '{print $2}')
[ -n "${W:-}" ] && [ -n "${H:-}" ] || { echo "FAIL: the screen size did not come back, so no tap can be placed"; exit 1; }
note "the screen is ${W}x${H}"

adb_t shell input tap "$X" "$Y"
sleep 8
shot return-01-sheet
echo "SUBJECT OF THE FRAME return-01-sheet.png: the sign-in sheet the installed app draws when its account control is tapped."
[ -n "$ORIGIN" ] && echo "  the same run read the page's origin as $ORIGIN ($ORIGIN_SRC)."

# ---------------------------------------------------------------------------------------------------
echo "== the account this run tests, and the app's own sign-in"
RUN_ID=${GITHUB_RUN_ID:-$(date +%s)}
EMAIL="lucid-ci+${RUN_ID}@datumqa.example"
PW=$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
[ ${#PW} -ge 16 ] || { echo "COULD-NOT-RUN: the password generator produced ${#PW} characters, so no account could be made safely."; exit 3; }
echo "  account for this run: $EMAIL (the password is generated here, never printed, never written to the evidence)"
SIGNUP=$(curl -s --max-time 25 -X POST "$API/api/auth/signup" \
  -H 'content-type: application/json' -H "origin: https://lucid-aethon.pages.dev" \
  -d "$(printf '{"email":"%s","password":"%s"}' "$EMAIL" "$PW")")
SIGNUP_OK=$(printf '%s' "$SIGNUP" | jq -r '.ok // false' 2>/dev/null)
if [ "$SIGNUP_OK" != "true" ]; then
  ERR=$(printf '%s' "$SIGNUP" | jq -r '.error // "no error field"' 2>/dev/null)
  echo "COULD-NOT-RUN: the throwaway account could not be created ($ERR), so there is no credential to sign in with and the return leg was not measured."
  echo "NOT VERIFIED: the in-app sign-in, the schemes, the cold start."
  exit 3
fi
ok "the throwaway account exists ($EMAIL); it is left standing as the record of what this run tested"

# THE APP'S OWN FORM, typed into. The sheet is drawn in an iframe, which uiautomator does not label, so the
# fields are placed by fraction of the frame this gate itself took, and the form's own Enter handler
# submits: the modal listens for Enter in an input and posts the same body this gate would.
#
# THESE NUMBERS WERE WRONG ONCE, AND THE FRAME SAID SO. Run 52968079348 typed into a sheet that had moved:
# the email field came back empty and the password field held five characters, because the fractions had
# been taken from an older sheet that carried no Google or GitHub buttons. This build's sheet is taller -
# "Continue with Google" and "Continue with GitHub" sit below the DATUM button - so every field is higher.
# The numbers below are read off return-02-typed.png of that run (804x1429 for a 1080x1920 screen): the email
# input's centre is at 400,330 of the frame, which is 498 and 233 per thousand. A fraction that is not
# re-read from a frame of the build under test is a guess with a decimal point.
tap_frac() { adb_t shell input tap "$(( W * $1 / 1000 ))" "$(( H * $2 / 1000 ))"; }
# TYPING TAKES TIME, AND A SHORT SLEEP EATS THE TEXT. Run 52969137620 typed 38 characters of email and the
# field held "luc"; the password field held one character. Nothing was wrong with the field: `input text`
# sends one event per character, and the TAB a second later cut the rest off. So the text goes in short
# chunks with a pause after each, and the field is given time to finish before the next key.
type_into() {  # type_into <text>
  local rest=$1 chunk
  while [ -n "$rest" ]; do
    chunk=${rest:0:8}
    adb_t shell input text "$chunk"
    rest=${rest:8}
    sleep 2
  done
  sleep 4
}
tap_frac 498 233
sleep 3
type_into "$EMAIL"
adb_t shell input keyevent 61     # TAB: the next field, without a tap that the keyboard would have moved
sleep 3
type_into "$PW"
shot return-02-typed
adb_t shell input keyevent 66     # ENTER: the modal's own submit
sleep 10
shot return-03-after-signin
UI_AFTER_SIGNIN=$(dump_tree)
printf '%s' "$UI_AFTER_SIGNIN" > "$OUT/ui-tree-after-signin.xml"
LABELS_AFTER_SIGNIN=$(acct_label_list "$UI_AFTER_SIGNIN")

echo "== check 2: the app signed a person in"
echo "  the labelled nodes before the sign-in:"; printf '%s\n' "$BEFORE_LABELS" | head -20
echo "  the labelled nodes after it:";            printf '%s\n' "$LABELS_AFTER_SIGNIN" | head -20
SIGNED=""
if printf '%s' "$LABELS_AFTER_SIGNIN" | grep -qF "$EMAIL"; then
  SIGNED=1
  ok "the account control now carries the account's address ($EMAIL), so the app is signed in"
else
  # The sheet can also be gone with the control still unnamed. Then the frame decides, and the gate says so
  # rather than calling it a pass: a control that does not show the address is not evidence of a session.
  fail "the account control does not carry $EMAIL after the form was submitted, so this run did not see the app signed in (the frames return-02-typed.png and return-03-after-signin.png are the evidence of what it did instead)"
fi

# ---------------------------------------------------------------------------------------------------
echo "== check 3: the two schemes the manifest declares, fired at the running app"
for SCHEME in lucid aethonlucid; do
  echo "-- $SCHEME://auth"
  BEFORE_FRAME=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
  START=$(adb_t shell am start -a android.intent.action.VIEW -d "$SCHEME://auth?token=gate-probe-${RUN_ID}" -p "$PKG" 2>&1 | tr -d '\r')
  echo "  am start said: $(printf '%s' "$START" | head -2 | tr '\n' ' ')"
  sleep 6
  shot "return-04-scheme-$SCHEME"
  AFTER_FRAME=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
  case "$START" in
    *"Warning: Activity not started"*|*"Error"*|*"does not exist"*)
      echo "  the system did not deliver it to the app: $(printf '%s' "$START" | head -1)" ;;
    *)
      if [ "$BEFORE_FRAME" = "$AFTER_FRAME" ]; then
        echo "  the intent reached $PKG and the screen is identical before and after ($BEFORE_FRAME): this build declares $SCHEME://auth and does nothing with it"
      else
        echo "  the intent reached $PKG and the screen changed ($BEFORE_FRAME -> $AFTER_FRAME): see return-04-scheme-$SCHEME.png"
      fi ;;
  esac
  # What the app itself logged about the arrival, if anything. The absence of a line is not proof of
  # absence, but a line naming the URI is proof the app looked at it.
  adb_t logcat -d 2>/dev/null | grep -iE "$SCHEME://auth|onNewIntent|SigninReturn|sign-in return" | tail -5 | sed 's/^/  log: /'
done

# ---------------------------------------------------------------------------------------------------
echo "== check 3b: a link the page cannot accept must be refused, not dropped"
# A handler that swallows a bad URI is the same defect in a new place. This fires an auth URI that carries
# an error rather than a code: an app that handles the scheme must show the person something - the page's
# own refusal - and an app that does not handle it leaves the screen exactly as it was. On 1.10.184 this
# is expected to FAIL, and that failure is the evidence the fix is written against.
BEFORE_R=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
adb_t shell am start -a android.intent.action.VIEW -d "lucid://auth?error=access_denied&state=gate-refusal-${RUN_ID}" -p "$PKG" >/dev/null 2>&1
sleep 8
shot return-04b-refusal
AFTER_R=$(adb_t exec-out screencap -p 2>/dev/null | md5sum | cut -d' ' -f1)
TOOK=$(adb_t logcat -d 2>/dev/null | grep -c 'signin uri taken' || true)
echo "  the app's own log lines saying it took the URI: ${TOOK:-0}"
adb_t logcat -d 2>/dev/null | grep 'signin uri taken' | tail -2 | sed 's/^/  log: /'
# TWO SIGNALS, AND BOTH ARE REQUIRED, because on 31 Dec 2026 this check passed on a build that dropped the
# URI: run 52971398926 compared two frames of LUCID's home screen, which animates, and called the animation
# a refusal. The app's own log line is the signal that it took the URI at all, and the screen change is the
# signal that a person saw something. A pass needs both; either one alone is a guess about what moved.
if [ "${TOOK:-0}" -lt 1 ] && [ "$BEFORE_R" = "$AFTER_R" ]; then
  fail "a lucid://auth URI carrying an error reached the app, the app logged nothing about taking it, and the screen is identical before and after ($BEFORE_R): the link was delivered and dropped (return-04b-refusal.png)"
elif [ "${TOOK:-0}" -lt 1 ]; then
  fail "a lucid://auth URI carrying an error reached the app and the screen changed ($BEFORE_R -> $AFTER_R), but the app logged no line saying it took the URI, so what moved may be this app's animation and not a refusal: the check needs both signals and has one (return-04b-refusal.png)"
elif [ "$BEFORE_R" = "$AFTER_R" ]; then
  fail "the app logged that it took the lucid://auth URI, and the screen is identical before and after ($BEFORE_R): it took the link and showed the person nothing"
else
  ok "the app logged that it took the lucid://auth URI and the screen changed ($BEFORE_R -> $AFTER_R): the link reached the handler and something was drawn for it"
fi

# ---------------------------------------------------------------------------------------------------
echo "== check 4: a cold start"
adb_t shell am force-stop "$PKG"
sleep 2
aethon_launch "$PKG" "$PKG/.MainActivity" "$OUT/launch-cold.txt"
case $? in
  0) ;;
  *) fail "the app did not come to the front after a force-stop (the launches' own words are in $OUT/launch-cold.txt)";;
esac
sleep 10
shot return-05-cold-start
UI_COLD=$(dump_tree)
printf '%s' "$UI_COLD" > "$OUT/ui-tree-cold-start.xml"
LABELS_COLD=$(acct_label_list "$UI_COLD")
echo "  the labelled nodes after the cold start:"; printf '%s\n' "$LABELS_COLD" | head -20
if printf '%s' "$LABELS_COLD" | grep -qF "$EMAIL"; then
  ok "after force-stop and relaunch the account control still carries $EMAIL, so the session survived the cold start"
else
  fail "after force-stop and relaunch the account control does not carry $EMAIL, so the session did not survive the cold start (return-05-cold-start.png)"
fi

# ---------------------------------------------------------------------------------------------------
echo "SUBJECT: a sign-in that starts in the LUCID app finishes in it, and the session it creates is still there after the app is killed and started again."
echo "NOT THIS: the WebView container that draws the page, which stays the named limit; the provider exchange (Google, GitHub, Facebook, DATUM), which needs a provider login and was not attempted; and the https callback the shared component intercepts at /auth, which this run did not reach."
echo "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
exit 0
