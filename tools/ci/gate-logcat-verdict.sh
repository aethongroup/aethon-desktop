#!/usr/bin/env bash
# What the gate window's own logcat says about the machine, and what an empty one means.
#
# usage: gate-logcat-verdict.sh --log /tmp/gate-logcat.txt [--declared none] [--memory 3072]
#        gate-logcat-verdict.sh --self-test
#
# The emulator action starts `adb logcat -v time > /tmp/gate-logcat.txt` before the gate runs, so the file exists unless the
# capture itself failed. Two things in it are about the machine rather than the product: a renderer out of tile memory, and
# the system killing the app under test. This script counts both and asks for one retry with room to draw when both happen.
#
# AN EMPTY FILE USED TO BE A NOTE AND AN EXIT 0. Measured 2026-12-22 (main's instruction, after the seventh refusal
# reported as a failure in one night): a gate that ran seventeen minutes and recorded nothing came out as a note, so the
# run looked like a pass over a window nobody had watched. An empty capture is a measurement that measured nothing, and the
# honest answer is COULD-NOT-RUN - exit 3 - with the reason.
#
# A PRODUCT THAT DOES NOT READ THE LOG DECLARES IT, BY NAME, IN ITS CALL. `--declared none` is that declaration, and it is
# one line at the call site rather than a silent default: a product that forgot to say anything cannot pass by accident, and
# a product that genuinely does not use the window says so where a reader can find it. Removing the step from a product that
# does not need it is the other correct answer, and it is better than either.
set -uo pipefail

LOG=""; DECLARED=""; MEM=3072
while [ $# -gt 0 ]; do
  case "$1" in
    --log) LOG=${2:-}; shift 2 ;;
    --declared) DECLARED=${2:-}; shift 2 ;;
    --memory) MEM=${2:-3072}; shift 2 ;;
    --self-test) LOG=--self-test; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

emit() {  # key=value into $GITHUB_ENV when there is one, so the retry step can read it
  if [ -n "${GITHUB_ENV:-}" ]; then printf '%s\n' "$1" >> "$GITHUB_ENV"; fi
}

