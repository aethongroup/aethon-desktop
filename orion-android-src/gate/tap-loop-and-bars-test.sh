#!/usr/bin/env bash
# Fixture for the two instrument faults that made run 49437069419 exit 3 with the camera working.
#
# What that run actually did, from its own log:
#   line 1195  page asks for [android.webkit.resource.VIDEO_CAPTURE]
#   line 1197  tap: the camera permission dialog - tapping 'Allow ORION to take pictures and record video?'
#   line 1204  perm android.permission.CAMERA -> 0        (0 is PERMISSION_GRANTED)
#   line 1205  page permission answered true
#   line 1208  PASS: the page asked for the camera and the wrapper answered with a video track
# and, behind those, five lines 1198-1202 "NOTHING MATCHED", which are the tap loop's remaining attempts
# against a dialog the first attempt had already answered. The run was read as "the dialog never appeared".
#
# The row that did force exit 3 was the bars row, line 1189:
#   "the navigation bar, from the window manager, before the swipe: false"
# bar_state() printed the raw isVisible field - true|false - while every caller compared it with
# visible|hidden, so that row could never pass and always reported NOT MEASURED. A reading had arrived
# and was thrown away.
#
# What is asserted here:
#   1. tap_until stops at the first tap that lands: one tap, and no NOTHING MATCHED line after it.
#   2. tap_until that never lands says so ONCE, with the attempt count, and stops trying.
#   3. bar_state maps the window manager's true/false to visible/hidden, which is what its callers ask.
#   4. With no NavigationBar window in the dump, bar_state answers from the app's own insets line and
#      says which reading answered.
#   5. With neither reading available it says which two it tried and what each said, and answers unknown.
# The controls at the bottom rebuild the two shapes that shipped and require them to fail, so a green here
# cannot come from a fixture that stopped looking.
#
# Needs no device and no adb: tap.py and adb are both stubs. Run it from the gate directory or anywhere.
set -uo pipefail

here=$(cd "$(dirname "$0")" && pwd)
run_sh="$here/run.sh"
[ -f "$run_sh" ] || { echo "FAIL: no run.sh beside this test ($run_sh)"; exit 1; }

tap_report_fn=$(awk '/^tap_report\(\) \{/{f=1} f{print} f&&/^\}/{exit}' "$run_sh")
tap_until_fn=$(awk '/^tap_until\(\) \{/{f=1} f{print} f&&/^\}/{exit}' "$run_sh")
bar_state_fn=$(awk '/^bar_state\(\) \{/{f=1} f{print} f&&/^\}/{exit}' "$run_sh")
for pair in "tap_report:$tap_report_fn" "tap_until:$tap_until_fn" "bar_state:$bar_state_fn"; do
  case "$pair" in
    *:) echo "FAIL: ${pair%%:*}() is not in run.sh, so this fixture measures nothing"; exit 1 ;;
  esac
done

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"

# tap.py: counts its calls and exits with TAP_SEQ's next code, so a loop that keeps tapping is visible
cat > "$tmp/tap.py" <<'PY'
import os
import sys
calls = os.environ.get("TAP_CALLS_FILE", "/tmp/tap-calls")
n = 0
try:
    n = int(open(calls).read().strip())
except Exception:
    n = 0
n += 1
open(calls, "w").write(str(n))
seq = [int(x) for x in os.environ.get("TAP_SEQ", "0").split(",") if x != ""]
code = seq[n - 1] if n - 1 < len(seq) else seq[-1]
print("stub tap.py call %d -> exit %d" % (n, code))
sys.exit(code)
PY

# adb: serves the dump and the logcat line this case needs
cat > "$tmp/bin/adb" <<'SH'
#!/usr/bin/env bash
case "$*" in
  "shell dumpsys window") cat "$ADB_DUMP" 2>/dev/null || true ;;
  *"logcat -d -s ORION:I"*) cat "$ADB_LOGCAT" 2>/dev/null || true ;;
  *) true ;;
esac
SH
chmod +x "$tmp/bin/adb"

fail=0
say() { printf '%s\n' "$*"; }

