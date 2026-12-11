#!/usr/bin/env bash
# CORTEX's deploy gate. The rule and the exit codes live in assert-stamp.sh; this names CORTEX's
# carriers, its placeholder and the command that derives its id.
#
# Usage: tools/release/assert-cortex-stamp.sh [cortex/site-src]
# Exit: 0 the tree can name itself; 1 it must not publish; 3 the check could not measure.
set -uo pipefail
DIR=${1:-cortex/site-src}
exec bash "$(dirname "$0")/assert-stamp.sh" \
  --dir "$DIR" \
  --id-file public/version.json --field build --placeholder vplaceholder \
  --guard 'node tools/guard-build-stamp.mjs' \
  --derive 'python3 ../../tools/release/build-id.py cortex --from-tree public'
