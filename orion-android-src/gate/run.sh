#!/usr/bin/env bash
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }

# WHICH SCRIPT IS RUNNING, printed with its own hash and line count before anything is measured. On
# 2026-12-17 this gate crashed with "run.sh: line 1275: VR_JSON: unbound variable" while the file at that
# commit has an echo of PANEL_WIDTH_PX at line 1275 and no unguarded VR_JSON anywhere, and the log could not
# settle which bytes had run: the commit was confirmed, the file hashed identically to the remote, and the
# message still did not match the source. One line at the start makes that question answerable from the log
# next time instead of costing an hour of forensics.
echo "gate: running $(readlink -f "$0" 2>/dev/null || echo "$0"), sha256 $(sha256sum "$0" 2>/dev/null | cut -d' ' -f1 || echo unreadable), $(wc -l < "$0" 2>/dev/null || echo '?') line(s), and this echo is at line ${LINENO}" 

bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install adb python3 \
  || { echo "FAIL: this gate cannot measure anything without adb python3"; exit 3; }
# Runs inside the emulator gate: install the built APK, open it, and prove what it draws where.
#
# Two different screens are measured, and they ask for opposite layouts on purpose:
#   * the native screen and the landscape desktop sizes, where the requirement is the desktop grid;
#   * 360x800 and 390x844 in portrait, the two phone sizes the user named, where the requirement is
#     the shell's own phone layout with the dock, the status bar and the navigation bar at each.
# The words in this file have been wrong before in a way that mattered, so whatever a row measures,
# the sentence above it says.
set -euo pipefail

# A row that dies without a sentence is a red nobody can act on. On 48949462393 the bars row printed its heading
# and the script ended with exit 141 and nothing else; on 48937229160 the portrait row ended with exit 3 and no
# line of its own. Each cost a run to diagnose. The trap names the command, its line and its status, so the next
# reader knows which row died before opening anything else. It never changes a verdict: every path that prints
# its own FAIL or COULD-NOT-RUN still does, and this only speaks for the ones that do not.
trap 'rc=$?; case "$BASH_COMMAND" in exit|exit\ *) ;; *) echo "ROW DIED WITHOUT A SENTENCE: exit $rc at line $LINENO, in: $BASH_COMMAND"; echo "         That is the row above. If it printed its own FAIL or COULD-NOT-RUN, that line is the verdict and this one only says where it stopped; if it did not, this run is not a verdict on the app until it does";; esac' ERR
mkdir -p ev
# When this run began, so a death the phone remembers can be told from one during this run: an exit
# record older than this line does not explain the process that is missing now.
RUN_START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
# A marker, so a reader can tell "this gate ran and measured nothing" from "this gate never ran". ev/ cannot
# answer that: this tree tracked ev/install.txt, so every checkout began with ev/ holding a "Success" line
# from an install no run performed - which is how run 49285635990 went red for a cause the build step had
# already reported. Written before any measurement, so its absence is the absence of a run.
printf '%s pid=%s\n' "$RUN_START" "$$" > ev/gate-started.txt
# Used by the planted controls below; with set -u an unset G is an unbound variable and
# kills the run in the middle of the check it was meant to prove.
G="$(dirname "$0")"
# WHICH RUNNER IMAGE THIS READING CAME FROM. The contrast tolerance is tied to an image, not to a number: two
# runs on image 20261129.15.1 agreed to the hundredth on every dark label, and they were different VMs, so the
# image is what repeated. contrast.py records this beside the guest and refuses to judge across a change, which
# turns an image rollover into one honest re-baseline instead of a red nobody can explain. Empty when the
# runner does not say, and then the row notes that whether the tolerance applies here is unknown.
if [ -n "${ImageVersion:-}" ]; then RUNNER_IMAGE="${ImageOS:-?} ${ImageVersion}"; else RUNNER_IMAGE=""; fi

# The app logs one layout line per page load and per window-size change:
#   layout=w=411 sw=411 h=914 sh=1820 ua=mobile (page finished)
# w is the CSS width the page took, sw the width its content wants, h and sh its
# height. The gate asserts those numbers, never a layout mode name.
layout_line() {  # the layout line of the page that actually laid out
  # A WebView can hold more than one page target, and a blank one reports 0x0: on run
  # 47956116648 the app logged w=412 h=732 and w=0 h=0 at the same instant, and taking the
  # last line let the blank target answer for the app's own page. So keep every distinct
  # line, print them all when there is more than one so a second target is visible rather
  # than silently skipped, and return the last line with a real width and height. If none
  # has one, the last line comes back and the caller fails on the numbers actually logged.
  adb logcat -d -s ORION:I 2>/dev/null \
    | grep -o 'layout=w=[0-9]* sw=[0-9]* h=[0-9]* sh=[0-9]* ua=[a-z]*\( mode=[a-z]*\)\?' \
    | awk '!seen[$0]++' > /tmp/orion-layouts.txt || true
  local n
# no-fail: a count printed for the record, defaulted to 0 and never compared with anything
  n=$(wc -l < /tmp/orion-layouts.txt || true)
  if [ "${n:-0}" -gt 1 ]; then
    echo "  ${n} page targets reported a layout, judging the one that laid out:" >&2
    sed 's/^/    /' /tmp/orion-layouts.txt >&2
  fi
  awk '{w=$1; sub(/^.*w=/,"",w); h=$3; sub(/^h=/,"",h); all=$0;
        if (w+0>0 && h+0>0) good=$0}
       END {if (good!="") print good; else if (all!="") print all}' /tmp/orion-layouts.txt
}
lf() {  # lf "<layout line>" w -> that field's value, empty when the line has none
  # The field has to start at a boundary: a bare "w=" also matches inside "sw=390",
  # and on run 47894424949 that returned "390 390" and broke the arithmetic.
  printf '%s' "${1#layout=}" | tr ' ' '\n' | grep -E "^$2=[0-9a-z]*$" | head -1 | cut -d= -f2 || true
}
rotation_word() {  # portrait | landscape | unknown, from the input system's own orientation
  # SurfaceOrientation is 0..3: 0 and 2 are portrait, 1 and 3 are landscape. It is read back rather than
  # assumed because the size override and the rotation are two different settings, and on run 48911928535
  # the row judged a 798x390 line at a 390x844 request - the display had not finished turning.
  local O
  O=$(adb shell dumpsys input 2>/dev/null | grep -oE 'SurfaceOrientation: [0-3]' | tail -1 | grep -oE '[0-3]$' || true)
  case "$O" in
    0|2) printf 'portrait' ;;
    1|3) printf 'landscape' ;;
    *)   printf 'unknown' ;;
  esac
}

bar_state() {  # visible | hidden | unknown - the window manager's record first, the app's own insets second
  # The dump is written to a file first and the awk reads the file. The awk exits on its first match, and with
  # `adb | tr | awk ... exit` that exit closes the pipe, `tr` takes SIGPIPE, pipefail turns it into 141 and the
  # whole script dies - which is exactly what happened on run 48959443349: the bars row printed its heading
  # and the run ended with "exit 141 at line 1668, in: BAR_BEFORE=$(bar_state)". A reader of a file kills nobody.
  local f=/tmp/orion-bar-dump.txt
  # THE DUMP IS RETRIED, AND AN EMPTY ONE SAYS SO. On 2026-12-14 this row reported "the window manager gave no
  # readable NavigationBar window" and the parse was not the problem: the same awk prints true on the dump the
  # same run kept in ev/safe-dumpsys-windows.txt. What failed was the read - a dump that came back short or
  # empty, with nothing in the log saying which. Three attempts, and a short dump is named as a read that did
  # not happen rather than left to look like a window manager with no navigation bar.
  local i n=0
  for i in 1 2 3; do
    adb shell dumpsys window 2>/dev/null | tr -d '\r' > "$f" || true
    n=$(wc -l < "$f" 2>/dev/null | tr -d ' ' || echo 0)
    [ "${n:-0}" -gt 20 ] && break
    sleep 2
  done
  if [ "${n:-0}" -le 20 ]; then
    echo "=== the window manager's dump was ${n:-0} line(s) after three attempts, so its answer is not a reading" >&2
    echo "unknown"
    return 0
  fi
  # READING 1: the NavigationBar window's own isVisible field, as the words the rest of this file compares
  # against. Until 2026-12-15 this printed the raw field - "true" or "false" - while every caller compared it
  # with visible|hidden, so the bars row could never pass and always reported NOT MEASURED. Run 49437069419
  # shows it: "the navigation bar, from the window manager, before the swipe: false", a reading that had
  # arrived and was thrown away, and exit 3 for the whole run behind it. A reader and its callers have to
  # speak the same words; the mapping belongs here, where the words are chosen.
  local raw
  raw=$(awk '
    /Window #[0-9]+ Window\{.*NavigationBar/ { inbar = 1; next }
    inbar && /isVisible=/ {
      for (i = 1; i <= NF; i++) if ($i ~ /^isVisible=/) { sub(/^isVisible=/, "", $i); print $i; exit }
    }
    inbar && /^\s*$/ { inbar = 0 }
  ' "$f" 2>/dev/null || true)
  case "$raw" in
    true)  echo "visible"; return 0 ;;
    false) echo "hidden";  return 0 ;;
  esac
  # Reading 1 did not answer. Print the dump it read - the bar's own window block, not the whole file - so the
  # next reader can see what the window manager actually said instead of being told "false".
  echo "=== reading 1 (the window manager's NavigationBar window) gave '${raw:-nothing}' in a ${n}-line dump; the dump's own record of the bar:" >&2
  awk '/Window #[0-9]+ Window\{.*NavigationBar/ {p=1} p {print "      "$0; c++} p && /isVisible=/ {exit}' "$f" 2>/dev/null | cut -c1-200 >&2 || true
  grep -m3 -i 'navigationbar' "$f" 2>/dev/null | cut -c1-200 | sed 's/^/      /' >&2 || true
  # READING 2: the app's own inset values. A gesture-navigation image need not have a NavigationBar window at
  # all, and "there is no such window" is not a measurement of whether the bar is up. The wrapper prints what
  # the platform told it on every inset pass ("insets status=.. nav=.."), which is the same fact from the side
  # that always answers, so the row reads that before it gives up.
  local ins
  ins=$(adb logcat -d -s ORION:I 2>/dev/null | grep -o 'insets status=[a-z]* nav=[a-z]*' | tail -1 || true)
  case "$ins" in
    *nav=true*)
      echo "=== reading 2 answered from the app's own insets: '${ins}' - the navigation bar is shown, so it is back" >&2
      echo "visible"; return 0 ;;
    *nav=false*)
      echo "=== reading 2 answered from the app's own insets: '${ins}' - the navigation bar is not shown" >&2
      echo "hidden"; return 0 ;;
  esac
  # Neither reading answered: say which ones were tried and what each of them said, so the row reports a
  # measurement that did not happen rather than a state of the phone.
  echo "=== reading 2 (the app's own insets line, 'insets status=.. nav=..') gave '${ins:-nothing}'" >&2
  echo "=== neither reading could say whether the navigation bar is up: reading 1 '${raw:-nothing}', reading 2 '${ins:-nothing}'" >&2
  echo "unknown"
}
mode_word() {  # phone | desktop | empty - the shell's own answer, from the up line it prints beside what=
  # mode= is emitted on the shell's up line ("up now=273 fp=121 what=desktop mode=phone"), not on the layout=
  # line this gate reads its widths from. Reading it off the layout line made every row report "no mode= field"
  # on run 48944573132 while the page was printing mode=phone on every up line: the field was there, one line
  # over. The last match wins, because logcat is cleared before each size and the newest up line describes the
  # layout that is on screen now.
  adb logcat -d -s ORION:I 2>/dev/null | grep -oE '(^|[^a-z])mode=[a-z]+' | tail -1 | sed 's/.*mode=//' || true
}
# --- the guards are defined before the first row that can ask them -------------------------------
# Run 48930021133 died three times on "run.sh: line 65: subject_check: command not found".
# wait_layout() calls subject_check on its first line and subject_check was defined nine hundred
# lines below it; bash resolves a name when the line runs, not when the file is read, so a guard
# defined after its first caller does not exist at the moment the caller needs it. These are the
# same functions, moved whole and unchanged, above every row that can call them. The trap that
# installs anr_trap stays where it was, after the app has been started, so that a failure before
# there is still the failure it was rather than being re-read as a dead subject.
# --- an ANR is a product fact, not the harness ---------------------------------------------------
# Run 48451692378: the camera probe printed "Android's permission dialog was still on screen when the
# camera grant was expected", and the window dump underneath that line read
# mCurrentFocus=Window{... Application Not Responding: com.aethon.orion}. That is the app not
# answering while Android waited for it. It must not be absorbed into the camera row's
# could-not-run: a harness that files its own subject's hang as a "harness" fact closes a real defect
# and tells the product lane there is nothing to look at. So the ANR gets its own row, its own trace
# and its own reproduction attempt, printed before the camera row is allowed to say it measured
# nothing, and the run goes red on it rather than could-not-run.
# Set here, not defaulted at the comparison: a flag that is only ever read as "${ANR:-0}" says
# "nothing happened" for a row that never ran, which is the shape this gate exists to stop.
# The ANR question belongs to every exit, not to one section. On 48453548883 the app put up its own
# ANR window at 02:09:15 and the run failed at the layout row a second later without ever asking: the
# ANR row lived in the camera section, which that row exits before. So the guard is a trap on the way
# out, which no row - present or written later - can forget to call, and every FAIL goes through
# Every press of a system control goes through here, and every one of them says what happened. On
# 2026-12-12 ORION pressed Android's camera dialog six times with the output sent to /dev/null and the
# exit status ignored, so the log could not tell a press that landed on the wrong thing from a dialog
# that would not answer. tap.py now targets the button that owns the label, waits for the screen to
# answer, and names the node it could not find; this prints that answer instead of swallowing it.
tap_report() {  # <label> <pattern> [wait-seconds]
  local label="$1" pat="$2" wait="${3:-8}" out rc=0
  # `rc=0` in the declaration and `|| rc=$?` on the read, together: with `|| rc=$?` alone a
  # successful tap never assigns rc, and `local out rc` leaves rc UNSET rather than empty, so
  # `case "$rc"` and `return "$rc"` die under set -u on the success path. The fixture beside this
  # file caught exactly that on its first run.
  # `out=$(...) || rc=$?`, not `out=$(...); rc=$?`. Under set -e a failing command substitution in
  # an assignment is fatal: the shell exits AT the assignment, before the case below can print the
  # sentence this function exists to print. Run 48982482381 died that way 2.03 s after
  # "--- bridges: the page asks, the phone answers", with no tap line, no verdict, and not even the
  # ROW DIED WITHOUT A SENTENCE guard: the first non-zero from tap.py took the gate with it, and the
  # five-attempt loop written to tolerate a dialog that is not up yet never reached its second try.
  # Every exit code tap.py can return - 0, 1, 3, 4 - is an outcome to report here, so none of them
  # may be fatal before the reporting happens. gate/tap-report-guard-test.sh asserts this line.
  out=$(python3 "$(dirname "$0")/tap.py" "$pat" --wait "$wait" 2>&1) || rc=$?
  case "$rc" in
    0) echo "  tap: $label - $(printf '%s\n' "$out" | head -1)" ;;
    1) echo "  tap: $label - NOTHING MATCHED: $(printf '%s\n' "$out" | grep -m1 'nothing on screen' || echo 'nothing on screen matched')" ;;
    4) echo "  tap: $label - PRESSED AND THE SCREEN DID NOT ANSWER: $(printf '%s\n' "$out" | grep -m1 'still on screen' || echo 'the match survived the wait')" ;;
    *) echo "  tap: $label - COULD NOT RUN (exit $rc): $(printf '%s\n' "$out" | head -1)" ;;
  esac
  return "$rc"
}
tap_until() { # <label> <pattern> <attempts> [wait-seconds] -> 0 when a tap landed, otherwise the last code
  local label="$1" pat="$2" tries="${3:-6}" wait="${4:-10}" i rc=0 out="" last=""
  # A tap that landed means the dialog is gone. Trying again can only report "nothing on screen matches"
  # about a dialog this gate has already pressed, and that is what run 49437069419 printed: the camera
  # dialog appeared and the first tap answered it (line 1197 "tapping 'Allow ORION to take pictures and
  # record video?'"), the permission came back granted (line 1204 "perm android.permission.CAMERA -> 0",
  # line 1205 "page permission answered true") and the row PASSED - behind five "NOTHING MATCHED" lines
  # from the loop's remaining attempts. Those lines are a correct measurement of a dialog that is no
  # longer there, and they read as a dialog that never appeared. A loop that cannot tell the two apart
  # teaches everyone to skip the line, which is how a real missing dialog gets ignored later.
  #
  # Each attempt's sentence is captured rather than printed, so that a run where nothing lands says it
  # once with the count instead of six times, and a run where the first tap lands prints that one line
  # and nothing else.
  for i in $(seq 1 "$tries"); do
    rc=0
    out=$(tap_report "$label" "$pat" "$wait" 2>&1) || rc=$?
    if [ "$rc" -eq 0 ]; then
      printf '%s\n' "$out"
      return 0
    fi
    last="$out"
    [ "$i" -lt "$tries" ] && sleep 3
  done
  echo "  tap: $label - NOTHING LANDED in ${tries} attempt(s). The last attempt said: $(printf '%s' "$last" | sed -n 's/^ *tap: [^-]* - //p' | tail -1)"
  return "$rc"
}

