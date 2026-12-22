#!/bin/bash
# usage: seed.sh <route> <out.png> [w] [h] [seed.js]
set -uo pipefail
HSDIR=$(cd "$(dirname "$0")" && pwd)
HPORT=$(( ( RANDOM % 400 ) + 9300 )); HDBG=9222; HROOT=${HROOT:-/tmp/verapp}
pkill -f "[s]erve\.mjs" 2>/dev/null; pkill -f "[r]emote-debugging-port=9222" 2>/dev/null; sleep 1
(cd "$HROOT" && HPORT=$HPORT HROOT=$HROOT nohup node "$HSDIR/serve.mjs" >/tmp/h/srv-$HPORT.log 2>&1 &) ; sleep 1
rm -rf /tmp/h/prof-$HPORT
nohup google-chrome --headless=new --remote-debugging-port=$HDBG --no-sandbox --disable-gpu --window-size=${3:-390},${4:-844} --user-data-dir=/tmp/h/prof-$HPORT about:blank >/tmp/h/ch-$HPORT.log 2>&1 &
CH=$!; sleep 4
HPORT=$HPORT node "$HSDIR/seed-shot.mjs" "$1" "$2" "${3:-390}" "${4:-844}" "${5:-/tmp/h/office-weights.js}" 900
RC=$?
kill $CH 2>/dev/null; pkill -f "[s]erve\.mjs" 2>/dev/null
exit $RC
