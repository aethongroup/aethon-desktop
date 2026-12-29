#!/usr/bin/env bash
# crash-excerpt.sh - the reason a process died, out of the logcat the gate already captured.
#
# WHY THIS EXISTS. On 2026-12-29 the STASH gate installed its build, launched it, and reported
# "FAIL: the process was gone 10 s after launch". That sentence is true and useless: the gate had been
# capturing logcat since launch (ev/logcat-full.txt, ev/logcat-live.txt), so the reason was sitting in a
# file on the runner while the verdict said only that the app had died. The delivery step ships ev/*.png,
# so the file died with the runner and nobody could answer "why" without a second run.
#
# A row that says the app died and not why is the same defect as a check that reds for two reasons and
# prints one sentence. This reads the log the gate already has and prints the crash, or says plainly that
# the log carries no crash - which is a different finding and points somewhere else.
#
#   bash tools/android/crash-excerpt.sh ev/logcat-full.txt [--package com.aethon.stash]
#
# EXIT: 0 a crash was found and printed; 3 no crash in the log (the process may have been killed rather
# than crashed); 4 the log could not be read. Never 0 on an empty or missing file: "I found no crash" and
# "I could not look" are different answers.
set -uo pipefail

FILE=""; PKG="com.aethon.stash"
while [ $# -gt 0 ]; do
  case "$1" in
    --package) PKG="$2"; shift 2;;
    --self-test) SELFTEST=1; shift;;
    *) FILE="$1"; shift;;
  esac
done

if [ "${SELFTEST:-0}" = "1" ]; then
  T=$(mktemp -d); fails=0
  ok() { echo "PASS $1"; }
  bad() { echo "FAIL $1"; fails=$((fails+1)); }
  # A crash of our own process, with the stack the reader needs.
  cat > "$T/ours.txt" <<'LOG'
12-29 16:49:01.100  1234  1234 I STASH   : launch
12-29 16:49:02.200  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main
12-29 16:49:02.200  1234  1234 E AndroidRuntime: Process: com.aethon.stash, PID: 1234
12-29 16:49:02.200  1234  1234 E AndroidRuntime: java.lang.UnsatisfiedLinkError: dlopen failed: library "libpython.so" not found
12-29 16:49:02.200  1234  1234 E AndroidRuntime: 	at java.lang.Runtime.loadLibrary0(Runtime.java:1082)
12-29 16:49:02.300  1234  1234 I Zygote  : Process 1234 exited cleanly (0)
LOG
  out=$(bash "$0" "$T/ours.txt" 2>&1); rc=$?
  [ "$rc" = 0 ] || bad "our own crash was not found (rc=$rc)"
  case "$out" in *"FATAL EXCEPTION: main"*) ok "the FATAL EXCEPTION line is printed";; *) bad "the FATAL EXCEPTION line is missing";; esac
  case "$out" in *"UnsatisfiedLinkError"*) ok "the cause is printed";; *) bad "the cause line is missing";; esac
  case "$out" in *"Runtime.loadLibrary0"*) ok "the stack is printed";; *) bad "the stack is missing";; esac

  # A crash of somebody else's process is not this app's crash, and must not be reported as one.
  cat > "$T/other.txt" <<'LOG'
12-29 16:49:01.100  999  999 E AndroidRuntime: FATAL EXCEPTION: main
12-29 16:49:01.100  999  999 E AndroidRuntime: Process: com.android.systemui, PID: 999
12-29 16:49:01.100  999  999 E AndroidRuntime: java.lang.IllegalStateException: nope
LOG
  out=$(bash "$0" "$T/other.txt" 2>&1); rc=$?
  [ "$rc" = 3 ] || bad "another process's crash was reported as ours (rc=$rc)"
  case "$out" in *systemui*) ok "the other process is named, not attributed to the app";; *) bad "the other process is not named";; esac

  # A native crash: no FATAL EXCEPTION anywhere, a Fatal signal instead, and the app's own name in the block.
  cat > "$T/ours-native.txt" <<'LOG'