# verdict_fail() so the row that stops the run is the row that names the ANR.
ANR=0
# --- the subject has to be alive to be measured -----------------------------------
# Run 48926743958: the app process was killed mid-run (exit-info reason=12 DEPENDENCY DIED, a provider in
# com.google.android.gms.persistent, no crash, no ANR, empty crash buffer) and the gate went on to fail
# twelve landscape rows about a layout nobody had drawn. Every one of those FAILs reads like a shell
# defect. So a row asks whether its subject is there before it judges it, and the judgement of that state
# lives in row-verdict.py beside the portrait rule: one tool, two rules, one vocabulary.
# A dead subject is NOT MEASURED when the system took it - the run stops, claims nothing, exits 3 - and a
# FAIL only when the app died of its own fault (a crash, a native crash, an ANR, an initialization
# failure), because filing a crash as "not measured" would hide the defect this gate exists to catch.
# The third verdict, beside verdict_fail: a row that could not measure claims nothing either way, so it
# exits 3 and not 1, and the EXIT trap still asks the ANR question on the way out.
verdict_could_not_run() { # <why>
  echo "COULD-NOT-RUN: $1"
  # And in the run's own summary, so the run list says which kind of red this is without a log being opened:
  # a job that exits 3 marks the run failed exactly as a job that exits 1 does (tools/ci/verdict-annotate.sh).
  bash "$G/../../tools/ci/verdict-annotate.sh" 3 "$1" || true
  exit 3
}
# `|| true` because `pidof` exits 1 when no such process exists, and "no process" is the state
# subject_check is here to report: a process that has not appeared yet, or one that has died. Without
# the guard, pipefail made that exit fatal at the assignment, so the row that explains a dead app
# could only be reached while the app was alive.
subject_pid() { adb shell pidof com.aethon.orion 2>/dev/null | tr -d '\r' | awk '{print $1}' || true; }
# What the subject was doing to the phone when it died. The gate could say "the app was gone" and nothing about
# why; on ORION that left one question open - whether a heavy page had pushed the guest over - and no run could
# answer it. So every alive check also reads dumpsys meminfo, and the death line carries the last number seen.
# A read that fails is NOT MEASURED and says so: a missing number must never read as a small one.
MEM_PSS_KB=""
MEM_PEAK_KB=""
MEM_UNMEASURED=""
subject_mem() { # prints "N MB PSS (peak P MB this run)" or "NOT MEASURED: <why>"
  local out pss
  out=$(adb shell dumpsys meminfo com.aethon.orion 2>/dev/null | tr -d '\r' || true)
  pss=$(printf '%s\n' "$out" | awk '/TOTAL PSS/{print $3; exit}')
  case "$pss" in
    ''|*[!0-9]*)
      MEM_UNMEASURED="dumpsys meminfo named no TOTAL PSS line for com.aethon.orion"
      printf 'NOT MEASURED: %s' "$MEM_UNMEASURED"
      return 0 ;;
  esac
  MEM_PSS_KB="$pss"
  if [ -z "$MEM_PEAK_KB" ] || [ "$pss" -gt "$MEM_PEAK_KB" ]; then MEM_PEAK_KB="$pss"; fi
  printf '%s MB PSS (peak %s MB this run)' "$((pss / 1024))" "$((MEM_PEAK_KB / 1024))"
}
subject_last_mem() { # the last number seen, for a death line
  if [ -n "$MEM_PSS_KB" ]; then
    printf 'last seen at %s MB PSS (peak %s MB this run)' "$((MEM_PSS_KB / 1024))" "$((MEM_PEAK_KB / 1024))"
  elif [ -n "$MEM_UNMEASURED" ]; then
    printf 'last seen at NOT MEASURED: %s' "$MEM_UNMEASURED"
  else
    printf 'last seen at NOT MEASURED: no memory read was taken before it went'
  fi
}
subject_check() { # subject_check <row> [soft|strict]
  # soft: only speak when the phone has a record explaining the absence - used right after a launch,
  #       where a process that has not appeared yet is not a death.
  # strict: a row that needs a live app is about to measure; no pid after ten seconds is nothing to measure,
  #       whether or not the phone can say why.
  local row="$1" mode="${2:-strict}" pid="" i ei
  pid=$(subject_pid)
  if [ -z "$pid" ]; then
    for i in 1 2 3 4 5; do sleep 2; pid=$(subject_pid); [ -n "$pid" ] && break; done
  fi
  if [ -n "$pid" ]; then
    SUBJ_PID="$pid"
    # The verdict and the number on one line: "the subject is there" is worth more when it says what it costs.
    if [ "$mode" = strict ]; then echo "  subject alive: pid $pid, $(subject_mem)"; else subject_mem >/dev/null; fi
    return 0
  fi
  # Two reads a second apart: a process killed a moment ago can still answer the first one, and the phone's
  # exit-info list can grow between them. The second read is the one used, and a difference between the two
  # is printed rather than smoothed over - the same rule the layout rows follow.
  local ei2=""
  # A death before any strict row still deserves a number if the phone will give one: a process that has just
  # gone can answer meminfo for a moment, and "no read was taken" is a worse answer than a late one.
  if [ -z "$MEM_PSS_KB" ]; then subject_mem >/dev/null || true; fi
  local last
  last=$(subject_last_mem)
  ei=$(adb shell dumpsys activity exit-info com.aethon.orion 2>/dev/null | tr -d '\r' || true)
  sleep 1
  ei2=$(adb shell dumpsys activity exit-info com.aethon.orion 2>/dev/null | tr -d '\r' || true)
  if [ "$ei" != "$ei2" ]; then
    echo "  the phone's exit-info changed between two reads a second apart; the second read is used (the first named $(printf '%s' "$ei" | grep -oE 'reason=[0-9]+ \([^)]*\)' | head -1 || echo 'no reason'))"
  fi
  ei="$ei2"
  if [ "$mode" = soft ] && ! printf '%s' "$ei" | grep -q 'reason='; then return 0; fi
  local out rc=0
  out=$(printf '%s\n' "$ei" | python3 "$G/row-verdict.py" alive --row "$row" --run-start "$RUN_START" 2>&1) || rc=$?
  echo "  $out"
  if [ "$rc" = 0 ]; then return 0; fi
  SUBJ=1
  if [ "$rc" = 3 ]; then
    NM=1
    echo "  NOT RUN: every row after this point - a process that is not there draws nothing, and a green or a red below here would both be about the harness rather than the app"
    verdict_could_not_run "the app was gone before this row measured anything (the line above names its exit reason); $last"
  fi
  verdict_fail "the app died of its own fault before this row measured anything (the line above names the reason); $last"
}
anr_present() { adb shell dumpsys window 2>/dev/null | grep -q 'Application Not Responding'; }
anr_evidence() { # <label> - everything the phone will say about it, into ev/anr/
  local d=ev/anr; mkdir -p "$d"
  adb shell dumpsys window > "$d/$1-window.txt" 2>/dev/null || true
  adb shell dumpsys activity lastanr > "$d/$1-lastanr.txt" 2>/dev/null || true
  adb logcat -d > "$d/$1-logcat.txt" 2>/dev/null || true
  adb shell wm size > "$d/$1-size.txt" 2>/dev/null || true
  echo "  the phone's own words, kept under $d/$1-*.txt"
  echo "    window: $(grep -m1 'mCurrentFocus' "$d/$1-window.txt" 2>/dev/null | tr -d '\r' || true)"
  echo "    size at the time: $(tr -d '\r' < "$d/$1-size.txt" 2>/dev/null | tr '\n' ' ' || true)"
  echo "  why Android said it:"
  grep -m3 -E 'ANR in com\.aethon\.orion|Reason:|Input dispatching timed out' "$d/$1-logcat.txt" 2>/dev/null | sed 's/^/    /' || true
  echo "  what the app last said before it stopped answering:"
  grep -E 'ORION:' "$d/$1-logcat.txt" 2>/dev/null | tail -5 | sed 's/^/    /' || true
  echo "  the main thread, from the trace the phone wrote:"
  awk '/"main"/{f=1} f{print} f&&/^$/{exit}' "$d/$1-lastanr.txt" 2>/dev/null | head -22 | sed 's/^/    /' || true
  if grep -qiE 'getUserMedia|CameraBridge|camera|WebView|onPermissionRequest' "$d/$1-lastanr.txt" 2>/dev/null; then
    echo "  the trace names the camera or WebView path, so the main thread was in the bridge work when it stopped answering:"
    grep -m6 -iE 'getUserMedia|CameraBridge|camera|onPermissionRequest' "$d/$1-lastanr.txt" | sed 's/^/    /' || true
  else
    echo "  the trace names neither the camera nor the bridge, so whether this is the camera-bridge work is not established by the trace alone"
  fi
}
anr_stop() { # <why> - capture first, then say it, then stop the run
  ANR=1
  local why="$1"
  echo "--- row: the app stopped answering (ANR)"
  echo "  FAIL: com.aethon.orion was showing its own 'Application Not Responding' window $why: the app did not answer the system, so no reading taken from here on is a verdict about the app"
  echo "  captured before anything else, so the device going away cannot take it again:"
  anr_evidence "run-$(date -u +%H%M%S)"
  echo "  NOT RUN: every row after this point - the app was not answering, and a green below here would be worse than no run at all"
  exit 1
}
anr_trap() { # the exit path: any non-zero exit asks the ANR question before the run ends
  local rc=$?
  if [ "$rc" -ne 0 ] && [ "$ANR" = 0 ] && anr_present 2>/dev/null; then
    ANR=1
    echo "--- row: the app stopped answering (ANR), found on the way out of a failing run"
    echo "  FAIL: com.aethon.orion was showing its own 'Application Not Responding' window when this run stopped, so the failure above is not a verdict about the app until the ANR is explained"
    anr_evidence "exit-$(date -u +%H%M%S)"
  fi
  # The same question for a process that is gone rather than silent, and asked on the way out so that no
  # row - present or written later - can forget it. A FAIL printed by a row whose subject had died is
  # replaced by the truth: exit 3, nothing measured, the exit-info reason named. Only a red is converted;
  # a run already exiting 3 has said it, and a crash keeps its FAIL.
  if [ "$rc" -eq 1 ] && [ "$ANR" = 0 ] && [ "${SUBJ:-0}" = 0 ] && [ -z "$(subject_pid)" ]; then
    local out src=0
    out=$(adb shell dumpsys activity exit-info com.aethon.orion 2>/dev/null | tr -d '\r' | python3 "$G/row-verdict.py" alive --row "the row that just failed" --run-start "$RUN_START" 2>&1) || src=$?
    if [ "$src" = 3 ]; then
      echo "--- row: the subject was not there when this run failed"
      echo "  $out"
      echo "  NOT RUN: every row after the failure above - the app was gone, so the FAIL above was about a screen nobody drew"
      verdict_could_not_run "this run is not red on the app; the process it was measuring had been killed (the reason is on the line above)"
    fi
    echo "  $out"
  fi
  return $rc
}
verdict_fail() { # <message> - a failed row, but the ANR question is asked first
  if anr_present 2>/dev/null; then anr_stop "when this row failed"; fi
  echo "FAIL: $1"
  bash "$G/../../tools/ci/verdict-annotate.sh" 1 "$1" || true
  exit 1
}
anr_row() { # <label> - the row itself: what happened, the trace, and whether it repeats
  ANR=1
  echo "--- row: the app stopped answering (ANR)"
  echo "  FAIL: com.aethon.orion put up its own 'Application Not Responding' window while Android's camera permission dialog was up: the app did not answer the system, so the tap below never reached the dialog and this is a fact about the app, not about the harness"
  anr_evidence "$1"
  # "It happened once" is a fact about this run; "it happens on every ask" is a fact about the app.
  # So: dismiss the window, ask for the camera once more, and say which of the two this is.
  tap_report 'the ANR dialog' 'Wait|انتظار|Close app|إغلاق التطبيق' 5 || true
  sleep 3
  adb logcat -c >/dev/null 2>&1 || true
  python3 "$(dirname "$0")/bridges.py" ask-cam >/dev/null 2>&1 || true
  local again=no i
  for i in $(seq 1 10); do
    if anr_present; then again=yes; break; fi
    sleep 3
  done
  if [ "$again" = yes ]; then
    echo "  REPRODUCED: a second camera ask put the same ANR window back (2 of 2 asks)"
    anr_evidence "$1-again"
  else
    echo "  NOT REPRODUCED: a second camera ask did not bring the ANR back within 30s (1 of 2 asks)"
  fi
}

wait_layout() {  # the first layout line after a (re)start, or nothing
  subject_check "the layout wait after a launch" soft
  local L=""
  local i
  for i in $(seq 1 25); do
    L=$(layout_line)
    if [ -n "$L" ]; then break; fi
    adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
    sleep 3
  done
  printf '%s' "$L"
}

# One evidence file, one reading: the probe's JSON and nothing else.
# bridges.py prints how long the app took to appear before the reading it was asked for, and the
# two consumers of these files disagree about that chatter: fit.py scans lines and finds the object,
# contrast.py json.load()s the whole file and refuses it. Run 48512556354 ended COULD-NOT-RUN on
# "ev/fit-844x390-dark.json did not parse" for exactly that, after the fit row had already passed on
# the same file. So the chatter stays on the console, only the object is written, and a probe that
# answers without one stops the row naming what arrived instead of leaving a file behind.
evidence() {  # evidence <path> <captured output> <what was asked>
  local json
  json=$(printf '%s\n' "$2" | grep -m1 '^{.*}$' || true)
  if [ -z "$json" ]; then
    verdict_could_not_run "$3 returned no JSON reading, so nothing was measured; what arrived was: $(printf '%s' "$2" | head -3 | tr '\n' '|')"
  fi
  printf '%s' "$json" > "$1"
}

settled_frames() {  # how many pairs of captures it took to get two identical ones, or 0
  local i
  for i in 1 2 3 4 5 6; do
    python3 "$G/bridges.py" shot /tmp/settle-a.png >/dev/null 2>&1 || true
    sleep 0.35
    python3 "$G/bridges.py" shot /tmp/settle-b.png >/dev/null 2>&1 || true
    if cmp -s /tmp/settle-a.png /tmp/settle-b.png; then printf '%s' "$i"; return 0; fi
  done
  printf '0'
}
check_theme() {  # check_theme <label> <dark|light>: wallpaper matches the theme, labels readable
  G="$(dirname "$0")"
  if ! python3 "$G/bridges.py" "theme-$2" >/dev/null 2>&1; then
    echo "FAIL: the page did not answer when asked for the $2 theme at $1"
    exit 1
  fi
  sleep 1
  # WHICH SCREEN THIS ROW MEASURED AT, in the row itself. A glyph core is a pixel count, and a pixel count
  # means nothing without the size and density it was drawn at: on 2026-12-17 four rows read cores of 1 to
  # 4 px on two dock labels while three others read 29 to 88, and nothing in the row said which surface
  # those numbers came from.
  echo "  screen for this row: $(adb shell wm size 2>/dev/null | tr -d '\r' | tail -1) / $(adb shell wm density 2>/dev/null | tr -d '\r' | tail -1)"
  # Stop the wall before anything is captured. The backdrop animates, so five captures are five different
  # walls and the row keeps the worst frame: on 2026-12-14 three runs on the same guest and the same build
  # disagreed by up to 2.41 on one label in dark and 1.21 in light, with every dark delta negative. A
  # tolerance wide enough to cover that would only catch a collapse, so the instrument is made still first
  # and the noise is measured again on the still wall. What it found is printed, so a run that could not
  # freeze anything says so rather than looking frozen.
# no-fail: printed as ${FIT:-no answer} and handed to evidence(), which refuses with verdict_could_not_run when it carries no JSON
  FIT=$(python3 "$G/bridges.py" fit 2>/dev/null || true)
  echo "  fit at $1/$2: ${FIT:-no answer}"
  evidence "ev/fit-$1-$2.json" "$FIT" "the fit probe at $1 in the $2 theme"
  # Captured, printed, then judged: `fit.py | sed` carries fit.py's status through pipefail and `set -e` would
  # end the run on it before the FAIL sentence below. Same shape in every judge this script calls.
  THEME_RC=0
  THEME_OUT=$(printf '%s' "$FIT" | python3 "$G/fit.py" 2>&1) || THEME_RC=$?
  printf '%s\n' "$THEME_OUT" | sed 's/^/  /'
  # A judge that refuses to answer is not a verdict on the page: fit.py exits 3 when its reading
  # cannot support the question (the reachability rect, for one), and the fleet's convention is that
  # 3 is COULD-NOT-RUN and travels as such rather than being read as a red on the product.
  if [ "$THEME_RC" -eq 3 ]; then
    verdict_could_not_run "the fit judge at $1 in the $2 theme refused to answer: $(printf '%s' "$THEME_OUT" | tr '\n' ' ')"
  fi
  if [ "$THEME_RC" -ne 0 ]; then
    echo "FAIL: at $1 in the $2 theme the phone layout or its wallpaper is wrong: ${FIT:-the page did not answer}"
    exit 1
  fi
  # The pixels behind the labels: same screen with the labels' colour set to transparent,
  # captured from the page's own surface so a label's rect and the pixels share a space.
  # Two backgrounds, because a text shadow is painted from the glyph and survives the
  # glyph's colour going away: one shot with the shadow kept (the pixels really behind the
  # text) and one with it removed (the stricter wallpaper reading).
  # AFTER the theme and wallpaper checks, not before them: those read the wall's own luma, and a canvas
  # filled grey makes a dark-theme page read as the wrong wallpaper - run 49281764673 failed exactly that
  # way at 844x390/dark before any contrast row ran. The fill is for the capture, not for the checks.
  # The deterministic backdrop: the canvas is filled with one colour every frame, so the pixels behind each
  # label are the same in every run. Pinning the live canvas was tried first and did not work - it pins
  # whatever frame it happened to show, so two runs on the same guest and build still disagreed by 2.85 on
  # Notes while two labels over the static part of the wall agreed to 0.01. Approved as an instrument change
  # on 2026-12-14: no user sees it, the shipped shell is untouched, and the live wall is still what the
  # visual frames show.
  echo "  wall: $(python3 "$G/bridges.py" wall-solid 2>&1 || echo 'the bridge did not answer, so whether the backdrop is deterministic was not established')"
  # The wall behind these labels is a canvas that animates (since orion-web-v363), so one capture is
  # one frame of a moving backdrop. On run 48950563762 two captures of the same build, four minutes
  # apart, differed by up to 3 points on the same labels with the same text colour and shadows, and
  # the row called the difference a regression. Five frames, each judged on its own, worst kept: that
  # is the reading that matches what a person sees while the wall moves.
  LITS=(); BARES=(); FLATS=()
  # THE DOCK HAS TO STOP MOVING BEFORE THE PAINTED FRAMES ARE TAKEN. Run 49321493423 recorded
  # 844x364/light with a box of 4.15-4.61 and no glyph core in any of the five frames, while run
  # 49312033233 at the same viewport and theme measured the same five labels at 4.87-5.33 with a core of
  # 26-88 px. Nothing about the build or the guest changed between them: the second run's first painted
  # frame was taken while the dock was still coming up, so the ink was at partial opacity, the extreme
  # the core mask looks for was not there yet, and the box read low. The pair of frames below waits for
  # two consecutive captures to be byte-identical before the five judged frames are taken. It is bounded
  # and never fails the row: on a moving wallpaper it cannot settle, so it says so and the frames are
  # taken anyway - the row's own spread is then the answer to what moved.
  # THE LABELS HAVE TO BE ON BEFORE THE PAINTED FRAMES ARE TAKEN. On run 49330945378 all five painted frames of
  # 844x390/light were identical to the bare frames - the labels were never on screen - and the label box row
  # reported 4.15-4.61 for them, which is the wallpaper's contrast with itself. This block asks for the labels
  # and then waits for the screen to stop changing; contrast.py independently refuses a frame whose box carries
  # no label, so the two together say whether the reading is of a label at all.
  python3 "$G/bridges.py" labels-on >/dev/null 2>&1 || true
  settle_pairs=$(settled_frames)
  if [ "$settle_pairs" = 0 ]; then
    echo "  dock: two frames 0.35s apart still differed after 6 pairs; the painted frames are taken anyway"
  else
    echo "  dock: settled after $settle_pairs pair(s) of frames 0.35s apart"
  fi
  # The painted frames first, so the glyph core can be found: the row measures the core, not the blend of
  # glyph and wallpaper that a shadowed label's antialias ring produces (that ring is what reported 1.228
  # for Settings in the dark theme, a number about the fringe rather than about reading the label).
  # THE PAGE'S OWN INK PASS IS HELD FOR THE LENGTH OF THE BLOCK. Runs 49338522097, 49349808110, 49358613535 and
  # 49362364792 all recorded "painted frames carrying each label: 1 of 5" on every row, whatever the capture
  # loop asked for first. The reason is that site.html re-inks its own labels ~40 ms after any text change
  # anywhere in the document, and the clock and the system monitor tick every second: whatever the harness sets
  # is overwritten or cleared within a frame or two. Measured on 49362364792's frames: bare-1 carries 0 bright
  # pixels in the label band, bare-2..5 carry 549, the same as the lit frames - the hide was undone after the
  # first capture. Holding inkLabels is what makes the block's frames one measurement instead of a race.
  # THE INK HAS TO BE THE ONE THIS SCREEN ASKED FOR BEFORE IT IS HELD. The page chooses each label's ink from a
  # map keyed on the wallpaper, the theme and the viewport, and re-inks about 40 ms after any change; holding
  # it while the map is still the previous screen's is how the same page read white-on-light at 5:1 in one run
  # and black-on-light at 18:1 in another with nothing in the app between them. So the gate waits for the map
  # to match this screen first, says how long it waited, and only then holds.
  ink_wait=0
  ink_state=""
  for i in $(seq 1 40); do
    ink_state=$(python3 "$G/bridges.py" ink-settle 2>&1 | tail -1 || true)
    case "$ink_state" in
      *pending*) ink_wait=$((ink_wait + 1)); sleep 0.5 ;;
      *) break ;;
    esac
  done
  echo "  ink settle: ${ink_state:-the bridge did not answer, so whether the ink belongs to this screen was not established} (waited $((ink_wait * 5 / 10))s)"
  ink_held=""
  for i in 1 2 3 4 5; do
    # tail -1: bridges.py prints the app process line first, and the answer is the line after it
    ink_held=$(python3 "$G/bridges.py" labels-hold 2>&1 | tail -1 || true)
    case "$ink_held" in
      *pending*) sleep 0.4 ;;
      *) break ;;
    esac
  done
  echo "  ink: ${ink_held:-the bridge did not answer, so the page may re-ink between frames}"
  # The ink and the wall it was chosen for, printed with the row. A contrast row that says a label has no
  # glyph core is only actionable if the log also says what colour the page inked it and which wallpaper
  # image the map behind that choice was built from.
  # THE PLATE IS PART OF THE MEASUREMENT, so it is named beside the row and carried into the baseline. Every
  # contrast figure here is ink against whatever is behind it, and a new wallpaper moves those figures with
  # nothing about the app changing - on 2026-12-23 the window series brought one and the gate called the move
  # "a change of instrument", which sent a reader to re-record a measurement that had not moved. The identity
  # is the wallpaper file AND the first 12 hex of its own bytes, because the window series replaces the image
  # under the same file name.
  INK_REPORT=$(python3 "$G/bridges.py" ink-report 2>&1 | tail -1 || true)
  echo "  ink report: ${INK_REPORT:-the bridge did not answer, so which wall the ink was chosen for was not recorded}"
  WALL_ID=""
  WALL_FILE=$(printf '%s' "${INK_REPORT:-}" | grep -o 'wall/[A-Za-z0-9._-]*\.jpg' | head -1 | sed 's|^wall/||' || true)
  # unzip is asserted rather than assumed. Without it the sha comes back empty and the identity would read
  # "not identified" on a runner that has the wallpaper all along - a measurement of nothing dressed as one,
  # which is the shape tools/ci/lint-tool-absence.py exists to stop.
  if ! command -v unzip >/dev/null 2>&1; then
    echo "  wallpaper: unzip is not on this runner, so the wallpaper's own bytes were not read and its identity is unknown"
  elif [ -n "$WALL_FILE" ] && [ -n "${APK:-}" ] && [ -f "${APK:-}" ]; then
    WALL_SHA=$(unzip -p "$APK" "assets/www/wall/$WALL_FILE" 2>/dev/null | sha256sum | cut -c1-12)
    if [ -n "$WALL_SHA" ]; then
      WALL_ID="$WALL_FILE@$WALL_SHA"
    fi
  fi
  echo "  wallpaper: ${WALL_ID:-not identified, so whether this baseline was measured over the same picture is unknown}"
  # A STABLE SCREEN IS NOT THE SAME AS THE SAME LAYOUT. settled_frames above waits for two byte-identical
  # screenshots, and a frame taken while a transient system bar is up is perfectly stable and still the
  # wrong layout for the next one: the wrapper pads by the system's insets (MainActivity.applyInsets reads
  # getInsets, not getInsetsIgnoringVisibility, so a swipe-revealed bar counts), the page relayouts inside
  # 844x318, and #homegrid's box shrinks from 210 px tall to 102 - measured 2026-12-29 on v915. The fit
  # reading carries the state it was taken under; this asks the page for its state now and refuses the row
  # when the two differ, naming both, instead of judging a box from one layout against pixels from another.
  # Terminal's y is 114 at every height from 260 to 390, so this guard is not a correction to the label
  # verdicts already read at a size where it did not move; it is what keeps the next label, whose position
  # does depend on the height, from being judged across two layouts.
  LAYOUT_STATE_FILE="/tmp/layout-at-frames-$1-$2.json"
  if python3 "$G/bridges.py" layout-state > "$LAYOUT_STATE_FILE" 2>/dev/null && [ -s "$LAYOUT_STATE_FILE" ]; then
    LAYOUT_VERDICT=$(python3 "$G/bridges.py" layout-diff "ev/fit-$1-$2.json" "$LAYOUT_STATE_FILE" 2>&1 || true)
  else
    LAYOUT_VERDICT="DIFFERENT: the page did not answer the layout-state bridge, so whether these frames would be taken in the layout the reading describes was not established"
  fi
  echo "  layout at the frames: $LAYOUT_VERDICT"
  case "$LAYOUT_VERDICT" in
    same:*) : ;;
    *)
      echo "  NOT MEASURED: at $1 in the $2 theme no contrast row was judged: $LAYOUT_VERDICT"
      python3 "$G/bridges.py" labels-release >/dev/null 2>&1 || true
      return 0 ;;
  esac
  # THE COUNT COMES FROM THE GLASS. A headless Chrome once said this shell composites the desktop in one
  # layer, and that was a delta read as a tree; the compositor inside the app is the only one whose answer
  # counts. One devtools call, printed with the row, and a tree that never arrives is a NOT MEASURED line
  # rather than a zero - zero layers and "the domain never answered" must not read the same.
  LAYERS_OUT=$(python3 "$G/bridges.py" layers 2>&1 || true)
  echo "  layers: $(printf '%s' "$LAYERS_OUT" | tail -1)"
  for i in 1 2 3 4 5; do
    f="ev/lit-$1-$2-$i.png"
    python3 "$G/bridges.py" shot "$f" >/dev/null 2>&1 || true
    LITS+=("$f"); sleep 0.3
  done
  # THE LABELS COME OFF HERE, AFTER THE PAINTED FRAMES AND BEFORE THE WALLPAPER ONES. Until 2026-12-14 this
  # call sat before both loops, so ev/lit-*.png was captured with the labels already hidden: the reader was
  # handed a label-free frame as "the labels painted" and a painted frame as "the wallpaper behind them", and
  # the glyph-core mask could never find a glyph. Measured on run 49296987896's own frames: the lit frame's
  # brightest pixel in the Notes box is luminance 0.171 and the bare frame's is 0.790 - the glyph is in the
  # frame named bare. The names were right; the order was not.
  python3 "$G/bridges.py" labels-off >/dev/null 2>&1 || true
  for i in 1 2 3 4 5; do
    f="ev/bare-$1-$2-$i.png"
    python3 "$G/bridges.py" shot "$f" >/dev/null 2>&1 || true
    BARES+=("$f"); sleep 0.3
  done
  # The scrim is a dispatch input and off by default; when it is on, it is on for every capture in this
  # viewport and theme, so a frame either has it or does not. It is reported by name so the pair of frames
  # cannot be told apart only by memory.
  case "${SCRIM:-}" in ''|0|false|False|FALSE) echo "  scrim: off";; *) echo "  scrim: $(python3 "$G/bridges.py" scrim-on 2>&1 || echo 'the bridge did not answer, so the scrim was not applied')";; esac
  python3 "$G/bridges.py" labels-flat >/dev/null 2>&1 || true
  for i in 1 2 3 4 5; do
    f="ev/flat-$1-$2-$i.png"
    python3 "$G/bridges.py" shot "$f" >/dev/null 2>&1 || true
    FLATS+=("$f"); sleep 0.3
  done
  python3 "$G/bridges.py" labels-on >/dev/null 2>&1 || true
  # The ink stays held until the last frame of the block: the flat row needs the shadow off for five frames, and
  # a re-ink between them would put it back.
  echo "  ink: $(python3 "$G/bridges.py" labels-release 2>&1 || echo 'the bridge did not answer, so the page was left holding its ink')"
  RC=""
  # Off unless a person asks for it, and "false" from a dispatch input is off, not on: an env var that
  # is merely present is not an instruction, which is how this row recorded its own baseline before.
  case "${RECORD_CONTRAST:-}" in ''|0|false|False|FALSE) ;; *) RC="--record" ;; esac
  # A recording run has to say why: contrast.py refuses --record with no reason, so this passes the one the
  # dispatch supplied. Empty means the recorder refuses and the run says so, which is the intended outcome.
  # The reason travels in the environment, never on the command line. Run 49250271705 built it as
  # "--reason $RECORD_REASON" and the shell split the sentence at every space, so contrast.py received
  # --reason "the" and four stray words, died with "unrecognized arguments" on all eight rows, and every
  # row reported NOT MEASURED: three recording runs that measured nothing, from a quoting mistake. An
  # environment value cannot be word-split, and contrast.py already reads this variable.
  # A recording run that cannot say why is refused by contrast.py, and that refusal used to arrive here as
  # "a tile label's contrast regressed against the baseline": run 49391913544 on 2026-12-14 printed exactly
  # that for a recording that recorded nothing, stopped the gate after the first block, and left three blocks
  # that never ran looking like three that passed. Say it here instead, once per block, as what it is.
  if [ -n "$RC" ] && [ -z "${RECORD_REASON:-}" ]; then
    echo "  COULD-NOT-RUN: this run asked to record the contrast baseline and gave no reason, so nothing was"
    echo "               recorded at $1 in the $2 theme and no label was judged. A recorder that cannot say why"
    echo "               it is moving the baseline is refused; re-dispatch with record_reason."
    NM=1
    return 0
  fi
  export CONTRAST_RECORD_REASON="${RECORD_REASON:-}"
  RM=""
  case "${RECORD_MISSING:-}" in ''|0|false|False|FALSE) ;; *) RM="--record-missing" ;; esac
  # Captured, not piped bare. contrast.py exits 3 when a label has no committed baseline, and through
  # pipefail under `set -e` that ended run 48953437717 at this line: the COULD-NOT-RUN was printed and the
  # script died on it, taking the performance bridge, the camera row, the bars row and the full-launcher row
  # with it. A could-not-run is a row's answer, not the end of the gate.
  CRC=0
  CONTRAST_OUT=$(python3 "$G/contrast.py" --labels "ev/fit-$1-$2.json" --bare "${BARES[@]}" \
    --lit "${LITS[@]}" --flat "${FLATS[@]}" --image "${RUNNER_IMAGE:-}" \
    --baseline "$G/contrast-baseline.json" --where "$1/$2" --guest "${GUEST:-}" --backdrop "${BACKDROP:-fill}" \
    --wall "${WALL_ID:-}" \
    --panel-width "${PANEL_WIDTH_PX:-0}" $RM $RC 2>&1) || CRC=$?
  printf '%s\n' "$CONTRAST_OUT" | sed 's/^/  /'

  # Hand the canvas back to the page, so the next theme's wallpaper check reads the real wall rather than the
  # fill this capture used.
  python3 "$G/bridges.py" wall-live >/dev/null 2>&1 || true
  if [ -n "$RC$RM" ]; then
    # A RECORDING THAT PRINTED NOTHING IS NOT A RECORDING. On 2026-12-14 contrast.py's main() returned before
    # it parsed its arguments - a bad edit had moved the parser and the whole measurement into self_test(),
    # after its return - so it printed nothing, wrote nothing, and exited 0. This branch then copied the
    # committed baseline into ev/ and announced it as this run's recording: two runs produced artifacts
    # byte-identical to a file recorded hours earlier, and both were read as fresh fill measurements.
    if [ -z "${CONTRAST_OUT:-}" ]; then
      echo "  NOT MEASURED: contrast.py printed nothing at all for $1/$2, so nothing was recorded and any"
      echo "               baseline in the artifact is whatever was already in the tree. A recorder that says"
      echo "               nothing is not a recorder that agreed."
    else
      cp "$G/contrast-baseline.json" "ev/contrast-baseline.json" 2>/dev/null || true
      echo "  this run recorded baselines: ev/contrast-baseline.json in the artifact is the file to commit"
    fi
  fi
  # An invocation the probe does not accept is not "the contrast was not measured": nothing ran, and a
  # row that says NOT MEASURED for it hides a harness defect behind a measurement that was never tried.
  # This is the tell from 49250271705, and it says which word the probe refused.
  if printf '%s' "$CONTRAST_OUT" | grep -qE 'unrecognized arguments|usage: contrast\.py'; then
    echo "  COULD-NOT-RUN: contrast.py refused the arguments this gate passed it, so no label was read at"
    echo "  $1 in the $2 theme. The probe never started; this is not a contrast result either way:"
    printf '%s\n' "$CONTRAST_OUT" | grep -m1 -E 'unrecognized arguments|usage: contrast\.py' | sed 's/^/    /'
    NM=1
    return 0
  fi
  if [ "$CRC" -eq 3 ] || [ "$CRC" -eq 2 ]; then
    # Could not be measured is not a failure and it is not a pass: the repo spells it 3, and the row
    # says so and lets the run end as COULD-NOT-RUN instead of turning the whole gate red on a probe
    # that wrote nothing. (2 is still accepted here so an older contrast.py in a payload is not
    # silently read as a regression.)
    echo "  NOT MEASURED: at $1 in the $2 theme the label contrast was not measured (probe exit $CRC)"
    NM=1
    return 0
  fi
  if [ "$CRC" -ne 0 ]; then
    echo "FAIL: at $1 in the $2 theme a tile label's contrast regressed against the baseline"
    exit 1
  fi
}


