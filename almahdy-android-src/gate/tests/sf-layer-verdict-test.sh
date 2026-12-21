#!/bin/sh
# The SurfaceFlinger row's verdict, planted four ways.
#   gone        the run's own value, clean
#   gone\r      the same value with the carriage return adb leaves - run 50861610035's actual capture
#   still       a layer name
#   unmeasured  nothing captured
set -u
G=${1:-almahdy-android-src/gate/sf-layer-verdict.py}
FAIL=0
check(){ name=$1; want=$2; layer=$3; say=$4
  out=$(python3 "$G" --layer "$layer" --ms 120 2>&1); code=$?
  if [ "$code" = "$want" ] && printf '%s' "$out" | grep -q "$say"; then echo "ok   $name"
  else echo "FAIL $name (exit $code, wanted $want) :: $out"; FAIL=1; fi; }
check "none is gone"            0 "none in SurfaceFlinger's list" "^gone 120"
check "none with a CR is gone"  0 "$(printf 'none in SurfaceFlinger\x27s list\r')" "^gone 120"
check "a layer is still there"  1 "SurfaceView[com.aethon.almahdy]" "^still SurfaceView"
check "no value is unmeasured"  3 "" "^unmeasured"
[ "$FAIL" = 0 ] && echo "SF LAYER OK: all 4 cases passed" || { echo "SF LAYER FAILED"; exit 1; }