# run_taps <sequence> <attempts>: prints the gate's output and the number of tap.py calls
run_taps() {
  local seq="$1" tries="$2"
  rm -f "$tmp/calls"
  {
    printf '%s\n' '#!/usr/bin/env bash' 'set -euo pipefail'
    printf '%s\n' "$tap_report_fn" "$tap_until_fn"
    printf '%s\n' "tap_until 'the camera permission dialog' 'Allow' $tries 1 || true"
    printf '%s\n' 'echo "REACHED the next row"'
  } > "$tmp/gate.sh"
  TAP_SEQ="$seq" TAP_CALLS_FILE="$tmp/calls" bash "$tmp/gate.sh" 2>&1
  echo "CALLS=$(cat "$tmp/calls" 2>/dev/null || echo 0)"
}

# 1. a tap that lands on the first attempt: one call, no NOTHING MATCHED line
out=$(run_taps 0,1,1 6)
case "$out" in
  *"NOTHING MATCHED"*) say "FAIL a tap that landed: the loop still printed NOTHING MATCHED. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
  *"CALLS=1"*)        say "PASS a tap that landed: one tap, no NOTHING MATCHED line after it, and the gate went on" ;;
  *) say "FAIL a tap that landed: expected exactly one tap.py call. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac

# 2. nothing lands: one line with the count, and it stops at the attempt limit
out=$(run_taps 1,1,1 3)
n_nothing=$(printf '%s\n' "$out" | grep -c 'NOTHING LANDED\|NOTHING MATCHED' || true)
case "$out" in
  *"NOTHING LANDED in 3 attempt(s)"*) : ;;
  *) say "FAIL nothing landed: no single line naming the attempt count. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac
case "$n_nothing" in
  1) say "PASS nothing landed: one line with the count, not one per attempt" ;;
  *) say "FAIL nothing landed: $n_nothing failure lines, expected 1"; fail=1 ;;
esac
case "$out" in
  *"CALLS=3"*) : ;;
  *) say "FAIL nothing landed: the loop did not stop at its attempt limit"; fail=1 ;;
esac

# run_bar <dump file> <logcat file>: prints what bar_state answered and what it said on the way
run_bar() {
  {
    printf '%s\n' '#!/usr/bin/env bash' 'set -euo pipefail'
    printf '%s\n' "$bar_state_fn"
    printf '%s\n' 'echo "ANSWER=$(bar_state)"'
  } > "$tmp/bar.sh"
  PATH="$tmp/bin:$PATH" ADB_DUMP="$1" ADB_LOGCAT="$2" bash "$tmp/bar.sh" 2>&1
}

# a dump with a NavigationBar window, isVisible as given
mk_dump() {  # <true|false|none> -> path
  local v f
  v="$1"; f="$tmp/dump-$v.txt"
  { echo "WINDOW MANAGER WINDOWS (dumpsys window windows)"
    echo "  Display: mDisplayId=0"
    if [ "$v" != none ]; then
      echo "  Window #6 Window{7cd86c9 u0 NavigationBar0}:"
      echo "    mOwnerUid=1000 mShowToOwnerOnly=false"
      echo "    mHasSurface=true isVisible=$v"
    else
      echo "  Window #3 Window{aaa u0 StatusBar}:"
      echo "    mHasSurface=true isVisible=false"
    fi
    for i in $(seq 1 25); do echo "  filler line $i"; done
  } > "$f"
  printf '%s' "$f"
}

insets_line() {  # <nav true|false|none> -> path
  local v f
  v="$1"; f="$tmp/log-$v.txt"
  if [ "$v" = none ]; then : > "$f"; else
    echo "12-15 01:27:06.522  5940  5940 I ORION   : insets status=true nav=$v ime=0 navBottom=0 gesture=24 cutoutTop=0" > "$f"
  fi
  printf '%s' "$f"
}
: > "$tmp/empty-log.txt"

# 3. the window manager's own answer, in the words the callers compare against
out=$(run_bar "$(mk_dump true)" "$tmp/empty-log.txt")
case "$out" in
  *"ANSWER=visible"*) say "PASS the bar's window says isVisible=true: bar_state answers visible" ;;
  *) say "FAIL isVisible=true did not answer visible. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac
out=$(run_bar "$(mk_dump false)" "$tmp/empty-log.txt")
case "$out" in
  *"ANSWER=hidden"*) say "PASS the bar's window says isVisible=false: bar_state answers hidden, which is what the caller asks" ;;
  *) say "FAIL isVisible=false did not answer hidden - this is the defect that made run 49437069419 exit 3. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac

