#!/usr/bin/env bash
# This check has one implementation and it is tools/release/deb-sandbox-gate.sh.
#
# There were three: this one (written by the EON lane), deb-sandbox-gate.sh (the LUCID lane) and a third in a
# NUR patch, all written the same day because three lanes could not see each other's work. Two gates on one
# question can disagree, and the one that is green is then the one people read. So this file keeps its name
# and its callers and does nothing but hand the question to the single implementation.
#
#   check-deb-sandbox.sh <file.deb>     exit 0 pass, 1 fail, 3 could not read the package
#   check-deb-sandbox.sh --selftest     both directions, on packages built here
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
if [ "${1:-}" = "--selftest" ]; then
  exec bash "$HERE/deb-sandbox-gate.sh" --self-test
fi
exec bash "$HERE/deb-sandbox-gate.sh" "$@"
