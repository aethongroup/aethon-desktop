#!/bin/bash
# usage: go.sh <route> <out.png> [w] [h] [measure.js]
# env passed through: HROOT HAFTER_RELOAD HNO_NAME HEXPECT HSTUB_PATH HSTUB_BODY_FILE HSTUB_DELAY_MS
set -uo pipefail
HSDIR=$(cd "$(dirname "$0")" && pwd)
HPORT=$(( ( RANDOM % 400 ) + 8830 )); HDBG=9222; HROOT=${HROOT:-/tmp/verapp}
pkill -f "serve.mjs" 2>/dev/null
pkill -f "remote-debugging-port=9222" 2>/dev/null; sleep 1
(cd "$HROOT" && HPORT=$HPORT HROOT=$HROOT nohup node "$HSDIR/serve.mjs" >/tmp/h/srv-$HPORT.log 2>&1 &) ; sleep 1
head -1 /tmp/h/srv-$HPORT.log
rm -rf /tmp/h/prof-$HPORT
nohup google-chrome --headless=new --remote-debugging-port=$HDBG --no-sandbox --disable-gpu --window-size=${3:-390},${4:-844} --user-data-dir=/tmp/h/prof-$HPORT about:blank >/tmp/h/ch-$HPORT.log 2>&1 &
CH=$!; sleep 4
HPORT=$HPORT HDBG=$HDBG HROOT=$HROOT node "$HSDIR/run.mjs" "$1" "$2" "${3:-390}" "${4:-844}" "${5:-}"
RC=$?
kill $CH 2>/dev/null; pkill -f "serve.mjs" 2>/dev/null
exit $RC
