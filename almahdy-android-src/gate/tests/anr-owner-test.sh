#!/bin/sh
# Whose ANR dialog it is, planted three ways.
#
#   app    run 50857905822's dialog if it had named the app    -> a red for the app
#   other  the same run's dialog, verbatim: "Pixel Launcher isn't responding" -> not the app's
#   none   a dump with no ANR dialog at all
# The row that used this only read "isn't responding" and blocked a release twice.
set -u
G=${1:-almahdy-android-src/gate/anr-owner.py}
T=$(mktemp -d); FAIL=0
mk(){ printf '%s\n' "$2" > "$T/$1"; }
mk app.xml '<node text="المهدي isn&#39;t responding" /><node text="Wait" />'
mk other.xml '<node text="Pixel Launcher isn&#39;t responding" /><node text="Wait" /><node text="Close app" />'
mk none.xml '<node text="المهدي" /><node text="الرئيسية" />'
check(){ name=$1; want=$2; file=$3; say=$4
  out=$(python3 "$G" "$T/$file" --app-label "المهدي" --app-label "Almahdy" 2>&1); code=$?
  if [ "$code" = "$want" ] && printf '%s' "$out" | grep -q "$say"; then echo "ok   $name"
  else echo "FAIL $name (exit $code, wanted $want)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi; }
check "the app's own ANR is a red"          1 app.xml   "^app "
check "the launcher's ANR is not the app's" 0 other.xml "^other Pixel Launcher"
check "no dialog reads none"                2 none.xml  "^none"
[ "$FAIL" = 0 ] && echo "ANR OWNER OK: all 3 cases passed" || { echo "ANR OWNER FAILED"; exit 1; }
