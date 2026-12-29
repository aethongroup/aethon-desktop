#!/usr/bin/env bash
# Install the APK this lane built, open it, and prove it is the window on screen.
#
# Why all four steps: a file that installs proves the APK is a valid archive and nothing more. A product
# that installs and then dies on launch is a worse release than one that never installed, because the
# person finds out after the download. So the measurement is: the package name read from the APK itself
# (not from the workflow, which can disagree), the install result, the launch result, and the window the
# device is actually showing afterwards.
#
# usage: apk-install-proof.sh --apk FILE [--settle SECONDS]
#        apk-install-proof.sh --apk FILE --over-existing OLDER-APK [--expect-visible "sentence"]
#        apk-install-proof.sh --apk FILE --upgrade-from PREVIOUS-APK [--settle SECONDS]
#        apk-install-proof.sh --self-test
#
# THREE CASES, AND THEY ARE THREE BECAUSE THEY FAIL DIFFERENTLY.
#   (no flag)          a first install onto a device with nothing on it. Proves the package parses and opens.
#   --over-existing    a build that MUST be refused over a copy signed with another key, and the refusal named.
#   --upgrade-from     the case a person actually meets every time an update ships: the previous published build
#                      is installed first, and the new one goes on top of it with nothing removed. This is the
#                      case that produces "the app is not installed" (INSTALL_FAILED_UPDATE_INCOMPATIBLE) and the
#                      case no other proof here could see, because every one of them clears the device first.
#                      Its verdict names the device, the previous version and the outcome.
# Exit 0 measured and consistent, 1 the APK did not install or did not come up, 3 could not measure.
set -uo pipefail
# Where the evidence goes. Set here rather than assumed by the caller: the failure screenshot below is
# useless if the variable it writes to is never defined, and a guard that silently does nothing is the
# class of defect this script exists to catch.
EVIDENCE_DIR="${EVIDENCE_DIR:-$PWD/apk-proof-evidence}"
mkdir -p "$EVIDENCE_DIR" 2>/dev/null || true

APK=""; SETTLE=5; OVER=""; UPGRADE=""; EXPECT_VISIBLE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --over-existing) OVER="$2"; shift 2 ;;
    --upgrade-from) UPGRADE="$2"; shift 2 ;;
    --expect-visible) EXPECT_VISIBLE="$2"; shift 2 ;;
    --settle) SETTLE="$2"; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done

ADB=${ADB:-adb}
MANIFEST=${MANIFEST_TOOL:-"python3 $(dirname "${BASH_SOURCE[0]}")/apk-manifest.py"}

cannot() { echo "CANNOT MEASURE: $*"; exit 3; }
fail() { echo "FAIL: $*"; exit 1; }

# A BOUND ON THE WAIT ITSELF. `am start -W` waits for a launch it assumes will complete and has no bound of its
# own, so a stall there does not look like a stall: it looks like a step that is still working. Measured
# 2026-12-17 on run 50072312621: 12 of the 27 slots it reached stalled at exactly this command - the captured
# output of every timed-out try stops at "launchable activity: ..." - and each stall ran until the caller's
# 180s attempt timeout killed the whole proof: 2160 of the step's 2400 seconds spent on slots that then passed
# in 2.6s on the retry. That is the instrument spending the budget, not the app failing, so the fix is to bound
# the one command rather than loosen anything downstream.
#
# What a tripped bound does: it writes the reason, naming this command and this bound, and exits 124 - the code
# the caller already treats as "this attempt did not finish", which retries the slot once and keeps the hang in
# the log. So a stall is never a PASS and never a FAIL against the app, a retry that then passes stays evidence
# that the stall was the instrument's, and a slot that stalls twice still refuses the publish.
#
# The bound sits well under the caller's 180s so this reason is written before that kill; START_BOUND moves it.
# One pattern for whoever reads the next hang: the stalls came roughly every other slot, each following a slot
# whose app already held the focus - a clue about the emulator's focus state, not something this bound claims
# to fix.
# RAISED FROM 20 TO 75 ON 2026-12-29, because 20 was measuring the instrument. Ident run 52443689925 stalled five
# times at "did not return within 20s" and the harness's own retry then brought the same slot up - so the app was
# not absent, the guest was cold. 75 still sits inside the caller's 180s with room for this reason to be written
# before that kill, and it is a bound, not a sleep: the command returns the moment the app does.
START_BOUND=${START_BOUND:-75}
# timeout(1) is coreutils; macOS carries it as gtimeout. Where neither exists the command runs unbounded and
# says so, rather than silently pretending to be bounded.
AM_BOUND=$(command -v timeout 2>/dev/null || command -v gtimeout 2>/dev/null || true)

am_start() {
  local act="$1" out rc=0
  if [ -n "$AM_BOUND" ]; then
    out=$("$AM_BOUND" "$START_BOUND" $ADB shell am start -W -n "$act" 2>&1 | tr -d '\r') || rc=$?
  else
    echo "NOTE: no timeout(1) on this machine, so am start -W ran unbounded and a stall here costs the caller's whole attempt timeout"
    out=$($ADB shell am start -W -n "$act" 2>&1 | tr -d '\r') || rc=$?
  fi
  if [ "$rc" = 124 ]; then
    echo "CANNOT MEASURE: adb shell am start -W -n $act did not return within ${START_BOUND}s, the last thing adb said was: $(printf %s "$out" | tr "\n" " " | tail -c 200). This is the instrument's wait and not a verdict on the app: the same command on the same APK returned in about 2.6s on the retry in run 50072312621. The caller retries this slot once."
    exit 124
  fi
  printf '%s' "$out"
  return "$rc"
}