check_fit() {  # check_fit <label> <reading file>: the grid has to fit this phone
  # The launcher is built by the page's own JS after its splash clears, so a probe fired the
  # instant a layout line appears can land while the desktop is still covered: on run
  # 47958036380 the probe ran between two "open hide" lines and found no #homegrid at all.
  # Absence on the first try is not a result, so ask again for up to 20s and judge only a
  # reading that found the grid. A page that never builds one still fails, on the last read.
  local i t0
  FIT=""
  t0=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")
  for i in $(seq 1 10); do
# no-fail: a retry loop that breaks on the page's own gridFound:true and prints its attempt count; the row that reads it refuses when it never arrived
    FIT=$(python3 "$(dirname "$0")/bridges.py" fit 2>/dev/null || true)
    case "$FIT" in *'"gridFound":true'*) break ;; esac
    sleep 2
  done
  # The wait is printed, not just used: a launcher that took 8s to be built and one that was
  # never built must be distinguishable in the log afterwards, not only at the moment.
  echo "  grid found on attempt $i of 10 after $(awk -v a="${t0:-0}" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", b-a}')s" 
  echo "  fit at $1: ${FIT:-no answer}"
  # Only the object is written, the same rule evidence() follows. bridges.py prints how long the app
  # took to appear before the reading, fit.py scans lines for the object, and dock-compare.py
  # json.load()s the whole file and refuses anything else. Run 48537072484 wrote the chatter into
  # ev/fit-native.json because the app had just been restarted, and six minutes later dock-compare.py
  # said "could not read the fit reading ev/fit-native.json: Expecting value: line 1 column 1 (char 0)"
  # - a row red for a line the probe printed, not for anything about the page.
  FIT_JSON=$(printf '%s\n' "$FIT" | grep -m1 '^{.*}$' || true)
  if [ -z "$FIT_JSON" ]; then
    verdict_could_not_run "the fit probe at $1 returned no JSON reading, so nothing was measured; what arrived was: $(printf '%s' "$FIT" | head -3 | tr '\n' '|')"
  fi
  printf '%s' "$FIT_JSON" > "$2"
  # The verdict is captured, never piped bare: `fit.py | sed` returns fit.py's status through pipefail,
  # and under `set -e` that ended the script on the very run the row existed to report - the FAIL sentence
  # below was never reached, so a grid that did not fit died with a bare exit instead of saying so.
  FIT_RC=0
  FIT_VERDICT=$(printf '%s' "$FIT_JSON" | python3 "$(dirname "$0")/fit.py" 2>&1) || FIT_RC=$?
  printf '%s\n' "$FIT_VERDICT" | sed 's/^/  /'
  # 3 is the judge saying it cannot answer this reading, not the page failing: same passthrough as
  # the theme judge above, so a probe that could not confirm its own scroll is not reported as a
  # launcher that does not fit.
  if [ "$FIT_RC" -eq 3 ]; then
    verdict_could_not_run "the fit judge at $1 refused to answer rather than answer false: $(printf '%s' "$FIT_VERDICT" | tr '\n' ' ')"
  fi
  if [ "$FIT_RC" -ne 0 ]; then
    echo "FAIL: at $1 the launcher grid does not fit the phone: ${FIT_JSON}"
    exit 1
  fi

}
# Before any emulator time: prove the version check fails when it should.
# ORION 0.4.9 published with a version line that said the update check failed
# and this gate passed it, so the check is tested with that exact line planted.
bash "$(dirname "$0")/version-check-test.sh"
# And the fit judge, for the same reason: on 2026-12-15 it answered "the last tile cannot be brought
# into view" from a rect it had read before the scroll landed, while its own numbers said the last row
# was reachable. A judge that has only ever been seen to pass has not been tested, and one that answers
# false on its own arithmetic is worse than one that says nothing: fit-test.sh makes that reading refuse
# and makes each neighbouring reading fail for its own reason.
bash "$(dirname "$0")/fit-test.sh"

# `|| true` because `ls` exits 2 when nothing matched, and under pipefail that killed this step before
# it could say there was no APK to install - the line beneath exists to say exactly that.
# no-fail: ls exits 2 when nothing matched, and the line below fails the run saying there is no APK to install
APK=$(ls ORION-Android-*.apk 2>/dev/null | head -1 || true)
test -n "$APK" || verdict_fail "no ORION-Android-*.apk in $(pwd), so there is nothing to install and nothing below is about the app"
echo "installing $APK"
adb install -r "$APK"
# The launcher is built by the page, and a profile that has run the app before is not a
# new user: the shell found that buildHomeGrid can run before desktop() wipes #desktop
# with innerHTML, which on a stored-state profile happens to be safe and on a clean one
# throws the grid away. So the gate measures a first run, and says so.
echo "--- clearing the app's data so this is a first run"
adb shell pm clear com.aethon.orion 2>&1 | sed 's/^/  pm clear: /' || true
# This app declares no notification permission and posts nothing, by the owner's rule of
# 2026-12-11: no program of ours appears in the notification shade (see MainActivity.notifyOs,
# which logs "notification suppressed" and posts nothing). So there is no notification dialog
# to answer, and the pm grant for POST_NOTIFICATIONS that used to sit here could only ever fail
# silently - a permission the manifest does not declare cannot be granted. Removed 2026-12-12.
adb shell appops set com.aethon.orion REQUEST_INSTALL_PACKAGES allow >/dev/null 2>&1 || true

# The device has to have bars to measure before anything is asked to reserve them. Without a cutout
# the honest top inset is zero, and a zero proves nothing either way; without gesture navigation the
# bottom is the same. Both are set before the first launch, so the app's own insets line reflects
# them, and the count is printed so a device with no cutout cannot pass silently.
# The tall cutout overlay is a FIXTURE, not a defect and not a mistake: the inset rows need a non-zero
# top inset to have anything to prove, and a device with no cutout cannot show one. It also narrows the
# page in landscape - the notch reports as a left inset of 126 px, so a 684 CSS px page becomes 636 -
# and on 10 Dec that made the layout row fail a page that had drawn its desktop grid: the instrument
# reading the consequence of its own fixture as a verdict on the app. Do not "fix" that by turning this
# overlay off. The layout verdict is taken from the page's own mode= field (see the width check below),
# and the inset coverage this overlay enables is the reason it is here.
for ov in com.android.internal.display.cutout.emulation.tall com.android.internal.systemui.navbar.gestural; do
  adb shell cmd overlay enable "$ov" >/dev/null 2>&1 || echo "NOTE: could not enable $ov"
done
sleep 2
echo "--- bars on this device: $(adb shell cmd overlay list 2>/dev/null | grep -c '\[x\].*cutout.emulation') cutout overlay(s), navigation mode $(adb shell settings get secure navigation_mode 2>/dev/null | tr -d '\r')"

adb shell am start -W -n com.aethon.orion/.MainActivity | tail -5
# How long the launcher takes to appear on a clean install, sampled without touching the
# grid: one reading at each of 1, 2, 4 and 8 seconds after the start.
echo "--- the launcher appearing on a clean install"
T=0
for STEP in 1 1 2 4; do
  sleep "$STEP"
  T=$((T + STEP))
# no-fail: a retry loop printed as ${R:-no answer}; the row that reads the grid refuses when it never arrived
  R=$(python3 "$(dirname "$0")/bridges.py" gridtiles 2>/dev/null || true)
  echo "  at ${T}s: ${R:-no answer}"
done
sleep 25

adb shell wm size
adb shell wm density
adb shell dumpsys window | grep -iE "mCurrentFocus|mFocusedApp" | head -3 || true

adb shell screencap -p /sdcard/orion-1.png
adb pull /sdcard/orion-1.png ev/orion-1-launch.png

echo "--- app log"
adb logcat -d -s ORION:I | tail -40
# Where the app looks for its releases, captured while the boot line is still in the buffer. It is printed once
# per launch and the buffer is cleared at every size, so the version row far below cannot find it: on
# 48944573132 it reported "no release list URL" about an app that had printed one six minutes earlier.
# no-fail: printed as ${LIST_URL:-not printed} and handed to version-check.sh, which refuses when it is empty
LIST_URL=$(adb logcat -d -s ORION:I 2>/dev/null | grep -o 'release list: https\?://[^ ]*' | head -1 | sed 's/^release list: //' || true)
echo "--- the app's release list, from its boot line: ${LIST_URL:-not printed}"

# The probe is a JS round trip on a page that may still be loading, and on a cold emulator it has
# come back empty. Read it until it answers rather than failing on one slow sample.
# One reading is not the state. On run 48453548883 the page logged 684 -> 412 -> 684 inside five
# seconds (a configuration change in the middle), this row judged the middle line and called a desktop
# layout a phone column. So the row reads until the app has been quiet: the same layout line twice, two
# seconds apart. If it never settles, the row says it could not measure the width and names the
# readings, because a wobbling page is not a verdict about the app either way.
settled_layout() {  # five samples two seconds apart; the LAST two decide, never the first two
  local i cur prev="" n=0
  : > /tmp/orion-layout-samples.txt
  for i in $(seq 1 5); do
    cur=$(layout_line)
    n=$((n+1))
    printf '%s\n' "${cur:-none}" >> /tmp/orion-layout-samples.txt
    prev=$cur
    sleep 2
  done
  LAYOUT_SAMPLES=$n
  printf '%s' "$cur"
}
L=$(wait_layout)
echo "layout: ${L:-not measured}"
[ -n "$L" ] || verdict_fail "the app never reported its layout"
LAYOUT_SAMPLES=0
SETTLED=yes
LAST=$(settled_layout)
# no-fail: used only through the -z test on the next line, which sets SETTLED=no
PREV=$(tail -2 /tmp/orion-layout-samples.txt 2>/dev/null | head -1 || true)
# no-fail: used only through the -z test on the next line, which sets SETTLED=no
LASTS=$(sed -n '$p' /tmp/orion-layout-samples.txt 2>/dev/null || true)
if [ -z "$LASTS" ] || [ "$LASTS" = none ] || [ "$PREV" != "$LASTS" ]; then SETTLED=no; fi
L=$LAST
if [ "$SETTLED" = no ]; then
  echo "  the layout never settled across ${LAYOUT_SAMPLES} samples two seconds apart - the last two were:"
  printf '    %s\n    %s\n' "${PREV:-none}" "${LASTS:-none}"
  echo "NOT MEASURED: the page's width was not read as one value, because the app kept re-laying out while this row read it, so whether it is a desktop layout was not measured"
  NM=1
else
echo "layout settled: ${L} (judged on the last two of ${LAYOUT_SAMPLES} samples, two seconds apart)"
W=$(lf "$L" w); SW=$(lf "$L" sw); H=$(lf "$L" h); SH=$(lf "$L" sh); UA=$(lf "$L" ua)
echo "page: ${W}x${H} CSS px, content wants ${SW} px wide, user agent ${UA:-none}"
# The verdict is the page's own word, not a number this gate computes. The shell switches to its
# desktop grid at min-width:561px and to its phone launcher at max-width:560px, and it prints which
# one it drew in mode= on its layout line. (It also prints what=desktop, but that word is set at every
# boot at every width and says only that the desktop screen is up - it is not a layout verdict, and this
# row read it as one until 12 December.) On 10 Dec this row failed a page that had drawn the
# desktop grid at 636 CSS px, because the constant here said the phone branch ran to 640 and below -
# a number that was never the layout switch (640 styles the dock's compact rows and the installer's
# side panel). A constant that second-guesses the page goes wrong the next time the breakpoint moves,
# so the row takes the page's word and prints the width beside it as a reading, never as the verdict.
MODE=$(mode_word)
echo "--- the shell says which layout it drew: mode=${MODE:-nothing} (its own up line, not a number this gate chose)"
# Which requirement this row is about is decided by the orientation the device is actually in, not by the
# one it had while the app locked itself sideways. Until 12 December the activity declared sensorLandscape,
# so the native screen was always a desktop width and this row judged the desktop grid there. The owner had
# that lock removed (dc7f143ee: upright for the phone, sideways for the desktop), so on a phone-shaped device
# the native screen is now upright - and on run 48940065436's second attempt this row failed a page that had
# done exactly what he asked for: "the page is 412x684, which is portrait; the requirement is landscape at a
# desktop width". Demanding landscape at a portrait display is not a requirement about ORION, it is a
# requirement that the app ignore the device. So: sideways, judge the desktop layout as before; upright, say
# so and leave the desktop proof to the sizes below that ask for it by name (844x390, 800x360), which set the
# size rather than hoping for it. The upright case is not a pass - this row prints no desktop PASS - and it is
# not NOT MEASURED either, because the desktop requirement is measured in this same run, a few rows down.
if [ "$H" -ge "$W" ]; then
  echo "  the display is upright at ${W}x${H} CSS px, so there is no desktop width at this size to judge"
  echo "  the desktop layout is judged at 844x390 and 800x360 below, and the phone layout at 360x800 and 390x844 above: nothing is skipped, the proof moves to the size that asks for it"
  echo "  what the shell drew at this phone width: mode=${MODE:-nothing} (a reading here, judged at those sizes where the logcat is cleared first)"
else
case "$MODE" in
  desktop) echo "PASS: the shell drew its desktop grid (mode=desktop) at ${W:-unknown} CSS px" ;;
  '') verdict_fail "the layout line carries no mode= field (${L}), so which layout the shell drew at a desktop width was not printed. what= is not used as a fallback: it reads desktop at every width" ;;
  *) verdict_fail "the shell drew its ${MODE} layout at ${W}x${H} CSS px, and at a desktop width the requirement is the desktop grid" ;;
esac
if [ "$W" -gt 2000 ]; then
  echo "FAIL: the page reports ${W} CSS px, which is not a width this emulator can produce; the reading is wrong"
  exit 1
