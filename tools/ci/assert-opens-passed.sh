#!/usr/bin/env bash
# assert-opens-passed.sh <evidence-dir> - a release may not be published on an opens gate that did not pass.
#
# Why: the gate that starts the APK has three endings, and only one of them is a verdict on the product. A
# publish step that only knows the job "did not fail" cannot tell "the app drew a frame" from "this machine
# could not draw", and on 2026-12-27 the PRISM android build reached its publish step with the gate's
# evidence dir holding no verdict at all. The gate now writes <evidence-dir>/verdict.txt on every exit path;
# this reads it, and refuses to let a release exist without it.
#
# Endings:
#   0  the gate recorded PASS for this run, and the line is printed
#   1  it recorded FAIL or COULD-NOT-RUN, or recorded nothing at all: the release is refused, and the reason
#      is the gate's own words. A missing verdict is a refusal, not a gap: the publish is what needs the proof.
#   3  the evidence directory itself could not be read (it does not exist and is not a directory)
set -uo pipefail
DIR=${1:-}
if [ -z "$DIR" ]; then echo "usage: assert-opens-passed.sh <evidence-dir>" >&2; exit 3; fi
if [ ! -d "$DIR" ]; then
  echo "COULD-NOT-RUN: the opens gate's evidence directory $DIR does not exist, so nothing about this run's gate could be read"
  exit 3
fi
V="$DIR/verdict.txt"
if [ ! -f "$V" ]; then
  echo "FAIL: the opens gate left no verdict in $DIR, so this run has no proof that the app opened and drew a frame. A release is not published on a gate that recorded nothing."
  exit 1
fi
KIND=$(cut -f1 "$V" | head -1)
REASON=$(cut -f2 "$V" | head -1)
case "$KIND" in
  PASS)
    echo "the opens gate passed on this run: $REASON"
    exit 0 ;;
  FAIL)
    echo "FAIL: the opens gate failed on this run ($REASON), so this build is not published. The logcat excerpt is in the run's own output and in $DIR."
    exit 1 ;;
  COULD-NOT-RUN)
    echo "FAIL: the opens gate did not measure the app on this run ($REASON), so whether the APK opens is unknown and it is not published. Run it where a device can draw, or publish with the gate's evidence in hand and say so."
    exit 1 ;;
  *)
    echo "FAIL: the opens gate's verdict in $V reads '$KIND', which is not one of its three outcomes, so nothing about this run was decided and this build is not published."
    exit 1 ;;
esac