# 4. no NavigationBar window at all: the app's own insets answer, and it says which reading spoke
out=$(run_bar "$(mk_dump none)" "$(insets_line true)")
case "$out" in
  *"ANSWER=visible"*) : ;;
  *) say "FAIL no NavigationBar window + nav=true: expected visible. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac
case "$out" in
  *"reading 2 answered from the app's own insets"*) say "PASS no NavigationBar window: the app's insets answered, and the log says which reading spoke" ;;
  *) say "FAIL no NavigationBar window: the fallback answered without saying which reading it was"; fail=1 ;;
esac
out=$(run_bar "$(mk_dump none)" "$(insets_line false)")
case "$out" in
  *"ANSWER=hidden"*) say "PASS no NavigationBar window + nav=false: the app's insets answer hidden" ;;
  *) say "FAIL no NavigationBar window + nav=false: expected hidden. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac

# 5. neither reading: unknown, and both readings named with what they said
out=$(run_bar "$(mk_dump none)" "$tmp/empty-log.txt")
case "$out" in
  *"ANSWER=unknown"*) : ;;
  *) say "FAIL neither reading: expected unknown. Output was:"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
esac
case "$out" in
  *"neither reading could say"*"reading 1"*"reading 2"*) say "PASS neither reading: the row names both readings and what each said instead of answering 'false'" ;;
  *) say "FAIL neither reading: the row did not name both readings"; fail=1 ;;
esac
case "$out" in
  *"Window #3 Window{aaa u0 StatusBar}"*|*"the dump's own record of the bar"*) say "PASS neither reading: the dump it read is printed, so the next reader sees the window manager's own words" ;;
  *) say "FAIL neither reading: the dump was not printed"; fail=1 ;;
esac

# CONTROL 1: the loop shape that shipped - six attempts, no break on success - must print the extra lines.
old_loop='for i in $(seq 1 3); do
  tap_report "the camera permission dialog" "Allow" 1 || true
  sleep 0
done'
{
  printf '%s\n' '#!/usr/bin/env bash' 'set -euo pipefail'
  printf '%s\n' "$tap_report_fn"
  printf '%s\n' "$old_loop"
} > "$tmp/oldloop.sh"
rm -f "$tmp/calls"
out=$(TAP_SEQ=0,1,1 TAP_CALLS_FILE="$tmp/calls" bash "$tmp/oldloop.sh" 2>&1; echo "CALLS=$(cat "$tmp/calls" 2>/dev/null || echo 0)")
case "$out" in
  *"NOTHING MATCHED"*) say "PASS control: the shipped loop prints NOTHING MATCHED after a tap that landed, which is what made run 49437069419 read as a missing dialog" ;;
  *) say "FAIL control: the shipped loop did not reproduce the extra lines, so the control is not a control"; fail=1 ;;
esac

# CONTROL 2: bar_state printing the raw field must not satisfy the callers' words.
old_bar=$(printf '%s\n' "$bar_state_fn" | sed 's/    true)  echo "visible"; return 0 ;;/    true)  echo "true"; return 0 ;;/; s/    false) echo "hidden";  return 0 ;;/    false) echo "false"; return 0 ;;/')
case "$old_bar" in
  *'echo "true"'*) : ;;
  *) say "FAIL control: could not rebuild the raw-field bar_state, so the control is not a control"; fail=1 ;;
esac
if [ -n "$old_bar" ]; then
  {
    printf '%s\n' '#!/usr/bin/env bash' 'set -euo pipefail'
    printf '%s\n' "$old_bar"
    printf '%s\n' 'echo "ANSWER=$(bar_state)"'
  } > "$tmp/oldbar.sh"
  out=$(PATH="$tmp/bin:$PATH" ADB_DUMP="$(mk_dump false)" ADB_LOGCAT="$tmp/empty-log.txt" bash "$tmp/oldbar.sh" 2>&1)
  case "$out" in
    *"ANSWER=false"*) say "PASS control: the raw-field reader answers 'false', which no caller compares against - the defect, reproduced" ;;
    *) say "FAIL control: the raw-field reader did not reproduce the defect"; printf '%s\n' "$out" | sed 's/^/    /'; fail=1 ;;
  esac
fi

if [ "$fail" = 0 ]; then
  say "PASS: a tap loop that stops when it lands, one line when nothing lands, and a bars row that answers in its callers' words, falls back to the app's insets, and names both readings when neither answers"
else
  say "FAIL: see the lines above"
fi
exit "$fail"