fi
if [ "$SW" -gt $((W + 1)) ]; then
  echo "FAIL: the page scrolls sideways: content is $SW px wide in a $W px viewport"
  exit 1
fi
# The user agent is printed and not judged: the requirement is a desktop layout at desktop size, and
# that is a question about the width the page lays out at, which is asserted above. A phone user
# agent is not a failure by itself, and asserting one was part of the old phone-app requirement.
echo "user agent: ${UA:-none}"
echo "PASS: desktop layout at ${W}x${H} CSS px, content fits at ${SW} px, no sideways scroll"
fi
fi

# --- what guest these readings come from ----------------------------------------------------------
# The sdk, the total RAM the guest reports, and its flavour. contrast.py records this beside the ratios and
# refuses to judge a reading from a different guest: on 2026-12-14 the harness retried one gate on a 6144 MB
# guest after a 4096 MB one and the same labels at the same viewport and theme moved by 2.04, which reads as
# a regression and is not one. It is derived here, once, before the first contrast row - it used to be
# derived in the landscape row, which meant every row above it recorded no guest at all and the baseline
# said "unknown" for exactly the readings a person would compare first.
if [ -z "${GUEST:-}" ]; then
  g_sdk=$(adb shell getprop ro.build.version.sdk 2>/dev/null | tr -d '\r')
  g_mem=$(adb shell cat /proc/meminfo 2>/dev/null | awk '/MemTotal/{printf "%d", $2/1024}')
  g_flavor=$(adb shell getprop ro.build.flavor 2>/dev/null | tr -d '\r')
  if [ -n "$g_sdk" ] && [ -n "$g_mem" ] && [ -n "$g_flavor" ]; then
    GUEST="sdk$g_sdk mem${g_mem}MB $g_flavor"
    echo "  guest: $GUEST"
  else
    # Not a made-up identity and not a partial one: a guest string that reads the same on two different
    # machines is worse than none, because contrast.py would then judge across them without a word.
    echo "  COULD-NOT-RUN: the guest identity was not readable (sdk='${g_sdk}' mem='${g_mem}' flavour='${g_flavor}'), so"
    echo "  these readings record no guest and a later run cannot say whether it was measured on the same machine."
  fi
fi

# --- portrait at the two phone sizes he named ----------------------------------------------------
# The user named 360x800 and 390x844 himself. A portrait leg used to run here and was replaced by the
# landscape sizes above without the names being updated; the sizes he asked about then went unmeasured
# while a landscape row passed at sizes nobody asked about, and the dock comparison below lost the two
# readings that show a phone with less room. So the portrait leg is back, at the two sizes he named,
# and each element inside it - the layout the shell drew, the dock, the status bar, the navigation
# bar - is judged on its own line. Every one of them says NOT MEASURED in words when it cannot be
# read: a size the device did not take, a page that printed no layout line, a line with no mode= field,
# a probe that found no dock, a device that reports no bar to reserve. None of those is a
# pass, and no element's line speaks for another's.
#
# Written as a loop and not a function on purpose: a function defined here becomes the name every bare
# exit below it is attributed to, and tools/ci/lint-gate-rows.py keys that debt by function name - a
# new name would read as new bare exits in rows that did not change.
PORTRAIT_BAD=""
PORTRAIT_WHY=""
# What the APK itself says about orientation, read once, before the first size is touched. The activity can
# lock itself sideways, and then no instrument can produce the layout these rows are about: the app turns the
# screen itself. On 12 December (runs 48935227699, 48937229160) this row asked for 360x800, the device took the
# override, the emulator logged "Failed to find ColorBuffer" as the display rotated, and the row died nine
# seconds later with no line of its own - which read as a broken renderer. The activity declares
# sensorLandscape (commit 72a71fcd3), so the page laid out at 800x360 and there was never a portrait line to
# judge. The read is aapt2's, the same one insets.sh makes for the landscape requirement, in one tool.
MANIFEST_ORIENTATION=""; MANIFEST_ORIENTATION_RC=0
MANIFEST_ORIENTATION=$(python3 "$(dirname "$0")/manifest-orientation.py" --apk "$APK" 2>&1) || MANIFEST_ORIENTATION_RC=$?
echo "--- the built manifest's orientation: ${MANIFEST_ORIENTATION:-not read}"
for PSIZE in 360x800 390x844; do
  PW=${PSIZE%x*}; PH=${PSIZE#*x}
  echo "--- portrait at $PSIZE: the layout, the dock, the status bar and the navigation bar"
  # What the device was running before this row touched it. Captured here because the fit rows below
  # capture it later, after this row has already changed the size.
  if [ -z "${P_BASE_SIZE:-}" ]; then
    P_BASE_SIZE=$(adb shell wm size 2>/dev/null | sed 's/.*: //' | tr -d '\r') || true
    P_BASE_DENSITY=$(adb shell wm density 2>/dev/null | sed 's/.*: //' | tr -d '\r') || true
  fi
  adb shell wm size "$PSIZE" >/dev/null 2>&1 || true
  adb shell wm density 160 >/dev/null 2>&1 || true
  adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
  # The override is read back: a wm size the device refused would leave every reading below describing
  # the native screen while the row claimed to be at this size.
# no-fail: compared with the size that was asked for on the next line, which reports NOT MEASURED when the device did not take it
  APPLIED=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -o 'Override size: [0-9]*x[0-9]*' | cut -d' ' -f3 | tail -1 || true)
  if [ -z "$APPLIED" ]; then
    APPLIED=$(adb shell wm size 2>/dev/null | tr -d '\r' | grep -o 'Physical size: [0-9]*x[0-9]*' | cut -d' ' -f3 | tail -1 || true)
  fi
  if [ "$APPLIED" != "$PSIZE" ]; then
    echo "  NOT MEASURED: the device did not take $PSIZE (wm size reports '${APPLIED:-nothing}'), so nothing at this size was measured"
    NM=1
    continue
  fi
  echo "  the device took $PSIZE: $(adb shell wm size 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
  # A row may only judge a portrait line. On run 48911928535 this row asked for 390x844, was handed a
  # 798x390 line (798 is 844 minus the 46 px notch inset, so the display had not finished turning) and
  # reported FAIL - indistinguishable from a real shell defect. The rule is now the measurement's, not a
  # special case: keep reading until a line arrives with h > w, and if none does say NOT MEASURED with the
  # rotation, never a pass and never a FAIL. row-verdict.py holds the rule, beside the subject rule below, so one self-test drives
  # both and the two cannot drift apart.
  PL=""; PV_RC=3; PV_OUT=""
  for P_TRY in 1 2 3 4; do
    # The first attempt takes the existing bounded wait. The later ones are cheap re-reads with a short
    # pause, because a display that is turning needs a second, not another 75-second wait: five attempts of
    # wait_layout would have been six minutes per size.
    if [ "$P_TRY" = 1 ]; then PL=$(wait_layout); else sleep 3; PL=$(layout_line); fi
    # The verdict is captured, not run bare: under set -e a command substitution that exits 3 ends the whole
    # script with 3 and prints nothing, which is exactly how this row died on 48937229160 - nine seconds after
    # the override, with no line saying what it saw. A refusal raised in a subshell is not a refusal until the
    # row has read it, so rc is taken with `|| rc=$?` and every non-zero verdict is printed below.
    PV_RC=0
    PV_OUT=$(python3 "$(dirname "$0")/row-verdict.py" line --size "$PSIZE" --layout "$PL" --rotation "$(rotation_word)" 2>&1) || PV_RC=$?
    [ "$PV_RC" = 0 ] && break
    echo "  attempt $P_TRY at $PSIZE: $(printf '%s' "$PV_OUT" | head -1)"
    sleep 3
  done
  if [ "$PV_RC" != 0 ]; then
    # A row that could not measure sets NM, so the run cannot call itself green on a size nothing was judged
    # at. The verdict at the end of this file turns NM into exit 3, which is a different sentence from a pass.
    echo "  $(printf '%s' "$PV_OUT" | head -1)"
    echo "  what the row saw: last layout line ${PL:-none}; the display's rotation $(rotation_word); the app's pid $(subject_pid)"
    # Which of the two things happened, and they are not the same sentence. The screen may still have been
    # turning, which is the harness and stays NOT MEASURED. Or the app cannot draw upright at any size because
    # its own manifest locks the activity sideways - a fact about the build, one line a person can act on, and
    # reporting it as NOT MEASURED would send the reader to the emulator, which is where four runs of this row
    # sent this lane. The layout line has to have arrived for the second reading: a page that never drew at all
    # is the instrument or the page, whatever the manifest says.
    case "${MANIFEST_ORIENTATION_RC}:${MANIFEST_ORIENTATION}" in
      0:*landscape-forced*)
        if [ -n "$PL" ]; then
          echo "  FAIL: at $PSIZE the page laid out $(lf "$PL" w)x$(lf "$PL" h) and the built manifest declares $(printf '%s' "$MANIFEST_ORIENTATION" | awk '{print $2" ("$1")"}'), which locks the activity sideways. A phone held upright gets a sideways desktop, so the phone layout this row is about cannot be drawn at either size he named. The declaration is android:screenOrientation in orion-android-src/app/src/main/AndroidManifest.xml"
          PORTRAIT_BAD=yes
          PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE laid out $(lf "$PL" w)x$(lf "$PL" h) because the activity is locked landscape"
          continue
        fi
        echo "  the manifest locks the activity landscape, but no layout line arrived at all at $PSIZE: the page did not draw, so nothing at this size was measured and the lock is not why"
        NM=1; continue ;;
      0:*)
        echo "  the manifest's orientation allows portrait, so a landscape reading here is the display and not the app: nothing at this size was judged"
        NM=1; continue ;;
      *)
        echo "  $(printf '%s' "$MANIFEST_ORIENTATION" | head -1)"
        echo "  NOT MEASURED: the built manifest's orientation could not be read, so whether the app refuses a portrait screen was not measured either, and a landscape reading here cannot be attributed"
        NM=1; continue ;;
    esac
  fi
  echo "  layout: $PL"
  LW=$(lf "$PL" w); LH=$(lf "$PL" h)
  echo "  $(printf '%s' "$PV_OUT" | head -1)"
  # The shell prints which layout it drew, in a field that can be false: mode= comes from its own
  # matchMedia('(min-width:561px)'), so mode=phone at a phone width is a fact that could have been
  # mode=desktop. The what= word this row used to read could not be false - index.html calls
  # appUpMark('desktop') on every boot at every width, so what=desktop means "the desktop screen is up",
  # not "the desktop layout was drawn", and it is printed at 1440 and at 360 alike. That made this row
  # fail a shell that was drawing its phone layout correctly, and it cost ORION two runs. A row whose
  # subject cannot be false is not a row.
  MODE=$(mode_word)
  case "$MODE" in
    '') echo "  FAIL: the shell printed no mode= word at $PSIZE, so which layout it drew was not printed. what= is not used as a fallback: it reads desktop at every width, so it cannot tell a phone layout from a desktop one"
        PORTRAIT_BAD=yes
        PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE printed no mode= field" ;;
    desktop)
      echo "  FAIL: the shell drew its desktop grid at ${LW} CSS px on a ${PW}x${PH} portrait screen; its own breakpoint puts the phone layout at 560 px and below"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE drew the desktop grid at ${LW} CSS px" ;;
    phone) echo "  PASS: the shell drew its phone layout (mode=phone) at ${LW} CSS px, which is what a phone width asks for" ;;
    *) echo "  FAIL: the shell printed mode=${MODE} at $PSIZE, which is neither phone nor desktop"
       PORTRAIT_BAD=yes
       PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE printed mode=${MODE}" ;;
  esac
  # The bars, from the app's own line: what the platform reported, and what the wrapper reserved for
  # it. A device that reports nothing to reserve is NOT MEASURED, never a pass, and a reservation
  # smaller than the inset the platform reported is a real failure.
  INLINE=$(adb logcat -d 2>/dev/null | grep 'insets status=' | tail -1 || true)
  PT=""; PB=""; ST=""; CT=""; GS=""; NB=""
  if [ -z "$INLINE" ]; then
    echo "  NOT MEASURED: the app logged no 'insets status=' line at $PSIZE, so the status bar and the navigation bar were not measured at this size"
    NM=1
  else
    echo "  the app's insets line: $INLINE"
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    PT=$(printf '%s' "$INLINE" | grep -oE 'padTop=[0-9]+' | cut -d= -f2 || true)
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    PB=$(printf '%s' "$INLINE" | grep -oE 'padBottom=[0-9]+' | cut -d= -f2 || true)
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    ST=$(printf '%s' "$INLINE" | grep -oE 'statusTop=[0-9]+' | cut -d= -f2 || true)
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    CT=$(printf '%s' "$INLINE" | grep -oE 'cutoutTop=[0-9]+' | cut -d= -f2 || true)
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    GS=$(printf '%s' "$INLINE" | grep -oE 'gesture=[0-9]+' | cut -d= -f2 || true)
# no-fail: the case below tests all six inset numbers together and empties PT when any is missing, which is what the row refuses on
    NB=$(printf '%s' "$INLINE" | grep -oE 'navBottom=[0-9]+' | cut -d= -f2 || true)
    case "$PT$PB$ST$CT$GS$NB" in
      ''|*[!0-9]*)
        echo "  NOT MEASURED: the app's insets line at $PSIZE does not carry all six numbers this row reads (padTop padBottom statusTop cutoutTop gesture navBottom), so the bars were not measured at this size"
        PT="" ;;
    esac
  fi
  if [ -n "$PT" ]; then
    TOPWANT=$ST; if [ "$CT" -gt "$TOPWANT" ]; then TOPWANT=$CT; fi
    BOTWANT=$NB; if [ "$GS" -gt "$BOTWANT" ]; then BOTWANT=$GS; fi
    if [ "$TOPWANT" -le 0 ]; then
      # NOT APPLICABLE, not could-not-run: the requirement is that nothing is drawn under the bars, and
      # an app that hides both bars itself has nothing to draw under. The evidence is printed so a reader
      # can see the row was considered rather than dropped. What the requirement keeps is the reachability
      # row below, which still runs.
      echo "  NOT APPLICABLE: at $PSIZE there is no status bar to reserve (statusTop=$ST cutoutTop=$CT) because the app hides it itself - its own line reads status=false nav=false and MainActivity.goFullScreen() hides both with BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE, the owner's decision of 12 December that ORION runs immersive. Nothing can be drawn under a bar that is not shown; the reachability row below still runs"
    elif [ "$PT" -ge "$TOPWANT" ]; then
      echo "  PASS: the status bar area is reserved at $PSIZE: the platform reported ${TOPWANT} px at the top and the wrapper padded ${PT} px"
    else
      echo "  FAIL: at $PSIZE the platform reported ${TOPWANT} px of status bar or cutout at the top and the wrapper padded only ${PT} px, so the page is drawn under it"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE reserved ${PT} px at the top against ${TOPWANT} px reported"
    fi
    if [ "$BOTWANT" -le 0 ]; then
      echo "  NOT APPLICABLE: at $PSIZE there is no navigation or gesture bar to reserve (navBottom=$NB gesture=$GS) because the app hides both itself, the same immersive decision as the top. Nothing is clipped by a bar that is not shown; the swipe row below still proves the bars stay reachable"
    elif [ "$PB" -ge "$BOTWANT" ]; then
      echo "  PASS: the navigation bar area is reserved at $PSIZE: the platform reported ${BOTWANT} px at the bottom and the wrapper padded ${PB} px"
    else
      echo "  FAIL: at $PSIZE the platform reported ${BOTWANT} px of navigation or gesture bar at the bottom and the wrapper padded only ${PB} px, so the page is clipped by it"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE reserved ${PB} px at the bottom against ${BOTWANT} px reported"
    fi
  fi
  # Said once, in the log and not only beside the row, because the person reading a green run is the one who
  # needs to know what it did not check. A comment is for the next editor; this line is for whoever wonders why
  # two rows say NOT APPLICABLE.
  if [ -n "$PT" ] && [ "$TOPWANT" -le 0 ] && [ "$BOTWANT" -le 0 ]; then
    echo "  NOTE: the page's own reservation is inert on this app and matters on the browser and the desktop app, so no page change will turn these rows green - what turns green is the grading of a row that had nothing to measure"
  fi
  # The other half of the pair: the platform reported bars, so the PAGE must have reserved them. The
  # wrapper's padding is measured above; this reads the page's own [insets] line, which is the only
  # evidence that the CSS reservation happened rather than the wrapper hiding the problem. On the
  # browser and the desktop app there is no wrapper, so this is the row that carries the requirement
  # there - and here it has teeth the moment the app stops being immersive.
  if [ -n "$PT" ] && { [ "$TOPWANT" -gt 0 ] || [ "$BOTWANT" -gt 0 ]; }; then
    PLINE=$(adb logcat -d 2>/dev/null | grep '\[insets\]' | tail -1 || true)
    PPT=$(printf '%s' "$PLINE" | grep -oE 'padTop=[0-9]+' | cut -d= -f2 || true)
    PPB=$(printf '%s' "$PLINE" | grep -oE 'padBottom=[0-9]+' | cut -d= -f2 || true)
    if [ -z "$PLINE" ]; then
      echo "  FAIL: at $PSIZE the platform reported bars (top $TOPWANT, bottom $BOTWANT) and the page printed no [insets] line at all, so nothing proves the page reserved them and it may be drawing under them"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page reported no insets while the platform reported bars"
    elif [ -z "$PPT" ] || [ -z "$PPB" ]; then
      echo "  FAIL: at $PSIZE the page's [insets] line does not carry padTop and padBottom, so what the page reserved was not read: $PLINE"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page's insets line was unreadable"
    elif [ "$PPT" -lt "$TOPWANT" ] || [ "$PPB" -lt "$BOTWANT" ]; then
      echo "  FAIL: at $PSIZE the page reserved padTop=${PPT} padBottom=${PPB} against the ${TOPWANT} and ${BOTWANT} px the platform reported, so the page is drawing under the bars even though the wrapper is not"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page reserved ${PPT}/${PPB} against ${TOPWANT}/${BOTWANT} reported"
    else
      echo "  PASS: at $PSIZE the page reserved the bars itself: padTop=${PPT} padBottom=${PPB} against ${TOPWANT} and ${BOTWANT} px reported"
    fi
  fi
  # The dock, from the same probe the native row uses, judged for this size by portrait-dock.py: a
  # hidden pin and a row that overflows are failures, and a reading with no dock in it is NOT MEASURED.
  # The reading is written to ev/fit-$PSIZE.json because the dock comparison below reads that name.
  DOCK=""; DOCK_RC=0
  for i in 1 2 3 4 5; do
# no-fail: a retry loop that breaks on the page's own dockPins and is printed with a default; the row refuses when the dock never arrived
    DOCK=$(python3 "$(dirname "$0")/bridges.py" fit 2>/dev/null || true)
    case "$DOCK" in *'"dockPins"'*) break ;; esac
    sleep 2
  done
  DOCK_JSON=$(printf '%s\n' "$DOCK" | grep -m1 '^{.*}$' || true)
  if [ -z "$DOCK_JSON" ]; then
    echo "  NOT MEASURED: the dock probe returned no JSON reading at $PSIZE, so the dock was not measured at this size"
  else
    printf '%s' "$DOCK_JSON" > "ev/fit-$PSIZE.json"
    python3 "$(dirname "$0")/portrait-dock.py" "$PSIZE" "ev/fit-$PSIZE.json" > "/tmp/portrait-dock-$PSIZE.txt" 2>&1 || DOCK_RC=$?
    sed 's/^/  /' "/tmp/portrait-dock-$PSIZE.txt"
    case "$DOCK_RC" in
      0) : ;;
      1) PORTRAIT_BAD=yes; PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE dock: see its own line above" ;;
      *) : ;;   # the judge printed its own NOT MEASURED line above: not a pass, and not a failure
    esac
  fi
done
# Back to the native screen before anything else measures it, with a fresh start: changing wm size
# under a running activity leaves it laid out for the old screen.
if [ -n "${P_BASE_SIZE:-}" ]; then adb shell wm size "$P_BASE_SIZE" >/dev/null 2>&1 || true; fi
if [ -n "${P_BASE_DENSITY:-}" ]; then adb shell wm density "$P_BASE_DENSITY" >/dev/null 2>&1 || true; fi
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
wait_layout >/dev/null || true

# --- the fit judge proves itself where the dock obviously fits -------------------
# On run 48191366258 this judge failed the 732x380 phone screen on a clipped dock pin,
# and it had never once passed on anything: every earlier run died in an earlier gate. An
# assertion that has never been seen to pass is not evidence of a defect. So the judge
# runs first at two viewports where a five-pin dock plainly fits. If it cannot pass
# there, the judge is broken, the phone verdict means nothing, and the build is not
# failed for it.
echo "--- the fit judge at viewports where the dock obviously fits"
NATIVE_SIZE=$(adb shell wm size 2>/dev/null | sed 's/.*: //' | tr -d '\r') || true
NATIVE_DENSITY=$(adb shell wm density 2>/dev/null | sed 's/.*: //' | tr -d '\r') || true
for WIDE in 1280x800 1440x900; do
  adb shell wm size "$WIDE" >/dev/null 2>&1
  adb shell wm density 160 >/dev/null 2>&1
  adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
  L=$(wait_layout)
  if [ -z "$L" ]; then
    echo "GATE BROKEN: the app reported no layout at $WIDE, so the fit judge cannot be"
    echo "             proven there. The build is not at fault."
    exit 1
  fi
  READ=""
  for i in $(seq 1 10); do
