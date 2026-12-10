#!/usr/bin/env bash
# What the valve did on the launch whose signal was suppressed, from the wrapper's own log.
#
#   capstate.sh <logfile>
#
# The cover lifts on the page's own first signal and on nothing else. The cap is a valve: it fires
# when the page never spoke, names it, and leaves the cover where it is. So on the suppressed launch
# the correct shape is a cap line and NO reveal line, and a reveal line there means something lifted
# the cover without the page's word.
#
# Prints one line, one token first:
#   NO_LOG
#   NO_CAP_LINE <reveal|none> <painted>        the cap never logged, so the valve was never seen
#   CAP_NO_REVEAL <late> <painted>             the valve fired and the cover stayed where it was
#   CAP_AND_REVEAL <late> <painted> <reveal>   the valve fired and the cover lifted anyway
#
# Exit status is always 0: this prints a reading, and the row decides what the reading means.
set -uo pipefail
LOG=${1:?log file}
[ -s "$LOG" ] || { echo "NO_LOG"; exit 0; }

REVEAL=$(sed -n 's/.*\(platform splash is released\|cover fade starts\) ms=\([0-9][0-9]*\).*/\2/p' "$LOG" 2>/dev/null | head -1 || true)
LATE=$(sed -n 's/.*cap fired ms=\([0-9][0-9]*\) due ms=\([0-9][0-9]*\) late ms=\(-\{0,1\}[0-9][0-9]*\).*/\3/p' "$LOG" 2>/dev/null | head -1 || true)
PAINTED=$(sed -n 's/.*cap fired ms=[0-9][0-9]* due ms=[0-9][0-9]* late ms=-\{0,1\}[0-9][0-9]* pageCommitted=\([a-z]*\).*/\1/p' "$LOG" 2>/dev/null | head -1 || true)
[ -n "${PAINTED:-}" ] || PAINTED="not read"

if [ -z "${LATE:-}" ]; then
  echo "NO_CAP_LINE ${REVEAL:-none} $PAINTED"; exit 0
fi
if [ -z "${REVEAL:-}" ]; then echo "CAP_NO_REVEAL $LATE $PAINTED"; exit 0; fi
echo "CAP_AND_REVEAL $LATE $PAINTED $REVEAL"
