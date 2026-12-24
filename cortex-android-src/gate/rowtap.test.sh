#!/usr/bin/env bash
# Contract 10's own fixture: tap the row's own action, not its label.
#
# The rule exists because the rows are label + state + description + action, and a tap on the label does nothing
# or opens the wrong thing. Three answers, kept apart: exactly one row's own button (the tap point), no button
# for that row (a refusal that names the row), and a dump that could not be read (could-not-read, not a refusal).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
# row <file> <label> <button-class> <clickable>
row() {
  cat > "$1" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" package="com.aethon.omniverse" bounds="[0,0][1080,1920]">
  <node index="0" text="$2" class="android.widget.TextView" package="com.aethon.omniverse" bounds="[40,700][300,740]" />
  <node index="1" text="OFF" class="android.widget.TextView" package="com.aethon.omniverse" bounds="[820,700][1000,740]" />
  <node index="2" text="Why this is asked." class="android.widget.TextView" package="com.aethon.omniverse" bounds="[40,750][900,790]" />
  <node index="3" text="Allow" class="$3" clickable="$4" enabled="true" package="com.aethon.omniverse" bounds="[40,800][300,880]" />
</node></hierarchy>
XML
}
st_case() { # <want> <description> <dump>
  local want=$1 desc=$2 dump=$3 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/rowtap.py" "$dump" "camera,الكاميرا" "allow,السماح" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}
row "$T/good.xml" "Camera" "android.widget.Button" "true"
# The shape a "tap the label" defect actually takes: the only clickable thing in the row is a container that
# carries the word Allow but is not a Button. It is not a TextView, so the hint-skip does not consume it -
# the class check is what has to refuse it.
row "$T/nobutton.xml" "Camera" "android.widget.FrameLayout" "true"
st_case 0 "the row's own action is the tap point, not its label" "$T/good.xml"
st_case 1 "a row whose only tappable thing is its label is refused" "$T/nobutton.xml"
st_case 3 "a dump that is not there is could-not-read, not a row without an action" "$T/missing.xml"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
