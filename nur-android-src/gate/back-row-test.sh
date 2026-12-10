#!/usr/bin/env bash
# Planted proof for back-row.sh, the decision behind the back row.
#
# The row this replaces had one failure mode and the fix could have had the other: a single read at the
# worst moment called a live app "left", and a retry that can only ever say "still here" would call a
# real exit "in front". Both are the same fault - a row whose answer is set before it looks. So each
# case below plants the reads and the process state and asserts the verdict, including the two that
# must not be confused: the 10 Dec flake (one bad read, then the app in front) is a pass, and another
# app in front on every read with the process alive is a real exit.
#
#   bash nur-android-src/gate/back-row-test.sh     exit 0 only if every planted case reads right
set -uo pipefail
here=$(dirname "${BASH_SOURCE[0]}")
. "$here/back-row.sh"

sleep() { :; }   # the planted reads are instant; the real gap is not what is being proved
SEQ=(); IDX=0; PLANT_PID=""
focus_read() {
  local v=${SEQ[$IDX]:-out}
  IDX=$((IDX+1))
  case "$v" in
    in)     FOCUS_READ=yes; FOCUS_WHY=; return 0 ;;
    out)    FOCUS_READ=yes; FOCUS_WHY=; return 1 ;;
    unread) FOCUS_READ=no;  FOCUS_WHY="planted: dumpsys window returned nothing"; return 1 ;;
    *)      FOCUS_READ=no;  FOCUS_WHY="planted: unknown read"; return 1 ;;
  esac
}
focus_line() { echo "planted: mCurrentFocus=Window{1 u0 com.other.app/.Main}"; }
proc_pid() { printf '%s' "$PLANT_PID"; }

FAILS=0; CASES=0
check() { # <name> <want-rc> <sequence> <pid> <must-say> <must-not-say>
  local name=$1 want=$2 seq=$3 pid=$4 must=$5 mustnot=$6 out rc
  CASES=$((CASES+1))
  SEQ=($seq); IDX=0; PLANT_PID=$pid
  out=$(left_app "planted" 4); rc=$?
  echo "  case: $name"
  printf '%s\n' "$out" | sed 's/^/    /'
  local bad=""
  [ "$rc" = "$want" ] || bad="verdict $rc, wanted $want"
  case "$out" in *"$must"*) ;; *) bad="${bad:+$bad; }the reads do not say \"$must\"" ;; esac
  case "$out" in *"$mustnot"*) bad="${bad:+$bad; }the reads say \"$mustnot\" and should not" ;; esac
  if [ -n "$bad" ]; then FAILS=$((FAILS+1)); echo "  -> FAIL ($bad)"; else echo "  -> ok (verdict $rc)"; fi
}

echo "--- planted reads for the back row"
# The ordinary story open, read cleanly.
check "the app is in front" 0 "in in in in" "4242" "the app is in front" "it left"
# 10 Dec: the first read came back without the focus line, the next one found the app in front.
check "one bad read, then the app in front" 0 "out in out out" "4242" "reads: 2 taken, 1 in front" "it left"
# A deliberate exit: the process is gone.
check "the process is gone" 1 "out out out out" "" "process is gone" "the app is in front"
# Another app brought to the front: the process is still alive, so this must still say left.
check "another app in front, app still alive" 1 "out out out out" "4242" "another window was in front on every read" "the app is in front"
# The instrument could not look: nothing was decided, and it is not a pass.
check "the window list cannot be read" 2 "unread unread unread unread" "4242" "nothing was decided" "the app is in front"
# A first read that fails, then the instrument dies: still nothing decided, still not a pass.
check "one bad read, then nothing readable" 2 "out unread unread unread" "4242" "nothing was decided" "the app is in front"

# The assertion the row now carries, planted so it is seen to refuse: a read that prints our package in
# the focus line and still decides not-in-front is the instrument contradicting itself, and that is a
# could-not-measure, never a verdict on the app. Run 48503790849 printed exactly that four times and the
# row failed anyway, so the case that reproduces it belongs here.
CASES=$((CASES+1))
echo "  case: a read prints our package and still says not-in-front"
out=$(
  focus_read() { FOCUS_READ=yes; FOCUS_WHY=; FOCUS_LINE="mCurrentFocus=Window{fa17701 u0 $PKG/$PKG.MainActivity}"; return 1; }
  proc_pid() { printf '4242'; }
  left_app "planted" 4
); rc=$?
printf '%s\n' "$out" | sed 's/^/    /'
bad=""
[ "$rc" = 2 ] || bad="verdict $rc, wanted 2"
case "$out" in *"INSTRUMENT FAULT"*) ;; *) bad="${bad:+$bad; }the row did not name the instrument fault" ;; esac
case "$out" in *"com.aethon.nur"*) ;; *) bad="${bad:+$bad; }the reading it contradicted itself about was not printed" ;; esac
if [ -n "$bad" ]; then FAILS=$((FAILS+1)); echo "  -> FAIL ($bad)"; else echo "  -> ok (verdict $rc)"; fi

echo "--- $CASES planted cases, $FAILS wrong"
if [ "$FAILS" -ne 0 ]; then
  echo "VERDICT FAIL [back row] $FAILS of $CASES planted cases read wrong"
  exit 1
fi
echo "VERDICT PASS [back row] all $CASES planted cases read right: a flake is not an exit, and a dead instrument is not a pass"