12-29 16:49:01.100  1234  1234 I STASH   : launch
12-29 16:49:03.400  1234  1234 F libc    : Fatal signal 11 (SIGSEGV), code 1 (SEGV_MAPERR), fault addr 0x0 in tid 1234 (com.aethon.stash), pid 1234 (com.aethon.stash)
12-29 16:49:03.500  2000  2000 F DEBUG   : *** *** *** *** *** *** *** *** *** *** *** *** *** *** *** ***
12-29 16:49:03.500  2000  2000 F DEBUG   : pid: 1234, tid: 1234, name: com.aethon.stash  >>> com.aethon.stash <<<
12-29 16:49:03.500  2000  2000 F DEBUG   : backtrace:
12-29 16:49:03.500  2000  2000 F DEBUG   :       #00 pc 0000000000123456  /data/app/lib/x86_64/libpython.so
LOG
  out=$(bash "$0" "$T/ours-native.txt" 2>&1); rc=$?
  [ "$rc" = 0 ] || bad "a native crash was not found (rc=$rc)"
  case "$out" in *"NATIVE crash"*) ok "a native crash is named as native, not as a kill";; *) bad "the native crash is not named as native";; esac
  case "$out" in *libpython.so*) ok "the native backtrace is printed";; *) bad "the native backtrace is missing";; esac

  # No crash at all is its own answer.
  printf '12-29 16:49:01.100  1234  1234 I STASH   : still running\n' > "$T/none.txt"
  out=$(bash "$0" "$T/none.txt" 2>&1); rc=$?
  [ "$rc" = 3 ] || bad "a log with no crash did not answer 3 (rc=$rc)"
  case "$out" in *"no FATAL EXCEPTION"*) ok "the no-crash sentence says so";; *) bad "the no-crash sentence is missing";; esac
  case "$out" in *"the log covers 12-29 16:49:01"*) ok "the no-crash answer says what the log covers";; *) bad "the no-crash answer does not say what the log covers";; esac

  # A missing file is not a pass.
  bash "$0" "$T/does-not-exist.txt" >/dev/null 2>&1; rc=$?
  [ "$rc" = 4 ] || bad "a missing log did not answer 4 (rc=$rc)"
  rm -rf "$T"
  if [ "$fails" -gt 0 ]; then echo "crash-excerpt selftest FAILED: $fails case(s)"; exit 1; fi
  echo "crash-excerpt selftest passed: our Java crash printed with its cause and stack, a native crash named as native with its backtrace, another process's crash named and not attributed to the app, no crash answered as its own finding, a missing log refused"
  exit 0
fi

[ -n "$FILE" ] || { echo "COULD NOT LOOK: no logcat file was named"; exit 4; }
[ -r "$FILE" ] || { echo "COULD NOT LOOK: no readable logcat at $FILE"; exit 4; }

# The block: from the FATAL EXCEPTION line for our package to the end of that stack. A logcat can carry
# several crashes, so the LAST one is taken - it is the one that killed the process being measured.
BLOCK=$(awk -v pkg="$PKG" '
  /FATAL EXCEPTION/ { start=NR; buf=$0; mine=0; n=1; next }
  start && n < 40 { buf = buf "\n" $0; n++
                    if ($0 ~ ("Process: " pkg)) mine=1
                    if ($0 ~ /^[-0-9]{2}[-: ]/ && $0 ~ /I |D |W |E / && $0 !~ /AndroidRuntime/) { if (mine) { print buf; print "---" } start=0 }
                    next }
  END { if (start && mine) print buf }
' "$FILE")

if [ -n "$BLOCK" ]; then
  echo "=== the crash the log carries (last FATAL EXCEPTION for $PKG)"
  printf '%s\n' "$BLOCK" | tail -40
  exit 0
fi

# A NATIVE CRASH IS NOT A JAVA CRASH, and until this line existed the reader would have called one a kill.
# Measured while writing it: libpython, libffmpeg and libqjs are packaged per ABI, so a native fault on the
# emulator's x86_64 is exactly the shape that leaves no FATAL EXCEPTION behind - logcat carries "Fatal signal
# 11", the debuggerd block and a backtrace instead, and a reader that only looks for AndroidRuntime would
# report "the process was killed", which points the next hour at the device instead of at the library.
NATIVE=$(awk -v pkg="$PKG" '
  /Fatal signal/ || /Abort message/ { hit=1 }
  hit { print; n++ }
  n >= 30 { exit }
' "$FILE")
if [ -n "$NATIVE" ] && printf '%s' "$NATIVE" | grep -qiE "$PKG|stash"; then
  echo "=== a NATIVE crash in the log (not a Java exception): the process died in native code"
  printf '%s\n' "$NATIVE" | head -30
  exit 0
fi

# No crash for our package. Somebody else's may be in the log, and saying so stops the reader looking here.
OTHER=$(grep -A2 'FATAL EXCEPTION' "$FILE" 2>/dev/null | grep -m1 'Process:' | sed 's/^[^P]*Process: //' || true)
if [ -n "$OTHER" ]; then
  echo "no FATAL EXCEPTION for $PKG in $FILE, and the process still went away - the log carries a crash of $OTHER instead, which is not this app's crash. A process that disappears without a FATAL EXCEPTION was killed (low memory, a force-stop, or the launcher's own cleanup), which is a different finding from a crash."
else
  # WHETHER THE LOG COVERS THE DEATH AT ALL. A log that starts after the process died, or one the buffer
  # truncated, answers "no crash" for a reason that has nothing to do with the app - and the reader must say
  # which of the two it is looking at rather than assume the log is complete. The first and last timestamps
  # are printed so a person can compare them with the moment the process was found gone.
  FIRST=$(head -1 "$FILE" 2>/dev/null | cut -c1-18)
  LAST=$(tail -1 "$FILE" 2>/dev/null | cut -c1-18)
  echo "no FATAL EXCEPTION for $PKG in $FILE, and no other process crashed either - so the process went away without a Java crash: killed, force-stopped, or the system reclaimed it. That is a different finding from a crash, and it points at the device or the launch, not at an exception."
  echo "the log covers ${FIRST:-<no first line>} to ${LAST:-<no last line>} - if that ends well before the process was found gone, this log does not cover the death and its silence is not evidence about the app."
fi
exit 3