# THE THREE FACTS AND THE LAUNCHER'S OWN WINDOW, ON EVERY ATTEMPT - a pass carries them as well as a
# refusal. Where the fact is a line or two, the log is the cheaper place to put it than an artifact: the
# question "what did the window manager say" gets asked about passes too, and until now only a refusal
# answered it, so answering it needed an artifact and a token. One line, plus the launcher's block when the
# launcher has one on screen.
focus_evidence() {
  local pkg="$1" focus="$2" resumed windump
  resumed=$($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity|mResumedActivity' | head -2 | tr '\n' ' ')
  echo "  together: mCurrentFocus=$(printf '%s' "$focus" | grep -m1 'mCurrentFocus=' | sed 's/.*mCurrentFocus=//') | mFocusedApp=$(printf '%s' "$focus" | grep -m1 'mFocusedApp=' | sed 's/.*mFocusedApp=//') | $(printf '%s' "${resumed:-}" | grep -oE 'topResumedActivity=[^}]*}' | head -1)"
  windump=$($ADB shell dumpsys window windows 2>/dev/null | tr -d '\r')
  if printf '%s\n' "$windump" | grep -q 'Window #[^)]*[Ll]auncher'; then
    printf '%s\n' "$windump" | awk '
        /^ *ime(LayeringTarget|InputTarget|ControlTarget)/ { if (keep) exit; next }
        /^ *Window #/ { if (keep) exit; if ($0 ~ /[Ll]auncher/) { keep = 1; print; next } }
        keep { print }' | head -14 | sed 's/^/    launcher| /'
  else
    echo "    launcher| <no launcher window in the dump: nothing of the launcher's is on screen>"
  fi
}

proof() {
  local apk="$1"
  [ -f "$apk" ] || cannot "the APK $apk does not exist, so nothing was installed"
  command -v "${ADB%% *}" >/dev/null 2>&1 || cannot "no adb on this machine, so the APK was not installed anywhere"

  local pkg vname vcode
  local manifest_out
  manifest_out=$($MANIFEST "$apk" 2>/dev/null)
  pkg=$(echo "$manifest_out" | awk '$1=="package"{print $2}')
  vname=$(echo "$manifest_out" | awk '$1=="versionName"{print $2}')
  vcode=$(echo "$manifest_out" | awk '$1=="versionCode"{print $2}')
  [ -n "$pkg" ] || fail "could not read a package name out of $apk, so there is nothing to look for on the device"
  echo "apk: $apk"
  echo "package read from the APK's own manifest: $pkg  versionName $vname  versionCode $vcode"

  # The image can arrive with the app already on it, at a build this lane did not make: the signing proof's
  # emulator carried versionCode 20, so installing the artifact under test (18) was refused with
  # INSTALL_FAILED_VERSION_DOWNGRADE - the gate was installing over a newer build than the one it was proving.
  # Testing the artifact means the device starts without it, so whatever is there is removed first, by name.
  # The refusal itself stays: a downgrade reported after this is a conflict between two builds in the lane.
  local pre_path pre_ver
  pre_path=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
  if [ -n "$pre_path" ]; then
    pre_ver=$($ADB shell dumpsys package "$pkg" 2>/dev/null | tr -d '\r' | awk -F= '/^[[:space:]]*versionCode=/{split($2,a," "); print a[1]; exit}')
  fi
  # THE UPGRADE CASE IS THE ONE THAT MUST NOT CLEAR THE DEVICE. Everything above removes whatever carries the
  # name so a first install measures the artifact; the upgrade case exists precisely because that removal is
  # what hides the failure a person meets, so it asks for the copy already on the device to STAY and says which
  # build it must be before the new one is put on top of it.
  if [ -n "${SKIP_UNINSTALL:-}" ]; then
    [ -n "$pre_path" ] || fail "nothing carrying $pkg is installed, so there is no previous build for $apk to install over and this run would prove a first install instead"
    echo "the device carries $pkg at versionCode ${pre_ver:-unknown} ($pre_path) - keeping it, because this is the install-over case"
    if [ -n "${UPGRADE_EXPECT_VCODE:-}" ] && [ "$pre_ver" != "$UPGRADE_EXPECT_VCODE" ]; then
      fail "the device carries versionCode ${pre_ver:-none} before the install and the previous build this run was asked to upgrade from is $UPGRADE_EXPECT_VCODE, so the thing $apk would install over is not the published previous build"
    fi
  elif [ -n "$pre_path" ]; then
    echo "the device already carries $pkg${pre_ver:+ at versionCode $pre_ver} ($pre_path) - removing it, so the build under test is the one that runs"
    $ADB uninstall "$pkg" 2>&1 | tail -1
    pre_path=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
    [ -z "$pre_path" ] || fail "the build already on the device could not be removed ($pre_path), so an install would test that build and not this one"
  fi

  local out
  out=$($ADB install -r "$apk" 2>&1)
  echo "$out" | tail -3
  # A case over the string, not `echo | grep -q`. On 2026-12-15 run 49654531878, slot 10 of 40 failed with
  # "start did not report Status: ok" while the block printed directly above it carried the line
  # "Status: ok" - 39 slots passed and one reported a match as a non-match, and nothing in the log said why.
  # A pipeline is the same test with more ways to answer wrong: under `set -o pipefail` a writer that takes
  # SIGPIPE, or a read that returns early, turns a match into a non-zero pipeline. That is one plausible
  # mechanism and I cannot prove it was this one; what a case does is remove the whole class, because there
  # is no second process and no pipeline status to misreport. The test itself is unchanged: the output must
  # contain the line.
  case "$out" in
    *INSTALL_FAILED_VERSION_DOWNGRADE*)
      fail "adb refused $apk as a version downgrade: the device still carries a newer build of $pkg ($(echo "$out" | grep -o 'current [0-9]*' | head -1)). That is two builds of this lane disagreeing, not a device state to clear, and the artifact was not tested" ;;
    *INSTALL_FAILED_UPDATE_INCOMPATIBLE*)
      # THE PERSON'S FAILURE, NAMED. This is the "app is not installed" dialog with nothing written on it, and it
      # arrives when the new build cannot replace the copy already on the phone. In the upgrade case the previous
      # build was put there on purpose moments earlier, so the cause is in the package or its signature - a key
      # that changed, a split v1/v2 signature the installed copy cannot take, an archive that does not parse - and
      # not a device state somebody can clear.
      if [ -n "${SKIP_UNINSTALL:-}" ]; then
        fail "$apk was refused over the copy already on the device: INSTALL_FAILED_UPDATE_INCOMPATIBLE, which is the 'app is not installed' dialog a person sees with nothing on it. The previous build is ${UPGRADE_FROM_LABEL:-unknown}, the new one is $vname (versionCode $vcode), and the device is $(device_name). The copy already installed is still there and still works; this build cannot replace it."
      fi
      fail "adb refused $apk over an existing copy of $pkg: INSTALL_FAILED_UPDATE_INCOMPATIBLE. The installed copy's signing key and this build's do not match, so no update can ever install over it" ;;
    *Success*) : ;;
    *) fail "adb install did not report Success for $apk: $(echo "$out" | tail -1)" ;;
  esac

  # What the device carries now, read from the device rather than assumed from the install: adb reporting
  # Success is a claim about the transfer, not about which build the phone will start. Run 49902912215 read
  # versionCode 20707 before and after, shot six screens, and its frames were evidence about the build that
  # was already there - the same defect class as a gate whose default state is pass. Nothing below this line
  # runs on a device that did not change, because everything below it is a measurement of the artifact.
  local post_ver
  post_ver=$($ADB shell dumpsys package "$pkg" 2>/dev/null | tr -d '\r' | awk -F= '/^[[:space:]]*versionCode=/{split($2,a," "); print a[1]; exit}')
  echo "the device carries $pkg at versionCode ${post_ver:-none} after installing versionCode $vcode"
  [ -n "$post_ver" ] || fail "the device reports no versionCode for $pkg after installing it, so whether the install replaced the app was not measured"
  [ "$post_ver" = "$vcode" ] || fail "the device carries versionCode $post_ver after installing $vcode: the install did not replace the app, so every screen read from here would be the build that was already on the phone"
  if [ -n "${pre_ver:-}" ] && [ "$pre_ver" = "$post_ver" ] && [ -z "${pre_path:-}" ]; then
    fail "the device carried versionCode $pre_ver before the install and $post_ver after it, so nothing was upgraded and nothing here is evidence about $apk"
  fi

  local act
  act=$($ADB shell cmd package resolve-activity --brief "$pkg" 2>/dev/null | tail -1 | tr -d '\r')
  [ -n "$act" ] || fail "$pkg installed but the device resolves no launchable activity for it"
  echo "launchable activity: $act"

  # THE LAUNCHER IS ASKED BEFORE THE APP IS. 2026-12-24, run 51668409282: the app was resumed, its window
  # drawn, visible and unobscured, and this gate could not bring it forward because the emulator's launcher had
  # thrown an ANR - "Input dispatching timed out (Application does not have a focused window)". Asking the app
  # to come forward while the device's input dispatch has already timed out measures the emulator, not the app,
  # and it spent a publish doing it. So the device is proved able to answer at all before the app is asked for
  # anything: a HOME intent must be accepted, and the activity manager must not have recorded an ANR. Either
  # failing is exit 3 - a harness state that never publishes - and never a pass.
  local lout lrc=0
  if [ -n "$AM_BOUND" ]; then
    lout=$("$AM_BOUND" "$START_BOUND" $ADB shell am start -W -a android.intent.action.MAIN -c android.intent.category.HOME 2>&1 | tr -d '\r') || lrc=$?
  else
    lout=$($ADB shell am start -W -a android.intent.action.MAIN -c android.intent.category.HOME 2>&1 | tr -d '\r') || lrc=$?
  fi
  [ "$lrc" = 124 ] && cannot "the device did not answer a HOME intent within ${START_BOUND}s, so its window manager could not accept a start at all and nothing about $pkg was measured. This is the emulator, not the app."
  echo "$lout" | grep -q "Status: ok" || cannot "the device refused a HOME intent ($(printf '%s' "$lout" | tr '\n' ' ' | cut -c1-200)), so the launcher could not be put in front and nothing about $pkg was measured."
  local anr
  anr=$($ADB logcat -d -s ActivityManager:E 2>/dev/null | grep "ANR in" | tail -3 | tr -d '\r')
  if [ -n "$anr" ]; then
    echo "    the device recorded an ANR before the app was asked for:"
    printf '%s\n' "$anr" | sed 's/^/      anr| /'
    cannot "the device's activity manager recorded an ANR ($(printf '%s' "$anr" | tail -1)) before $pkg was asked to come forward. A device whose input dispatch has already timed out cannot say what a person sees, so whether $pkg opens was not measured in this run."
  fi
  echo "launcher answered a HOME intent before the app was asked: $(printf '%s' "$lout" | grep -m1 'Status')"

  local started am_rc=0
  started=$(am_start "$act") || am_rc=$?
  # A tripped bound is the instrument, not the app: am_start already wrote the reason, and 124 is the code the
  # caller treats as "did not finish, retry this slot once". Reaching the Status: ok test with a stall in hand
  # would turn it into a FAIL against a build nothing measured.
  [ "$am_rc" = 124 ] && { printf '%s
' "$started"; exit 124; }
  # The whole answer, not its last four lines: "Status: ok" is the line above Activity/TotalTime/WaitTime and a
  # tail drops it, which is exactly the line that says whether the start was accepted at all.
  echo "$started"
  case "$started" in
    *Error*|*Exception*) fail "$pkg installed but did not start: $(echo "$started" | grep -iE 'Error|Exception' | head -1)" ;;
  esac
  # The same test as a case, and the refusal carries the device's own words: a failure that says only "did not
  # report Status: ok" cannot be told apart from a reading that never happened.
  case "$started" in
    *"Status: ok"*) : ;;
    *) fail "$pkg start did not report Status: ok; the device said: $(echo "$started" | tr '\n' ' ' | cut -c1-400)" ;;
  esac

  # Wait for the window to change, rather than sleeping a fixed time and reading whatever is there. A start that
  # was accepted shows the launcher for a moment while the activity resumes; reading at that moment is not a
  # measurement of the app, and it is not a product failure either. Bounded, so a real failure still fails.
  local focus waited=0 asks=1
  while :; do
    focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | tr -d '\r' | head -2)
    echo "$focus" | grep -q "$pkg" && break
    [ "$waited" -ge "$((SETTLE * 3))" ] && break
    sleep 1; waited=$((waited + 1))
  done
  echo "foreground after ${waited}s (settle floor ${SETTLE}s): $focus"
  if ! echo "$focus" | grep -q "$pkg"; then
    # ONE EXPLICIT BRING-TO-FRONT, THEN JUDGE ON THE SECOND READ. On the emulator image used on 2026-12-13 and
    # 2026-12-14 the launcher keeps the focus while the app is resumed and its window drawn, visible and
    # unobscured - three nights, two launcher packages - so the app is asked a second time before anything is
    # concluded. The retry is recorded as a retry: the first read stays in the log above, and a PASS it
    # produces says the device had to be asked twice. What it must not become is a branch that turns every
    # "the app will not come forward" into a device note, so the activity is read again after the retry and
    # an app that is not resumed after being asked twice still FAILS, below.
    echo "  the app is not focused after the first start; asking the device once more to bring the task to the front"
    asks=2
    local retry_out retry_rc=0
    retry_out=$(am_start "$act" 2>&1) || retry_rc=$?
    printf '%s
