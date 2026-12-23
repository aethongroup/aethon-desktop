#!/usr/bin/env bash
# A GATE THAT COULD NOT LOOK MUST SAY SO, AND MUST NOT CALL A SYSTEM REFUSAL A FAILURE OF THE APP.
#
# Main's requirement, 2026-12-23: the Al-Mahdy gate started the app without waiting for sys.boot_completed and
# threw every launch's output away, so a start the system refused - java.lang.IllegalStateException: Too early to
# start activity - was invisible and whatever was on screen was reported as the product.
#
# This test does not copy the gate's code: it extracts the helper block out of almahdy-android-src/gate/run.sh as
# it is on disk, points its source line at the real gate-common/launch-app.sh, and runs it against a fake adb.
#   1. the system refuses every start -> the gate exits 3 with COULD-NOT-RUN, naming the refusal
#   2. a clean launch                -> the gate stays quiet: no refusal line, exit 0
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
RUN="$HERE/../run.sh"
LAUNCHER=$(cd "$HERE/../../.." && pwd)/gate-common/launch-app.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0
ok() { printf 'ok   %s\n' "$1"; }
no() { printf 'FAIL %s\n' "$1"; bad=1; }

[ -f "$RUN" ] || { echo "FAIL: $RUN is not on disk"; exit 1; }
[ -f "$LAUNCHER" ] || { echo "FAIL: $LAUNCHER is not on disk, so the gate's launcher cannot be exercised"; exit 1; }

# the helper block, as it stands in run.sh
start=$(grep -n '^# THE INSTRUMENT HAS TO KNOW WHEN IT DID NOT LOOK' "$RUN" | head -1 | cut -d: -f1)
last=$(grep -n 'aethon_launch "\$PKG"' "$RUN" | head -1 | cut -d: -f1)
[ -n "$start" ] && [ -n "$last" ] || { echo "FAIL: the helper block is not in run.sh where this test expects it (marker=$start alm_launch=$last)"; exit 1; }
end=$(awk -v s="$last" 'NR>s && /^}$/{print NR; exit}' "$RUN")
[ -n "$end" ] || { echo "FAIL: the end of alm_launch could not be found"; exit 1; }
sed -n "${start},${end}p" "$RUN" > "$T/block.sh"
grep -q 'alm_launch' "$T/block.sh" || { echo "FAIL: the helper block could not be extracted from run.sh (no alm_launch in it)"; exit 1; }
sed -i "s#\$(dirname \"\$0\")/../../../gate-common/launch-app.sh#$LAUNCHER#" "$T/block.sh"
grep -q "$LAUNCHER" "$T/block.sh" || { echo "FAIL: the source line in the extracted block did not point at $LAUNCHER"; exit 1; }

mkdir -p "$T/bin"
cat > "$T/bin/adb" <<'ADB'
#!/usr/bin/env bash
set -u
case "$*" in
  *"getprop sys.boot_completed"*) echo 1 ;;
  *"am start"*)
    if [ "$(cat "$FAKE/refuse" 2>/dev/null || echo 0)" = 1 ]; then
      printf 'Exception occurred while executing start:\njava.lang.IllegalStateException: Too early to start activity.\n'
    else
      printf 'Status: ok\nActivity: com.aethon.almahdy/.MainActivity\nTotalTime: 812\nWaitTime: 830\n'
    fi ;;
  *"dumpsys window"*) echo "  mCurrentFocus=Window{e55374 u0 com.aethon.almahdy/com.aethon.almahdy.MainActivity}" ;;
  *) : ;;
esac
exit 0
ADB
chmod +x "$T/bin/adb"
printf '#!/usr/bin/env bash\nexit 0\n' > "$T/bin/sleep"; chmod +x "$T/bin/sleep"

run_case() { # run_case <name> <refuse 0|1>
  local name="$1" refuse="$2"
  mkdir -p "$T/$name"; echo "$refuse" > "$T/$name/refuse"
  FAKE="$T/$name" PATH="$T/bin:$PATH" PKG=com.aethon.almahdy ACT=com.aethon.almahdy/.MainActivity \
    AETHON_LAUNCH_ATTEMPTS=1 AETHON_REFUSAL_WAITS=1 AETHON_FOCUS_POLL_SECONDS=2 \
    bash -c 'set -euo pipefail
      ROWS=/tmp/launch-refusal-rows.txt; : > "$ROWS"
      stop() { printf "COULD-NOT-RUN|[the suite'"'"'s own precondition: read] the suite cannot continue: %s\n" "$1" >> "$ROWS"; echo "COULD-NOT-RUN: [the suite'"'"'s own precondition: read] the suite cannot continue: $1"; exit 3; }
      . "$1"
      alm_launch /tmp/launch-refusal-out.txt' _ "$T/block.sh" 2>&1
  RC=$?
  return "$RC"
}

refused_out=$(run_case refused 1 2>&1); RC=$?
[ "$RC" -eq 3 ] && ok "a system that refuses every start ends the gate at 3, not 1" || no "a system that refuses every start ended $RC, not 3"
case "$refused_out" in *COULD-NOT-RUN*) ok "and it says COULD-NOT-RUN" ;; *) no "it did not say COULD-NOT-RUN: $refused_out" ;; esac
case "$refused_out" in *"Too early to start activity"*) ok "and it names the refusal it got" ;; *) no "it did not name the refusal: $refused_out" ;; esac

clean_out=$(run_case clean 0 2>&1); RC=$?
[ "$RC" -eq 0 ] && ok "a clean launch leaves the gate running" || no "a clean launch ended $RC, not 0"
case "$clean_out" in *refus*|*COULD-NOT-RUN*) no "a clean launch mentions a refusal: $clean_out" ;; *) ok "and a clean launch says nothing about a refusal" ;; esac
case "$clean_out" in *"the app is in front"*) ok "and it reports the app arriving" ;; *) no "it did not report the app arriving: $clean_out" ;; esac

if [ "$bad" -eq 0 ]; then echo "launch-refusal: the planted refusal is COULD-NOT-RUN and a clean launch stays quiet"; else echo "launch-refusal: FAIL"; fi
exit "$bad"
