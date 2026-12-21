#!/bin/bash
# Print a script's own text into a log, marked so no line of it can be read as output.
#
#   bash tools/ci/print-source.sh tools/release/some-check.sh
#
# Why this exists: on 2026-12-21 a FORGE mac run printed its check's source into the log unmarked, and the
# line "FAIL: no i18n directory holding json packs anywhere in the built artifact" was read as a finding.
# Two lanes then went looking at a pack that was in the artifact and correct. The audit trail is worth
# keeping - a log that lies by omission is its own problem - so the source stays, behind a prefix on every
# line including blank ones, between two banners a reader cannot miss.
set -euo pipefail
[ $# -ge 1 ] || { echo "usage: print-source.sh <file> [label]" >&2; exit 2; }
F="$1"
L="${2:-$1}"
[ -f "$F" ] || { echo "COULD-NOT-RUN: $F does not exist, so there is no source to print" >&2; exit 3; }
echo "===== BEGIN PRINTED SOURCE: $L - every line below is a script's text, not a result ====="
# The prefix goes on every line, blank ones included: a blank line inside a marked block is how a reader
# loses track of where the block ends, and the line after it then reads as output.
sed -e 's/^/| /' "$F" | sed -e 's/^| $/|/'
echo "===== END PRINTED SOURCE: $L ====="