' "$retry_out" | sed 's/^/    retry: /'
    [ "$retry_rc" = 124 ] && exit 124
    waited=0
    while :; do
      focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | tr -d '\r' | head -2)
      echo "$focus" | grep -q "$pkg" && break
      [ "$waited" -ge "$((SETTLE * 3))" ] && break
      sleep 1; waited=$((waited + 1))
    done
    echo "  foreground after the retry (${waited}s): $focus"
    if echo "$focus" | grep -q "$pkg"; then
      focus_evidence "$pkg" "$focus"
      echo "PASS: $pkg $vname (versionCode $vcode) installed, started as $act, and is the foreground window on this device - on the second ask"
      echo "  covers: a clean-device first install. The device did not give the app the focus on the first start; the retry is in the log above."
      return 0
    fi
    # A launcher in focus after the wait has two very different causes, and on 48959088436 the log could not
    # tell them apart: the app dying on launch, or the window never being brought forward. Both leave the
    # launcher focused and both read the same. So the failure carries what separates them - whether the
    # process is alive, what the activity manager says is resumed, and the app's own lines in logcat.
    local pid alog resumed
    pid=$($ADB shell pidof "$pkg" 2>/dev/null | tr -d '\r' | head -1)
    echo "  process: ${pid:-<none - the app is not running>}"
    resumed=$($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity|mResumedActivity' | head -2 | tr '\n' ' ')
    echo "  resumed: $resumed"
    alog=$($ADB logcat -d -v brief 2>/dev/null | grep -iE 'AndroidRuntime|FATAL EXCEPTION|$pkg|ActivityManager' | tail -40)
    echo "  logcat, the app and anything that crashed (last 40):"
    echo "$alog" | sed 's/^/    /'
    # Three readings look alike from outside and are three different defects: alive and drawing behind the
    # launcher (a window or intent defect), dead after a Java crash (a product defect named by AndroidRuntime),
    # and dead with nothing in the main log at all - which is the native kill, the low-memory kill, or a
    # global handler that swallowed the throw. The last one is only visible in the crash buffer and in the
    # exit record, so those are collected here rather than guessed at from silence.
    # Whether a window for the app exists at all, and whether it is drawn. The focus line alone cannot tell
    # "the app never drew a window" from "the app drew one and something is sitting over it", and on
    # 2026-12-13 that difference was the difference between shipping a build and not. Run 49130515532: 39 of
    # 40 attempts had the process alive and topResumedActivity naming app.sentrix, with the launcher holding
    # focus - a shape the log could not explain, so it explained nothing.
    echo "  the app's own window record:"
    # THE BLOCK IS READ TO ITS END, NOT FOR A FIXED NUMBER OF LINES. This used -A 8 and kept only the
    # visibility fields; on the image used on 2026-12-14 those fields sit further down the Window block,
    # so the record captured the header and the IME targets and none of the visibility. That is why the
    # same shape - process alive, activity resumed, launcher still focused - read as "unexplained" on
    # 2026-12-13 (run 49130515532, 39 of 40) and again as 40 of 40 today: the instrument could not see it.
    # A larger fixed count would break on the next image, so the block is read from its header to the next.
    local windump winrec shot
    windump=$($ADB shell dumpsys window windows 2>/dev/null | tr -d '\r')
    # THE BLOCK ANCHORS ON A "Window #" LINE AND NOTHING ELSE. After every Window block, dumpsys
    # prints three lines naming whatever holds the IME target - imeLayeringTarget, imeInputTarget,
    # imeControlTarget - and on a running app one of them names the app's own package. A reader that
    # keys on the package name anywhere in the dump therefore reports a "block" of a header plus
    # those three lines for an app that has no window block at all, and then reports that the block
    # carries no visibility field. Measured 2026-12-14 on google_apis/API 34: a drawn window's block
    # is 28 lines and carries mViewVisibility, mHasSurface, mDrawState, isOnScreen and isVisible, and
    # the three ime lines come after every block at the end of the dump. So a block begins at a
    # Window # line that names the package and ends at the next Window # line or at the first ime
    # line, whichever comes first. That makes three outcomes where there were two: no Window # line
    # at all, a Window # line with no visibility field in it, and a block that carries the fields.
    winrec=$(printf '%s\n' "$windump" \
      | awk -v pkg="$pkg" '
          /^ *ime(LayeringTarget|InputTarget|ControlTarget)/ { if (keep) exit; next }
          /^ *Window #/ { if (keep) exit; if (index($0, pkg) > 0) { keep = 1; print; next } }
          keep { print }')
    # Unfiltered. The field that decides a reading sits at a different depth on every image, so a
    # filter chosen here is a filter that hides the answer on the next one.
    printf '%s\n' "$winrec" | sed 's/^/    win| /'
    # THE THREE FACTS ON ONE LINE, from the same reads. "The app is resumed", "the window manager's current
    # focus is the launcher" and "the window manager's focused APP is the launcher" are three different
    # statements, and until 2026-12-14 the failure carried them on separate lines that a reader had to
    # assemble - or could not see at all, because the log view shows a window of lines and not a file.
    focus_evidence "$pkg" "$focus"
    # THE LAUNCHER'S OWN WINDOW, in the same dump. "The launcher holds the focus" and "the launcher is drawn
    # over the app" are different facts, and one line saying the launcher holds the focus does not settle
    # which one it is. This prints the launcher's block unfiltered so the next reader can see whether its
    # surface is drawn and visible, or whether it merely holds the focus while drawing nothing.
    # FOCUS STARVATION, IF THE DEVICE RECORDED ANY. CORTEX's gate recorded an ANR on 2026-12-14 whose reason is
    # "Input dispatching timed out ... Waited 5004ms for FocusEvent(hasFocus=true)" on a normal app window -
    # the same shape as a launcher holding the focus off a resumed, drawn app, seen from the other side. So
    # every refusal here says whether this device produced one, rather than leaving the question to whoever
    # compares two lanes afterwards. Empty is an answer too: it means this device handed no ANR to an app it
    # also refused the focus.
    starvation=$($ADB logcat -d -v brief 2>/dev/null | grep -E 'ANR in|Input dispatching timed out|FocusEvent\(hasFocus|Application Not Responding' | tail -6)
    if [ -n "$starvation" ]; then
      echo "  the device recorded focus-starvation lines during this attempt:"
      printf '%s\n' "$starvation" | sed 's/^/    anr| /'
    else
      echo "  the device recorded no ANR and no input-dispatch timeout during this attempt (grep: ANR in, Input dispatching timed out, FocusEvent(hasFocus, Application Not Responding)"
    fi
    # The picture at the moment of failure. A person reading this wants it anyway, and it answers "what
    # was on screen" without anyone having to interpret a dumpsys block.
    shot=""
    if [ -n "${EVIDENCE_DIR:-}" ]; then
      if $ADB exec-out screencap -p > "$EVIDENCE_DIR/failure-screen.png" 2>/dev/null; then
        shot="$EVIDENCE_DIR/failure-screen.png"
        echo "  screen at failure: $shot"
      else
        echo "  COULD-NOT-RUN: the screen at failure could not be captured"
      fi
    fi
    if [ -n "$pid" ]; then
      # The app's own lines, by pid, rather than the system's chatter about starting other processes. The
      # filter above keeps ActivityManager lines because they carry the crash; on a busy first-boot image
      # they also crowd out every line the app wrote about itself, which is the part that says what it drew.
      echo "  the app's own lines in logcat (pid $pid), last 20:"
      $ADB logcat -d --pid="$pid" 2>/dev/null | tail -20 | sed 's/^/    app| /'
    fi
    if [ -z "$pid" ] && ! echo "$alog" | grep -qiE 'FATAL EXCEPTION|AndroidRuntime'; then
      echo "  the process is gone and the main log carries no Java crash, so the crash buffer and the exit record:"
      $ADB logcat -b crash -d -v brief 2>/dev/null | tail -20 | sed 's/^/    crash| /'
      $ADB shell dumpsys activity exit-info "$pkg" 2>/dev/null | tr -d '\r' | tail -20 | sed 's/^/    exit| /'
    fi
    # A kill from outside is not a verdict on the app. Measured 2026-12-13, run 49095431478: the app
    # completed its launch (Status: ok, LaunchState: COLD, TotalTime 2911) and was then killed with
    # reason=12 (DEPENDENCY DIED) in the same window that carries "Process com.google.android.gms.ui ...
    # has died". Forty identical first-install failures were that, and this gate read every one of them
    # as the app not being what a person sees. The step had been green on the same emulator image two
    # hours earlier (run 48961742988 got past it to the next step), which is what rules out a check that
    # has never worked.
    #
    # So the exit record decides the reading: a process killed with reason=12 while a system process died
    # beside it is could-not-measure, and it names both. The true reds stay red - an app that exits on its
    # own (any other reason), a Java crash, or a process still alive that never became the focused window
    # all still fail below.
    if [ -z "$pid" ]; then
      local exitrec dead
      exitrec=$($ADB shell dumpsys activity exit-info "$pkg" 2>/dev/null | tr -d '\r' | grep -E "process=$pkg .*reason=" | tail -1)
      if echo "$exitrec" | grep -qE 'reason=12 '; then
        dead=$(echo "$alog" | grep -oE 'Process [A-Za-z0-9_.]+ .*has died' | head -1)
        echo "  exit record: ${exitrec:-<none>}"
        echo "  the app did not exit by itself: Android killed it with reason=12 (DEPENDENCY DIED)"
        echo "  the dependency that died: ${dead:-<not in this window>}"
        cannot "$pkg was killed from outside (reason=12 DEPENDENCY DIED after ${dead:-an unnamed system process} died). That is the device, not the app, so nothing was measured about $pkg"
      fi
    fi
    # WHICH OF THREE FACTS IS THIS? The window record above separates them, and until now the verdict did not
    # use it: every attempt ended in one sentence, so "the app is not what the person sees" covered a window
    # that was never drawn, a window with something over it, and an image whose dump does not carry the field
    # at all. Those are a product defect, a focus defect and a limit of the instrument, and only the first two
    # are about the app. 40 of 40 attempts read the same on 2026-12-14 because the reader could not see them.
    local visfields vis drawn holder
    # The whole dump is kept as evidence on every one of the three paths, not only on the one that
    # cannot tell: the next person can then answer a question this reader did not ask.
    if [ -n "${EVIDENCE_DIR:-}" ]; then
      printf '%s\n' "$windump" > "$EVIDENCE_DIR/window-dump-full.txt" 2>/dev/null || true
      printf '%s\n' "$winrec" > "$EVIDENCE_DIR/window-block.txt" 2>/dev/null || true
    fi
    visfields=$(printf '%s\n' "$winrec" | grep -cE 'isVisible=|mHasSurface=|mDrawState=|mViewVisibility=' || true)
    if [ -z "$windump" ]; then
      cannot "the device returned no window dump at all, so whether $pkg drew a window was not measured. The screen at failure${shot:+ is $shot}"
    fi
    if [ -z "$winrec" ]; then
      echo "  the dump carries no \"Window #\" line naming $pkg; the ime*Target lines at its end name the package too and are not a window block"
      fail "$pkg is running and is not the window on screen, and the device holds no window record for it at all: the app never drew a window. That is the app, not the device"
    fi
    if [ "${visfields:-0}" -eq 0 ]; then
      echo "  the Window # block for $pkg carries none of isVisible, mHasSurface, mDrawState or mViewVisibility; the whole block is printed above, unfiltered, and the full dump is ${EVIDENCE_DIR:-<no evidence dir>}/window-dump-full.txt"
      cannot "this image does not expose the window's visibility fields: the block for $pkg is present and none of isVisible, mHasSurface, mDrawState or mViewVisibility is in it, so whether the app drew a window cannot be answered here. The screen at failure${shot:+ is the evidence: $shot}${shot:+}${shot:+, and dumpsys will never answer it on this image}"
    fi
    vis=$(printf '%s\n' "$winrec" | grep -oE 'isVisible=[a-zA-Z]+' | head -1)
    drawn=$(printf '%s\n' "$winrec" | grep -oE 'mDrawState=[A-Z_]+' | head -1)
    if [ "$vis" = "isVisible=false" ] || printf '%s\n' "$winrec" | grep -qE 'mDrawState=(NO_SURFACE|HAS_NO_SURFACE)'; then
      fail "$pkg started and its window record says ${vis:-no isVisible field}${drawn:+, $drawn}: the window exists and was never made visible, so the app drew nothing a person could see"
    fi
    holder=$(printf '%s\n' "$focus" | grep -oE 'u0 [^ }]+' | head -1 | sed 's/^u0 //')
    # Asked twice and still not the resumed activity: that is the app not coming forward, which is the
    # defect this row exists to catch. It is a FAIL and not a device note, or the launcher branch below
    # becomes the place where a real "the app will not come to the front" bug hides forever.
    if ! printf '%s' "${resumed:-}" | grep -q "$pkg"; then
      fail "$pkg did not come to the front when asked $asks time(s): after an explicit bring-to-front the activity manager does not name it as the resumed activity (${resumed:-<no resumed line>}) and the focus is held by ${holder:-an unnamed window}. The app was asked twice and did not come forward - that is the app, not the device"
    fi
    # A launcher holding the focus while the app is resumed, drawn, visible and NOT obscured is its own
    # outcome, and it is not a verdict about the app. Measured 2026-12-14, run 49386505882, 40 of 40:
    # topResumedActivity named app.sentrix/.MainActivity, and the window block carried ty=BASE_APPLICATION,
    # mViewVisibility=0x0, mObscured=false, isVisible=true and mDrawState=HAS_DRAWN at the full 1080x2400,
    # with no FLAG_NOT_FOCUSABLE - a normal focusable application window that drew - while mCurrentFocus
    # still named com.google.android.apps.nexuslauncher. The same shape ran 39 of 40 on 2026-12-13 against
    # com.android.launcher3. Forty identical lines carrying one sentence is a harness shape, and that
    # sentence claimed a product defect the evidence does not support. So this case is named for what it
    # is: the app is resumed and its window drew, a launcher holds the focus, and whether the app is what a
    # person sees was not measured here. It stays a refusal, not a pass - a launcher on top is still not
    # the app on screen, and nobody has looked at the screenshot to say otherwise.
    case "$holder" in
      *auncher*)
        if printf '%s' "${resumed:-}" | grep -q "$pkg" \
           && printf '%s\n' "$winrec" | grep -qE 'mObscured=false' \
           && printf '%s\n' "$winrec" | grep -qE 'isVisible=true' \
           && printf '%s\n' "$winrec" | grep -qE 'mDrawState=HAS_DRAWN'; then
          cannot "$pkg is resumed ($(printf '%s' "${resumed:-}" | grep -oE 'topResumedActivity=[^}]*}' | head -1)) after $asks ask(s) for the foreground, and its window drew, is visible and is not obscured (${vis:-no isVisible field}${drawn:+, $drawn}), while the focus is held by ${holder}. A launcher keeping the focus off a normal application window is a window-manager condition on this device, not evidence about the app, so whether $pkg is what a person sees was not measured in this run. The screen at failure is the evidence${shot:+: $shot}"
        fi ;;
    esac
    fail "$pkg drew a window (${vis:-the record carries no isVisible field}${drawn:+, $drawn}) and it is not the window on screen: something sits over it, and the focus is held by ${holder:-an unnamed window}. That is a focus or window-order defect, not an app that failed to draw"
  fi

  # A pass carries what it measured. Six months from now the question will be which build was proven
  # where, and "ok" answers none of it.
  focus_evidence "$pkg" "$focus"
  echo "PASS: $pkg $vname (versionCode $vcode) installed, started as $act, and is the foreground window on this device"
  # What this proves and what it does not, said in the pass itself rather than left for someone to assume.
  # The device starts without the package (anything carrying the name is removed above), so this is a first
  # install onto a clean device. It does not cover installing over an existing copy signed with a different
  # key, which is refused with INSTALL_FAILED_UPDATE_INCOMPATIBLE and is the shape a person meets when the
  # signing key changed under them - that failure never reaches a start, so no line here can stand for it.
  if [ -n "${SKIP_UNINSTALL:-}" ]; then
    # THE ONE LINE A PUBLISH READS. It names the device, the build that was already there, the build that went
    # on top of it and what happened - because "installs" with none of those is a sentence nobody can check.
    echo "UPGRADE PROOF: device $(device_name) | previous $pkg ${UPGRADE_FROM_LABEL:-unknown} | new $vname (versionCode $vcode) | installed over the previous build with nothing removed, opened, and is the foreground window"
    echo "  covers: the update a person actually receives. It does not cover a first install on a device with no copy, or a copy signed with another key (see --over-existing)."
  else
    echo "  covers: a clean-device first install. It does not cover install-over of an existing copy under a different signing key."
  fi
  return 0
}

