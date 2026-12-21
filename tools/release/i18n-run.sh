#!/usr/bin/env bash
# Run any i18n script so that every call it makes to the translate door carries a name.
#
#   tools/release/i18n-run.sh --product prism node tools/release/prism-fill-keys.mjs
#   tools/release/i18n-run.sh --product lucid python3 tools/release/i18n_installer_strings.py
#
# WHY A WRAPPER AND NOT A PATCH PER SCRIPT. 33 files in tools/ reach the door and 9 of them sent neither a user
# agent nor a product header; the door booked those calls as one anonymous client, which on 2026-12-21 was 6,497
# neurons on the most expensive model. Patching those nine leaves the tenth anonymous. This wrapper names whatever
# it runs, so the default is named and a script has to work to be anonymous.
#
# WHAT IT COVERS. Node: a preload that wraps globalThis.fetch, so a script needs no change and no knowledge of
# this file. Python: a sitecustomize that adds the same two headers to urllib and requests. Anything else - a
# shell script calling curl, a compiled client - is NOT covered by either half; tools/release/i18n-door-clients.mjs
# measures which files are still unnamed rather than this comment claiming they are not.
#
# The product is required. A wrapper that guesses is the same defect one level up.
set -uo pipefail

usage() {
  echo "usage: tools/release/i18n-run.sh --product <name> -- <command...>" >&2
  exit 3
}

PRODUCT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --product) PRODUCT="${2:-}"; shift 2 || usage ;;
    --product=*) PRODUCT="${1#--product=}"; shift ;;
    --) shift; break ;;
    *) break ;;
  esac
done
[ -n "$PRODUCT" ] || { echo "COULD-NOT-RUN: no --product, and a call with no product is booked as an anonymous client" >&2; exit 3; }
[ $# -gt 0 ] || usage

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
export AETHON_PRODUCT="$PRODUCT"
export NODE_OPTIONS="${NODE_OPTIONS:-} --import $HERE/door-identity.mjs"
export PYTHONPATH="$HERE/door_identity${PYTHONPATH:+:$PYTHONPATH}"
echo "i18n-run: product $AETHON_PRODUCT; door calls named in node (fetch) and python (urllib, requests)" >&2
exec "$@"
