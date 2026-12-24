#!/usr/bin/env bash
# Contracts 1, 2 and 3's own fixture: the device is made ready before anything is measured on it.
#
# Each of the three was bought with dead runs: four dispatches with no gate output at all (KVM), black frames
# (a screen that slept), and PRISM run 48054457157 losing three interactions to Android's own full-screen
# cling. The honest limit is printed by the check itself on every line: this proves the line is present in the
# file that carries it, not that the emulator boots, and the run's own boot and setup lines record that.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
WF="$ROOT/.github/workflows/cortex-device-gate.yml"
GATE="$HERE/perms.sh"
SETUP="$ROOT/tools/release/gate/device-setup.sh"
st_case() { # <want> <description> <workflow> <gate> <setup>
  local want=$1 desc=$2 wf=$3 g=$4 s=$5 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/device-setup-rules.py" "$wf" "$g" "$s" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
st_case 0 "the three rules are in place in the files that carry them" "$WF" "$GATE" "$SETUP"
# contract 1, both shapes: the rule gone, and the rule there with one argument drifted
grep -v 'static_node=kvm' "$WF" > "$T/no-kvm.yml"
st_case 1 "a workflow with no KVM udev rule is refused" "$T/no-kvm.yml" "$GATE" "$SETUP"
sed 's/MODE="0666"/MODE="0660"/' "$WF" > "$T/mode.yml"
st_case 1 "a udev rule whose mode is 0660 is refused, because /dev/kvm is then not readable" "$T/mode.yml" "$GATE" "$SETUP"
# contract 2
grep -v 'svc power stayon true' "$GATE" > "$T/gate-awake.sh"
st_case 1 "a gate that does not tell the screen to stay on is refused" "$WF" "$T/gate-awake.sh" "$SETUP"
# contract 3, both halves: not set, and set but never read back
grep -v 'put secure immersive_mode_confirmations confirmed' "$SETUP" > "$T/setup-unset.sh"
st_case 1 "a setup that does not turn the immersive confirmation off is refused" "$WF" "$GATE" "$T/setup-unset.sh"
grep -v 'get secure immersive_mode_confirmations' "$SETUP" > "$T/setup-noread.sh"
st_case 1 "a setup that sets the confirmation but never reads it back is refused" "$WF" "$GATE" "$T/setup-noread.sh"
st_case 3 "a file that is not there is could-not-read, not compliant" "$WF" "$GATE" "$T/missing.sh"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