# WHO MEASURED IT. A verdict that says "installed" and cannot say where is a claim with no subject: the
# question asked about a red run is always which device it was, and an emulator image and a physical phone
# answer it differently. Read from the device, never from the workflow.
device_name() {
  local model sdk qemu
  model=$($ADB shell getprop ro.product.model 2>/dev/null | tr -d '\r' | head -1)
  sdk=$($ADB shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r' | head -1)
  qemu=$($ADB shell getprop ro.kernel.qemu 2>/dev/null | tr -d '\r' | head -1)
  printf '%s api %s%s' "${model:-unknown-device}" "${sdk:-unknown}" "${qemu:+ (emulator=$qemu)}"
}

# THE UPGRADE CASE: the previous published build first, then this one over it, nothing removed in between.
#
# Why it is not the same proof as the others: proof() clears the device, and --over-existing asserts a REFUSAL
# across two keys. Neither can see the case that actually breaks for a person - two builds of the same product,
# same key, and the new one refused anyway (a truncated download, a v1+v2 signature the installed copy cannot
# take, a versionCode that did not rise, a package that fails to parse). That refusal is the "app is not
# installed" dialog with nothing on it, and until this case existed no lane measured it.
#
# The previous build is a file the caller names, not a version this script looks up: which build is on a
# person's phone is the release feed's fact, and a proof that guessed it would be proving a pairing nobody is in.
proof_upgrade() {
  local apk="$1" older="$2"
  [ -f "$apk" ] || cannot "the APK $apk does not exist, so nothing was installed"
  [ -f "$older" ] || cannot "the previous APK $older does not exist, so there is no build to upgrade from"
  command -v "${ADB%% *}" >/dev/null 2>&1 || cannot "no adb on this machine, so the APK was not installed anywhere"

  local opkg ovname ovcode npkg nvname nvcode
  local o_out n_out
  o_out=$($MANIFEST "$older" 2>/dev/null)
  opkg=$(echo "$o_out" | awk '$1=="package"{print $2}')
  ovname=$(echo "$o_out" | awk '$1=="versionName"{print $2}')
  ovcode=$(echo "$o_out" | awk '$1=="versionCode"{print $2}')
  n_out=$($MANIFEST "$apk" 2>/dev/null)
  npkg=$(echo "$n_out" | awk '$1=="package"{print $2}')
  nvname=$(echo "$n_out" | awk '$1=="versionName"{print $2}')
  nvcode=$(echo "$n_out" | awk '$1=="versionCode"{print $2}')
  [ -n "$opkg" ] || fail "could not read a package name out of $older, so there is nothing to install first"
  [ -n "$npkg" ] || fail "could not read a package name out of $apk, so there is nothing to install over it"
  [ "$opkg" = "$npkg" ] || fail "the previous build is $opkg and this one is $npkg, so one can never install over the other and this case would prove nothing about an update"
  [ -n "$ovcode" ] && [ -n "$nvcode" ] || fail "a versionCode could not be read from one of the two APKs (previous ${ovcode:-none}, new ${nvcode:-none}), so whether this is an upgrade cannot be stated"

  echo "upgrade case for $opkg: $ovname ($ovcode) -> $nvname ($nvcode)"
  echo "  previous build: $older"
  echo "  new build:      $apk"
  echo "  device:         $(device_name)"

  # A CLEAN START, ONCE, BEFORE THE PREVIOUS BUILD IS PUT DOWN. The case is about the second install; a device
  # that arrived carrying some third build would make the first install the interesting one.
  local pre
  pre=$($ADB shell pm path "$opkg" 2>/dev/null | tr -d '\r')
  if [ -n "$pre" ]; then
    $ADB uninstall "$opkg" >/dev/null 2>&1
    pre=$($ADB shell pm path "$opkg" 2>/dev/null | tr -d '\r')
    [ -z "$pre" ] || fail "a copy of $opkg could not be removed before the case started, so the build installed first would not be the only one"
  fi

  local out
  out=$($ADB install -r "$older" 2>&1)
  echo "$out" | tail -2 | sed 's/^/  previous: /'
  case "$out" in
    *Success*) : ;;
    *) fail "the previous build $ovname ($ovcode) did not install, so there is nothing for the new build to install over: $(echo "$out" | tail -1)" ;;
  esac
  local landed
  landed=$($ADB shell dumpsys package "$opkg" 2>/dev/null | tr -d '\r' | awk -F= '/^[[:space:]]*versionCode=/{split($2,a," "); print a[1]; exit}')
  [ "$landed" = "$ovcode" ] || fail "the device reports versionCode ${landed:-none} after installing the previous build, whose manifest says $ovcode, so the state a person updates from was never reached"

  # NOW THE NEW BUILD, WITH NOTHING REMOVED. From here proof() does the rest: it installs with -r, refuses a
  # version it cannot read back, opens the app and proves it is the window on screen - with the one difference
  # that it was told to leave the existing copy in place.
  UPGRADE_FROM_LABEL="$ovname ($ovcode)" UPGRADE_EXPECT_VCODE="$ovcode" SKIP_UNINSTALL=1 proof "$apk"
}

