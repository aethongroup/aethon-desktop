#!/bin/sh
# The dump reader, proved on two fixtures before an emulator is spent: the entry screen names its two
# fields and its control, and a half-filled form still names them. A dump that cannot be parsed is
# COULD-NOT-RUN, not "no match" - an unreadable dump is not a screen without a control.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
NODE="$HERE/ui-node.py"
FIX="$HERE/fixtures"
PASS=0; FAIL=0
ok() { PASS=$((PASS+1)); echo "PASS: $1"; }
no() { FAIL=$((FAIL+1)); echo "FAIL: $1"; }

want() { # description expected output dump args...
  d="$1"; want_out="$2"; dump="$3"; shift 3
  got=$(python3 "$NODE" "$dump" "$@" 2>&1)
  if [ "$got" = "$want_out" ]; then ok "$d -> '$got'"; else no "$d: wanted '$want_out', got '$got'"; fi
}

want "the name field is read by its label" "$(printf '540 750\tYour name')" "$FIX/entry-screen.xml" --edit 1
want "the PIN field is read by its label" "$(printf '540 870\tPIN, 4 to 8 digits')" "$FIX/entry-screen.xml" --edit 2
want "the control is read by its label" "$(printf '540 1450\tEnter the room')" "$FIX/entry-screen.xml" --button 'enter the room|ادخل الغرفة'

if python3 "$NODE" "$FIX/entry-screen.xml" --edit 3 >/dev/null 2>&1; then
  no "a third field does not exist and was reported as found"
else
  ok "a field that is not there is not found"
fi
if python3 "$NODE" "$FIX/half-filled.xml" --button 'start a room' >/dev/null 2>&1; then
  no "a control that is not there was reported as found"
else
  ok "a control that is not there is not found"
fi
BROKEN=$(mktemp); printf 'not xml' > "$BROKEN"
OUT=$(python3 "$NODE" "$BROKEN" --list 2>&1); RC=$?
if [ "$RC" = "3" ] && printf '%s' "$OUT" | grep -q 'COULD-NOT-RUN'; then
  ok "an unreadable dump is COULD-NOT-RUN, not an empty screen"
else
  no "an unreadable dump gave rc=$RC and '$OUT'"
fi
rm -f "$BROKEN"

echo "$PASS passed, $FAIL failed"
[ "$FAIL" = "0" ]