judge() {  # $1 log path, $2 declared, $3 memory
  local log=$1 declared=$2 mem=$3
  if [ ! -s "$log" ]; then
    if [ "$declared" = "none" ]; then
      echo "declared: this product's gate does not read the gate window's logcat, so an empty capture ($log) is not a finding here"
      emit TILE_HITS=0
      emit KILL_HITS=0
      return 0
    fi
    echo "COULD-NOT-RUN: the gate window's logcat ($log) is empty or missing, so whether this machine could draw and whether the system killed the app under test were not measured. That is a fact about this runner, not a finding about the product."
    echo "COULD-NOT-RUN: if this product's gate does not read that file at all, declare it at the call - logcat-declared: none - or remove this step from the product."
    return 3
  fi
  echo "the gate window's logcat: $(wc -l < "$log") line(s)"
  local tile kills
  tile=$(grep -c 'tile memory limits exceeded' "$log" 2>/dev/null || true)
  kills=$(grep -cE 'am_kill : \[[0-9]+,[0-9]+,com\.' "$log" 2>/dev/null || true)
  echo "TILE_HITS=${tile:-0}"
  echo "KILL_HITS=${kills:-0}"
  emit "TILE_HITS=${tile:-0}"
  emit "KILL_HITS=${kills:-0}"
  if [ "${kills:-0}" -gt 0 ]; then
    echo "the guest killed an app process ${kills} time(s) inside the window:"
    grep -E 'am_kill : \[[0-9]+,[0-9]+,com\.' "$log" | tail -5 | sed 's/^/    /' || true
  fi
  if [ "${tile:-0}" -gt 0 ]; then
    echo "note: chromium said 'tile memory limits exceeded' ${tile} time(s) during this gate. That is the"
    echo "      renderer's tile budget, which guest RAM does not buy back (measured 2026-12-12), and it is"
    echo "      not on its own a statement about the app: the rows above say whether anything was drawn."
    grep -m3 'tile memory limits exceeded' "$log" | sed 's/^/    /' || true
  fi
  # THE GUEST'S OWN CAPTURE FAILING IS THE MACHINE, NOT THE APP. On 2026-12-27 the PRISM 1.0.158 cut ran the
  # opens gate, the app drew, and the emulator then failed to bind a texture - "Failed to find ColorBuffer: 150"
  # and "Failed to bind to texture: invalid color buffer" - so the gate answered 3 (COULD NOT MEASURE) and the
  # workflow's own retry step was SKIPPED, because the retry was asked for only when chromium reported tile
  # memory AND the guest killed an app process in the same window. Neither was true here, and one bad emulator
  # ended a release. A renderer that cannot bind a texture has told us about the machine in its own words, so
  # that is a second reason to ask for the retry.
  local renderer
  renderer=$(grep -cE 'Failed to find ColorBuffer|Failed to bind to texture|invalid color buffer|eglCreateWindowSurface failed|Failed to create EGL' "$log" 2>/dev/null || true)
  emit "RENDER_HITS=${renderer:-0}"
  if [ "${renderer:-0}" -gt 0 ]; then
    echo "NOT MEASURED: the guest's own renderer could not bind a texture ${renderer} time(s) inside the window,"
    echo "  so what reached the glass was never captured. That is the machine: the rows above are about a"
    echo "  screen this emulator could not read, not about the app."
    grep -m3 -E 'Failed to find ColorBuffer|Failed to bind to texture|invalid color buffer|eglCreateWindowSurface failed|Failed to create EGL' "$log" | sed 's/^/    /' || true
    local rr=$(( mem + 2048 ))
    if [ "$rr" -gt 6144 ]; then rr=6144; fi
    if [ "$rr" -le "$mem" ]; then rr=$(( mem + 1024 )); fi
    emit RETRY_NEEDED=true
    emit "RETRY_MEMORY=$rr"
    echo "  one retry is asked for, with $rr MB of guest RAM instead of $mem"
  fi
  # A GUEST THAT COULD NOT DRAW FAST ENOUGH IS ALSO A REASON TO RETRY. Measured 2026-12-31, run 53023637892:
  # the gate was stopped at its 22-minute ceiling with TILE_HITS=60, KILL_HITS=0 and RENDER_HITS=0. Neither
  # branch below fired, so the step "Retry once, with a guest that has room to draw" was SKIPPED - the retry
  # written for exactly this case could not fire on it, because it asked for tile evictions AND a kill in the
  # same window. Tile evictions on their own are still not a verdict about the app, and they are not a reason
  # to publish either; they are a reason to try once more on a guest with fewer pixels to draw.
  if [ "${tile:-0}" -gt 0 ] && [ "${kills:-0}" -eq 0 ] && [ "${renderer:-0}" -eq 0 ]; then
    echo "NOT MEASURED: chromium ran out of tile memory ${tile} time(s) with no app process killed and no"
    echo "  renderer failure, so this guest could not draw fast enough for the gate to finish inside its"
    echo "  ceiling. That is the machine: the rows above measured a screen this emulator kept evicting."
    echo "  Guest RAM does not buy back tile budget (measured 2026-12-12), so the retry is asked for at the"
    echo "  same memory and the caller's smaller panel, not at more RAM."
    emit RETRY_NEEDED=true
    emit "RETRY_MEMORY=$mem"
    echo "  one retry is asked for, with $mem MB (unchanged) and the panel this call site asks for"
  fi
  if [ "${tile:-0}" -gt 0 ] && [ "${kills:-0}" -gt 0 ]; then
    echo "NOT MEASURED: chromium ran out of tile memory ${tile} time(s) and the guest killed an app"
    echo "  process ${kills} time(s) inside the same window, so a row that reports something absent from"
    echo "  the glass is reporting this machine, not the app."
    local r=$(( mem + 2048 ))
    if [ "$r" -gt 6144 ]; then r=6144; fi
    if [ "$r" -le "$mem" ]; then r=$(( mem + 1024 )); fi
    emit RETRY_NEEDED=true
    emit "RETRY_MEMORY=$r"
    echo "  one retry is asked for, with $r MB of guest RAM instead of $mem"
  fi
  return 0
}