# Installing over a copy that is already on the device is a different proof from a first install, and it is
# the one a person meets when a product's signing key changes under them: the installer refuses with
# INSTALL_FAILED_UPDATE_INCOMPATIBLE and the phone shows a bare "app not installed" dialog with nothing
# explaining it. The first-install proof can never see this, because it removes any copy carrying the name
# before installing. So this is its own case, on the same device, with two installs and no removal between:
# the older build first, then the new one over it, then the refusal and the old copy still working.
#
# It also asks what the person sees, not only what the installer returned: --expect-visible takes the
# sentence the screen must carry afterwards, read from the UI hierarchy. A case that proves the code and
# leaves the screen unread has proved the half that nobody standing there can see.
proof_over_existing() {
  local apk="$1" older="$2"
  [ -f "$apk" ] || cannot "the APK $apk does not exist, so nothing was installed"
  [ -f "$older" ] || cannot "the older APK $older does not exist, so there is no existing copy to install over"
  command -v "${ADB%% *}" >/dev/null 2>&1 || cannot "no adb on this machine, so nothing was installed anywhere"

  local pkg
  pkg=$($MANIFEST "$older" 2>/dev/null | awk '$1=="package"{print $2}')
  [ -n "$pkg" ] || fail "could not read a package name out of $older, so there is nothing to look for on the device"
  echo "install-over case for $pkg"
  echo "  older build: $older"
  echo "  new build:   $apk"

  # The device has to start without the package, or "over" means something else.
  local pre
  pre=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
  if [ -n "$pre" ]; then
    $ADB uninstall "$pkg" >/dev/null 2>&1
    pre=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
    [ -z "$pre" ] || fail "a copy of $pkg could not be removed before the case started, so the old copy installed next would not be the only one"
  fi

  local out
  out=$($ADB install "$older" 2>&1)
  echo "$out" | tail -2 | sed 's/^/  older: /'
  echo "$out" | grep -q "Success" || fail "the older build did not install, so there is no existing copy to install over: $(echo "$out" | tail -1)"

  local act
  act=$($ADB shell cmd package resolve-activity --brief "$pkg" 2>/dev/null | tail -1 | tr -d '\r')
  [ -n "$act" ] || fail "the older build installed but the device resolves no launchable activity for it"
  local older_start older_rc=0
  older_start=$(am_start "$act" 2>&1) || older_rc=$?
  if [ "$older_rc" = 124 ]; then printf '%s
' "$older_start" | sed 's/^/  older: /'; exit 124; fi
  local waited=0 focus="" resumed=""
  while :; do
    focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tr -d '\r' | head -1)
    resumed=$($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity' | head -1)
    echo "$resumed" | grep -q "$pkg" && break
    [ "$waited" -ge "$((SETTLE * 3))" ] && break
    sleep 1; waited=$((waited + 1))
  done
  echo "  older build resumed: $(echo "$resumed" | grep -q "$pkg" && echo yes || echo no)"
  echo "  window on top: ${focus:-unread}"
  echo "$resumed" | grep -q "$pkg" || fail "the older build installed but never came to the front, so the state a person would be in was never reached"

  local over
  over=$($ADB install -r "$apk" 2>&1)
  echo "$over" | tail -3 | sed 's/^/  over: /'
  if echo "$over" | grep -q "Success"; then
    fail "$pkg installed over the existing copy, so the two builds are signed with the same key and there is no conflict to prove - this case is only meaningful across two keys"
  fi
  echo "$over" | grep -q "INSTALL_FAILED_UPDATE_INCOMPATIBLE" || fail "the install over an existing copy was refused, but not for the reason this case asserts: $(echo "$over" | tail -1)"

  local still
  still=$($ADB shell pm path "$pkg" 2>/dev/null | tr -d '\r')
  [ -n "$still" ] || fail "the install was refused and the copy that was already there is gone too - that is a worse outcome than the refusal and the phone is now without the app"
  local started am_rc2=0
  started=$(am_start "$act") || am_rc2=$?
  [ "$am_rc2" = 124 ] && { printf '%s
' "$started"; exit 124; }
  echo "$started" | tail -4 | sed 's/^/  restart: /'
  # What "still opens" means here, and it is not the same test as the first install. After a refused install
  # the window on top can legitimately be a system window - the installer's own dialog - while the app itself
  # is resumed underneath it. Run 48966490086 showed exactly that: topResumedActivity named
  # com.datum.alhayat/.MainActivity with the process alive, and this check failed because mCurrentFocus named
  # something else. So the pass is the app being the resumed activity with a live process, and the focus line
  # is printed as evidence of what is drawn over it rather than used as the verdict.
  local resumed
  waited=0
  while :; do
    focus=$($ADB shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | tr -d '\r' | head -1)
    resumed=$($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity' | head -1)
    echo "$resumed" | grep -q "$pkg" && break
    [ "$waited" -ge "$((SETTLE * 3))" ] && break
    sleep 1; waited=$((waited + 1))
  done
  echo "  old copy resumed after ${waited}s: $(echo "$resumed" | grep -q "$pkg" && echo yes || echo no)"
  echo "  window on top: ${focus:-unread}"
  if ! echo "$resumed" | grep -q "$pkg"; then
    # Same rule as the first-install path: a red has to name its reason. The app could have died, the start
    # could have been refused, or the window could simply not have come forward - three different findings.
    echo "  process: $($ADB shell pidof "$pkg" 2>/dev/null | tr -d '\r' | head -1)"
    echo "  resumed: $($ADB shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -E 'topResumedActivity|mResumedActivity' | head -2 | tr '\n' ' ')"
    echo "  logcat, the app and anything that crashed (last 30):"
    $ADB logcat -d -v brief 2>/dev/null | grep -iE 'AndroidRuntime|FATAL EXCEPTION|$pkg|ActivityManager|PackageManager' | tail -30 | sed 's/^/    /'
    fail "the old copy is still installed but is not the window on screen after the refused install"
  fi
  echo "PASS: $pkg refused INSTALL_FAILED_UPDATE_INCOMPATIBLE over an existing copy, and the old copy is still installed and still in front"

  if [ -n "${EXPECT_VISIBLE:-}" ]; then
    local ui
    $ADB shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    ui=$($ADB shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r')
    [ -n "$ui" ] || fail "asked to prove the screen carries a sentence, but the UI hierarchy could not be read, so the screen was not measured"
    echo "$ui" | grep -qF "$EXPECT_VISIBLE" || fail "the screen does not carry the sentence a person is meant to read: expected [$EXPECT_VISIBLE]"
    echo "PASS: the screen carries [$EXPECT_VISIBLE]"
  else
    echo "COULD-NOT-RUN: no --expect-visible was passed, so what the person reads on the screen was not measured"
  fi
  return 0
}

self_test() {
  local dir; dir=$(mktemp -d)
  # TWO BUILDS, ONE FIXTURE. The upgrade case is the only one that needs a previous build to be a different
  # version from the one under test, and it names that build older.apk; every other case passes app.apk and
  # gets exactly what it got before.
  cat > "$dir/manifest" <<'EOF'
#!/usr/bin/env bash
case "$1" in
  *older*)
    echo "  package            app.sentrix"
    echo "  versionName        2.2.30"
    echo "  versionCode        20230" ;;
  *)
    echo "  package            app.sentrix"
    echo "  versionName        2.2.31"
    echo "  versionCode        20231" ;;
esac
EOF
  chmod +x "$dir/manifest"
  local ok=0 total=0
  # THE FAKE DEVICE'S PACKAGE RECORD, in one place, because it is one fact and sixteen bodies used to leave it
  # unanswered: every body below predates the versionCode check (the proof reads the version the device carries
  # after installing and compares it with the APK's own manifest), so sixteen of the thirty-four cases died at
  # "the device carries app.sentrix at versionCode none" and never reached the assertion they make. The bodies
  # now call these, so a device that has not been installed onto answers nothing, one the image shipped answers
  # what the image shipped, and one the artifact was installed onto answers the artifact's own number.
  # Exported, because each body is written out as its own bash script.
  device_version() {
    [ -s "$STATEDIR/installed" ] || return 0
    echo "    versionCode=$(cat "$STATEDIR/installed" 2>/dev/null || echo 20231)"
  }
  device_installed() { printf '20231' > "$STATEDIR/installed"; }
  export -f device_version device_installed
  run() { # name expect_exit fake_adb_body
    local name="$1" want="$2" body="$3"
    rm -f "$dir/init"
    # THE PROBE'S TWO CALLS ARE ANSWERED HERE, ONCE, so the fixtures below stay about the app: a HOME intent is
    # not this script's subject, and a fixture that had to model a launcher in every case would be thirty-five
    # copies of the same three lines. Everything else still reaches the fixture, including the app's own launch.
    # ST_ANR makes the fake device one whose launcher has already thrown, which is the case the probe exists for.
    cat > "$dir/adb" <<EOF
#!/usr/bin/env bash
if [ "\$1" = "logcat" ]; then
  case "\$*" in
    *"ActivityManager:E"*) [ -n "\${ST_ANR:-}" ] && echo "E/ActivityManager: ANR in com.google.android.apps.nexuslauncher"; exit 0 ;;
  esac
fi
if [ "\$1" = "shell" ] && [ "\$2" = "am" ]; then
  case "\$*" in *" -n "*) : ;; *) echo "Status: ok"; exit 0 ;; esac
