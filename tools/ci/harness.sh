#!/usr/bin/env bash
# The harness's own inputs and outputs, kept apart from the product's behaviour.
#
# Three dispatches in a row on 2026-12-09 failed on the instrument rather than the product: a parser
# that glued three numbers together, a poll with a one-second budget, and a step that copied
# seventeen named files and then asserted on an eighteenth. Each was found by reading a red run, and
# each would have been found at once by asking "did the thing I am about to read exist?" before
# reading it.
#
# So: anything a harness step reads that the step did not itself create goes through these. A missing
# file here is never the product failing. It prints HARNESS: and exits 3, which is a state a run log
# can grep for, separate from FAIL (the product did something wrong) and from COULD-NOT-RUN (the
# product was never reached).
#
# Usage, from a script that has already set -uo pipefail:
#   . "$(dirname "$0")/../ci/harness.sh"
#   need_file "$INSTALL_APK" "the older build to install first"

harness_missing() {
  echo "HARNESS: $*" >&2
  echo "HARNESS: this is the harness failing to produce or receive something, not the product failing" >&2
  exit 3
}

# need_file <path> <what it is> [who was supposed to produce it]
need_file() {
  local p=$1 what=${2:-a file} who=${3:-an earlier step}
  [ -n "$p" ] || harness_missing "$what has no path set at all - $who was supposed to name one"
  [ -f "$p" ] || harness_missing "$what is missing at $p - $who was supposed to produce it"
  [ -r "$p" ] || harness_missing "$what at $p is not readable by this user"
}

need_dir() {
  local p=$1 what=${2:-a directory} who=${3:-an earlier step}
  [ -n "$p" ] || harness_missing "$what has no path set at all - $who was supposed to name one"
  [ -d "$p" ] || harness_missing "$what is missing at $p - $who was supposed to produce it"
}

need_cmd() {
  local c=$1
  command -v "$c" >/dev/null 2>&1 || harness_missing "$c is not on PATH, so the harness cannot run"
}