if [ "${LOG:-}" = "--self-test" ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  n=0; fail=0
  case_run() {  # name expected_rc expected_text log declared
    local name=$1 want=$2 text=$3 log=$4 declared=$5
    export GITHUB_ENV="$T/env.$n"
    : > "$GITHUB_ENV"
    local out rc=0
    out=$(judge "$log" "$declared" 3072 2>&1) || rc=$?
    n=$((n+1))
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qF "$text"; then
      echo "ok   $name"
    else
      fail=$((fail+1)); echo "FAIL $name (exit $rc, wanted $want and \"$text\")"; printf '%s\n' "$out" | sed 's/^/     /'
    fi
  }
  : > "$T/empty.txt"
  case_run 'an empty capture with no declaration is could-not-run' 3 'COULD-NOT-RUN: the gate window' "$T/empty.txt" ''
  case_run 'the deliberate break: a log path that does not exist is could-not-run' 3 'COULD-NOT-RUN: the gate window' "$T/does-not-exist.txt" ''
  case_run 'an empty capture with the declaration is not a finding' 0 'declared: this product' "$T/empty.txt" none
  printf 'I/ActivityManager: am_kill : [0,1234,com.example,100,reason]\n' > "$T/kill.txt"
  case_run 'a kill inside the window is counted' 0 'KILL_HITS=1' "$T/kill.txt" none
  { printf 'W/chromium: tile memory limits exceeded\n'; printf 'W/chromium: tile memory limits exceeded\n'; printf 'I/ActivityManager: am_kill : [0,1234,com.example,100,reason]\n'; } > "$T/both.txt"
  case_run 'tile pressure plus a kill asks for one retry' 0 'one retry is asked for' "$T/both.txt" ''
  export GITHUB_ENV="$T/env-retry"
  : > "$GITHUB_ENV"
  judge "$T/both.txt" '' 3072 >/dev/null 2>&1
  n=$((n+1))
  if grep -q '^RETRY_NEEDED=true$' "$GITHUB_ENV" && grep -q '^RETRY_MEMORY=5120$' "$GITHUB_ENV"; then
    echo 'ok   the retry names its memory'
  else
    fail=$((fail+1)); echo 'FAIL the retry names its memory'; cat "$GITHUB_ENV" | sed 's/^/     /'
  fi
  printf 'E/EGL_emulation: ERROR | Failed to find ColorBuffer: 150\nE/EGL_emulation: ERROR | Failed to bind to texture: invalid color buffer.\n' > "$T/render.txt"
  : > "$GITHUB_ENV"
  bash "$0" --log "$T/render.txt" --declared "" --memory 3072 >/dev/null 2>&1 || true
  if grep -q '^RETRY_NEEDED=true$' "$GITHUB_ENV"; then echo "  ok: a renderer that cannot bind a texture asks for the retry"
  else echo "  FAIL: a renderer that cannot bind a texture did not ask for the retry"; fail=$((fail+1)); fi
  # THIS CASE USED TO ASSERT THE OPPOSITE, and the opposite is what skipped the retry on run 53023637892:
  # tile evictions with no kill and no renderer failure, gate stopped at its ceiling, retry skipped. Tile
  # pressure alone is not a verdict about the app - and it is a reason to try once more on a guest with
  # fewer pixels, which is what the step it gates is for.
  printf 'W/chromium: tile memory limits exceeded\n' > "$T/tile.txt"
  export GITHUB_ENV="$T/env-tile"
  : > "$GITHUB_ENV"
  judge "$T/tile.txt" '' 3072 >/dev/null 2>&1
  n=$((n+1))
  if grep -q '^RETRY_NEEDED=true$' "$GITHUB_ENV" && grep -q '^RETRY_MEMORY=3072$' "$GITHUB_ENV"; then
    echo 'ok   tile pressure alone asks for one retry, at the same memory'
  else
    fail=$((fail+1)); echo 'FAIL tile pressure alone asks for one retry, at the same memory'
  fi
  # The other direction: a window with none of the three reasons must not spend a retry.
  printf 'I/ActivityManager: Displayed com.aethon.nur/.MainActivity: +1s
' > "$T/clean.txt"
  export GITHUB_ENV="$T/env-clean"
  : > "$GITHUB_ENV"
  judge "$T/clean.txt" '' 3072 >/dev/null 2>&1
  n=$((n+1))
  if ! grep -q 'RETRY_NEEDED' "$GITHUB_ENV"; then
    echo 'ok   a clean window asks for no retry'
  else
    fail=$((fail+1)); echo 'FAIL a clean window asks for no retry'
  fi
  if [ "$fail" = 0 ]; then echo "gate-logcat-verdict self-test: $n passed"; exit 0; fi
  echo "gate-logcat-verdict self-test: FAILED ($fail of $n)"; exit 1
fi

[ -n "$LOG" ] || { echo "usage: gate-logcat-verdict.sh --log PATH [--declared none] [--memory MB]" >&2; exit 2; }
judge "$LOG" "$DECLARED" "$MEM"
