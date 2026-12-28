#!/bin/sh
# THE ONE DECLARATION OF THE CONTENT ID'S WIDTH, READ BY EVERY CHECKER.
#
# Until 2026-12-27 the number was typed where it was needed: gate-common/release-notes.sh wanted 12 hex,
# EON's own fetcher wanted 8, and tools/payload-stamp-check.mjs wanted 8 - so a product could not satisfy two
# of them at once, and moving EON to 12 hex turned its 1.12.37 cut red in the legs after finalize had refused
# the same id for being 8. The number, the reason and the file that declares it live in content-id.json beside
# this reader; nothing else may type it.
#
# usage:  . tools/release/content-id.sh   # sets CONTENT_ID_HEX, CONTENT_ID_FILE, and content_id_hex_for()
set -u
# The repository this checker is running in, asked of git rather than of $0: a sourced file has no path of
# its own, and a reader that guesses one reads the wrong file quietly. CI runs from the repo root, and so does
# every gate that sources this; CONTENT_ID_ROOT overrides it for a caller outside the tree.
_cid_root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
CONTENT_ID_FILE="${CONTENT_ID_ROOT:-$_cid_root}/tools/release/content-id.json"
# THE READER NEEDS python3, AND SAYS SO. Without it the read below answers empty and the next line reports the
# content id as unreadable - true, but for the wrong reason, and a caller could learn to read that as a bad
# document. Sourced, so it returns rather than exiting its caller.
if ! command -v python3 >/dev/null 2>&1; then
  echo "COULD-NOT-RUN: no python3 on this machine, so the content-id width could not be read from $CONTENT_ID_FILE" >&2
  return 3 2>/dev/null || exit 3
fi
CONTENT_ID_HEX=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["hex"])' "$CONTENT_ID_FILE" 2>/dev/null || true)
[ -n "$CONTENT_ID_HEX" ] || { echo "COULD-NOT-RUN: the content-id width could not be read from $CONTENT_ID_FILE, so whether an id is the right shape was not measured" >&2; exit 3; }
# THE WIDTH IS THE PRODUCT'S, NOT THE FLEET'S. content-id.json's "hex" is the default and "products" names the
# width each shipped product already publishes: lucid and cortex publish 7 hex while the fleet moved to 12, and
# a product's width may not change once it has shipped (content-id.json, "immutable"). A caller that does not
# know which product it is measuring gets the default, which is what every caller got before this existed.
content_id_hex_for() { # <product or empty> -> width, one number, no newline
  _cid_p="${1:-}"
  if [ -z "$_cid_p" ]; then printf '%s' "$CONTENT_ID_HEX"; return 0; fi
  _cid_w=$(python3 -c 'import json,sys
j=json.load(open(sys.argv[1]))
w=(j.get("products") or {}).get(sys.argv[2])
print(j["hex"] if w is None else w)' "$CONTENT_ID_FILE" "$_cid_p" 2>/dev/null || true)
  [ -n "$_cid_w" ] || _cid_w="$CONTENT_ID_HEX"
  printf '%s' "$_cid_w"
}