# no-fail: handed to evidence() and fit.py, which refuse with verdict_could_not_run when the reading carries no JSON
    READ=$(python3 "$(dirname "$0")/bridges.py" fit 2>/dev/null || true)
    case "$READ" in *'"gridFound":true'*) break ;; esac
    sleep 2
  done
  evidence "ev/fit-wide-$WIDE.json" "$READ" "the fit probe at the wide size"
  # The page's own viewport and inset lines at this size, beside the probe's reading of them. The
  # 1280x740 disagreement was 216 px of content with the same UA and the same nominal size, so what
  # has to be on the record is what the page was told its viewport is, not only what was asked for.
  echo "  at $WIDE, the page's own lines:"
  adb logcat -d 2>/dev/null | grep -o '\[insets\].*' | tail -2 | sed 's/^/    /' || true
  adb logcat -d 2>/dev/null | grep 'insets status=' | tail -2 | sed 's/^/    /' || true
  echo "    (the probe's own reading is in ev/fit-wide-$WIDE.json and in the lines below)"
  adb shell screencap -p "/sdcard/orion-wide-$WIDE.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/orion-wide-$WIDE.png" "ev/orion-wide-$WIDE.png" >/dev/null 2>&1 || true
  # Only the dock rule is on trial at these sizes: they exist to prove that judge, and the
  # other rules - the chevron, the fold, the labels - are judged at the phone sizes they are
  # meant for. On the first run of this control (48195851352) the whole judge ran here and
  # went red at 1280x740 on "the grid scrolls but the chevron is hidden", which says nothing
  # about the dock and hid the answer this control exists to give.
  if ! printf '%s' "$READ" | python3 "$(dirname "$0")/fit.py" > /tmp/fit-wide.txt 2>&1; then
    if grep -qiE 'dock pin|pins row|dock has no' /tmp/fit-wide.txt; then
      echo "GATE BROKEN: the dock judge fails at $WIDE, where a five-pin dock plainly fits."
      echo "             That is the judge, not the build. Its verdict there:"
      sed 's/^/    /' /tmp/fit-wide.txt
      exit 1
    fi
    echo "  note at $WIDE: other fit rules report here, not the dock - printed, not judged:"
    sed 's/^/    /' /tmp/fit-wide.txt
  fi
  echo "  PASS at $WIDE: the dock judge accepts a screen where the dock fits"
done
# Back to the screen the app will actually run on before anything is judged there.
if [ -n "$NATIVE_SIZE" ]; then adb shell wm size "$NATIVE_SIZE" >/dev/null 2>&1 || true; fi
if [ -n "$NATIVE_DENSITY" ]; then adb shell wm density "$NATIVE_DENSITY" >/dev/null 2>&1 || true; fi
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
L=$(wait_layout)
echo "  back at the native screen ($NATIVE_SIZE at $NATIVE_DENSITY dpi): ${L:-no layout line}"

# The dock at the size the app actually runs on. The 732x412 reading said the row was 223 px wide
# with Files not reachable, while ORION driving the same v338 tree in Chrome measured 708 px, so the
# numbers that could name the difference have to come from inside the app: the row's identity and
# computed style, the viewport the page was given, and the build string it reports. Printed before
# the judge so a red verdict carries its own explanation.
# no-fail: handed to evidence() and fit.py, which refuse with verdict_could_not_run when the reading carries no JSON
NAT=$(python3 "$(dirname "$0")/bridges.py" fit 2>/dev/null || true)
evidence ev/fit-native-probe.json "$NAT" "the fit probe on the native screen"
python3 - "$NAT" <<'PYNAT'
import json, sys
raw = sys.argv[1]
d = None
try:
    d = json.loads(raw)
except Exception:
    for line in reversed(raw.splitlines()):
        line = line.strip()
        if line.startswith('{'):
            try:
                d = json.loads(line)
                break
            except Exception:
                pass
if not isinstance(d, dict):
    print('  no probe reading at the native screen; what arrived was: %s' % raw[:200].replace('\n', ' | '))
    raise SystemExit(0)
print('  the page reports build %r at %sx%s CSS, dpr %s' % (d.get('pageBuild'), d.get('vw'), d.get('vh'), d.get('dpr')))
r = d.get('dockRow') or {}
print('  dock row: id=%r class=%r scrollLeft=%s scrollWidth=%s clientWidth=%s'
      % (r.get('id'), r.get('cls'), r.get('scrollLeft'), r.get('scrollWidth'), r.get('clientWidth')))
print('  dock row style: display=%s flex-wrap=%s overflow-x=%s gap=%s padding=%s'
      % (r.get('display'), r.get('flexWrap'), r.get('overflowX'), r.get('gap'), r.get('padding')))
o = d.get('dockOverflow') or {}
print('  dock overflow: scrollWidth=%s clientWidth=%s' % (o.get('sw'), o.get('cw')))
pins = d.get('dockPins') or []
print('  pins: %s' % (', '.join('%s %s' % (p.get('t'), 'visible' if p.get('visible') else 'NOT VISIBLE') for p in pins) or 'none'))
PYNAT
adb logcat -d 2>/dev/null | grep -o '\[insets\].*' | tail -1 | sed 's/^/  the page insets line: /'

check_fit "the native phone screen" ev/fit-native.json

# Planted control for the chevron rule. The chevron's opacity is animated, so the probe now
# reads it twice and judges the settled value; a settled read that always said "visible"
# would be a check that cannot fail, which is the failure this gate exists to avoid. This
# hides the chevron on a grid that scrolls, with !important so the page's own handler
# cannot bring it back, and the judge has to go red. Then the style comes off and the real
# checks run on the real page.
echo "--- the fit judge goes red on a chevron that is really hidden"
# This control used to run at whatever size the app was last left at, 732x380, where the grid
# does not scroll at all (232 px of content in a 232 px box). The judge was right to pass
# there, and the control called that a broken judge. A planted control has to plant its
# premise too: run at a size where the grid really scrolls, refuse to report unless the probe
# says it scrolls, and only then hide the chevron and require the judge to go red.
# THE PANEL THIS RUN IS DRAWING ON, read from the guest rather than assumed. contrast.py's glyph-core floor is
# a proportion of it, because a panel that gives the renderer fewer pixels to draw also gives each glyph fewer
# pixels: on 2026-12-17 the panel moved to 720x1280@280 for tile budget and every contrast row came back NOT
# MEASURED against a floor calibrated at 1080. Empty means the guest could not be read, and contrast.py then
# falls back to the scale it derives from the labels rather than to a number nobody measured.
# THE PANEL WIDTH COMES FROM THE ACTION THAT SET THE PANEL, not from a read of the guest here. The action
# applies `wm size` and writes PANEL_WIDTH_PX into the job environment, so the number the contrast floor is
# derived from is the number that was actually set, and this file does no adb read of its own.
#
# WHY THE LINE NUMBER MOVED, AND WHAT IT ACTUALLY WAS. The first version read the panel here with an adb call,
# and on 2026-12-17 that run died at this spot with "run.sh: line 1275: VR_JSON: unbound variable" twice and
# then "$1: unbound variable". Nothing explained it: the hash line proved which bytes ran, no use of VR_JSON
# is unguarded, no trap names it. The cause was the sentence below - an apostrophe inside the
# ${PANEL_WIDTH_PX:-...} default. bash quote-processes the word inside ${}, so that apostrophe opened a quote
# that only closed at the next one further down the file, and every line in between was swallowed into the
# word. That is why the line number pointed at the start of the parse unit and why the variable it named came
# from a line far below. The message says "label scale" for that reason: no apostrophe inside a ${} default.
# Proved by truncating this file at this line - with the apostrophe bash -n says "unexpected EOF while looking
# for matching '", without it bash -n is clean at the same truncation.
PANEL_WIDTH_PX="${PANEL_WIDTH_PX:-}"
# The value used is printed, not the fact that one might have been meant: a floor that says "derived from
# the label scale" when it was supposed to be told the width is a report that does not know what it did.
if [ -n "$PANEL_WIDTH_PX" ]; then
  echo "--- panel width for the contrast floor: ${PANEL_WIDTH_PX} px, handed in by the action that set the panel"
else
  echo "--- panel width for the contrast floor: NOT HANDED IN, so contrast.py derives the floor from the label scale; a floor derived from a fallback is not the panel's own number"
fi

CTRL_SIZE=1280x740
adb shell wm size "$CTRL_SIZE" >/dev/null 2>&1
adb shell wm density 160 >/dev/null 2>&1
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
L=$(wait_layout)
if [ -z "$L" ]; then
  echo "GATE BROKEN: the app reported no layout at $CTRL_SIZE, so the chevron control cannot run"
  exit 1
fi
python3 "$G/bridges.py" force-overflow > /tmp/chevron-overflow.txt 2>&1 || true
echo "  the premise, planted by the control: $(cat /tmp/chevron-overflow.txt 2>/dev/null || echo 'the bridge did not answer')"
python3 "$G/bridges.py" hide-chevron >/dev/null 2>&1 || true
CTRL=""
for i in $(seq 1 10); do
# no-fail: handed to fit.py, whose verdict is read on the next lines and refused when it says nothing
  CTRL=$(python3 "$G/bridges.py" fit 2>/dev/null || true)
  case "$CTRL" in *'"gridFound":true'*) break ;; esac
  sleep 2
done
evidence ev/fit-ctrl-chevron.json "$CTRL" "the fit probe on the chevron control"
case "$CTRL" in
  *'"scrollable":true'*) : ;;
  *)
    echo "GATE BROKEN: at $CTRL_SIZE the grid is not scrollable even after the control cloned tiles into"
    echo "             it, so hiding the chevron proves nothing and this control is not reported as a pass."
    echo "             What the planting did, and what the probe said:"
    sed 's/^/    /' /tmp/chevron-overflow.txt 2>/dev/null || true
    printf '%s' "$CTRL" | head -c 300 | sed 's/^/    /'
    echo
    python3 "$G/bridges.py" show-chevron >/dev/null 2>&1 || true
    python3 "$G/bridges.py" clear-overflow >/dev/null 2>&1 || true
    exit 1 ;;
esac
CTRL_VERDICT=$(printf '%s' "$CTRL" | python3 "$G/fit.py" 2>&1 || true)
# Prefixed with the word control, so this expected red can never be read as the run's verdict. It was a bare
# FAIL on 48951652978 and 48953437717, and the shell lane and I both spent time on a working control.
printf '%s\n' "$CTRL_VERDICT" | sed "s/^/  the control's judge said: /"
python3 "$G/bridges.py" show-chevron >/dev/null 2>&1 || true
python3 "$G/bridges.py" clear-overflow >/dev/null 2>&1 || true
# Back to the phone screen, and restart the app on it: changing wm size under a running
# activity leaves it laid out for the old screen.
if [ -n "$NATIVE_SIZE" ]; then adb shell wm size "$NATIVE_SIZE" >/dev/null 2>&1 || true; fi
if [ -n "$NATIVE_DENSITY" ]; then adb shell wm density "$NATIVE_DENSITY" >/dev/null 2>&1 || true; fi
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
# Run 48527750101 (113) died on the row below this restart, 102 ms after it. Logcat was never
# cleared after the chevron control's own launch, so wait_layout matched that launch's layout line
# still sitting in the buffer and returned at once, and the front check then read the window list
# before the restarted activity had a window at all - not one ORION boot line appears after the
# restore in that log. Clear the buffer before the restart, and wait for the window, not the log.
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
L_RESTART=$(wait_layout)
if [ -z "$L_RESTART" ]; then
  # pidof three times, two seconds apart. One empty read is not a dead app - a process that is still
  # starting answers nothing, and a verdict from a single sample is the defect this file has carried
  # before (hygiene named it on 10 Dec). Three empty reads two seconds apart is a process that is gone.
  PID_NOW=$(adb shell pidof com.aethon.orion 2>/dev/null | tr -d '\r') || true
  if [ -z "$PID_NOW" ]; then
    sleep 2
    PID_NOW=$(adb shell pidof com.aethon.orion 2>/dev/null | tr -d '\r') || true
  fi
  if [ -z "$PID_NOW" ]; then
    sleep 2
    PID_NOW=$(adb shell pidof com.aethon.orion 2>/dev/null | tr -d '\r') || true
  fi
  if [ -z "$PID_NOW" ]; then
    echo "FAIL: the app is not running (pidof was empty on three reads two seconds apart) after the restart at the native screen ($NATIVE_SIZE), so it reported no layout and nothing below could be read; last ORION lines:"
    adb logcat -d 2>/dev/null | grep -E 'ORION|AndroidRuntime' | tail -15 | sed 's/^/    /' || true
    exit 1
  fi
  # It is alive, so give the page one more chance to report before calling it unmeasured.
  L_RESTART=$(wait_layout)
  [ -n "$L_RESTART" ] || verdict_could_not_run "the app is running (pid $PID_NOW) but reported no layout within 75 s of the restart at the native screen ($NATIVE_SIZE), so the rows below have no page to read"
fi
printf '%s\n' "$L_RESTART" | sed 's/^/  layout after the restart: /'
case "$CTRL_VERDICT" in
  *"the chevron is hidden"*)
    echo "control PASS: the fit judge goes red on a chevron that is really hidden, on a grid the control made scrollable by cloning its own tiles at $CTRL_SIZE" ;;
  *)
    echo "GATE BROKEN: the chevron control did not fire - with the chevron hidden on a grid the probe measured as scrollable, the fit judge did not say so: ${CTRL_VERDICT:-the probe did not answer}"
    exit 1 ;;
esac

# The focused window, read as the window list reports it. Grepping the whole dump for the activity
# string answers "present anywhere", which is a different question from "in front", and it prints
# nothing about what it found when it says no.
FOCUS=""
for i in $(seq 1 10); do
# no-fail: a retry loop that breaks when the app's own activity is focused; the row reports what it saw when it never was
  FOCUS=$(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus=' | tr -d '\r' || true)
  case "$FOCUS" in *com.aethon.orion/com.aethon.orion.MainActivity*) break ;; esac
  sleep 2
done
case "$FOCUS" in
  *com.aethon.orion/com.aethon.orion.MainActivity*)
    echo "  $FOCUS"
    echo "PASS: the ORION activity is the one in front" ;;
  *)
    echo "FAIL: the ORION activity is not in front after ten reads over twenty seconds; the window list said: ${FOCUS:-it could not be read}"
    adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus=|mFocusedApp=' | tr -d '\r' | sed 's/^/    /' || true
    adb logcat -d 2>/dev/null | grep -E 'ORION|AndroidRuntime|ANR' | tail -15 | sed 's/^/    /' || true
    exit 1 ;;
esac

# --- nothing the page asks its own bundle for may be missing -------------------
# 0.5.1 shipped with every launcher tile and every dock icon drawn as a grey square
# reading "OR". orion-icons.js builds each tile path at runtime, the bundle carried no
# assets/ directory, every request came back ERR_FILE_NOT_FOUND, and the page's image
# guard turned each miss into a fallback - so the screen showed something that looked
# like a design choice and the gate showed nothing at all. This reads the WebView's own
# request log after a reload and fails on any local miss. It is the layer that catches
# the assets nobody thought to enumerate.
echo "--- every file the page asks its own bundle for is in it"
python3 "$(dirname "$0")/netcapture.py" --out ev/netlog.json || true
MISS_RC=0
MISS_OUT=$(python3 "$(dirname "$0")/localmiss.py" ev/netlog.json "$APK" 2>&1) || MISS_RC=$?
printf '%s\n' "$MISS_OUT" | sed 's/^/  /'
if [ "$MISS_RC" -ne 0 ]; then
  echo "FAIL: the page asked the APK for files it does not carry"
  python3 "$(dirname "$0")/localmiss.py" ev/netlog.json "$APK" || true
  exit 1
fi

# It runs here, on the cold start, and not after the bridges: the window.open bridge
# leaves a second page target in the app and run 47951165786 then found only two
# https://example.com/ targets and no page of the app's own, so the capture had nothing
# to read. A cold start is also the state the icon bug appeared in.
# The visible version line, and the check-for-update tap behind it.
echo "--- version line and manual update check"
# Android's own "Viewing full screen" notice can sit over the app; clear it with its own button.
for i in 1 2 3; do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  if grep -q 'text="Got it"' /tmp/v.xml; then
    python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'text="Got it"' in tag:
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        a = list(map(int, m.groups()))
        open('/tmp/gotit.txt', 'w').write('%d %d' % ((a[0]+a[2])//2, (a[1]+a[3])//2))
        break
PY
    adb shell input tap $(cat /tmp/gotit.txt) || true
    sleep 2
  else
    break
  fi
done
adb shell screencap -p /sdcard/orion-version.png || true
adb pull /sdcard/orion-version.png ev/orion-4-version-line.png || true
# The version line is drawn by the page after it has loaded and asked the
# release list, so it is not there the instant the app opens. One dump four
# seconds in read "not found" on a cold emulator (run 47807189204) and failed a
# build whose layout was already proven. Read it until it answers, the same way
# the viewport probe is read, and fail only if it never appears.
VL=""
for i in $(seq 1 15); do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  VL=$(python3 - <<'PY'
import re
x = open('/tmp/v.xml', encoding='utf-8', errors='ignore').read()
for tag in re.findall(r'<node[^>]*>', x):
    if 'orion-version-line' in tag or re.search(r'text="[^"]*ORION [0-9]+\.[0-9]+', tag):
        m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', tag)
        t = re.search(r'text="([^"]*)"', tag)
        a = list(map(int, m.groups()))
        print('%d %d|%s' % ((a[0]+a[2])//2, (a[1]+a[3])//2, t.group(1) if t else ''))
        break
PY
) || true
  [ -n "$VL" ] && break
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1 || true
  sleep 3
done
echo "version line node: ${VL:-not found}"
[ -n "$VL" ] || verdict_fail "the version line is not on screen"
LINE="${VL#*|}"
echo "PASS: a version line is on screen: $LINE"
# A line that reports a failed update check is a failed gate, not a passed one:
# ORION 0.4.9 shipped with "ORION 0.4.9 · update check failed" and this gate called
# it green. Match the failure itself, not the presence of a line.
# A line that says the check failed is a fact about the pipe until we know what the host answered.
# On 2026-12-12 the download host was rate-limiting the whole fleet, the app drew "update check
# failed", and this row recorded a 429 as a broken app - the same mistake as calling a refused
# socket a closed port. So ask the host once: a refusal is COULD-NOT-MEASURE, and every other row
# in this gate (including the notification row) still runs. The row keeps its teeth for the case it
# was written for, an app reporting a failure it cannot explain while the host answers fine.
HOSTCHECK=0
case "$LINE" in
  *"update check failed"*)
    # The feed the update check reads is named by the workflow that runs this gate: a host that stands in when
    # nobody named one is a plausible answer to a question nobody asked.
    [ -n "${LIST_URL:-}" ] || verdict_could_not_run "LIST_URL names no update feed, so the update check was not measured against anything"
    FEED="$LIST_URL"
    HOST=$(printf '%s' "$FEED" | sed -E 's#^(https?://[^/]+).*#\1#')
    FCODE=$(curl -s -o /tmp/feed-probe.txt -w '%{http_code}' --max-time 20 "$FEED" 2>/dev/null || true)
    echo "  the app reports its update check failed; $HOST answered ${FCODE:-nothing}"
    case "${FCODE:-000}" in
      429|5??|000)
        echo "  COULD-NOT-MEASURE: $HOST answered ${FCODE:-nothing}, so the app's failed check is the host refusing it and not a verdict on the app. The manual-check row is skipped; every other row still runs"
        NM=1
        HOSTCHECK=1 ;;
      *)
        echo "FAIL: the version line reports a failed update check while $HOST answers $FCODE: $LINE"
        exit 1 ;;
    esac
    ;;
esac
# Can the tap be aimed? On run 48945800452 the node was found with the right text and bounds="[0,0][0,0]" - the
# WebView reports the text but not where it is - so "input tap 0 0" tapped the corner of the screen and the row
# then failed the app for not completing a manual update check it had never asked it for. A node with no
# position is a tap that cannot be aimed: that is NOT MEASURED, never a FAIL about the app, and the rows below
# still run because this one says nothing either way.
VX=${VL%% *}; VY=$(printf '%s' "${VL#* }" | cut -d'|' -f1)
TAP=0
if [ "$HOSTCHECK" = 1 ]; then
  : # the host refused the check a moment ago; tapping the line would only re-measure the refusal
elif [ "$VX" != 0 ] || [ "$VY" != 0 ]; then
  TAP=1
else
  # THE PAGE KNOWS WHERE ITS OWN LINE IS. The dump reports the text and no position, so the tap was never
  # aimed and this row measured nothing - twice, 48945800452 and 2026-12-14. The page lays the line out, so
  # ask it for the rect and aim in device pixels; only if the page cannot say either is the row NOT MEASURED.
  VR=$(python3 "$G/bridges.py" version-line-rect 2>/dev/null || true)
  VR_JSON=$(printf '%s\n' "$VR" | grep -m1 '^{.*}$' || true)
  VRNUM=$(printf '%s' "$VR_JSON" | python3 -c 'import json,sys
try:
    d=json.load(sys.stdin)
    print("%s %s %s %s %s" % (d.get("cx") or 0, d.get("cy") or 0,
                              d.get("originSource") or "none",
                              (d.get("origin") or [0,0])[0], (d.get("origin") or [0,0])[1]))
except Exception: print("0 0 none 0 0")' 2>/dev/null || true)
  set -- ${VRNUM:-0 0 none 0 0}
  VRHIT=$(printf '%s' "$VR_JSON" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("hit") or "nothing")
except Exception: print("nothing")' 2>/dev/null || true)
  # A coordinate is not a fact about the screen until it says where it starts: the page's rect is in the page's
  # pixels and the WebView is offset from the top of the screen by the wrapper's own insets. No origin, no tap.
  if [ "${1:-0}" -gt 0 ] && [ "${2:-0}" -gt 0 ] && [ "${3:-none}" != none ]; then
    VX=$1; VY=$2; TAP=1
    echo "  the accessibility dump gave no bounds; ${3} put the line at ${VX},${VY} in device pixels,"
    echo "  adding the wrapper's own origin (${4},${5} px, from ${3}), and says a tap there reaches: ${VRHIT}"
  elif [ "${1:-0}" -gt 0 ] && [ "${2:-0}" -gt 0 ]; then
    echo "  NOT MEASURED: the page reports the version line at ${1},${2} but not the origin the WebView starts at,"
    echo "  so a tap would land wherever that offset puts it - the row does not tap blind. (${VR_JSON:-no answer})"
    NM=1
  else
    echo "  NOT MEASURED: the accessibility dump gave the version line no bounds (bounds [0,0][0,0]) and neither the wrapper nor the page named a rect for it (${VR_JSON:-no answer}), so the tap behind it cannot be aimed and the manual update check was not measured. The line itself is on screen, which the check above proved"
    NM=1
  fi
fi
if [ "$TAP" = 1 ]; then
adb logcat -c >/dev/null 2>&1 || true
adb shell input tap "$VX" "$VY"
sleep 3
adb shell screencap -p /sdcard/orion-check.png || true
adb pull /sdcard/orion-check.png ev/orion-5-update-check.png || true
sleep 6
adb logcat -d -s ORION:I > /tmp/orion-log.txt 2>/dev/null || true
tail -12 /tmp/orion-log.txt || true
# The check rewrites the line, and the rewritten line is what he sees on the
# phone, so read it again rather than judging the line from before the tap.
LINE2=""
for i in $(seq 1 8); do
  adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
  LINE2=$(python3 "$(dirname "$0")/version-line.py" /tmp/v.xml) || true
  if [ -n "$LINE2" ]; then break; fi
  sleep 2
done
echo "version line after the check: ${LINE2:-not found}"
# One verdict from the line he sees and the log the app wrote: the failure
# string fails it, a missing read of the download host fails it, and a check
# that never completed fails it.
bash "$(dirname "$0")/version-check.sh" "${LINE2:-$LINE}" /tmp/orion-log.txt "${LIST_URL:-}"
fi

# The launcher icon, as the phone draws it: the app's own info page shows the
# icon large on a dark plate, which is the clearest read of what shipped.
adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:com.aethon.orion >/dev/null 2>&1 || true
sleep 14
adb shell screencap -p /sdcard/orion-icon.png || true
adb pull /sdcard/orion-icon.png ev/orion-2-launcher-icon.png || true
adb shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
sleep 5
adb shell input swipe 714 700 714 150 400 || true
sleep 5
adb shell screencap -p /sdcard/orion-home.png || true
adb pull /sdcard/orion-home.png ev/orion-3-home.png || true

# --- safe area ---------------------------------------------------------------------------------
# The user's rule, 2026-12-07 02:31: in every program nothing is drawn under the phone's status bar
# and nothing is clipped by the navigation or gesture bar. ORION hides both bars and swipes them back
# over the page, so the wrapper pads the root view by the insets the platform reports and logs the
# line this reads. The app's own line wins; otherwise the window frame decides. A window that is the
# whole display and an app that reports nothing is NOT MEASURED, never a pass.
adb shell dumpsys window windows > /tmp/orion-dumpsys-windows.txt 2>/dev/null || true
cp /tmp/orion-dumpsys-windows.txt ev/safe-dumpsys-windows.txt 2>/dev/null || true
adb shell wm size > /tmp/orion-wm-size.txt 2>/dev/null || true
# The insets line is logged when the window takes focus, and this script clears logcat earlier for
# the update-check step, so a line from the launch is already gone by the time the safe area is read.
# Take a fresh cold start here and read the line it logs, rather than depending on what survived.
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
sleep 8
adb logcat -d > /tmp/orion-insets-all.txt 2>/dev/null || true
grep -E "insets status=" /tmp/orion-insets-all.txt > /tmp/orion-insets.txt 2>/dev/null || true
cat /tmp/orion-insets.txt | tail -3
adb exec-out screencap -p > ev/safe-full.png 2>/dev/null || true
if [ -s ev/safe-full.png ]; then
  # magick missing used to read as a 0 x 0 screenshot, and the crop below was skipped in silence:
  # the safe-area evidence went missing and nothing in the run said why. Absent tool, or a size that
  # cannot be read, is COULD-NOT-RUN - never a screenshot nobody measured.
  command -v magick >/dev/null 2>&1 \
    || { echo "COULD NOT RUN: magick is not installed, so the size of ev/safe-full.png was not measured and the safe-area evidence was not cut"; exit 3; }
# no-fail: the default appears only in the sentence that says the measurement failed, and that branch exits 3
  SW=$(magick identify -format '%w' ev/safe-full.png 2>/dev/null || true)
# no-fail: the default appears only in the sentence that says the measurement failed, and that branch exits 3
  SH=$(magick identify -format '%h' ev/safe-full.png 2>/dev/null || true)
  # defaulted-input-ok: the default only appears inside the sentence that says the measurement
  # failed; the branch it feeds exits 3, so nothing downstream reads 'nothing' as a size.
  case "${SW}${SH}" in
    *[!0-9]*|'') echo "COULD NOT RUN: magick could not read the size of ev/safe-full.png (width '${SW:-nothing}', height '${SH:-nothing}'), so whether the safe area was cut was not measured"; exit 3 ;;
  esac
  if [ "$SW" -gt 0 ] && [ "$SH" -gt 0 ]; then
    magick ev/safe-full.png -crop "${SW}x$((SH/6))+0+0" +repage ev/safe-top.png 2>/dev/null || true
    magick ev/safe-full.png -crop "${SW}x$((SH/6))+0+$((SH-SH/6))" +repage ev/safe-bottom.png 2>/dev/null || true
    echo "safe area evidence: ev/safe-top.png and ev/safe-bottom.png (top and bottom sixth of $SW x $SH)"
  fi
fi
SAFE_RC=0
python3 tools/release/safearea.py --dumpsys /tmp/orion-dumpsys-windows.txt \
  --size "$(tr -d '\r' < /tmp/orion-wm-size.txt 2>/dev/null)" --density "${D:-420}" --pkg com.aethon.orion \
  --insets /tmp/orion-insets.txt || SAFE_RC=$?
if [ "$SAFE_RC" = "1" ]; then
  echo "FAIL: the safe area is not respected - see the SAFE AREA lines above for the numbers"
  exit 1
fi
if [ "$SAFE_RC" = "3" ]; then
  echo "NOT MEASURED: the app reported nothing and the window frame could not be read; not a pass"
  exit 1
fi

# --- the wrapper's insets, as the page sees them -----------------------------------------------
# Ported out of orion-android-src/gate/insets.sh when that gate was retired: it was the one check
# that the host bridge is reachable at all, and it caught a reading of host=none that a count of the
# literal string "host=" had passed.
echo "--- the safe area's own numbers"
FOCUS=$(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' || true)
echo "  focus: ${FOCUS:-no mCurrentFocus line}"
case "$FOCUS" in
  *com.aethon.orion*) echo "  PASS: the app is the focused window, so what follows is about the app" ;;
  *) echo "  FAIL: the app is not the focused window, so nothing measured from here is evidence about it"; exit 1 ;;
