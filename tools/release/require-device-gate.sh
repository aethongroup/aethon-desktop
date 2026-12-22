#!/usr/bin/env bash
# Whether a release may publish, given what its own device gate measured.
#
# THE FAULT THIS EXISTS FOR. On 2026-12-22 lucid-android-v1.10.127 went public at 14:10:42Z on the control
# gate's verdict. The control gate measured something real - it drove a task on the device and read the
# panel - but it does not measure the keyboard, and the keyboard lift was the whole reason that version
# existed. The device gate had measured nothing twice that evening (NOT RUN at 13:49, exit 3 at 13:57), and
# the chain published anyway, because publishing on one gate's green while the change is only measurable by
# another is a skipped check reported as a pass. The version was recoverable only because the download feed
# row had not moved; that is luck, not a safeguard.
#
# So: a gate that measures the product writes its verdict onto the release it measured, and publishing reads
# it. The marker is written by the device gate itself, carries the asset's own sha256, and is refused if the
# digest in it is not the digest being published - so a pass for a different file can never publish this one.
#
# usage: require-device-gate.sh TAG ASSET SHA256
# exit 0  a device gate passed on these exact bytes, and the line names the run
# exit 1  no such pass, with the reason (nothing written, or written for another digest, or the marker says
#         NOT RUN/COULD-NOT-RUN)
# exit 3  the release could not be read, so nothing was established either way
set -uo pipefail
TAG=${1:?usage: require-device-gate.sh TAG ASSET SHA256}
ASSET=${2:?asset}
SHA=${3:?sha256}
GH=${GH:-gh}

if ! BODY=$("$GH" release view "$TAG" --json body --jq .body 2>/tmp/rdg.err); then
  echo "COULD-NOT-RUN: the release $TAG could not be read ($(head -2 /tmp/rdg.err | tr '\n' ' ')), so whether its device gate passed was not measured"
  exit 3
fi

# Every marker line, whatever it says. A marker that is not a PASS is still a fact about this release and is
# named rather than skipped: "the device gate ran and did not pass" and "the device gate never ran" are
# different states and a publisher that collapses them teaches the reader to ignore both.
LINES=$(printf '%s\n' "$BODY" | grep -E '^device-gate: ' || true)
if [ -z "$LINES" ]; then
  echo "REFUSING to publish: no device gate has reported on $TAG at all, so the build has passed the control and sign-in gates and has not been measured by the gate that measures the product on a device. Nothing is published; dispatch lucid-device-gate for this tag and asset, and it writes its verdict here."
  exit 1
fi

PASS=$(printf '%s\n' "$LINES" | grep -E "^device-gate: PASS .*sha256 ${SHA}([[:space:]]|$)" || true)
if [ -z "$PASS" ]; then
  OTHER=$(printf '%s\n' "$LINES" | tail -1)
  echo "REFUSING to publish: no device gate passed on $ASSET sha256 $SHA. The release carries: ${OTHER}"
  echo "  A pass recorded for another digest is a pass for another file, and publishing this one on it would be the same fault in a different coat."
  exit 1
fi

echo "PASS: a device gate measured $ASSET sha256 $SHA on $TAG - $(printf '%s\n' "$PASS" | tail -1)"
exit 0
