#!/usr/bin/env bash
# The home chooser, as its own fixture. Bought with CORTEX gate run 51822004641, which failed a phase on a dialog
# whose two buttons read enabled="false": three taps were issued at controls that could not act, the dump never
# changed, and the loop logged "dismissed" after each one. The run's own artifact (ev-perms/ui-ready.xml) is the
# shape these fixtures copy.
#
# What this proves, and what it does not: that the tap finder refuses a disabled control and honours the caller's
# order, that the setup settles the home through the one shared helper instead of its own parse, and that the
# "dismissed" sentence in the gate is tied to a dump rather than to a tap having been issued. It does not prove an
# emulator raises the chooser; the run's own dumps record that.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
GATE="$HERE/perms.sh"
SETUP="$ROOT/tools/release/gate/device-setup.sh"
HELPER="$ROOT/tools/android/gate-home.sh"

ok()  { cases=$((cases+1)); echo "PASS: $2"; }
no()  { cases=$((cases+1)); bad=$((bad+1)); echo "FAIL: $2"; }
want() { # <want-rc> <description> <got-rc> <output>
  if [ "$1" = "$3" ]; then ok "$1" "$2 ($4)"; else no "$1" "$2 - answered $3, wanted $1: $4"; fi
}

# ---- the dump, copied in shape from run 51822004641's ev-perms/ui-ready.xml ----
node() { # <index> <text> <resource-id> <class> <bounds> <enabled>
  printf '<node index="%s" text="%s" resource-id="%s" class="%s" package="android" content-desc="" clickable="true" enabled="%s" password="false" bounds="%s" />\n' "$1" "$2" "$3" "$4" "$6" "$5"
}
dump() { # <path> <once-enabled> <always-enabled>
  { printf '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hierarchy rotation="0">\n'
    node 0 "Select a Home app" "android:id/title" "android.widget.TextView" "[63,1267][1017,1324]" true
    node 0 "CORTEX" "android:id/text1" "android.widget.TextView" "[126,1435][282,1492]" true
    node 0 "Pixel Launcher" "android:id/text1" "android.widget.TextView" "[126,1583][399,1640]" true
    node 0 "Just once" "android:id/button_once" "android.widget.Button" "[631,1710][853,1836]" "$2"
    node 1 "Always" "android:id/button_always" "android.widget.Button" "[853,1710][1033,1836]" "$3"
    printf '</hierarchy>\n'; } > "$1"
}
# the app's own screen, which carries neither label
{ printf '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?><hierarchy rotation="0">\n'
  node 0 "CORTEX" "" "android.widget.TextView" "[0,0][400,80]" true
  node 0 "Settings" "" "android.widget.TextView" "[0,90][400,160]" true
  printf '</hierarchy>\n'; } > "$T/app.xml"

dump "$T/both-disabled.xml" false false
dump "$T/always-enabled.xml" false true
dump "$T/both-enabled.xml"  true  true

# ---- the tap finder, driven from the gate's own copy of it ----
sed -n '/^tap_by_text() {/,/^}$/p' "$GATE" > "$T/tap.sh"
if [ ! -s "$T/tap.sh" ]; then echo "COULD-NOT-RUN: tap_by_text could not be read out of $GATE, so no tap case ran"; exit 3; fi
# shellcheck disable=SC1090
. "$T/tap.sh"

out=$(tap_by_text "$T/both-disabled.xml" "always" "just once"); want 3 "a chooser whose buttons are both disabled is present-but-not-tappable, not a target" "$?" "$out"
out=$(tap_by_text "$T/always-enabled.xml" "always" "just once"); want 0 "with only Always enabled, Always is what a finger gets" "$?" "$out"
[ "$out" = "943 1773 Always" ] && ok 0 "and it is the centre of Always' own bounds" || no 0 "Always' centre came back as '$out', wanted '943 1773 Always'"
out=$(tap_by_text "$T/both-enabled.xml" "always" "just once"); want 0 "the caller's order wins over document order: Always is asked for first" "$?" "$out"
[ "$out" = "943 1773 Always" ] && ok 0 "and it returned Always, not the Just once that comes first in the tree" || no 0 "document order won: '$out'"
out=$(tap_by_text "$T/app.xml" "always" "just once"); want 1 "a screen carrying neither label is no match, not a guess" "$?" "$out"
out=$(tap_by_text "$T/missing.xml" "always"); want 2 "a dump that is not there is could-not-read, not a pass" "$?" "$out"

# ---- the gate must say "dismissed" about a dump, never about a tap ----
if grep -q 'chooser_on_glass' "$GATE" && grep -q 'the dump no longer carries it' "$GATE"; then
  ok 0 "the gate re-reads the glass before it calls the chooser dismissed"
else no 0 "the gate does not tie 'dismissed' to a dump"; fi
if grep -q 'still on the glass after three dismissals' "$GATE"; then
  no 0 "the old sentence, which claimed three dismissals that never happened, is still in the gate"
else ok 0 "the sentence that claimed three dismissals is gone"; fi
if grep -q 'still on the glass after the default home was set and three attempts to dismiss it' "$GATE"; then
  ok 0 "the failure states what it knows: the chooser is on the glass, and the dump is the proof"
else no 0 "the failure does not state what it knows"; fi

# a gate with the enabled check taken out is refused, so the check is load-bearing rather than decorative
sed 's/if not enabled:/if False:/' "$GATE" > "$T/gate-no-enabled.sh"
sed -n '/^tap_by_text() {/,/^}$/p' "$T/gate-no-enabled.sh" > "$T/tap-drift.sh"
if [ ! -s "$T/tap-drift.sh" ]; then echo "COULD-NOT-RUN: the drifted copy of tap_by_text could not be read, so the drift case did not run"; exit 3; fi
( . "$T/tap-drift.sh"; out=$(tap_by_text "$T/both-disabled.xml" "always" "just once"); [ $? = 3 ] )
if [ $? = 0 ]; then no 0 "a tap finder without the enabled check still refused a disabled button, so the case proves nothing"
else ok 0 "with the enabled check removed, a disabled button is handed out as a target: the check is what refuses it"; fi

# ---- the setup settles through the one helper ----
if grep -q 'gate_home_settle' "$SETUP" && ! grep -q 'query-activities' "$SETUP"; then
  ok 0 "device-setup settles the home through the shared helper and carries no parse of its own"
else no 0 "device-setup still resolves candidates itself, which is the code that answered 0 candidates on run 51822004641"; fi
if grep -q 'gate_home_settle ev ||' "$SETUP"; then
  ok 0 "and a settle that does not take fails the setup instead of leaving a dialog to the gate"
else no 0 "a settle that does not take does not stop the setup"; fi
grep -v 'gate_home_settle ev ||' "$SETUP" > "$T/setup-nofail.sh"
if grep -q 'gate_home_settle ev ||' "$T/setup-nofail.sh"; then no 0 "the drift copy still carries the guard, so that case proves nothing"
else ok 0 "the drift copy is the shape a setup without the guard has"; fi

if ! bash "$HELPER" --self-test >/dev/null 2>&1; then no 0 "the shared helper's own self-test is red"
else ok 0 "the shared helper's own self-test passes"; fi

if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