esac
LINE=$(adb logcat -d 2>/dev/null | grep -o '\[insets\].*' | tail -1 || true)
echo "  the page's insets line: ${LINE:-none}"
[ -n "$LINE" ] || { echo "  FAIL: the page printed no [insets] line, so the wrapper's insets were not measured"; exit 1; }
HOST=$(printf '%s' "$LINE" | sed -n 's/.*host=\([^ ]*\).*/\1/p')
case "$HOST" in
  none|error|'') echo "  FAIL: window.ORION_HOST.insets() is not reachable from the page, so the wrapper's insets are unverified"; exit 1 ;;
esac
# The value arrives double-encoded: the page's own JSON.stringify is escaped again when it is built
# into the log line, so "bottom":84 reaches here as \"bottom\":84 inside outer quotes.
INSETS=$(python3 - "$LINE" <<'PYINS'
import json, re, sys
line = sys.argv[1]
m = re.search(r"host=(\S+)", line)
val = m.group(1) if m else ""
d = {}
for _ in range(3):
    try:
        d = json.loads(val)
    except Exception:
        break
    if isinstance(d, dict):
        break
    if isinstance(d, str):
        val = d
        d = {}
    else:
        d = {}
        break
print(json.dumps(d) if isinstance(d, dict) else '{}')
PYINS
)
echo "  host insets: $INSETS"
# no-fail: read from the app's own JSON, and the row compares it with what it expects and refuses when the reading is absent
HB=$(printf '%s' "$INSETS" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("bottom",""))' 2>/dev/null || true)
# no-fail: read from the app's own JSON, and the row compares it with what it expects and refuses when the reading is absent
HT=$(printf '%s' "$INSETS" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("top",""))' 2>/dev/null || true)
# The app hides both bars itself (see the safe-area note above), so a host bottom of 0 is the correct
# reading while they are hidden: demanding a non-zero inset here fails a device for doing what the
# app asked, which is what this line did on run 48248872315. The bridge being reachable at all is
# already proven above; what must hold here is that the host agrees with the platform, so read the
# device's own navigation-bar state and only demand a real inset when a bar is actually showing.
# no-fail: printed as ${NAVLINES:-none} and reduced to BARS=unknown when it says nothing
NAVLINES=$(adb shell dumpsys window 2>/dev/null | grep -iE 'navigationBar(Showing|Visible)|type=navigationBars' | head -3 || true)
echo "  the device's navigation bar lines: ${NAVLINES:-none}"
BARS=unknown
if printf '%s' "$NAVLINES" | grep -qiE '(visible|Showing)=(true|1)'; then BARS=showing
elif printf '%s' "$NAVLINES" | grep -qiE '(visible|Showing)=(false|0)'; then BARS=hidden
fi
echo "  the device says the navigation bar is: $BARS"
if [ -n "$HB" ] && [ "$HB" -gt 0 ] 2>/dev/null; then
  echo "  PASS: the wrapper reports a real bottom inset of $HB px (navigation bar: $BARS)"
elif [ "$BARS" = "hidden" ]; then
  echo "  NOTE: the wrapper reports a bottom inset of ${HB:-missing} and the device says the bar is hidden, so 0 is the expected reading here; the safe-area check above is what proves nothing is clipped"
else
  echo "  NOTE: the wrapper reports a bottom inset of ${HB:-missing} and this script could not establish the bar state (it looked for navigationBarShowing, navigationBarVisible and type=navigationBars in dumpsys window and found none), so this check neither passed nor failed"
fi
if [ -n "$HT" ] && [ "$HT" -gt 0 ] 2>/dev/null; then
  echo "  PASS: the wrapper reports a real top inset of $HT px under the cutout"
else
  echo "  NOTE: the host top is ${HT:-missing}; no cutout reached the window"
fi

# --- landscape at 844x390 and 800x360, and upright when the phone turns ---
# These two are the LANDSCAPE desktop sizes, not the phone sizes the user named: 844x390 and 800x360
# are 390x844 and 360x800 turned on their side. The heading here used to promise "portrait at the two
# phone sizes he named" over exactly this code, which is how the two sizes he did name went unmeasured
# while a landscape row passed at sizes nobody asked about. The portrait leg at 360x800 and 390x844 is
# further down, at density 160 so one device pixel is one CSS pixel, and it is where the dock, the
# status bar and the navigation bar are read at those widths.
echo "--- landscape desktop layout at 844x390 and 800x360"
for SIZE in 844x390 800x360; do
  subject_check "landscape desktop layout at $SIZE" strict
  PW=${SIZE%x*}; PH=${SIZE#*x}
  adb shell wm size "$SIZE" >/dev/null 2>&1
  adb shell wm density 160 >/dev/null 2>&1
  adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
  L=$(wait_layout)
  echo "  $SIZE: ${L:-no layout line}"
  if [ -z "$L" ]; then echo "FAIL: the app reported no layout at $SIZE"; exit 1; fi
  W=$(lf "$L" w); SW=$(lf "$L" sw); H=$(lf "$L" h)
  # The capture has to be the app. A leg once passed with a portrait screenshot in it, and a
  # capture of the launcher or of a dialog is not evidence about the app: this is the one assertion
  # the retired insets gate made at the capture itself that run.sh did not.
  FOCUS=$(adb shell dumpsys window 2>/dev/null | grep -m1 'mCurrentFocus' || true)
  case "$FOCUS" in
    *com.aethon.orion*) echo "  focus at the capture: $FOCUS" ;;
    *) echo "  FAIL: at $SIZE the app is not the focused window, so this capture is not about the app"
       echo "  ${FOCUS:-no mCurrentFocus line}"; exit 1 ;;
  esac
  adb shell screencap -p "/sdcard/orion-$SIZE.png" >/dev/null 2>&1 || true
  adb pull "/sdcard/orion-$SIZE.png" "ev/orion-landscape-$SIZE.png" >/dev/null 2>&1 || true
  D=$((W - PW))
  if [ "$D" -lt 0 ]; then D=$((-D)); fi
  if [ "$D" -gt 1 ]; then echo "FAIL: $SIZE renders at $W CSS px wide, not $PW"; exit 1; fi
  if [ "$H" -ge "$W" ]; then echo "FAIL: $SIZE is not landscape (${W}x${H})"; exit 1; fi
  if [ "$W" -le 640 ]; then echo "FAIL: $SIZE lays out at $W CSS px, a phone column, not a desktop layout"; exit 1; fi
  if [ "$SW" -gt $((W + 1)) ]; then
    echo "FAIL: $SIZE scrolls sideways: content is $SW px wide in a $W px viewport"
    exit 1
  fi
  echo "PASS: $SIZE renders at ${W}x${H} CSS px, content ${SW} px wide, no sideways scroll"
  # mode=, not what=: at a desktop width the requirement is the desktop grid, and the shell prints which
  # one it drew in a field that can be false. A line without the field is a failure here rather than a
  # fallback to what=, which reads desktop at every width.
  MODE=$(mode_word)
  case "$MODE" in
    desktop) echo "  PASS: the shell drew its desktop grid (mode=desktop) at ${W} CSS px on $SIZE" ;;
    '') verdict_fail "the shell printed no mode= word at $SIZE, so whether it drew its desktop grid was not printed" ;;
    *) verdict_fail "at $SIZE the shell drew its ${MODE} layout at ${W} CSS px, and a desktop width asks for the desktop grid" ;;
  esac
  # The shell agent needs the numbers it cannot see from Chrome, on the build being
  # gated rather than on an older one: the grid box and its bottom, what surrounds it by
  # its own ids, and the visual viewport. Printed, not judged here; the fit check is the
  # judge and it runs next.
  echo "  heights at $SIZE: $(python3 "$(dirname "$0")/bridges.py" heights 2>&1)"
  # What guest these readings come from: the sdk, the total RAM the guest reports, and its flavour. The
  # baseline records it and contrast.py refuses to judge a reading from a different guest - on 2026-12-14 the
  # harness retried one gate on a 6144 MB guest after a 4096 MB one and the same labels at the same viewport
  # and theme moved by 2.04, which reads as a regression and is not one.
  check_fit "$SIZE" "ev/fit-$SIZE.json"
  for THEME in dark light; do
    check_theme "$SIZE" "$THEME"
  done
  python3 "$(dirname "$0")/bridges.py" theme-dark >/dev/null 2>&1 || true
done

# --- the app follows the phone when it is held upright ---------------------------------------------
# This row used to say the opposite: "the app stays landscape when the phone is held upright", because the
# activity locked itself sideways. The owner had that lock removed (dc7f143ee) so that upright gives him the
# phone layout and sideways the desktop one, and a row that still demanded landscape here would fail the app
# for obeying him - the same mistake the native row made on run 48940065436. So the row now asks the question
# the requirement actually asks: held upright, does the app lay out upright? The size is reset to the phone's
# own first, because an override left in place from the landscape rows above would keep the logical display
# landscape whatever the phone is doing, and the row would then be measuring its own override.
echo "--- the app follows the phone when it is held upright"
adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true
adb shell settings put system accelerometer_rotation 0 >/dev/null 2>&1 || true
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
sleep 4
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
L=$(wait_layout)
echo "  held upright: ${L:-no layout line}"
if [ -z "$L" ]; then echo "FAIL: the app reported no layout with the phone held upright"; exit 1; fi
W=$(lf "$L" w); H=$(lf "$L" h)
UPWHAT=$(mode_word)
if [ "$W" -le "$H" ]; then
  echo "  the screen the app laid out on: $(adb shell wm size 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
  echo "  the shell drew mode=${UPWHAT:-nothing} at ${W}x${H} CSS px; the phone layout is judged at 360x800 and 390x844 above, where the logcat is cleared before the app starts"
  echo "PASS: the phone was held upright and the app laid out upright at ${W}x${H} CSS px"
else
  echo "FAIL: the phone was held upright and the app is still ${W}x${H} CSS px, a landscape desktop; with no orientation lock in the manifest the app is expected to follow the device, and this one did not"
  echo "  the screen the app laid out on: $(adb shell wm size 2>/dev/null | tr -d '\r' | tr '\n' ' ')"
  echo "  the built manifest's orientation: ${MANIFEST_ORIENTATION:-not read}"
  exit 1
fi

# His rule, 2026-12-08: a phone with more room must not offer less. At 412 the dock was
# dropping Settings, which 360 and 390 keep, so the readings from every size this run measured are
# compared here.
#
# The three files used to be typed out - fit-native, fit-360x800, fit-390x844 - from the portrait leg
# this section used to run. The sizes became 844x390 and 800x360 and the names were not updated, so on
# 2026-12-10 run 48548320172 every size row PASSED (844x390, 800x360, and the phone held upright at
# 800x336) and the row then failed with "could not read the fit reading ev/fit-360x800.json: No such
# file or directory" - a red that named no measurement at all. A check that fails on a file rather than
# on a reading is the check that failed. The list is now derived from the sizes the run actually
# measured, and a size with no reading is reported as not measured in words rather than dying on the
# first missing file.
echo "--- the dock keeps every pinned app as the phone gets wider"
FIT_FILES="ev/fit-native.json"
FIT_MISSING=""
for SIZE in 360x800 390x844 844x390 800x360; do
  if [ -f "ev/fit-$SIZE.json" ]; then FIT_FILES="$FIT_FILES ev/fit-$SIZE.json"; else FIT_MISSING="$FIT_MISSING $SIZE"; fi
done
if [ -n "$FIT_MISSING" ]; then
  echo "NOT MEASURED: the dock comparison could not include$FIT_MISSING, because this run wrote no fit"
  echo "      reading for those sizes. The sizes it did measure are in: $FIT_FILES"
  exit 3
fi
echo "  comparing: $FIT_FILES"
DOCK_RC=0
# shellcheck disable=SC2086
DOCK_OUT=$(python3 "$(dirname "$0")/dock-compare.py" $FIT_FILES 2>&1) || DOCK_RC=$?
printf '%s\n' "$DOCK_OUT" | sed 's/^/  /'
if [ "$DOCK_RC" -ne 0 ]; then
  echo "FAIL: the dock loses a pinned app as the phone gets wider"
  # shellcheck disable=SC2086
  python3 "$(dirname "$0")/dock-compare.py" $FIT_FILES || true
  exit 1
fi
adb shell settings put system user_rotation 0 >/dev/null 2>&1 || true
adb shell wm size reset >/dev/null 2>&1 || true
adb shell wm density reset >/dev/null 2>&1 || true

# The bars row sat ahead of the performance bridge for one run, on the owner's decision of 12 December, because
# the perf bridge was a real product red that would have made this row unmeasurable rather than late. The shell
# fixed the race in the page (build 804c47865d25, stamp orion-web-v532) and the perf row is back in front of this
# one, so the sequence ends in the order the product is built. The order is the point: a row that is only
# reachable while another row is red is a row nobody can read.
# --- the performance bridge: the panel's numbers, read off this device -----------------------------
# His requirement (2026-12-06): ORION runs at maximum performance and the shell shows the setting
# honestly. The panel asks window.ORION_HOST.perfJson(), and on a phone that method is the only way
# the numbers exist at all, because a page cannot read /sys. The probe prints two lines - "perf {json}"
# from the wrapper and "[perf] host=function ..." from inside the page - and this row asserts the
# SHAPE of both: every field is a number or a stated reason for why it is not one. Values are not
# asserted, because this emulator's kernel exposes no cpufreq at all: demanding a governor here would
# be red on every run and would prove nothing, and accepting a bare zero would pass a wrapper that
# invented one. The row runs last, so its relaunch cannot disturb an evidence capture above it.
echo "--- row: the performance bridge"
adb logcat -c >/dev/null 2>&1 || true
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity --ez aethon_perf_probe true >/dev/null 2>&1 || true
PERF_WAIT=0
while [ "$PERF_WAIT" -lt 15 ]; do
  sleep 1
  PERF_WAIT=$((PERF_WAIT + 1))
  if adb logcat -d 2>/dev/null | grep -q 'perf {'; then break; fi
done
# The page's line is written 2 s after the wrapper's - the wrapper calls the reader at 3000 ms, the page is
# asked at 5000 ms - so reading logcat the moment the wrapper's line appears is a race the gate loses every
# time. On run 48551424007 the wrapper line was in the log, the page had already logged its [insets] lines
# (so it was running), and '[perf] host=' had simply not been written yet. The row then reported that the
# page "did not find window.ORION_HOST.perfJson as a function" from an empty grep, which is a claim about
# the app made by an instrument that had not waited for the answer. Wait for the page's own line on its own
# clock, and when it does not arrive, say so as a could-not-measure rather than as a verdict.
# The page's own panel state, not a string a probe invents. The "[perf] host=" line in logcat comes from the
# wrapper's own gate probe - MainActivity.java:660, injected at 5000 ms when aethon_perf_probe is set - so a row
# that judged that line was judging the wrapper's interface lifecycle and reporting the answer as the page's.
# What the panel depends on is the page's own read: the shell keeps PERF{data,loaded,why,waiting} and fills it
# through hostCall('perfJson') on its own clock, retrying in a fast window and then every four seconds up to a
# minute (v536). Ask the page, wait as long as the page itself waits, and judge what the panel says.
PERF_LOG=$(adb logcat -d 2>/dev/null || true)
WRAP=$(printf '%s\n' "$PERF_LOG" | grep -o 'perf {.*}' | tail -1 || true)
echo "  wrapper line: $(printf '%s' "${WRAP:-none}" | cut -c1-140)"
[ -n "$WRAP" ] || verdict_fail "the wrapper printed no 'perf {json}' line 15 s after launch with aethon_perf_probe set, so the Performance panel has no host on this device"
PAGE=""
PERF_PAGE_WAIT=0
while [ "$PERF_PAGE_WAIT" -lt 75 ]; do
  PAGE=$(python3 "$G/bridges.py" perf-panel 2>/dev/null || true)
  case "$PAGE" in
    *'"loaded":true'*) break ;;
    *'"err"'*) break ;;
  esac
  sleep 3
  PERF_PAGE_WAIT=$((PERF_PAGE_WAIT + 3))
