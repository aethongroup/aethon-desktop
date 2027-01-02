#!/usr/bin/env bash
# THE GATE LEAVES A MARKER NAMING THE FILE IT INSTALLED, AND THE MARKER NAMES BYTES.
#
# Why it exists: an APK built here is not reproducible - the build identity embeds the run id that made it - so
# a chain that measures one file and publishes another is a chain that proves nothing about what a person
# installs. The device gate downloads an APK, installs it, and measures it; the publish downloads the build's
# artifact and ships it. Until this file existed, nothing recorded which bytes the gate actually had, so
# "the gate passed" and "these are the gated bytes" were two sentences with nothing between them.
#
# So the gate writes this, always, and uploads it beside the run's other evidence. The publish reads it and
# refuses when the name, the byte size or the sha256 disagree with the file it is about to ship.
#
# A marker that names bytes it did not measure is the defect this file exists to stop, so it is written from
# the file itself and never from a caller's claim: --sha must equal the sha256 of --asset, and a mismatch is a
# refusal rather than a corrected field.
#
# usage: gate-marker.sh --asset FILE --sha SHA256 --tag TAG --run-id ID --outcome success|failure|skipped --out PATH
# exit: 0 written, 1 the marker would be a lie (no file, an empty sha, or a sha that is not the file's), 3 usage.
set -uo pipefail

ASSET=""; SHA=""; TAG=""; RUN_ID=""; OUTCOME=""; OUT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --asset) ASSET="$2"; shift 2 ;;
    --sha) SHA="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --run-id) RUN_ID="$2"; shift 2 ;;
    --outcome) OUTCOME="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    *) echo "gate-marker: unknown argument $1" >&2; exit 3 ;;
  esac
done

[ -n "$ASSET" ] && [ -n "$OUT" ] || { echo "gate-marker: --asset and --out are required" >&2; exit 3; }
[ -f "$ASSET" ] || { echo "FAIL: no file at $ASSET, so there are no bytes to name - a marker without a file is a claim about nothing"; exit 1; }
[ -n "$SHA" ] || { echo "FAIL: no sha256 was given for $ASSET, so the marker would not say which bytes were installed"; exit 1; }
command -v sha256sum >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no sha256sum here, so the file's own digest was not measured"; exit 3; }

MEASURED=$(sha256sum "$ASSET" | cut -d' ' -f1)
BYTES=$(stat -c%s "$ASSET")
if [ "$MEASURED" != "$SHA" ]; then
  echo "FAIL: the marker would say $SHA and $ASSET is $MEASURED ($BYTES bytes). A marker that names bytes it did not measure is worse than none, so nothing was written."
  exit 1
fi

NAME=$(basename "$ASSET")
cat > "$OUT" <<JSON
{"asset":"$NAME","bytes":$BYTES,"sha256":"$MEASURED","tag":"$TAG","run_id":"$RUN_ID","outcome":"$OUTCOME","written_at":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
JSON
[ -s "$OUT" ] || { echo "FAIL: the marker was not written to $OUT"; exit 1; }
echo "marker: $NAME $BYTES bytes sha256 $MEASURED (tag ${TAG:-none}, run ${RUN_ID:-none}, outcome ${OUTCOME:-none}) -> $OUT"
