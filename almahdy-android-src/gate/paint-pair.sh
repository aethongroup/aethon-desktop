#!/usr/bin/env bash
# Measure the previous release and the candidate INTERLEAVED on this runner, so the comparison is a pair of
# numbers from one machine rather than an argument across two runs.
#
# usage: paint-pair.sh --prev APK --cand APK [--launches N] [--prev-out FILE] [--cand-out FILE]
#        paint-pair.sh --self-test
#
# Why (2026-12-22, main's instruction after run 51032438837): the Android 11 leg failed 1.0.50 at "materially
# slower than the previous one ... 1793 ms against 1393 ms". Both numbers had come off different runners and
# neither run had recorded a baseline, so a 400 ms gap - well inside what two unbaselined runners produce -
# was being named as a slowdown. The verdict now says could-not-measure for that shape (page-paint-verdict.py,
# --prev-measured-here). This script is the other half: it makes the question answerable in ONE run, by
# launching each build N times, alternating prev, cand, prev, cand, prev, cand, so a runner that warms up or
# slows down under load moves both sides equally. It reports all six numbers and the median pair, and the
# verdict is taken on the medians - a single launch is a sample of the machine, three interleaved are a pair.
#
# Exit 0 not materially slower, 1 materially slower, 3 could not measure (either build never reported a number,
# or adb is not here). A build that could not be measured is never a zero and never a pass.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
PKG=${PKG:-com.aethon.almahdy}
ACT=${ACT:-$PKG/.MainActivity}
LAUNCH_TIMEOUT=${LAUNCH_TIMEOUT:-25}
LAUNCHES=${LAUNCHES:-3}

parse() { sed -n 's/.*pagepaint ms=\([0-9][0-9]*\).*/\1/p' "$1" 2>/dev/null | head -1; }

median() {  # $@ numbers -> the middle one (lower middle for an even count, so the number is always measured)
  printf '%s\n' "$@" | sort -n | awk '{a[NR]=$1} END{ if (NR==0) {print ""; exit} print a[int((NR+1)/2)] }'
}

measure() {  # $1 apk  $2 label -> prints the number, empty when it could not be read
  local apk=$1 label=$2
  adb install -r -d "$apk" >/tmp/pair-install.txt 2>&1 || { echo "COULD-NOT-RUN: the $label build could not be installed:" >&2; tail -3 /tmp/pair-install.txt >&2; return 3; }
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb logcat -c >/dev/null 2>&1 || true
  adb shell am start -W -n "$ACT" >/dev/null 2>&1 || true
  local waited=0 ms=""
  while [ "$waited" -lt "$((LAUNCH_TIMEOUT * 4))" ]; do
    adb logcat -d > /tmp/pair-logcat.txt 2>/dev/null || true
    ms=$(parse /tmp/pair-logcat.txt)
    [ -n "$ms" ] && break
    sleep 0.25; waited=$((waited + 1))
  done
  adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
  adb uninstall "$PKG" >/dev/null 2>&1 || true
  [ -n "$ms" ] || { echo "COULD-NOT-RUN: the $label build launched but never reported its page clock in ${LAUNCH_TIMEOUT}s, so this pair has no number for it" >&2; return 3; }
  printf '%s' "$ms"
}

