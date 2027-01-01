#!/usr/bin/env bash
# The identity of the task being dismissed from recents, and whether a dump still names it.
#
# Why this is its own file, and why both readers are here. Run 53170980446 (2026-01-01) reported NOT
# MEASURED on a device that plainly held the task:
#   - its reader asked for five space-separated fields inside ActivityRecord{...} and this image prints
#     three: topResumedActivity=ActivityRecord{13cef10 u0 com.aethon.nur/.MainActivity} t9
#   - it read the identity AFTER KEYCODE_APP_SWITCH had put the overview on the glass, so the resumed
#     record named the launcher, not the app
#   - it counted surviving lines with grep -c "$TASKID", which also counts t90 for t9
#
#   recents-id.sh id <recents-dump> <activities-dump>
#       prints "t9<TAB>which reader<TAB>the line it came from" and exits 0, or exits 1 naming neither.
#   recents-id.sh hits <taskid> <dump>...
#       prints the number of lines that still name that task, or "unread" when no dump could be read.
#       "unread" is never 0: a dump that could not be read is not a task that is gone.
set -uo pipefail
PKG=${PKG:-com.aethon.nur}
PKGRE=$(printf '%s' "$PKG" | sed 's/\./\\./g')

id() {
  local rec="${1:-}" act="${2:-}" line tok
  if [ -s "$rec" ]; then
    # Two shapes, because this image prints the second: run 53172367474 wrote
    #   * Recent #0: Task{3b4b04d #11 type=standard A=10174:com.aethon.nur}
    # and older ones print Recent #0: ActivityRecord{8a4a1c8 u0 com.aethon.nur/.MainActivity t9}
    line=$(grep -m1 -E "^[[:space:]]*\*? ?Recent #[0-9]+: ActivityRecord\{[^}]*${PKGRE}" "$rec" 2>/dev/null || true)
    if [ -n "$line" ]; then
      tok=$(printf '%s\n' "$line" | grep -oE '[[:space:]]t[0-9]+([[:space:]}]|$)' | grep -oE 't[0-9]+' | head -1)
    else
      line=$(grep -m1 -E "^[[:space:]]*\*? ?Recent #[0-9]+: Task\{[^}]*${PKGRE}" "$rec" 2>/dev/null || true)
      if [ -n "$line" ]; then
        # only the id inside the braces: "Recent #0:" carries a number too, and it is not the task
        tok=$(printf '%s\n' "${line#*\{}" | grep -oE '#[0-9]+' | head -1 | tr -d '#')
        [ -n "${tok:-}" ] && tok="t$tok"
      fi
    fi
    if [ -n "${tok:-}" ] && [ -n "${line:-}" ]; then
      printf '%s\tdumpsys activity recents\t%s\n' "$tok" "$(printf '%s' "$line" | cut -c1-200)"
      return 0
    fi
  fi
  if [ -s "$act" ]; then
    # topResumedActivity=ActivityRecord{13cef10 u0 com.aethon.nur/.MainActivity} t9}
    line=$(grep -m1 -E "(topResumedActivity|mResumedActivity)=ActivityRecord\{[^}]*${PKGRE}[^}]*\}" "$act" 2>/dev/null || true)
    if [ -n "$line" ]; then
      tok=$(printf '%s\n' "$line" | grep -oE '\}[[:space:]]*t[0-9]+' | grep -oE 't[0-9]+' | head -1)
      if [ -n "$tok" ]; then
        printf '%s\tdumpsys activity activities (resumed record)\t%s\n' "$tok" "$(printf '%s' "$line" | cut -c1-200)"
        return 0
      fi
    fi
  fi
  return 1
}

hits() {
  local tok="${1:-}"; shift || true
  [ -n "$tok" ] || { echo 0; return 0; }
  local num="${tok#t}" total=0 n f readable=0
  for f in "$@"; do
    [ -s "$f" ] || continue
    readable=1
    # The task id as its own token, or as taskId=<n>. A bare substring match would count t90 for t9 and
    # report a task that is gone as still there.
    n=$(grep -cE "(^|[^A-Za-z0-9_])${tok}([^A-Za-z0-9_]|$)|taskId=${num}([^0-9]|$)" "$f" 2>/dev/null || true)
    total=$(( total + ${n:-0} ))
  done
  if [ "$readable" -eq 0 ]; then echo unread; return 0; fi
  echo "$total"
}

case "${1:-}" in
  id)   shift; id "${1:-}" "${2:-}" ;;
  hits) shift; hits "$@" ;;
  *) echo "usage: recents-id.sh id <recents-dump> <activities-dump> | hits <taskid> <dump>..." >&2; exit 2 ;;
esac
