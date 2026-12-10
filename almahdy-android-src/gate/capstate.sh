#!/usr/bin/env bash
# What the cap did on the launch whose signal was suppressed, from the wrapper's own log.
#
#   capstate.sh <logfile>
#
# Prints one line, one token first:
#   NEVER_FIRED      the opening never ended: no reveal line in the log
#   NO_CAP_LINE      the opening ended but this build logged no cap line, so the row cannot say why
#   LATE <n> <painted>   the cap ran <n> ms after it was due (positive = late): the app's main thread
#                        held the runnable, which is the app's own scheduling, not a bound too tight
#   ONTIME <n> <painted> the cap ran within tolerance of due: it did its job, and the page's own
#                        paint reading says whether the page was ready
#
# Exit status is always 0: this prints a reading, and the row decides what the reading means. A row
# that exits on a parse would be a row that cannot say "I could not read this".
set -uo pipefail
LOG=${1:?log file}
[ -s "$LOG" ] || { echo "NO_LOG"; exit 0; }

REVEAL=$(sed -n 's/.*\(platform splash is released\|cover fade starts\) ms=\([0-9][0-9]*\).*/\2/p' "$LOG" 2>/dev/null | head -1 || true)
LATE=$(sed -n 's/.*cap fired ms=\([0-9][0-9]*\) due ms=\([0-9][0-9]*\) late ms=\(-\{0,1\}[0-9][0-9]*\).*/\3/p' "$LOG" 2>/dev/null | head -1 || true)
PAINTED=$(sed -n 's/.*cap fired ms=[0-9][0-9]* due ms=[0-9][0-9]* late ms=-\{0,1\}[0-9][0-9]* painted=\([a-z]*\).*/\1/p' "$LOG" 2>/dev/null | head -1 || true)
[ -n "${PAINTED:-}" ] || PAINTED=$(sed -n 's/.*page shown at the cap.*painted=\([a-z]*\).*/\1/p' "$LOG" 2>/dev/null | head -1 || true)
[ -n "${PAINTED:-}" ] || PAINTED="not read"

if [ -z "${REVEAL:-}" ]; then echo "NEVER_FIRED"; exit 0; fi
if [ -z "${LATE:-}" ]; then echo "NO_CAP_LINE $REVEAL $PAINTED"; exit 0; fi
if [ "$LATE" -gt 500 ]; then echo "LATE $LATE $PAINTED $REVEAL"; exit 0; fi
if [ "$LATE" -lt -500 ]; then echo "LATE $LATE $PAINTED $REVEAL"; exit 0; fi
echo "ONTIME $LATE $PAINTED $REVEAL"