fi
$body
EOF
    chmod +x "$dir/adb"
    touch "$dir/app.apk"
    STATEDIR="$dir" ADB="$dir/adb" MANIFEST_TOOL="$dir/manifest" START_BOUND="${ST_BOUND:-20}" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --settle 0 >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    # One line per verdict, labelled as a self-test result: a case that passes and a case that fails are
    # two different assertions, and the coverage record counts assertion lines - so they are not written
    # on the same line, where only the failing half was visible to it.
    if [ "$got" = "$want" ]; then
      ok=$((ok+1))
      echo "PASS self-test: $name (exit $got)"
    else
      echo "FAIL self-test: $name: exit $got, wanted $want"
      sed -n '1,6p' "$dir/out"
    fi
  }
  # THE PROBE HAS ITS OWN CASE, because a check that has never refused anything is a comment. This device
  # installs the app and would show it, and its launcher has already thrown: the run must refuse as a harness
  # state (exit 3) rather than pass, and rather than fail the app for a window manager that stopped answering.
  ST_ANR=1 run "a device whose launcher already threw an ANR is not measured" 3 'case "$1" in
  install) echo "Performing Streamed Install"; echo "Success"; device_installed ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  run "installs, starts and is in front" 0 'case "$1" in
  install) echo "Performing Streamed Install"; echo "Success"; device_installed ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  run "install refuses" 1 'case "$1" in install) echo "Failure [INSTALL_FAILED_INVALID_APK]"; exit 1 ;; esac'
  run "starts but never comes to the front" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;; esac ;;
         esac ;;
esac'
  run "starts with an error" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Error: Activity not started" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  # THE BOUND ITSELF, because a bound nobody exercised is a sentence and not a mechanism: a start that never
  # returns has to name the instrument and exit 124 (the caller retries the slot once), not hang the step and not
  # fail the app. Two seconds here so the self-test stays quick; on a real run it is START_BOUND, 20s.
  export ST_BOUND=2
  run "am start hangs: the bound names the instrument and exits 124" 124 'case "$1" in
  install) echo "Success"; device_installed ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in package) device_version ;; esac ;;
           am) sleep 300 ;;
         esac ;;
esac'
  unset ST_BOUND
  # Measured 2026-12-13 (run 49095431478): the app completed its launch and Android killed it with
  # reason=12 DEPENDENCY DIED beside a dying Play Services UI process. That is the device, so it must read
  # as could-not-measure and not as a red on the app.
  run "killed from outside: a system process died and took the app with it" 3 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) case "$2" in
            -b) : ;;
            *) echo "I/ActivityManager: Process com.google.android.gms.ui (pid 4692) has died: fg  SVC" ;;
          esac ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "LaunchState: COLD"; echo "TotalTime: 2911" ;;
           pidof) : ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) echo "  mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" ;;
                      activity) case "$4" in
                                  exit-info) echo "exit| process=app.sentrix reason=12 (DEPENDENCY DIED) subreason=0 (UNKNOWN) status=0" ;;
                                  *) echo "  topResumedActivity=ActivityRecord{launcher}" ;;
                                esac ;;
                    esac ;;
         esac ;;
esac'
  # And the true red has to stay red: the same shape with the app gone for a reason of its own is a failure.
  run "the app exited by itself: still a failure" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) case "$2" in
            -b) : ;;
            *) echo "I/ActivityManager: Process app.sentrix (pid 4700) has died: fg  TOP" ;;
          esac ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) : ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
                      activity) case "$4" in
                                  exit-info) echo "exit| process=app.sentrix reason=4 (APP CRASH(NATIVE)) subreason=0 (UNKNOWN) status=0" ;;
                                  *) echo "  topResumedActivity=ActivityRecord{launcher}" ;;
                                esac ;;
                    esac ;;
         esac ;;
esac'
  # The signing proof's case: the image ships versionCode 20, the artifact under test is 18, and `install -r`
  # refuses the downgrade. The gate has to remove the preinstalled build by name and then prove the artifact,
  # and the log has to say it did - a silent uninstall is how a gate ends up testing the image's build.
  run "the image already carries a newer build, so it is removed and the artifact is proven" 0 'state="$STATEDIR/installed"
