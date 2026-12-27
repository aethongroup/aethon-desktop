#!/usr/bin/env bash
# Does the gate's own verdict permit a release?
#
# Usage: publish-permitted.sh <verdict-file>
#
# Exit 0 means a release may happen, and prints the rows it will name as unmeasured.
# Exit 1 means it may not, and says which line refused it.
#
# Why this exists as a file and not as a shell snippet inside the workflow: a job status cannot tell
# exit 3 (this machine could not measure some rows) from exit 1 (a row went red). Both are "failure".
# The gate writes what it actually found to ev/verdict.txt, and this reads that. The rule is the one
# settled on 10 Dec: zero red rows may ship, with every row it could not measure named in the release
# note; one red row is the app and nothing ships over it.
set -u

V=${1:-}
[ -n "$V" ] || { echo "REFUSED: no verdict file was named, so nothing is known about this build"; exit 1; }
if [ ! -f "$V" ]; then
  echo "REFUSED: $V does not exist. A build with no verdict from the gate is a build nobody measured, and it does not ship."
  exit 1
fi

get() { sed -n "s/^$1=//p" "$V" | head -1; }
verdict=$(get verdict)
failed=$(get failed)
passed=$(get passed)
cnr=$(get could_not_run)
cnm=$(get could_not_measure)
na=$(get not_applicable)
donly=$(get declared)
qrow=$(get quarantined)
rate=$(get strip_rate)
anr=$(get anr)

anr_line=$anr
[ -n "$anr_line" ] || anr_line=unread
echo "verdict=$verdict passed=$passed failed=$failed could_not_run=$cnr could_not_measure=$cnm not_applicable=$na declared=${donly:-0} quarantined=${qrow:-0} strip_rate=$rate anr=$anr_line"

# A count that is not a number is not a zero. The gate that wrote this file has already been wrong
# once in the other direction (14 refused strips read as "the mark never appeared"), so an unreadable
# count refuses rather than passing for zero.
# defaulted-input-ok: the empty case is what this line refuses - it prints REFUSED and exits 1, so an
# unreadable count cannot become a zero
case "${failed:-}" in
  ''|*[!0-9]*) echo "REFUSED: the failed count is '${failed:-unreadable}', which is not a number. Nothing is shipped on a count nobody can read."; exit 1 ;;
esac
test "$failed" = "0" || { echo "REFUSED: the gate recorded $failed failed row(s). A red row is the app, and a release does not ship over it."; exit 1; }

# An ANR that came back on its own re-run is a red in its own right, whatever the row counts say, and
# it is never averaged away by a clean attempt beside it.
if [ "$anr" = "red" ]; then
  echo "REFUSED: the app stopped responding on a first launch and did it again on a re-run of the same path. The box is not the story, the app is."
  exit 1
fi

case "$verdict" in
  # A COULD-NOT-RUN BLOCKS. Main's rule, 2026-12-27: a failed row blocks, a could-not-run blocks, and only a
  # could-not-measure is carried by name instead of stopping the release. A could-not-run means the gate never
  # got to look - the build was not installed, the app never came to the front, the box refused a start - so
  # there is no verdict on those rows to ship over. COULD-NOT-MEASURE stays here because the rows it covers
  # are named in the file and printed below, and every one of them says what this box could not see.
  PASS|COULD-NOT-MEASURE) ;;
  COULD-NOT-RUN) echo "REFUSED: the gate's verdict is COULD-NOT-RUN, so it never got to look. A run that could not look is not a run that found nothing wrong."; exit 1 ;;
  QUARANTINED)
    # A quarantined verdict may ship, but the ANR class carries a higher bar than a timing row. A
    # timing row is settled by one clean re-run on a comparable box - that is what a quarantine is for.
    # An ANR is not: one clean re-run is a single sample of "it did not happen this time", and an ANR
    # on first launch is the class where a single sample says least. Two consecutive clean re-runs on
    # comparable boxes may ship, with the note naming the box that failed and the two that did not.
    # Anything else - one clean re-run, a re-run that could not be made, an ANR state nobody read -
    # stays in the way and does not become a pass by exhaustion.
    case "$anr" in
      none|quarantined-2-clean-reruns) ;;
      quarantined-one-clean-rerun) echo "REFUSED: an ANR was quarantined on a single clean re-run, and one sample is not evidence for this failure class. It needs two consecutive clean re-runs on comparable boxes."; exit 1 ;;
      red) echo "REFUSED: the app stopped responding on its own re-run."; exit 1 ;;
      '') echo "REFUSED: the verdict is QUARANTINED and names no ANR state, so nobody can tell whether a quarantined row is a timing row or the app failing to respond. A quarantined verdict ships only when that is readable."; exit 1 ;;
      *) echo "REFUSED: the verdict is QUARANTINED with anr=$anr - the ANR was neither cleared by two clean re-runs nor settled as a red, so it stays in the way."; exit 1 ;;
    esac ;;
  '') echo "REFUSED: the verdict file names no verdict, so this build has none."; exit 1 ;;
  *) echo "REFUSED: the gate's verdict is '$verdict'. Only PASS, COULD-NOT-RUN, COULD-NOT-MEASURE and QUARANTINED ship, and only with zero failed rows and the gap named."; exit 1 ;;
esac

echo "PERMITTED: $passed row(s) passed and none failed."
case "$anr" in
  quarantined-2-clean-reruns) echo "the ANR on first launch was re-run twice on comparable boxes and came back clean both times; the note must name the box that failed and the two that did not" ;;
  none) echo "no ANR for this package in the session's event buffer" ;;
  '') echo "ANR state: unread" ;;
  *) echo "ANR state: $anr" ;;
esac
# Two kinds of gap, printed under two headings, because they are not the same thing and a note that
# mixes them tells a reader nothing about which one they are looking at: a row this harness can never
# measure (ours, permanent, declared) and a row this run failed to measure (the run's).
echo "declared gaps, rows this harness cannot measure and which are not counted:"
if grep -q '^declared_row=' "$V"; then
  grep '^declared_row=' "$V" | sed 's/^declared_row=/  /' | cut -c1-240
else
  echo "  (none)"
fi
echo "quarantined rows, neither a pass nor a failure - a quiet run or a clean re-run decides them:"
if grep -q '^quarantined_row=' "$V"; then
  grep '^quarantined_row=' "$V" | sed 's/^quarantined_row=/  /' | cut -c1-240
else
  echo "  (none)"
fi
echo "this run's gaps, rows it did not measure - the release note must name every one:"
if grep -q '^unmeasured_row=' "$V"; then
  grep '^unmeasured_row=' "$V" | sed 's/^unmeasured_row=/  /' | cut -c1-240
else
  echo "  (none)"
fi