run_pair() {  # $1 prev apk  $2 cand apk  $3 launches  $4 prev out  $5 cand out
  local prev=$1 cand=$2 n=$3 pout=$4 cout=$5
  [ -f "$prev" ] || { echo "COULD-NOT-RUN: no previous APK at $prev, so nothing was measured"; return 3; }
  [ -f "$cand" ] || { echo "COULD-NOT-RUN: no candidate APK at $cand, so nothing was measured"; return 3; }
  command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: adb is not on this machine, so neither build was measured"; return 3; }
  local pnums="" cnums="" i pms cms
  for i in $(seq 1 "$n"); do
    pms=$(measure "$prev" "previous") || return 3
    cms=$(measure "$cand" "candidate") || return 3
    pnums="$pnums $pms"; cnums="$cnums $cms"
    echo "launch $i of $n, interleaved: previous $pms ms | candidate $cms ms"
  done
  local pmed cmed
  # shellcheck disable=SC2086
  pmed=$(median $pnums); cmed=$(median $cnums)
  echo "PREVIOUS BUILD PAGE PAINT: $pmed ms (median of $n launch(es):$(printf '%s' "$pnums" | sed 's/ / /g')), measured on this runner"
  echo "CANDIDATE PAGE PAINT: $cmed ms (median of $n launch(es):$(printf '%s' "$cnums" | sed 's/ / /g')), measured on this runner"
  # THE SIX NUMBERS ARE PRINTED WHATEVER THE VERDICT IS. A reader who sees only "PASS: 2060 against 2000" cannot
  # tell a build that is 60 ms slower from one that is 60 ms apart on a machine that moves 200 ms between
  # launches, and those are different facts about the app.
  echo "the six numbers, so the spread is visible: previous$(printf '%s' "$pnums") | candidate$(printf '%s' "$cnums")"
  # AND WHEN THE GAP IS SMALLER THAN THE SPREAD, SAY THAT IN WORDS. This is the finding that decides whether
  # the bundled shell costs anything at all: if the two medians sit inside the launch-to-launch variation, the
  # pair cannot tell the builds apart - which is not a pass for "no regression" and not a red, it is the honest
  # statement that this run measured no difference it can name.
  local pmin pmax cmin cmax pspread cspread gap widest
  pmin=$(printf '%s\n' $pnums | sort -n | head -1); pmax=$(printf '%s\n' $pnums | sort -n | tail -1)
  cmin=$(printf '%s\n' $cnums | sort -n | head -1); cmax=$(printf '%s\n' $cnums | sort -n | tail -1)
  pspread=$((pmax - pmin)); cspread=$((cmax - cmin))
  gap=$((cmed - pmed)); [ "$gap" -lt 0 ] && gap=$((-gap))
  widest=$pspread; [ "$cspread" -gt "$widest" ] && widest=$cspread
  if [ "$gap" -le "$widest" ]; then
    echo "THE DIFFERENCE IS INSIDE THE LAUNCH-TO-LAUNCH SPREAD: the medians differ by ${gap} ms, while the launches themselves moved ${pspread} ms on the previous build (${pmin}-${pmax}) and ${cspread} ms on the candidate (${cmin}-${cmax}). This pair cannot tell the two builds apart on this runner; it does not show that the candidate is slower, and it is not evidence that it is the same."
  else
    echo "the medians differ by ${gap} ms, which is wider than the launch-to-launch spread on either side (${pspread} ms previous, ${cspread} ms candidate), so this pair can tell them apart"
  fi
  [ -n "$pout" ] && printf '%s\n' "$pmed" > "$pout"
  [ -n "$cout" ] && printf '%s\n' "$cmed" > "$cout"
  # The verdict is taken on the medians, from one machine, with the previous build measured here.
  python3 "$here/page-paint-verdict.py" --page "$cmed" --prev-page "$pmed" --prev-measured-here
  return $?
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d) || exit 1
  trap 'rm -rf "$T"' EXIT
  mkdir -p "$T/bin"
  # A stub adb: records the order of installs, and reports a page clock from a per-build sequence, so the
  # test can check the interleaving and the median arithmetic without an emulator.
  cat > "$T/bin/adb" <<'STUB'
#!/usr/bin/env bash
S=${STUB_DIR:?}
case "$1" in
  install) for a in "$@"; do last=$a; done; base=$(basename "$last"); echo "$base" >> "$S/order"; printf '%s' "$base" > "$S/current" ;;
  logcat)
    if [ "${2:-}" = "-d" ]; then
      side=$(cat "$S/current" 2>/dev/null || echo none)
      n=$(( $(cat "$S/count.$side" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$S/count.$side"
      seqfile="$S/seq.$side"; v=$(sed -n "${n}p" "$seqfile" 2>/dev/null)
      [ -n "$v" ] || v=$(tail -1 "$seqfile")
      echo "12-22 10:00:00.000  1234  1234 I AethonWeb: pagepaint ms=$v"
    fi ;;
  shell) : ;;
  uninstall) : ;;
  *) : ;;
