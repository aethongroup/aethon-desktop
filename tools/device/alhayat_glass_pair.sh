#!/usr/bin/env bash
# Both directions of the update offer, in one run, on one image, from the same script.
#
#   bash tools/device/alhayat_glass_pair.sh <current.apk> [older.apk]
#
# Two runs prove two different things and neither is worth much alone: an older build must be
# OFFERED the newer one, and the newer build must be offered nothing. Run them an hour apart on two
# machines and the pair is two half-facts; run them here and it is one measurement of the same
# pointer read by the same code on the same image.
#
# The second package is optional, and its absence is said out loud rather than left to be inferred:
# a green run that proved one direction must not read as a run that proved both. That is the same
# rule as the exit codes - an unmeasured thing is never a pass.
#
#   exit 0 both directions held (or the one direction there was to prove),
#        1 a direction failed, 3 a direction could not be measured
set -uo pipefail
CUR="${1:?usage: alhayat_glass_pair.sh <current.apk> [older.apk]}"
OLD="${2:-}"

rc_cur=0; rc_old=0; proved_cur=no; proved_old=no; why_old=""

echo "==== the current build: $(basename "$CUR")"
EV=ev-current OUT=ev-current bash "$(dirname "$0")/alhayat_glass_run.sh" "$CUR"
rc_cur=$?
[ "$rc_cur" -eq 0 ] && proved_cur=yes

if [ -n "$OLD" ]; then
  echo "==== the older build, which must be offered the current one: $(basename "$OLD")"
  EV=ev-older OUT=ev-older bash "$(dirname "$0")/alhayat_glass_run.sh" "$OLD"
  rc_old=$?
  [ "$rc_old" -eq 0 ] && proved_old=yes
else
  why_old="no second package was given"
fi

echo "==== what this run proved"
echo "  current build offered nothing when it is already current: $proved_cur (exit $rc_cur)"
if [ -n "$OLD" ]; then
  echo "  older build offered the current one: $proved_old (exit $rc_old)"
else
  echo "  older build offered the current one: NOT MEASURED - $why_old"
fi

# A failure outranks a gap: if one direction failed, that is the answer, whatever the other could
# not measure. Only when nothing failed does a gap become the answer, because a run that could not
# look must never read as a pass.
if [ "$rc_cur" -eq 1 ] || [ "$rc_old" -eq 1 ]; then
  echo "PAIR FAILED - a direction failed; the log above names which assertion"
  exit 1
fi
if [ "$rc_cur" -eq 3 ] || [ "$rc_old" -eq 3 ]; then
  echo "PAIR COULD-NOT-RUN - a direction could not be measured, so nothing here is proven"
  exit 3
fi
if [ -z "$OLD" ]; then
  echo "PAIR PARTIAL - one direction proven, the other not measured; this is not both"
  exit 3
fi
echo "PAIR OK - both directions proven on this image"
