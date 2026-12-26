#!/usr/bin/env bash
# Say "I could not look" in the one way the run page can hear it, then exit 3.
#
# WHY. On 2026-12-26 the feed-freshness job failed with three bare annotations - "Process completed with exit
# code 3" three times in one job - while each of those exits had printed its reason to stdout. GitHub shows
# annotations, not stdout, so the distinction we spent a night insisting on (3 is "could not look", 1 is
# "looked and it is wrong") arrived with the number and none of the words.
#
# gate-exit.sh already does this for gates that write a log file. This is for the inline case: a step that
# knows, in its own shell, that it cannot measure, and wants to say so and stop.
#
#   bash tools/ci/cannot-run.sh "the release list answered nothing for the family X, so ... was not measured"
#
# Always exits 3. The sentence is the whole value: it must say what was not measured and must not imply a
# verdict about the product.
set -uo pipefail
SENT=${1:-}
if [ -z "$SENT" ]; then
  SENT="COULD-NOT-RUN: a step stopped because it could not measure, and it gave no sentence saying what - which is the defect this helper exists to prevent"
fi
ESC=$(printf '%s' "$SENT" | sed -e 's/%/%25/g' -e 's/\r/%0D/g' | tr '\n' ' ')
printf '::error title=COULD-NOT-RUN::%s\n' "$ESC"
printf '%s\n' "$SENT"
exit 3