esac
exit 0
STUB
  chmod +x "$T/bin/adb"
  export PATH="$T/bin:$PATH" STUB_DIR="$T"

  fail=0
  # Case 1: three launches each, interleaved, candidate 3 percent slower -> pass, and the order alternates.
  printf '2000\n2040\n1980\n' > "$T/seq.prev.apk"
  printf '2060\n2100\n2020\n' > "$T/seq.cand.apk"
  : > "$T/order"; rm -f "$T"/count.* "$T/current"
  touch "$T/prev.apk" "$T/cand.apk"
  out=$(run_pair "$T/prev.apk" "$T/cand.apk" 3 "$T/p.txt" "$T/c.txt" 2>&1); rc=$?
  order=$(paste -sd, "$T/order")
  if [ "$rc" != 0 ]; then echo "SELFTEST FAIL: a 3 percent slower candidate exited $rc, wanted 0"; echo "$out" | sed 's/^/    /'; fail=1
  elif [ "$order" != "prev.apk,cand.apk,prev.apk,cand.apk,prev.apk,cand.apk" ]; then
    echo "SELFTEST FAIL: the launches were not interleaved: $order"; fail=1
  elif [ "$(cat "$T/p.txt")" != 2000 ] || [ "$(cat "$T/c.txt")" != 2060 ]; then
    echo "SELFTEST FAIL: the medians are $(cat "$T/p.txt") and $(cat "$T/c.txt"), wanted 2000 and 2060"; fail=1
  else
    echo "ok a 3 percent slower candidate on three interleaved launches passes, medians 2000 and 2060, order prev,cand x3"
  fi
  # Case 1b: the same PASS, with the six numbers printed and the inside-the-spread sentence, so a future
  # reader sees the distribution rather than only the median.
  if ! printf '%s' "$out" | grep -q "the six numbers, so the spread is visible"; then
    echo "SELFTEST FAIL: a passing pair did not print its six numbers"; fail=1
  else echo "ok a passing pair prints all six numbers"; fi
  printf '2000\n2300\n1980\n' > "$T/seq.prev.apk"
  printf '2060\n2400\n2010\n' > "$T/seq.cand.apk"
  : > "$T/order"; rm -f "$T"/count.* "$T/current"
  out=$(run_pair "$T/prev.apk" "$T/cand.apk" 3 "$T/p.txt" "$T/c.txt" 2>&1); rc=$?
  if [ "$rc" != 0 ] || ! printf '%s' "$out" | grep -q "THE DIFFERENCE IS INSIDE THE LAUNCH-TO-LAUNCH SPREAD"; then
    echo "SELFTEST FAIL: a pair whose medians sit inside the spread was not named as such (exit $rc)"; echo "$out" | sed 's/^/    /'; fail=1
  else echo "ok a pair whose medians sit inside the launch-to-launch spread says so in words"; fi
  printf '2000\n2040\n1980\n' > "$T/seq.prev.apk"

  # Case 2: the same shape with a real regression -> exit 1, so the pair can fail.
  printf '3000\n3050\n2980\n' > "$T/seq.cand.apk"
  : > "$T/order"; rm -f "$T"/count.* "$T/current"
  out=$(run_pair "$T/prev.apk" "$T/cand.apk" 3 "$T/p.txt" "$T/c.txt" 2>&1); rc=$?
  if [ "$rc" != 1 ]; then echo "SELFTEST FAIL: a 50 percent slower candidate exited $rc, wanted 1"; echo "$out" | sed 's/^/    /'; fail=1
  else echo "ok a 50 percent slower candidate on the same runner is refused (exit 1)"; fi
  # Case 3: a candidate that never reports a number is could-not-measure, not a zero.
  printf '\n' > "$T/seq.cand.apk"
  rm -f "$T"/count.* "$T/current"
  out=$(run_pair "$T/prev.apk" "$T/cand.apk" 1 "$T/p.txt" "$T/c.txt" 2>&1); rc=$?
  if [ "$rc" != 3 ]; then echo "SELFTEST FAIL: a candidate that never reported exited $rc, wanted 3"; echo "$out" | sed 's/^/    /'; fail=1
  else echo "ok a candidate that never reports its page clock is could-not-measure (exit 3)"; fi
  if [ "$fail" = 0 ]; then
    echo "SELFTEST OK: three launches each, interleaved prev,cand,prev,cand,prev,cand; the median pair decides; a real regression is refused; a build with no number is could-not-measure"
    exit 0
  fi
  echo "SELFTEST FAIL: the interleaved pair does not hold"
  exit 1
fi

PREV="" CAND="" POUT="/tmp/prev-measured-ms.txt" COUT="/tmp/cand-median-ms.txt"
while [ $# -gt 0 ]; do
  case "$1" in
    --prev) PREV=$2; shift 2 ;;
    --cand) CAND=$2; shift 2 ;;
    --launches) LAUNCHES=$2; shift 2 ;;
    --prev-out) POUT=$2; shift 2 ;;
    --cand-out) COUT=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$PREV" ] || { echo "COULD-NOT-RUN: --prev is required"; exit 3; }
[ -n "$CAND" ] || { echo "COULD-NOT-RUN: --cand is required"; exit 3; }
run_pair "$PREV" "$CAND" "$LAUNCHES" "$POUT" "$COUT"
