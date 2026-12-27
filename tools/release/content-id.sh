#!/bin/sh
# THE ONE DECLARATION OF THE CONTENT ID'S WIDTH, READ BY EVERY CHECKER.
#
# Until 2026-12-27 the number was typed where it was needed: gate-common/release-notes.sh wanted 12 hex,
# EON's own fetcher wanted 8, and tools/payload-stamp-check.mjs wanted 8 - so a product could not satisfy two
# of them at once, and moving EON to 12 hex turned its 1.12.37 cut red in the legs after finalize had refused
# the same id for being 8. The number, the reason and the file that declares it live in content-id.json beside
# this reader; nothing else may type it.
#
# usage:  . tools/release/content-id.sh   # sets CONTENT_ID_HEX, CONTENT_ID_WHY, CONTENT_ID_FILE
set -u
# The repository this checker is running in, asked of git rather than of $0: a sourced file has no path of
# its own, and a reader that guesses one reads the wrong file quietly. CI runs from the repo root, and so does
# every gate that sources this; CONTENT_ID_ROOT overrides it for a caller outside the tree.
_cid_root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
CONTENT_ID_FILE="${CONTENT_ID_ROOT:-$_cid_root}/tools/release/content-id.json"
CONTENT_ID_HEX=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["hex"])' "$CONTENT_ID_FILE" 2>/dev/null || true)
[ -n "$CONTENT_ID_HEX" ] || { echo "COULD-NOT-RUN: the content-id width could not be read from $CONTENT_ID_FILE, so whether an id is the right shape was not measured" >&2; exit 3; }
