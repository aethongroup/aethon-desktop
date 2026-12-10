#!/usr/bin/env bash
# Deciding whether the app left, from more than one read.
#
# Why this file exists. On 10 Dec the back row failed with
#
#   round 1: FAIL - opening a story left the app, before any back press
#     app process: 2741
#     focused window:   mCurrentFocus=Window{f4e4444 u0 com.aethon.nur/com.aethon.nur.MainActivity}
#
# on a run whose own evidence said the opposite: the process was alive, the focused window was Nur's
# own activity, there were 0 ANR lines and 0 tile-memory lines, and the logcat it had just dumped showed
# the tap working - history=...#/q canBack=true, then loaded=...#/q. Opening a story is a full page load
# in this app, so the WebView re-creates; the single dumpsys read taken at that instant came back
# without the focus line, and one read at the worst moment was credited as a verdict.
#
# So the decision is taken from bounded reads, every one of them printed with its answer, and it says
# "left" only when the process is gone or another app is in front on every read. The rule cuts both
# ways on purpose: one read that says "in front" keeps the row off the red, and a run where no read
# could be taken is a could-not-measure, never a pass.
#
# usage: left_app <label> <attempts>
#   0  the app is in front (at least one read said so)
#   1  the app left - its process is gone, or another app is in front on every read that could look
#   2  could not measure - no window list could be read, so nothing was decided
#
# The two primitives below are functions so back-row-test.sh can stand in for the device: a row about
# the instrument has to be proved against a known instrument, not only against a phone.

# No separate focus_line read any more: the message and the verdict must come from the same dump, or the
# row can print the app in front while deciding it left. FOCUS_LINE is set by in_front from the dump it judged.
# The package under test. gate.sh sets this before sourcing this file; the planted test sources it on its
# own, and an unbound variable inside the decision that says whether the app left is the same class of
# fault as a value defaulted to a plausible one. It is named once, here, with Nur's package as the
# default a caller may override.
: "${PKG:=com.aethon.nur}"

# defaulted-input-ok: FOCUS_LINE is set by in_front from the dump it judged, before any read of it; an
# empty one means in_front has not run, and the only comparison it feeds is the instrument-fault case,
# which an empty line cannot match
focus_line() { printf '%s' "${FOCUS_LINE:-}"; }
focus_read() { in_front; }        # 0 in front, 1 not in front; sets FOCUS_READ and FOCUS_WHY
proc_pid() { adb shell pidof "$PKG" 2>/dev/null | tr -d '\r'; }

left_app() { # <label> <attempts>
  local label=${1:?label} attempts=${2:-4}
  local i=0 infront=0 outfront=0 unreadable=0 pid="" why=""
  while [ "$i" -lt "$attempts" ]; do
    i=$((i+1))
    if focus_read; then
      infront=$((infront+1))
      echo "    read $i: in_front=1 branch=pass focus='${FOCUS_LINE:-none}'"
      break
    fi
    if [ "${FOCUS_READ:-yes}" = no ]; then
      unreadable=$((unreadable+1))
      why=${FOCUS_WHY:-no reason given}
      echo "    read $i: could not read the window list ($why)"
    else
      outfront=$((outfront+1))
      echo "    read $i: in_front=${FOCUS_EVAL:-0} branch=not-front focus='${FOCUS_LINE:-none}'"
      # The assertion the header should have pointed at: a read that prints our package in the focus
      # line and still says not-in-front is the instrument contradicting itself. That is a
      # could-not-measure, never a verdict, and it is checked here rather than described in a comment.
      case "${FOCUS_LINE:-}" in
        *"$PKG/"*)
          echo "    INSTRUMENT FAULT: this read printed a focus line naming $PKG and still decided not-in-front, so the row is not measuring what it prints"
          return 2 ;;
      esac
    fi
    [ "$i" -lt "$attempts" ] && sleep 2
  done

  if [ "$infront" -gt 0 ]; then
    echo "    reads: $i taken, $infront in front, $outfront not, $unreadable unreadable -> the app is in front"
    return 0
  fi

  # A dead process is the one piece of evidence that does not depend on the instrument.
  pid=$(proc_pid || true)
  if [ -z "$pid" ]; then
    echo "    reads: $i taken, $outfront not in front, $unreadable unreadable; the app's process is gone -> it left"
    return 1
  fi

  # The process is alive, so "another app in front on every read" has to mean every read. A read that
  # could not look is not a read that said "out": with the app still alive and most of the reads blind,
  # the honest answer is that nothing was decided, and the row says NOT MEASURED rather than blame the
  # app for what the instrument missed.
  if [ "$outfront" -gt 0 ] && [ "$unreadable" -eq 0 ]; then
    echo "    reads: $i taken, all not in front, the app is alive (pid $pid) but another window was in front on every read -> it left the screen"
    return 1
  fi

  echo "    reads: $i taken, $outfront not in front, $unreadable unreadable, the app is alive (pid $pid)${why:+ ($why)} -> nothing was decided about the app"
  return 2
}
