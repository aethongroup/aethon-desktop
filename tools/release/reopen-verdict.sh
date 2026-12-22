#!/usr/bin/env bash
# Did the app come back on its own after an in-app update?
#
# This is the experience half of an update proof, and it is not the same claim as the update itself. "The
# package went from X to Y" is a fact about the installed bytes; "the app came back afterwards" is what the
# person sees, and the update sheet promises it in product text ("Updated. The app will reopen on its own").
#
# Run 49072455325 measured the first and printed "reopen: not within 90s" for the second - and that line was
# two different answers wearing one sentence: the reading had been taken and the launcher was in front (a
# no), or the reading had failed and nobody had looked (not measured). A check that cannot look must not say
# the same thing as a check that looked and said no.
#
# So there are three states, and the line says which one it is:
#   yes, after about Ns          the app was the resumed activity
#   no - Ns of reading ...       the reading worked and the app was never the resumed activity
#   not measured - ...           the resumed activity could not be read at all
# and, separately, whether the app's process existed at the end, because an app that updated and is running
# but not in front is a different thing from one that is gone.
#
# usage: reopen-verdict.sh <package> <out-file> [polls] [seconds-between-polls]
#        reopen-verdict.sh --selftest
# The verdict line goes to stdout and is appended to <out-file> with the readings under it.
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }

read_reopen() { # pkg out polls gap
  local pkg="$1" out="$2" polls="$3" gap="$4"
  local i TOP FRONT ALIVE APPFRONT REOPEN WINDOW
  APPFRONT=no
  REOPEN="not measured - the resumed activity could not be read"
  TOP=""; FRONT=""
  for i in $(seq 1 "$polls"); do
    TOP=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' || true)
    if [ -n "$TOP" ]; then
      FRONT=$(printf '%s' "$TOP" | sed -e 's/^.*u0 //' -e 's/[ }].*$//')
      case "$TOP" in
        *"$pkg"*) APPFRONT=yes; REOPEN="yes, after about $((i*gap))s"; break ;;
        *) REOPEN="no - $((polls*gap))s of reading, the app was never the resumed activity" ;;
      esac
    fi
    sleep "$gap"
  done
  ALIVE=$(adb shell pidof "$pkg" 2>/dev/null | tr -d '\r' || true)
  if [ -n "$ALIVE" ]; then ALIVE="yes ($ALIVE)"; else ALIVE="no - no process for $pkg"; fi
  {
    echo "reopen: $REOPEN"
    echo "  resumed activity at the end: ${TOP:-could not be read}"
    echo "  what was in front: ${FRONT:-could not be read}"
    echo "  the app's process at the end: $ALIVE"
    echo "  which claim this is: the reopen line is the experience - did the app come back on its own after the update. The update verdict above it is the fact - did the installed package change version. They are separate claims and only the first is about what the person sees."
  } >> "$out"
  printf '%s\n' "$REOPEN"
}

if [ "${1:-}" = "--selftest" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  mkdir -p "$T/bin"
  cat > "$T/bin/adb" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *dumpsys*) cat "$STUB_FRONT" 2>/dev/null ;;
  *pidof*)   printf '%s' "${STUB_PID:-}" ;;
esac
STUB
  chmod +x "$T/bin/adb"
  export PATH="$T/bin:$PATH"
  FAILS=0; CASES=0
  case_run() { # name want expected front pid
    local name="$1" want="$2" front="$3" pid="$4" got out
    CASES=$((CASES+1))
    printf '%s\n' "$front" > "$T/front"
    : > "$T/out"
    got=$(STUB_FRONT="$T/front" STUB_PID="$pid" read_reopen com.example.app "$T/out" 3 0)
    case "$got" in
      *"$want"*) echo "PASS: $name -> $got" ;;
      *) echo "FAIL: $name -> got '$got', wanted '$want'"; FAILS=$((FAILS+1)) ;;
    esac
  }
  case_run "the app is in front"        "yes, after about" "  topResumedActivity=ActivityRecord{9c89c08 u0 com.example.app/.Main} t8}" "1234"
  case_run "the launcher is in front"   "no - "            "  topResumedActivity=ActivityRecord{9c89c08 u0 com.android.launcher3/.Launcher} t8}" "1234"
  case_run "nothing could be read"      "not measured"     "" ""
  # The distinction that matters: a launcher in front with the app's process alive is a no, not an unknown.
  printf '%s\n' "  topResumedActivity=ActivityRecord{9c89c08 u0 com.android.launcher3/.Launcher} t8}" > "$T/front"
  : > "$T/out"
  STUB_FRONT="$T/front" STUB_PID="4242" read_reopen com.example.app "$T/out" 2 0 >/dev/null
  CASES=$((CASES+1))
  if grep -q "the app's process at the end: yes (4242)" "$T/out"; then
    echo "PASS: the process reading is written even when the app is not in front"
  else
    echo "FAIL: the process reading was not written"; cat "$T/out" | sed 's/^/    /'; FAILS=$((FAILS+1))
  fi
  # And the reverse: a reading that failed must not be reported as a no.
  : > "$T/out"
  printf '%s\n' "" > "$T/front"
  STUB_FRONT="$T/front" STUB_PID="" read_reopen com.example.app "$T/out" 2 0 >/dev/null
  CASES=$((CASES+1))
  if grep -q "^reopen: not measured" "$T/out"; then
    echo "PASS: an unreadable screen is reported as not measured, not as a no"
  else
    echo "FAIL: an unreadable screen was reported as something else"; cat "$T/out" | sed 's/^/    /'; FAILS=$((FAILS+1))
  fi
  echo
  if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES cases do not hold"; exit 1; fi
  echo "PASS: all $CASES cases hold - the three states are told apart, and the process reading is separate"
  exit 0
fi

PKG="${1:?usage: reopen-verdict.sh <package> <out-file> [polls] [gap]}"
OUT="${2:?usage: reopen-verdict.sh <package> <out-file> [polls] [gap]}"
read_reopen "$PKG" "$OUT" "${3:-45}" "${4:-2}"