done
# bridges.py prints how long the app took to appear before its reading, and on 48957909132 that chatter was taken
# for the reading: the row refused its own probe as "not JSON" and measured nothing. The object is the last line.
PAGE=$(printf '%s\n' "$PAGE" | grep -m1 '^{.*}$' || true)
# The wrapper's probe line is evidence, quoted as what it is: the wrapper asking its own bridge from inside the
# page, on the wrapper's timer. It is not the subject, and a row cannot fail for it. Read after the panel watch,
# because the wrapper asks at 5000 ms and the wrapper's own reading lands at 3000 ms.
PERF_LOG=$(adb logcat -d 2>/dev/null || true)
PROBE_LINE=$(printf '%s\n' "$PERF_LOG" | grep -o '\[perf\] host=[^ ]*.*' | tail -1 || true)
echo "  the wrapper's own probe (MainActivity.java:660, the wrapper's timer, not the page's): ${PROBE_LINE:-none}"
echo "  the page's panel after ${PERF_PAGE_WAIT}s: $(printf '%s' "${PAGE:-no answer}" | cut -c1-320)"
printf '%s\n' "$WRAP" > ev/perf-wrapper.txt
printf '%s\n' "$PAGE" > ev/perf-page.txt
PERF_RC=0
PERF_OUT=$(python3 - "$WRAP" "$PAGE" <<'PYPERF'
import json, sys
wrap = sys.argv[1]
page = sys.argv[2] if len(sys.argv) > 2 else ""
def die(msg):
    print("FAIL: " + msg); sys.exit(1)
raw = wrap[len("perf "):].strip() if wrap.startswith("perf ") else wrap
try:
    d = json.loads(raw)
except Exception as e:
    die("the wrapper's line is not JSON (%s): %s" % (e, raw[:200]))
for k in ("read_at", "cpu", "cpufreq", "thermal"):
    if k not in d: die("the reading has no %r key" % k)
if not isinstance(d["read_at"], int) or d["read_at"] <= 0: die("read_at is not a timestamp")
cpu = d["cpu"]
for k in ("online_count", "present_count", "logical_total", "why"):
    if k not in cpu: die("cpu has no %r key" % k)
for k in ("online_count", "present_count"):
    v = cpu[k]
    if v is None:
        if not cpu.get("why"): die("cpu.%s is null with no why - a gap has to print its reason" % k)
    elif not isinstance(v, int): die("cpu.%s is %r, not a number" % (k, v))
    elif v < 1: die("cpu.%s is %d - a running app has at least one core, so this is a made-up zero" % (k, v))
if not isinstance(cpu["logical_total"], int) or cpu["logical_total"] < 1:
    die("cpu.logical_total is %r, not a positive number" % (cpu["logical_total"],))
cf = d["cpufreq"]
for k in ("policies", "turbo", "turbo_why"):
    if k not in cf: die("cpufreq has no %r key" % k)
if not isinstance(cf["policies"], list): die("cpufreq.policies is not a list")
if not cf["policies"] and not cf.get("why"):
    die("cpufreq.policies is empty with no why - no policy file and no reason is silence, not a reading")
for p in cf["policies"]:
    for k in ("name", "cpus", "governor", "available_governors", "cpuinfo_max_khz",
              "scaling_max_khz", "scaling_min_khz", "scaling_cur_khz", "why"):
        if k not in p: die("a policy has no %r key" % k)
    if p["governor"] is None and not p.get("why"):
        die("policy %s has no governor and no why" % p.get("name"))
    if p["available_governors"] is not None and not isinstance(p["available_governors"], list):
        die("policy %s lists governors as %r, not a list" % (p.get("name"), p["available_governors"]))
    for k in ("cpuinfo_max_khz", "scaling_max_khz", "scaling_min_khz", "scaling_cur_khz"):
        v = p[k]
        if v is not None and (not isinstance(v, int) or v <= 0):
            die("policy %s %s is %r - frequencies are positive numbers or null" % (p.get("name"), k, v))
if cf["turbo"] is None and not cf.get("turbo_why"):
    die("turbo is null with no turbo_why - a missing file has to say it is missing")
if cf["turbo"] is not None and not isinstance(cf["turbo"], bool):
    die("turbo is %r, not true/false/null" % (cf["turbo"],))
th = d["thermal"]
if not isinstance(th, list): die("thermal is not a list")
for z in th:
    if "zone" not in z or "temp_c" not in z: die("a thermal row has no zone/temp_c")
    if z["temp_c"] is None and not z.get("why"): die("thermal zone %s is null with no why" % z.get("zone"))
    if z["temp_c"] is not None and not isinstance(z["temp_c"], (int, float)):
        die("thermal zone %s temp_c is %r, not a number" % (z.get("zone"), z["temp_c"]))
print("  cores online/present/logical: %r/%r/%r" % (cpu["online_count"], cpu["present_count"], cpu["logical_total"]))
print("  policies: %d %s" % (len(cf["policies"]),
      ", ".join("%s gov=%s max=%s" % (p["name"], p["governor"], p["cpuinfo_max_khz"]) for p in cf["policies"][:4]) or "none"))
print("  turbo: %r (%s)  thermal zones: %d" % (cf["turbo"], cf["turbo_why"] or "read", len(th)))
if not page:
    print("COULD-NOT-RUN: the page's panel probe did not answer, so what the Performance panel says was not measured"); sys.exit(3)
try:
    pg = json.loads(page)
except Exception as e:
    print("COULD-NOT-RUN: the page's panel probe answered something that is not JSON (%s): %r" % (e, page[:200])); sys.exit(3)
if pg.get("err"):
    print("COULD-NOT-RUN: the page's panel probe could not read the panel state (%s), so nothing was measured about the panel" % pg["err"]); sys.exit(3)
if not pg.get("loaded"):
    die("the page's Performance panel never got a reading: after 75 s it is still %r (waiting=%r). The panel is the page's own state, filled through hostCall('perfJson'), so the page asked the bridge and was not answered - that is the wrapper's interface lifecycle, not the panel's drawing"
        % (pg.get("why") or "waiting", pg.get("waiting")))
pc = (pg.get("data") or {}).get("cpu") or {}
if not isinstance(pc.get("logical_total"), int) or pc["logical_total"] < 1:
    die("the page's panel has a reading but its cpu.logical_total is %r" % (pc.get("logical_total"),))
print("  the page's own panel reached the bridge and read the same object (logical_total=%d, %d cpufreq policies, %d thermal zones)"
      % (pc["logical_total"], (pg.get("data") or {}).get("policies") or 0, (pg.get("data") or {}).get("thermal") or 0))
PYPERF
) || PERF_RC=$?
printf '%s\n' "$PERF_OUT"
# The row's status is read here, not acted on by the shell: on 48957909132 this heredoc exited 3 and `set -e`
# ended the run on it, so the bars row and the full-launcher row behind it never ran. A could-not-run is a row's
# answer and the gate carries on to the rows that can still be measured.
if [ "$PERF_RC" -eq 3 ]; then
  echo "  NOT MEASURED: the performance row could not be measured (the COULD-NOT-RUN line above says why)"
  NM=1
elif [ "$PERF_RC" -ne 0 ]; then
  verdict_fail "the performance row failed on the app; its own sentence is the line above"
else
  echo "  PASS: every row the Performance panel draws has a real source on this device, or a stated reason it does not"
fi

# --- the app updates itself, proven before this build publishes -----------------
# His requirement, 2026-12-07: every update lands inside the app and he never
# downloads a file again. The published pair proves the channel before this build
# publishes - install the older release, let it find the newer one on the real
# version list, take the update from the app's own prompt, and read the installed
# version back from the package. The proof for updating *to* this build runs after
# it publishes, in the updater job, on the same script.
if [ -n "${PRE_PUBLISH_UPDATE_FROM:-}" ]; then
  echo "--- the update channel, proven on the published pair"
  bash "$(dirname "$0")/updater-proof.sh" "$PRE_PUBLISH_UPDATE_FROM" "${PRE_PUBLISH_UPDATE_TO:?}"
fi

# The verdict, spelled the way the repo spells it. NM is set by any row that could not be measured -
# today that is the label-contrast row when the fit probe wrote nothing - and until this block existed
# the flag was set and never read, so a gate that measured nothing exited 0 and called itself green.
# A could-not-measure is not a pass and it is not a red: exit 3, and say which row.
# A failed row is a verdict on the app and outranks a could-not-run row: the ANR row measured the app
# failing to answer, and filing that run as "could-not-run" because the camera row could not run
# behind it would tell the product lane nothing happened.
# --- a full launcher at the wide sizes still shows its chevron ---------------------------------------
# The chevron rules above judge the launcher this build pins by default: five apps, which fit at every size
# the gate tests, so the grid never scrolls and the rule has nothing to assert. On 12 December the shell lane
# found the chevron's real defect by pinning the whole catalogue - a 220ms hole where the grid scrolled and
# the chevron was still hidden - and this gate could not have found it, because it measured a launcher with
# five apps on it. A check that cannot reach the screen it is about cannot go red.
#
# --- do pinned tiles survive the app being killed? ------------------------------------------------------
# The row below seeds pins and restarts the app, and on 2026-12-14 the restarted app came back with five tiles:
# {"pinned":32,"tiles":31,"sh":684,"ch":380,"scrolls":true} before the kill, tiles 5 after it. That is either a
# write that had not reached disk or a shell that does not persist pins at all, and those two have different
# owners - a flush window versus a product defect a person would notice. One reading cannot tell them apart, so
# it is measured twice with different waits: seed, wait, force-stop, restart, read.
#
# What it reads changed on 2026-12-19, on the ORION lane's reading of the page: the count it used to read was
# tiles, and tiles cannot answer this. index.html builds the launcher's grid from HOME_APPS - eight apps - and
# the dock from S.settings.mx.pins, so a restarted app carries eight tiles whether or not a person's pins
# survived. Run 50532587544 read "8 of 24 tiles" and reported lost pins; the store still held all 24 and the
# dock carried six plus a +18 chip. So the reading is the store and the dock, kept apart because they have
# different owners: a store that lost its ids is the WebView's storage, a store that held them while the dock
# came back short is the dock not drawing what it was given. The tile count is printed with the reading and
# decides nothing.
echo "--- do pinned tiles survive the app being killed"
restart_reading() {  # <seconds to wait before the kill> -> one JSON object, or nothing
  # Seeds the whole catalogue, waits, force-stops, restarts, and reads the two places a pin can survive in:
  # the shell's store and the dock. The tile count is read too, and printed, but it decides nothing - the
  # grid is the app list since 2026-12-19, so its count answers a question nobody asked here.
  local seed before fit after
  seed=$(python3 "$G/bridges.py" pin-all 2>/dev/null || true)
  before=$(python3 "$G/bridges.py" pins-state 2>/dev/null | grep -m1 '^{.*}$' || true)
  sleep "$1"
  adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
  wait_layout >/dev/null 2>&1 || true
  fit=$(python3 "$G/bridges.py" fit 2>/dev/null | grep -m1 '^{.*}$' || true)
  after=$(python3 "$G/bridges.py" pins-state 2>/dev/null | grep -m1 '^{.*}$' || true)
  printf '%s\n%s\n%s\n' "$before" "$fit" "$after" | python3 -c '
import json,sys
rows=[l for l in sys.stdin.read().splitlines() if l.strip().startswith("{")]
def load(i):
    try: return json.loads(rows[i]) if len(rows)>i else {}
    except Exception: return {}
before,fit,after=load(0),load(1),load(2)
if "tiles" not in fit and "store" not in after: raise SystemExit(0)
print(json.dumps({"tiles":fit.get("tiles"),"store":after.get("store"),
                  "dock":after.get("dock") or [],"chip":after.get("chip"),
                  "err":after.get("err"),"seeded":before.get("store") or []}))
' || true
}
reading_line() {  # <json> -> one readable line, or the sentence that says it did not answer
  printf '%s' "$1" | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: print("the probe did not answer"); raise SystemExit
if not isinstance(d,dict) or "tiles" not in d: print("the probe did not answer"); raise SystemExit
s=d.get("store")
print("%s tiles, store %s, dock %d%s" % (d.get("tiles"),
      ("holds %d ids"%len(s)) if isinstance(s,list) else "holds no pins",
      len(d.get("dock") or []), (" + "+str(d["chip"])) if d.get("chip") else ""))
'
}
# The default count the launcher reports with no pins on it. The tile count is printed with the reading and
# decides nothing, but it is still a number this row promises to print, and a constant would go stale the way
# the floor of 9 did when the launcher's default set grew from five tiles to eight. This function was written
# once and never wired in, and the row then died on `DEFAULT_TILES: unbound variable` under set -u - four
# dispatches at 2026-12-19 died that way, at ~6.5 minutes each, with everything before this row green. The
# stub run in tools/ci is what catches that shape without a device.
default_tiles() {  # -> prints the tile count a launcher with no pins seeded on it carries, or 0
  python3 "$G/bridges.py" restore-pins >/dev/null 2>&1 || true
  wait_layout >/dev/null 2>&1 || true
  local full
  full=$(python3 "$G/bridges.py" fit 2>/dev/null || true)
  printf '%s\n' "$full" | grep -m1 '^{.*}$' | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("tiles") or 0)
except Exception: print(0)' || true
}
DEFAULT_TILES=$(default_tiles)
echo "  a launcher with no pins on it carries $DEFAULT_TILES tile(s)"
P_SOON=$(restart_reading 3)
echo "  after a 3s wait:  $(reading_line "$P_SOON")"
P_LATE=$(restart_reading 10)
echo "  after a 10s wait: $(reading_line "$P_LATE")"
PINS_IN=$(printf '%s\n%s\n%s\n' "$P_SOON" "$P_LATE" "$DEFAULT_TILES" | python3 -c '
import json,sys
lines=[l for l in sys.stdin.read().splitlines() if l.strip()]
def load(i):
    try: return json.loads(lines[i]) if len(lines)>i and lines[i].startswith("{") else {}
    except Exception: return {}
soon,late=load(0),load(1)
d=lines[2].strip() if len(lines)>2 else ""
print(json.dumps({"seeded":late.get("seeded") or soon.get("seeded") or [],
                  "late":late,"soon":soon,"default":int(d) if d.isdigit() else None}))
')
PINS_OUT=$(printf '%s' "$PINS_IN" | python3 "$G/pins-floor.py") && PINS_RC=0 || PINS_RC=$?
printf '%s\n' "$PINS_OUT"
if [ "$PINS_RC" -eq 3 ]; then
  echo "  NOT MEASURED: the pin row could not be judged; its COULD-NOT-RUN line above says why"
  NM=1
elif [ "$PINS_RC" -ne 0 ]; then
  verdict_fail "the pins a person set did not survive the app being killed - the reading above names which half failed: the store that lost the ids, or the dock that did not draw them"
fi
echo "  $(python3 "$G/bridges.py" restore-pins 2>/dev/null || echo 'the pins were not restored')"

# This row pins every app the registry offers and judges only the chevron on the launcher that results. The grid
# has to scroll for that rule to mean anything, so it used to seed once and restart, and on 2026-12-14 that
# restart came back with five tiles: {"pinned":32,"tiles":31,"sh":684,"ch":380,"scrolls":true} before the
# restart, tiles 5 after it (ev/fit-full-1280x691.json). The row was measuring whether the WebView had flushed
# its storage to disk a second earlier, not whether the chevron appears. So the seed happens inside the loop,
# after each restart, and the row judges the chevron on a grid it has just built.
#
# Two different things now get two different verdicts, using the seed's own numbers rather than a guess:
#   - the seed pinned the whole catalogue and the grid still does not scroll -> NOT APPLICABLE at that size. The
#     probe declared it; a full launcher that fits has no chevron to show.
#   - the seed reports far fewer tiles than it pinned -> the premise never landed, and that stays NOT MEASURED.
# It is the newest row and it has never passed, so it sits at the very end, after the bars row.
echo "--- the dock offers the pins that do not fit"
# THE GRID IS THE APP LIST NOW, AND THE DOCK IS WHAT GROWS. This row used to seed pins until the GRID
# scrolled and then judge the grid's chevron. Since 2026-12-19 the grid is built from HOME_APPS - eight apps -
# and pinning does not make it scroll, so the row could no longer reach the screen it was about: run
# 50541446209 printed "the seed pinned 24 app(s) but the grid holds 8" at both sizes and measured nothing.
# A check that cannot reach its screen cannot go red, so the subject moves to the row that does grow: the
# dock, and the +N chip it draws for the pins that do not fit.
dock_reading() {  # -> one JSON object from the page's own dock, or nothing
  python3 "$G/bridges.py" dock-more 2>/dev/null | grep -m1 '^{.*}$' || true
}
judge_dock() {  # <reading> <label>
  local out rc
  out=$(printf '%s' "$1" | python3 "$G/dock-chip.py") && rc=0 || rc=$?
  printf '%s\n' "$out" | sed 's/^/  /'
  case "$rc" in
    0) echo "  PASS: $2" ;;
    3) echo "  NOT MEASURED: $2 - the COULD-NOT-RUN line above says why"; NM=1 ;;
    *) verdict_fail "$2: the line above is the reading" ;;
  esac
  return 0
}
# The control first: the launcher's own pins must fit, and a dock that fits must not offer a way to see more.
RESTORE=$(python3 "$G/bridges.py" restore-pins 2>/dev/null | grep -m1 '^{.*}$' || true)
wait_layout >/dev/null 2>&1 || true
case "$RESTORE" in
  *'"err"'*) echo "  NOT MEASURED: the pins could not be put back to the app's defaults ($RESTORE), so the control case was not measured"; NM=1 ;;
esac
DEF=$(dock_reading)
DEFPINS=$(printf '%s' "$DEF" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("pins"))
except Exception: print("")' 2>/dev/null || true)
if [ -n "$DEF" ] && [ "${DEFPINS:-99}" -le 6 ] 2>/dev/null; then
  judge_dock "$DEF" "a dock that holds the launcher's own pins draws no +N chip"
elif [ -n "$DEF" ]; then
  # The control is a launcher whose pins fit the dock. Six is the dock's own cap (site.html renderDock: _CAP=6).
  # If the store still holds more than that, the overflow case's pins are still there and this is not the control.
  echo "  NOT MEASURED: the store still holds ${DEFPINS:-an unknown number of} pins after the restore, so this launcher is not the control case - the pins were not put back"
  NM=1
else
  echo "  NOT MEASURED: the page did not answer for its dock with the default pins, so the control case was not measured"
  NM=1
fi
# Then the real case: every app pinned, the dock overflows, and the chip has to carry the difference and be
# pressable. The seed is the same one the pin row uses, so both rows are about the same launcher.
SEED=$(python3 "$G/bridges.py" pin-all 2>/dev/null | grep -m1 '^{.*}$' || true)
case "$SEED" in *'"pinned"'*) echo "  seeded: $SEED" ;; *) echo "  the seed did not answer: ${SEED:-nothing}" ;; esac
FULLDOCK=$(dock_reading)
if [ -n "$FULLDOCK" ]; then
  judge_dock "$FULLDOCK" "a dock that overflows draws a +N chip for the pins that do not fit"
  # And the press: the chip's own job is to open the app list where the rest are, so the press is made and the
  # page is asked whether its launcher is up.
  CHIP_XY=$(printf '%s' "$FULLDOCK" | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: raise SystemExit(0)
if d.get("present") and d.get("cx") is not None: print("%d %d" % (d["cx"], d["cy"]))')
  if [ -n "$CHIP_XY" ]; then
    adb shell input tap $CHIP_XY >/dev/null 2>&1 || true
    sleep 2
    AFTER=$(python3 "$G/bridges.py" fit 2>/dev/null | grep -m1 '^{.*}$' || true)
    case "$AFTER" in
      *'"gridFound":true'*) echo "  the press opened the launcher: the app list is on screen after it" ;;
      *) echo "  NOT MEASURED: the chip was pressed and whether the app list came up was not measured (the fit probe answered ${AFTER:-nothing})"; NM=1 ;;
    esac
  fi
else
  echo "  NOT MEASURED: the page did not answer for its dock with every app pinned, so the +N chip was not judged"
  NM=1
fi
echo "  $(python3 "$G/bridges.py" restore-pins 2>/dev/null || echo 'the pins were not restored')"

if [ "$PORTRAIT_BAD" = yes ]; then
  verdict_fail "the portrait rows at 360x800 and 390x844 are not clean${PORTRAIT_WHY}"
fi
if [ "$ANR" = 1 ]; then
  echo "FAIL: the app stopped answering while Android's camera permission dialog was up (the ANR row above carries the trace, what the app was doing, and whether a second ask reproduced it)."
  echo "      The camera row behind it measured nothing and says so; this run is red on the ANR."
  exit 1