# the build on the image is present from the first call, and not recreated once removed
if [ ! -f "$STATEDIR/init" ]; then echo 20 > "$state"; : > "$STATEDIR/init"; fi
case "$1" in
  install) if [ -s "$state" ]; then echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1; fi
           echo "Performing Streamed Install"; echo "Success"; device_installed ;;
  uninstall) rm -f "$state"; echo "Success" ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;;
                    esac ;;
         esac ;;
esac'
  # The other half of that case: an uninstall that does not take must stop the run, not be papered over.
  run "the preinstalled build will not come off, so the artifact is not tested" 1 'state="$STATEDIR/installed"
if [ ! -f "$STATEDIR/init" ]; then echo 20 > "$state"; : > "$STATEDIR/init"; fi
case "$1" in
  uninstall) rm -f "$STATEDIR/installed"; echo "Success" ;;
  shell) case "$2" in
           pm) echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           dumpsys) case "$3" in package) echo "    versionCode=20" ;; esac ;;
         esac ;;
esac'
  # The downgrade refusal, reached without the removal: a package can be absent from `pm path` and still be
  # carried for another user, and `install -r` then reports the downgrade. The gate has to name the conflict
  # between two builds of the lane, not call it a device state to clear.
  run "the removal found nothing and the install still reports a downgrade" 1 'case "$1" in
  install) echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_VERSION_DOWNGRADE: Update version code 18 is older than current 20]"; exit 1 ;;
  shell) case "$2" in pm) ;; esac ;;
esac'
  # A package that installs and resolves no launchable activity is not a build that opens. Nothing after
  # this point can measure anything, so the gate stops here and says which of the two it saw.
  run "installs but the device resolves no launchable activity" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  shell) case "$2" in pm) ;; cmd) ;; esac ;;
esac'
  # A start that does not report Status: ok did not start, even when it prints no error.
  run "starts but does not report Status: ok" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: timeout" ;;
         esac ;;
esac'
  # A failure that says nothing about why is the failure this run could not read. The launcher case is run
  # again with an adb that answers the diagnostics, and the log has to carry the process, the resumed activity
  # and the logcat section - otherwise the next red run is exactly as unreadable as 48959088436 was.
  run "starts but never comes to the front, and the failure carries its reason" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-12 09:49:24.000 E AndroidRuntime: FATAL EXCEPTION: main"; echo "12-12 09:49:24.001 E AndroidRuntime: Process: app.sentrix, PID: 4242" ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      activity) echo "    topResumedActivity=ActivityRecord{1 u0 com.android.launcher3/.Launcher}" ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'process: 4242' "$dir/out" && grep -q 'logcat' "$dir/out" && grep -q 'FATAL EXCEPTION' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: the failure names the process, the resumed activity and the crash"
  else
    echo "FAIL self-test: the failure printed no diagnostics"; sed -n '1,12p' "$dir/out"
  fi
  # THE THREE FACTS THE WINDOW RECORD CAN CARRY, each with its own sentence. One verdict for all three read as
  # a product defect on every attempt that hit the second or the third, which is what 40 of 40 did on
  # 2026-12-14. The third is the instrument's limit and it must never read as a fact about the app.
  run "the app is running and the device holds no window record for it" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.launcher3/.Launcher}:\n    isVisible=true\n    mDrawState=HAS_DRAWN\n  Window #1 Window{2 u0 com.android.systemui/.SystemUI}:\n    isVisible=true\n" ;;
                                *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3 u0 app.sentrix/.MainActivity t8}" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'never drew a window' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: no window record says the app never drew a window"
  else
    echo "FAIL self-test: no window record did not say the app never drew a window"; sed -n '1,20p' "$dir/out"
  fi
  # The trap that produced 40 of 40 on 2026-12-14. dumpsys prints the ime*Target lines AFTER every
  # Window block, and on a running app they name its package. A reader that keys on the package
  # anywhere in the dump calls those three lines a window block, finds no visibility field in it, and
  # reports the instrument's limit for an app that has no window block at all. Here the package
  # appears only in the tail: that is "the app never drew a window", not "this image hides the field".
  run "the package appears only in the ime lines after the blocks" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.launcher3/.Launcher}:\n    isVisible=true\n    mDrawState=HAS_DRAWN\n  Window #1 Window{2 u0 com.android.systemui/.SystemUI}:\n    isVisible=true\n  imeLayeringTarget in display# 0 Window{3 u0 app.sentrix/app.sentrix.MainActivity}\n  imeInputTarget in display# 0 Window{3 u0 app.sentrix/app.sentrix.MainActivity}\n  imeControlTarget in display# 0 Window{3 u0 app.sentrix/app.sentrix.MainActivity}\n" ;;
                                *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3 u0 app.sentrix/.MainActivity t8}" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'never drew a window' "$dir/out" && ! grep -q 'carries none of isVisible' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: the ime lines are not a window block, so this is a missing block and not a hidden field"
  else
    echo "FAIL self-test: the ime lines were read as a window block"; sed -n '1,24p' "$dir/out"
  fi
  run "the app drew a window and the launcher holds the focus" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.launcher3/.Launcher}:\n    isVisible=true\n    mDrawState=HAS_DRAWN\n  Window #4 Window{9 u0 app.sentrix/app.sentrix.MainActivity}:\n    mAttrs={1 1 1 1}\n    isVisible=true\n    mHasSurface=true\n    mDrawState=HAS_DRAWN\n  Window #5 Window{10 u0 com.android.systemui/.SystemUI}:\n    isVisible=true\n" ;;
                                *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3 u0 app.sentrix/.MainActivity t8}" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'something sits over it' "$dir/out" && grep -q 'com.android.launcher3' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: a drawn window under another one names the window that holds the focus"
  else
    echo "FAIL self-test: a drawn window under another one did not name what holds the focus"; sed -n '1,24p' "$dir/out"
  fi
  run "the launcher holds the focus off a resumed, drawn window" 3 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-14 20:41:26.028 I SentrixLocal: Bundled local UI ready" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}:\n    isVisible=true\n  Window #9 Window{df38af u0 app.sentrix/app.sentrix.MainActivity}:\n    mAttrs={1 1 1 1}\n    mViewVisibility=0x0 mHaveFrame=true mObscured=false\n    isVisible=true\n    mHasSurface=true\n    mDrawState=HAS_DRAWN\n" ;;
                                *) echo "  mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3cf034f u0 app.sentrix/.MainActivity t9}" ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'CANNOT MEASURE: app.sentrix is resumed' "$dir/out" && grep -q 'nexuslauncher' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: a launcher holding the focus off a resumed, drawn window is named, not judged"
  else
    echo "FAIL self-test: the resumed-and-drawn case was not named for what it is"; sed -n '1,24p' "$dir/out"
  fi
  run "something that is not a launcher holds the focus off a resumed, drawn window" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-14 20:41:26.028 I SentrixLocal: Bundled local UI ready" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.systemui/.SystemUI}:\n    isVisible=true\n  Window #9 Window{df38af u0 app.sentrix/app.sentrix.MainActivity}:\n    mAttrs={1 1 1 1}\n    mViewVisibility=0x0 mHaveFrame=true mObscured=false\n    isVisible=true\n    mHasSurface=true\n    mDrawState=HAS_DRAWN\n" ;;
                                *) echo "  mCurrentFocus=Window{2 u0 com.android.systemui/.SystemUI}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3cf034f u0 app.sentrix/.MainActivity t9}" ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.android.systemui/.SystemUI}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'something sits over it' "$dir/out" && grep -q 'systemui' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: the launcher branch does not swallow a window that is not a launcher"
  else
    echo "FAIL self-test: a non-launcher window over a drawn app was not judged as one"; sed -n '1,24p' "$dir/out"
  fi
  # The retry: the same claim, against a device that has been asked twice. Both directions are planted,
  # because the branch is only worth having if it can still fail the app that will not come forward.
  run "the app comes to the front on the second ask" 0 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "$*" >> "$STATEDIR/amlog"; echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.launcher3/.Launcher}:\n    isVisible=true\n  Window #9 Window{9 u0 app.sentrix/app.sentrix.MainActivity}:\n    mViewVisibility=0x0 mObscured=false\n    isVisible=true\n    mDrawState=HAS_DRAWN\n" ;;
                                *) if [ "$(grep -c . "$STATEDIR/amlog" 2>/dev/null || echo 0)" -ge 2 ]; then echo "  mCurrentFocus=Window{9 u0 app.sentrix/app.sentrix.MainActivity}"; else echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}"; fi ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3 u0 app.sentrix/.MainActivity t9}" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'on the second ask' "$dir/out" && grep -q 'asking the device once more' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: a start that needed a second ask passes, and the log says it was asked twice"
  else
    echo "FAIL self-test: the second ask did not produce a pass that records the retry"; sed -n '1,24p' "$dir/out"
  fi
  run "the app is still not resumed after the second ask" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}:\n    isVisible=true\n  Window #9 Window{9 u0 app.sentrix/app.sentrix.MainActivity}:\n    mViewVisibility=0x0 mObscured=false\n    isVisible=true\n    mDrawState=HAS_DRAWN\n" ;;
                                *) echo "  mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{launcher}" ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'did not come to the front when asked 2 time(s)' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: an app that is not resumed after the second ask is a failure, not a device note"
  else
    echo "FAIL self-test: an app that will not come forward after two asks was not failed"; sed -n '1,24p' "$dir/out"
  fi
  run "the window record carries no visibility field on this image" 3 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;;
  shell) case "$2" in
           pm) ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) echo "4242" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      window) case "${4:-}" in
                                windows) printf "  Window #0 Window{1 u0 com.android.launcher3/.Launcher}:\n    isVisible=true\n  Window #4 Window{9 u0 app.sentrix/app.sentrix.MainActivity}:\n    mAttrs={1 1 1 1}\n    ty=APPLICATION\n  Window #5 Window{10 u0 com.android.systemui/.SystemUI}:\n    isVisible=true\n" ;;
                                *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                              esac ;;
                      activity) echo "    topResumedActivity=ActivityRecord{3 u0 app.sentrix/.MainActivity t8}" ;;
                      *) echo "  mCurrentFocus=Window{1 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q "does not expose the window" "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: an image without the visibility field is a named limit, not a verdict on the app"
  else
    echo "FAIL self-test: an image without the visibility field did not name the limit"; sed -n '1,24p' "$dir/out"
  fi
  # A process that is gone with no Java crash in the main log is not the same finding as a crash, and the
  # difference is only visible in the crash buffer and the exit record. This case plants that silence and
  # asserts the log carries both.
  run "the process is gone with no Java crash, so the crash buffer and the exit record are read" 1 'case "$1" in
  install) echo "Success"; device_installed ;;
  logcat) case "$2" in -b) echo "12-12 09:49:24.500 F libc: Fatal signal 11 (SIGSEGV) in tid 4242 (sentrix)" ;; *) echo "12-12 09:49:24.000 I ActivityManager: Start proc for app.sentrix" ;; esac ;;
  shell) case "$2" in
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           pidof) ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      activity) case "${4:-}" in
                                  exit-info) echo "  ApplicationExitInfo #0: reason=CRASH pid=4242" ;;
                                  *) echo "    topResumedActivity=ActivityRecord{1 u0 com.android.launcher3/.Launcher}" ;;
                                esac ;;
                      *) echo "  mCurrentFocus=Window{2 u0 com.android.launcher3/.Launcher}" ;;
                    esac ;;
         esac ;;
