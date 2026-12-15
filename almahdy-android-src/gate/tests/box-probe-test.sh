#!/usr/bin/env bash
# The box probe has to be able to say both things, or the ANR row is still guessing.
# A healthy box must read as responsive and a starved one must read as unresponsive,
# and each of the three signals has to be able to do it on its own: a slow adb round
# trip, little available memory, and a load average above twice the cores. Proved here
# against a stubbed adb, so the rule is tested on bytes and not on the emulator's mood.
set -uo pipefail
cd "$(dirname "$0")/.."
HERE=$(pwd)
SRC="$HERE/run.sh"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

sed -n '/^box_probe() {/,/^}/p' "$SRC" > "$TMP/probe.sh"
test -s "$TMP/probe.sh" || { echo "FAIL: box_probe is not in run.sh"; exit 1; }

mkdir -p "$TMP/bin"
stub() { # stub <loadavg> <memavailable-kB> <nproc> <sleep-seconds>
  cat > "$TMP/bin/adb" <<EOF
#!/usr/bin/env bash
sleep $4
printf '%s\\n' "$1"
printf 'MemAvailable:   %s kB\\n' "$2"
printf '%s\\n' "$3"
EOF
  chmod +x "$TMP/bin/adb"
}

check() { # check <name> <expected 0|1> <load> <memkB> <nproc> <sleep>
  local name=$1 want=$2
  stub "$3" "$4" "$5" "$6"
  # The probe's own reading line is kept, not sent to /dev/null. On 2026-12-15 this test failed in CI on
  # the memory case while passing on the same bytes locally, and the discarded line was the one thing that
  # would have said which field came back unread - a red that cannot explain itself costs a whole run.
  PATH="$TMP/bin:$PATH" bash -c '. "$1"; box_probe test; echo "SLOW=$BOX_SLOW"' _ "$TMP/probe.sh" > "$TMP/got" 2>/dev/null
  local got line; got=$(sed -n 's/^SLOW=//p' "$TMP/got" | tail -1); line=$(grep -m1 '^box probe (' "$TMP/got")
  if [ "$got" = "$want" ]; then
    echo "PASS: $name reads $got"
  else
    echo "FAIL: $name should read $want and read ${got:-nothing}"
    echo "      the probe said: ${line:-<no reading line>}"
    echo "      stubbed: load=$3 memkB=$4 nproc=$5 sleep=$6"
    FAILED=1
  fi
}

FAILED=0
check "a responsive box"            0 0.40 900000 4 0
check "a load above twice the cores" 1 9.50 900000 4 0
check "little available memory"      1 0.40  60000 4 0
check "a slow adb round trip"        1 0.40 900000 4 3.2

# The probe must not be the thing that loads the box: one round trip, one adb call.
stub 0.40 900000 4 0
CALLS="$TMP/calls"
: > "$CALLS"
cat > "$TMP/bin/adb" <<EOF
#!/usr/bin/env bash
echo x >> "$CALLS"
printf '0.40 0.30 0.20 1/100 1\\n'
printf 'MemAvailable:   900000 kB\\n'
printf '4\\n'
EOF
chmod +x "$TMP/bin/adb"
PATH="$TMP/bin:$PATH" bash -c '. "$1"; box_probe test >/dev/null' _ "$TMP/probe.sh" >/dev/null 2>&1
N=$(wc -l < "$CALLS")
if [ "$N" -eq 1 ]; then
  echo "PASS: the probe costs one adb round trip ($N call)"
else
  echo "FAIL: the probe made $N adb calls; one is the budget, because a heavy probe creates the condition it measures"
  FAILED=1
fi

if [ "$FAILED" = "0" ]; then echo "box probe: 5 passed"; else echo "box probe: FAILED"; exit 1; fi