fi
# --- the bars the app hid can be brought back --------------------------------------------------------
# The app puts itself in immersive sticky mode on every launch (MainActivity.goFullScreen()), which the owner
# decided on 12 December is right for a desktop OS on a phone. What is not optional is the way out: an immersive
# app that will not give the bars back leaves a person with no way off the screen.
#
# This row sits at the END of the sequence on purpose. It is the newest row in the gate and it has never once
# produced a positive, and a row in that state must not stand upstream of rows that have: on 48943455756 it
# failed on silence and took the landscape rows and the fit frames down with it. The cost of being wrong about
# a new row belongs to the new row.
#
# It reads the bar's visibility from the window manager, not from the app's insets line: on that run it cleared
# logcat and then swiped, so when the swipe changed nothing there was no line at all and the FAIL rested on
# silence - a check that has never produced a positive cannot treat its silence as a negative. The swipe's
# coordinates are derived from the display the device reports, and they are printed, so a reader can see the
# swipe was inside the gesture zone rather than typed at a screen that is not there.
echo "--- the bars the app hid can be brought back"
# The rows before this one leave other windows in front - the bridges block opens a link in the browser and
# the camera asks for a permission dialog - so the app is brought back and waited for before the bar is read.
# Measuring the browser's bars and calling it ORION's would be the wrong subject with the right words.
adb shell am force-stop com.aethon.orion >/dev/null 2>&1 || true
adb logcat -c >/dev/null 2>&1 || true
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
wait_layout >/dev/null || true
# Two readings a second apart, and the second is the one used: a display that is still settling gives a
# size the swipe would then be aimed at and miss, and one sample is not the state (the rule this file
# already carries for the layout line).
# No `| head -1`: `wm size` prints one Physical line, and a head that closes the pipe is SIGPIPE under pipefail -
# the same defect that killed this row on 48949462393, left in place here when only the reader above was fixed.
DISPLAY_SIZE=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*Physical size: //p') || true
sleep 1
DISPLAY_SIZE2=$(adb shell wm size 2>/dev/null | tr -d '\r' | sed -n 's/.*Physical size: //p')
if [ "$DISPLAY_SIZE" != "$DISPLAY_SIZE2" ]; then
  echo "  NOT MEASURED: the display size read '${DISPLAY_SIZE:-nothing}' and then '${DISPLAY_SIZE2:-nothing}' a second later, so the swipe could not be aimed at a screen that is not moving"
  DISPLAY_SIZE=""
fi
DISPLAY_SIZE=$DISPLAY_SIZE2
DW=${DISPLAY_SIZE%x*}; DH=${DISPLAY_SIZE#*x}
BAR_BEFORE=$(bar_state)
echo "  the navigation bar, from the window manager, before the swipe: ${BAR_BEFORE:-no record of it}"
case "$BAR_BEFORE" in
  visible|hidden) : ;;
  *) echo "  NOT MEASURED: neither reading answered before the swipe (bar_state said '${BAR_BEFORE:-nothing}'), so whether the app can give the bars back was not measured - the two readings it tried, and what each said, are printed above"
     NM=1 ;;
esac
# No `${BAR_BEFORE:-}` fallback on this comparison. tools/ci/lint-defaulted-inputs.py names the shape:
# a fallback that feeds a comparison turns "could not read" into a value, and an unreadable window
# manager would then read as "not visible" and skip the swipe without saying why. BAR_BEFORE is always
# assigned by bar_state above, so it is never unset; the explicit test is the script saying what it
# does when the value is empty, and the case above has already reported that state as NOT MEASURED
# with the window manager's own answer.
if [ -n "$BAR_BEFORE" ] && { [ "$BAR_BEFORE" = visible ] || [ "$BAR_BEFORE" = hidden ]; }; then
  case "$DW$DH" in
    ''|*[!0-9]*) echo "  NOT MEASURED: the display size could not be read ('${DISPLAY_SIZE:-nothing}'), so the swipe could not be aimed inside the gesture zone"; NM=1 ;;
    *)
      SX=$((DW / 2)); SY0=$((DH - 5)); SY1=$((DH - DH / 2))
      echo "  swiping up from ($SX,$SY0) to ($SX,$SY1) on a ${DW}x${DH} display: the bottom edge, inside the gesture zone"
      adb shell input swipe "$SX" "$SY0" "$SX" "$SY1" 250 >/dev/null 2>&1 || true
      BAR_AFTER=""
      for i in $(seq 1 10); do
        BAR_AFTER=$(bar_state)
        [ "$BAR_AFTER" = visible ] && break
        sleep 1
      done
      echo "  the navigation bar after the swipe: ${BAR_AFTER:-no record of it}"
      case "$BAR_AFTER" in
        visible)
          echo "  PASS: the navigation bar came back on a swipe up from the bottom edge, read from the window manager, and the app hid it again by the time this row finished"
          ;;
        hidden)
          verdict_fail "a swipe up from the bottom edge inside the gesture zone (from ($SX,$SY0) to ($SX,$SY1) on a ${DW}x${DH} display) did not bring the navigation bar back: the window manager still reports it hidden, so a person on a phone has no system control to reach" ;;
        *)
          echo "  NOT MEASURED: neither reading answered after the swipe (bar_state said '${BAR_AFTER:-nothing}'), so whether the bar came back was not measured - the two readings it tried, and what each said, are printed above"
          NM=1 ;;
      esac ;;
  esac
fi

# --- the four bridges 0.5.0 adds ---------------------------------------------------------------
# Until 0.5.0 the page asked for four things and got nothing: camera and microphone, a link that
# wants its own window, a download, and a notification. Each one is asked here from the page's own
# JavaScript (the DevTools socket, so it is the page and not the shell), and read back from the
# phone: its log, its downloads provider, its notification service. A method that exists and never
# runs is not a pass, and a bridge that answers with an error is named with its error.
echo "--- bridges: the page asks, the phone answers"
# The app is brought to the front once, here, so every bridge below is asked of a page that is
# running. Until 2026-12-12 a five-pass loop tapped for an "Allow" dialog above this line: the app
# declares no notification permission and raises no such dialog, so all five passes reported
# NOTHING MATCHED - a correct measurement of absence, read as a failure. Removed, and the launch
# kept.
adb shell am start -n com.aethon.orion/.MainActivity >/dev/null 2>&1 || true
sleep 6
adb logcat -c >/dev/null 2>&1 || true

trap anr_trap EXIT

echo "--- bridge 1a: camera"
# One track per probe, split on 2026-12-09. The page used to ask for camera and microphone in a single
# getUserMedia call, so on a device with a camera and no audio source the camera proof failed with an
# audio error and the layout assertion below it never ran: a check reporting the wrong thing about the
# wrong thing. The camera is a pass or a fail, the microphone is a pass or a named absence, and neither
# decides whether the layout check runs.
adb logcat -c >/dev/null 2>&1 || true
python3 "$(dirname "$0")/bridges.py" ask-cam | sed 's/^/  page: /'
ASKED=no
for i in $(seq 1 8); do
  if adb logcat -d -s ORION:I | grep -q 'page asks for'; then ASKED=yes; break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'page asks for|perm android.permission|page permission' | tail -6 || true
if [ "$ASKED" != yes ]; then
  echo "FAIL: the page's camera request never reached the wrapper (no 'page asks for' line)"
  exit 1
fi
adb shell screencap -p /sdcard/orion-av-prompt.png || true
adb pull /sdcard/orion-av-prompt.png ev/orion-6-av-prompt.png || true
tap_until 'the camera permission dialog' 'While using the app|Only this time|Allow|أثناء استخدام التطبيق|السماح' 6 10 || true
ANSWERED=no
for i in $(seq 1 8); do
  if adb logcat -d -s ORION:I | grep -qE 'page permission answered true|page permission granted'; then ANSWERED=yes; break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'page asks for|perm android.permission|page permission' | tail -8 || true
if [ "$ANSWERED" != yes ]; then
  # Which half failed, said with evidence. "The wrapper never granted" used to be printed without
  # saying whether the page asked, whether Android's dialog was on screen, or whether the tap landed:
  # a blocked dialog and a handler that never answered read the same from that one line.
  echo "  the page asked: $ASKED (the 'page asks for' line $( [ "$ASKED" = yes ] && echo appeared || echo never appeared ))"
  echo "  the grant came back: $ANSWERED"
  echo "--- what is on screen now"
  adb shell dumpsys window 2>/dev/null | grep -E 'mCurrentFocus|mFocusedApp|GrantPermissions|permissioncontroller' | head -6 || true
  echo "--- every wrapper line about this request"
  adb logcat -d -s ORION:I | grep -E 'page asks for|perm android.permission|page permission|page getUserMedia' | tail -12 || true
  echo "--- the page's own answer"
  python3 "$(dirname "$0")/bridges.py" read-av 2>&1 | sed 's/^/  /' || true
  if anr_present; then
    # The app's own ANR window sits over everything, so the taps could not reach Android's dialog.
    # That is the app failing to answer, printed as its own failed row above; the camera row is
    # could-not-run because it measured nothing, and the run is red because the ANR row is a verdict.
    anr_row camera
    echo "  COULD-NOT-RUN: the camera row - the app's own ANR window was in front, so the tap could not reach Android's dialog and the camera bridge was not measured"
    NM=1
  elif adb shell dumpsys window 2>/dev/null | grep -q 'GrantPermissionsActivity'; then
    # A system dialog still on screen after six attempts to press its button is the harness failing to
    # answer Android, not the app failing to ask: the app asked, the page's request reached the wrapper,
    # and the dialog is the system's. On run 48946770670 this was a FAIL that took the landscape rows, the
    # fit rows, the dock comparison and the frames down with it. It is NOT MEASURED now, with the dialog's
    # own nodes printed so the next attempt knows what to press instead of guessing at the label again.
    adb shell uiautomator dump /sdcard/v.xml >/dev/null 2>&1 || true
    adb shell cat /sdcard/v.xml > /tmp/v.xml 2>/dev/null || true
    echo "  NOT MEASURED: Android's permission dialog was still on screen after six attempts to press its button, so the camera bridge was not measured. The app asked and the request reached the wrapper; what failed is this harness answering the system dialog"
    echo "  the dialog's own nodes, text and bounds:"
    grep -o 'text="[^"]*"[^>]*bounds="[^"]*"' /tmp/v.xml 2>/dev/null | grep -v 'text=""' | head -8 | sed 's/^/    /' || true
    echo "    (none readable in the accessibility dump)"
    NM=1
  else
    echo "FAIL: the page asked for the camera and no dialog was left on screen, so the wrapper never answered the request"
    exit 1
  fi
fi
CAM=""
if [ "$ANR" = 0 ]; then
CAM=$(python3 "$(dirname "$0")/bridges.py" read-av) || true
echo "  page's answer: $CAM"
# Every verdict below reads its own field out of the answer. A camera error carrying a microphone
# error's name is not evidence about the microphone, and the reverse: the match is scoped to
# "cam":{...} or "mic":{...}, never to the combined string.
case "$CAM" in
  *'"cam":{"state":"ok"'*)
    echo "PASS: the page asked for the camera and the wrapper answered with a video track" ;;
  *'"cam":{"state":"pending"'*|*'"cam":{"state":"none"'*)
    echo "FAIL: the page's camera request never settled after the grant: $CAM"
    exit 1 ;;
  *'"cam":{"state":"error"'*)
    echo "FAIL: the page asked for the camera and the answer is an error, not a stream: $CAM"
    exit 1 ;;
  *)
    echo "FAIL: the answer carries no camera result at all: $CAM"
    exit 1 ;;
esac
fi
adb shell screencap -p /sdcard/orion-av-after.png || true
adb pull /sdcard/orion-av-after.png ev/orion-7-av-after.png || true

echo "--- bridge 1b: microphone"
# Separate probe, separate verdict, and never fatal. The emulator this gate runs on has no audio
# device: the wrapper can answer the page and the promise can still reject with NotReadableError,
# which is the device lacking an input rather than the bridge failing. What this proves is that the
# page asked, the wrapper answered, and what the device said; a run on hardware with a microphone is
# what would prove an audio track, and the gate says so instead of claiming a pass it did not measure.
adb logcat -c >/dev/null 2>&1 || true
python3 "$(dirname "$0")/bridges.py" ask-mic | sed 's/^/  page: /'
MASKED=no
for i in $(seq 1 8); do
  if adb logcat -d -s ORION:I | grep -q 'page asks for'; then MASKED=yes; break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'page asks for|perm android.permission|page permission' | tail -6 || true
MIC_TAP=0
if [ "$MASKED" = yes ]; then
  # This is the microphone's dialog. It used to be labelled "the camera permission dialog", so the log of
  # a run whose camera passed and whose microphone was asked a minute later showed two camera lines and no
  # microphone one (run 49437069419, line 1214).
  tap_until 'the microphone permission dialog' 'While using the app|Only this time|Allow|أثناء استخدام التطبيق|السماح' 6 10 || MIC_TAP=$?
fi
# A dialog still on screen here means this harness never answered Android, so the microphone bridge was
# not measured. It must not come out the other side looking green: the row says so and the run ends as
# could-not-measure, which is neither a pass nor a verdict on the app. Before tap.py could say whether a
# press landed, this row printed a NOTE and the run stayed green over a bridge nobody had measured.
if [ "$MASKED" = yes ] && adb shell dumpsys window 2>/dev/null | grep -q 'GrantPermissionsActivity'; then
  echo "  NOT MEASURED: Android's permission dialog was still on screen when the microphone was asked for, so the microphone bridge was not measured. The app asked; what failed is this harness answering the system dialog (tap said: exit $MIC_TAP)"
  NM=1
fi
MIC=$(python3 "$(dirname "$0")/bridges.py" read-av) || true
echo "  page's answer: $MIC"
# The missing-input verdict matches the microphone's own field and the microphone's own error name.
# Matching NotReadableError anywhere in the combined answer would let a camera error be reported as
# the microphone's absence: a check that cannot go red for the thing it claims to test.
case "$MIC" in
  *'"mic":{"state":"ok"'*)
    echo "PASS: the page asked for the microphone and the wrapper answered with an audio track" ;;
  *'"mic":{"state":"error","name":"NotReadableError"'*)
    echo "NOTE: the page asked for the microphone, the wrapper answered, and this device has no audio input (NotReadableError on the microphone track), so there is no audio track to measure here; the layout check below does not depend on it" ;;
  *'"mic":{"state":"error"'*)
    echo "NOTE: the page asked for the microphone and the answer is an error that is not a missing device: $MIC" ;;
  *'"mic":{"state":"pending"'*)
    echo "NOTE: the microphone request is still outstanding on a device with no audio input; the wrapper answered the page (asked: $MASKED) and the promise has not settled" ;;
  *'"mic":{"state":"none"'*)
    echo "NOTE: the microphone request never reached the page's own record (asked: $MASKED); the camera probe above already proved the request path, so this is the probe and not the bridge" ;;
  *)
    echo "NOTE: the answer carries no microphone result at all: $MIC" ;;
esac

echo "--- bridge 2: a download landing"
python3 "$(dirname "$0")/bridges.py" download-data | sed 's/^/  page: /'
# The wrapper logs the name it saved under, the byte count and the provider URI.
# The gate reads that line and then finds the row it names: asserting a filename
# the gate chose itself failed a run where the download had landed (run
# 47892269787, "saved fd12c0f7-... 20 bytes"), because a blob URL carries no name
# and the anchor's download attribute never reaches the listener.
SAVED=""
for i in $(seq 1 10); do
  SAVED=$(adb logcat -d -s ORION:I | grep -o 'saved [^ ]* [0-9]* bytes to content://[^ ]*' | tail -1) || true
  if [ -n "$SAVED" ]; then break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'download |saved |save failed' | tail -6 || true
if [ -z "$SAVED" ]; then
  echo "FAIL: the page's blob download never landed (the wrapper logged no saved line)"
  exit 1
fi
NAME=$(printf '%s' "$SAVED" | awk '{print $2}')
SIZE=$(printf '%s' "$SAVED" | awk '{print $3}')
echo "  saved as: $NAME, $SIZE bytes"
test -n "$NAME" || verdict_fail "the download landed with no name"
test "${SIZE:-0}" -gt 0 || verdict_fail "the download landed with no bytes"
adb shell content query --uri content://media/external/downloads --projection _display_name:_size > /tmp/orion-dl.txt 2>/dev/null || true
grep -F "$NAME" /tmp/orion-dl.txt | sed 's/^/  provider: /' || true
grep -qF "$NAME" /tmp/orion-dl.txt || {
  echo "FAIL: the downloads provider has no row for $NAME"; exit 1; }
python3 - "$NAME" "$SIZE" <<'PY2'
import re, sys
name, want = sys.argv[1], int(sys.argv[2])
x = open('/tmp/orion-dl.txt', encoding='utf-8', errors='ignore').read()
for ln in x.splitlines():
    if name in ln:
        m = re.search(r'_size=(\d+)', ln)
        if m and int(m.group(1)) == want:
            print('  size in the provider: %s bytes, the bytes the wrapper saved' % m.group(1))
            sys.exit(0)
        print('FAIL: the provider row for %s is not %d bytes' % (name, want))
        sys.exit(1)
print('FAIL: no provider row for %s' % name)
sys.exit(1)
PY2
echo "PASS: the page's download is a real file in the phone's Downloads"
# The other half of the listener: an http URL goes to the download manager. Reported, and its
# absence named, so a later reader knows which path the proof covers.
python3 "$(dirname "$0")/bridges.py" download-http >/dev/null 2>&1 || true
sleep 8
if adb logcat -d -s ORION:I | grep -q 'download queued id='; then
  echo "  download manager: $(adb logcat -d -s ORION:I | grep 'download queued id=' | tail -1)"
else
  echo "  download manager: no queued download from the http anchor on this run"
fi

echo "--- bridge 3: a page notification, and the owner's rule about the shade"
# The owner's rule of 2026-12-11: no program of ours appears in the notification shade; the only
# allowed entry is a media session while audio plays. The wrapper keeps notifyOs and posts nothing
# (MainActivity.notifyOs logs "notification suppressed"), and this row asserts that rule instead of
# contradicting it. Until 2026-12-12 this row required a POSTED notification carrying the page's
# title - a check that demanded the product break his rule to pass, and could never go green. It
# now fails in both directions that matter: the page's call must reach the wrapper, and nothing
# carrying its title may appear in the notification service. Do not restore the old assertion.
python3 "$(dirname "$0")/bridges.py" notify | sed 's/^/  page: /'
SUPPRESSED=no
for i in $(seq 1 8); do
  if adb logcat -d -s ORION:I | grep -q 'notification suppressed: ORION gate'; then SUPPRESSED=yes; break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'notification suppressed|notify skipped|notify failed' | tail -4 || true
if [ "$SUPPRESSED" != yes ]; then
  echo "FAIL: the page's notifyOs call never reached the wrapper (no 'notification suppressed: ORION gate' line)"
  exit 1
fi
adb shell dumpsys notification --noredact > /tmp/orion-notif.txt 2>/dev/null || true
# An empty read is not an empty shade: if the service could not be read, the rule was not measured.
if [ ! -s /tmp/orion-notif.txt ]; then
  echo "FAIL: COULD-NOT-MEASURE the notification service, so whether the shade stayed empty is unknown"
  exit 1
fi
NOTIF_ROWS=$(grep -c 'ORION gate' /tmp/orion-notif.txt || true)
NOTIF_ROWS=${NOTIF_ROWS:-0}
echo "  notification service rows with the page's title: $NOTIF_ROWS (must be 0)"
if [ "$NOTIF_ROWS" -ne 0 ]; then
  echo "FAIL: a notification carrying the page's title is in the shade, and the owner's rule of 2026-12-11 says none of ours appears there"
  exit 1
fi
adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
sleep 4
adb shell screencap -p /sdcard/orion-notif.png || true
adb pull /sdcard/orion-notif.png ev/orion-9-notification.png || true
adb shell cmd statusbar collapse >/dev/null 2>&1 || true
echo "PASS: the page's notification reached the wrapper, which suppressed it, and the shade carries no entry for it"

echo "--- bridge 4: a link that wants its own window"
python3 "$(dirname "$0")/bridges.py" open-window | sed 's/^/  page: /'
OPENED=no
for i in $(seq 1 8); do
  if adb logcat -d -s ORION:I | grep -q 'open external (window'; then OPENED=yes; break; fi
  sleep 3
done
adb logcat -d -s ORION:I | grep -E 'open external|window open failed|no app for' | tail -4 || true
if [ "$OPENED" != yes ]; then
  echo "FAIL: window.open never reached the wrapper (no 'open external' line)"
  exit 1
fi
sleep 4
adb shell dumpsys activity activities > /tmp/orion-act.txt 2>/dev/null || true
RESUMED=$(grep -m1 -E 'topResumedActivity|mResumedActivity' /tmp/orion-act.txt || true)
echo "  resumed: ${RESUMED:-none}"
case "$RESUMED" in
  "") echo "FAIL: nothing was resumed after window.open"; exit 1;;
  *com.aethon.orion*)
    echo "FAIL: the link opened inside ORION's own window; it was not handed to the browser"
    exit 1
    ;;
esac
adb shell screencap -p /sdcard/orion-browser.png || true
adb pull /sdcard/orion-browser.png ev/orion-8-external.png || true
echo "PASS: window.open left the shell: $RESUMED"

if [ "${NM:-0}" = 1 ]; then
  # NM is set by any row that could not measure, and those rows say so in their own words - but not always with
  # the words "NOT MEASURED": some print COULD-NOT-RUN or NOT RUN. The old sentence here promised a NOT MEASURED
  # line above, and on run 49083654051 the log tail held four PASS lines and no such line, so a reader was sent to
  # look for a sentence that did not exist. Name the rows that could not measure by the marker each one actually
  # prints, rather than asserting what the log contains.
  echo "COULD-NOT-RUN: at least one row could not measure, so this run is not green and it is not a verdict on the app: exit 3."
  echo "              The row that could not measure says so above, marked NOT MEASURED, COULD-NOT-RUN or NOT RUN."
  echo "              If none of those markers appears above, the row that set this flag printed nothing: that is a defect in this gate, not a verdict on the app."
  exit 3
fi
# The count of bare `exit 1` lines in this gate, printed every run. The EXIT trap asks the ANR question
# on any non-zero exit, so these are covered - but a bare exit skips the row-level capture, and this
# number may only go down. A new one shows up as a count that went up, not as something nobody noticed.
# no-fail: printed as ${BARE_EXITS:-unknown}; the count is a note about this script, not a verdict
BARE_EXITS=$(grep -cE '^[[:space:]]*exit 1' "$0" 2>/dev/null || true)
echo "gate: ${BARE_EXITS:-unknown} bare exit 1 line(s) in this script outside the verdict functions - this count may only go down"
echo "DONE"