esac'
  total=$((total+1))
  if grep -q 'crash buffer and the exit record' "$dir/out" && grep -q 'Fatal signal 11' "$dir/out" && grep -q 'ApplicationExitInfo' "$dir/out"; then
    ok=$((ok+1)); echo "PASS self-test: a silent death carries the crash buffer and the exit record"
  else
    echo "FAIL self-test: a silent death printed neither the crash buffer nor the exit record"; sed -n '1,14p' "$dir/out"
  fi
  # The install-over case, three ways: the refusal with the old copy intact (the real finding), a build that
  # installs over (so the two are signed with the same key and there is nothing to prove), and a refusal that
  # takes the working app with it (worse than the refusal itself).
  run_over() { # name expect_exit fake_adb_body
    local name="$1" want="$2" body="$3"
    rm -f "$dir/init"
    cat > "$dir/adb" <<EOF
#!/usr/bin/env bash
$body
EOF
    chmod +x "$dir/adb"
    touch "$dir/app.apk" "$dir/older.apk"
    STATEDIR="$dir" ADB="$dir/adb" MANIFEST_TOOL="$dir/manifest" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --over-existing "$dir/older.apk" --expect-visible "Update failed, try again" --settle 0 >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; sed -n '1,14p' "$dir/out"; fi
  }
  run_over "install over an existing copy under another key is refused and the old copy keeps working" 0 'state="$STATEDIR/installed"
case "$1" in
  install) case "$2" in -r) echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package app.sentrix signatures do not match previously installed version; ignoring!]"; exit 1 ;;
                          *) echo 1 > "$state"; echo "Performing Streamed Install"; echo "Success"; device_installed ;; esac ;;
  uninstall) rm -f "$state"; echo "Success" ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           uiautomator) echo "UI hierchary dumped to: /sdcard/ui.xml" ;;
           dumpsys) case "$3" in
                      package) device_version ;;
                      activity) echo "    topResumedActivity=ActivityRecord{1 u0 app.sentrix/.MainActivity t8}" ;;
                      *) echo "  mCurrentFocus=Window{9 u0 com.android.packageinstaller/.InstallFailed}" ;;
                    esac ;;
           cat) echo "<node text=\"Update failed, try again\" />" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  run_over "a build that installs over the existing copy has no conflict to prove" 1 'case "$1" in
  install) echo "Performing Streamed Install"; echo "Success"; device_installed ;;
  shell) case "$2" in
           pm) echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  run_over "the refusal took the working app with it" 1 'state="$STATEDIR/installed"
if [ ! -f "$STATEDIR/init" ]; then echo 1 > "$state"; : > "$STATEDIR/init"; fi
case "$1" in
  install) case "$2" in -r) rm -f "$state"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE]"; exit 1 ;;
                          *) echo "Success" ;; esac ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok" ;;
           dumpsys) case "$3" in package) device_version ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  # THE UPGRADE CASES. Three outcomes, because the case is only worth having if it can come back wrong in the
  # two ways a person actually meets: the new build refused over the old one, and the old one never landing so
  # that "over" was never true.
  run_up() { # name expect_exit fake_adb_body
    local name="$1" want="$2" body="$3"
    rm -f "$dir/init" "$dir/installed"
    cat > "$dir/adb" <<EOF
#!/usr/bin/env bash
if [ "\$1" = "logcat" ]; then
  case "\$*" in
    *"ActivityManager:E"*) [ -n "\${ST_ANR:-}" ] && echo "E/ActivityManager: ANR in com.google.android.apps.nexuslauncher"; exit 0 ;;
  esac
fi
if [ "\$1" = "shell" ] && [ "\$2" = "am" ]; then
  case "\$*" in *" -n "*) : ;; *) echo "Status: ok"; exit 0 ;; esac
fi
$body
EOF
    chmod +x "$dir/adb"
    touch "$dir/app.apk" "$dir/older.apk"
    STATEDIR="$dir" ADB="$dir/adb" MANIFEST_TOOL="$dir/manifest" START_BOUND="${ST_BOUND:-20}" bash "${BASH_SOURCE[0]}" --apk "$dir/app.apk" --upgrade-from "$dir/older.apk" --settle 0 >"$dir/out" 2>&1
    local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; sed -n '1,16p' "$dir/out"; fi
  }
  # The good case, and the line it has to leave behind: a verdict naming the device, the build that was already
  # there and the build that replaced it.
  run_up "the new build installs over the previous one and the app opens" 0 'state="$STATEDIR/installed"
case "$1" in
  install) case "$3" in
             *older.apk) printf 20230 > "$state"; echo "Performing Streamed Install"; echo "Success" ;;
             *) if [ "$(cat "$state" 2>/dev/null)" = 20230 ]; then printf 20231 > "$state"; echo "Performing Streamed Install"; echo "Success"; else echo "Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE]"; exit 1; fi ;;
           esac ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           getprop) case "$3" in ro.product.model) echo "Pixel 6" ;; ro.build.version.sdk) echo 34 ;; ro.kernel.qemu) echo 1 ;; esac ;;
           cmd) echo "app.sentrix/.MainActivity" ;;
           am) echo "Status: ok"; echo "Activity: app.sentrix/.MainActivity" ;;
           dumpsys) case "$3" in package) [ -s "$state" ] && echo "    versionCode=$(cat "$state")" ;; *) echo "  mCurrentFocus=Window{1 u0 app.sentrix/app.sentrix.MainActivity}" ;; esac ;;
         esac ;;
esac'
  run_up "the new build is refused over the previous one: the app-not-installed dialog, named" 1 'state="$STATEDIR/installed"
case "$1" in
  install) case "$3" in
             *older.apk) printf 20230 > "$state"; echo "Success" ;;
             *) echo "Performing Streamed Install"; echo "adb: failed to install app.apk: Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: Package app.sentrix signatures do not match previously installed version; ignoring!]"; exit 1 ;;
           esac ;;
  shell) case "$2" in
           pm) [ -s "$state" ] && echo "package:/data/app/~~x/app.sentrix-y/base.apk" ;;
           getprop) case "$3" in ro.product.model) echo "Pixel 6" ;; esac ;;
           dumpsys) case "$3" in package) [ -s "$state" ] && echo "    versionCode=$(cat "$state")" ;; esac ;;
         esac ;;
esac'
  run_up "the previous build never landed, so there was nothing to install over" 1 'state="$STATEDIR/installed"
case "$1" in
  install) echo "Failure [INSTALL_FAILED_INVALID_APK: Package could not be parsed]"; exit 1 ;;
  shell) case "$2" in pm) : ;; getprop) : ;; dumpsys) : ;; esac ;;
esac'
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$APK" ] || cannot "no --apk given, so nothing was installed"
if [ -n "$OVER" ]; then proof_over_existing "$APK" "$OVER"; exit $?; fi
if [ -n "$UPGRADE" ]; then proof_upgrade "$APK" "$UPGRADE"; exit $?; fi
proof "$APK"
