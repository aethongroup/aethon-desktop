#!/usr/bin/env bash
# Contract 9's own fixture: the permission row is in the app's own Settings, under Permissions.
#
# rowlabel.py answers the second question the gate needs - is this row's LABEL laid out on the glass - and it
# had no case of its own, so the rule it decides could only be exercised by walking to Settings on a device.
# The three answers are different findings and the fixture keeps them apart: the label is there; the label is
# not there (a person cannot grant that permission from the app); the dump could not be read (the instrument
# could not look, which is not the same as the row being missing).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; cases=0
plant() { # <file> <text> <bounds>
  cat > "$1" <<XML
<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<hierarchy rotation="0"><node index="0" text="" package="com.aethon.omniverse" bounds="[0,0][1080,1920]">
  <node index="0" text="$2" class="android.widget.TextView" package="com.aethon.omniverse" bounds="$3" />
</node></hierarchy>
XML
}
st_case() { # <want> <description> <dump> <words>
  local want=$1 desc=$2 dump=$3 words=$4 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/rowlabel.py" "$dump" "$words" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($(printf '%s' "$out" | head -1))"
  else echo "FAIL: $desc answered $got, wanted $want - $(printf '%s' "$out" | head -1)"; bad=$((bad + 1)); fi
}

plant "$T/camera.xml" "Camera" "[42,700][1015,780]"
plant "$T/other.xml" "Browser" "[42,700][1015,780]"

st_case 0 "the Camera row's label is on the glass"                        "$T/camera.xml" "Camera,الكاميرا"
st_case 1 "a row that is not there is refused, not reported as unmeasured" "$T/other.xml" "Camera,الكاميرا"
st_case 3 "a dump that is not there is could-not-read"                    "$T/missing.xml" "Camera"
if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
