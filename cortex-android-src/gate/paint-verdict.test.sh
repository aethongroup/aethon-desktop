#!/usr/bin/env bash
# Contract 6's own fixture: the page is painted only when the tree is the app's, substantial and stable.
#
# Every case below is a recorded failure from the gate's own history, planted as a dump. The point is not that
# the rule passes on a good page - it is that each clause REFUSES the shape it was bought with.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PKG=com.aethon.omniverse
bad=0; cases=0

mkdump() { # <file> <nodes> <package> [text]
  local f=$1 n=$2 pkg=$3 extra=${4:-}
  { echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<hierarchy rotation="0">'
    local i=0
    while [ "$i" -lt "$n" ]; do
      echo "  <node index=\"$i\" text=\"$extra\" package=\"$pkg\" clickable=\"false\" bounds=\"[0,0][10,10]\" />"
      i=$((i + 1))
    done
    echo '</hierarchy>'; } > "$f"
}
st_case() { # <want> <description> <dump> <prev> <package>
  local want=$1 desc=$2 dump=$3 prev=$4 pkg=$5 got out
  cases=$((cases + 1))
  out=$(python3 "$HERE/paint-verdict.py" "$dump" "$prev" "$pkg" 2>&1); got=$?
  if [ "$got" = "$want" ]; then echo "PASS: $desc ($out)"
  else echo "FAIL: $desc answered $got, wanted $want - $out"; bad=$((bad + 1)); fi
}

mkdump "$T/empty.xml" 0 "$PKG"
mkdump "$T/five.xml" 5 "$PKG"
mkdump "$T/good.xml" 85 "$PKG"
mkdump "$T/launcher.xml" 31 com.google.android.apps.nexuslauncher
mkdump "$T/lock.xml" 40 "$PKG" "swipe up to unlock"
mkdump "$T/moving.xml" 40 "$PKG"

st_case 0 "a substantial, stable tree of the app's own package is the page"  "$T/good.xml" 84 "$PKG"
st_case 1 "an empty tree is not a page"                                     "$T/empty.xml" 0 "$PKG"
st_case 1 "a five-node tree mid-boot is not a page"                         "$T/five.xml" 4 "$PKG"
st_case 1 "the launcher's grid is not the app's page"                       "$T/launcher.xml" 31 "$PKG"
st_case 1 "a lock screen is neither a page nor a failure"                   "$T/lock.xml" 40 "$PKG"
st_case 1 "a tree still growing between two dumps is not painted yet"       "$T/moving.xml" 20 "$PKG"
st_case 3 "a dump that is not there is could-not-read"                      "$T/none.xml" 40 "$PKG"

if [ "$bad" -ne 0 ]; then echo "FAIL: $bad of $cases case(s)"; exit 1; fi
echo "self-test: $cases cases, each one refusing the shape it was bought with"
