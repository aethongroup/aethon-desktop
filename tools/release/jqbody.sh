#!/usr/bin/env bash
# jq -e, but an empty body is not agreement.
#
#   echo "$BODY"   | bash tools/release/jqbody.sh --arg v "$VERSION" '.version == $v'
#   bash tools/release/jqbody.sh --file /tmp/live.json '.build == "abc"'
#
# jq -e exits 0 when it is given NO INPUT AT ALL: it produced no output, so nothing failed. A check that
# pipes a fetched body, a command substitution or a file into `jq -e` and reads the exit status as a verdict
# therefore passes when the fetch returned nothing, when the variable was empty and when the file was never
# written. Measured 2026-12-16: `printf '' | jq -e '[.. | strings] | index("lucid-desktop-v9.9.9") != null'`
# exits 0, so ask-feed-rebuild.sh printed "the feed carries lucid-desktop-v9.9.9 after 0s" for a host that
# does not resolve. That is one line in one file, but the shape is the pattern: emptiness read as agreement.
#
# So: refuse the empty body here, once, rather than adding `[ -n ... ]` at each call site and hoping the next
# person copies the guard as well as the pipe. The exit codes are the repo's:
#   0  the body exists and the filter is true
#   1  the body exists and the filter is false (jq's own answer, or its parse error)
#   3  nothing was measured: the body was empty, or the file was missing or empty
# A caller using `if ...; then` sees both 1 and 3 as "not true", which is the honest direction; a caller
# that needs to tell them apart can read the number.
set -uo pipefail

file=""
if [ "${1:-}" = "--file" ]; then
  file="${2:-}"; shift 2
  if [ -z "$file" ]; then echo "jqbody: REFUSED: --file needs a path" >&2; exit 3; fi
  if [ ! -s "$file" ]; then
    echo "jqbody: NOT MEASURED (exit 3): $file is missing or empty, so no field was read. jq -e alone would have answered yes to nothing." >&2
    exit 3
  fi
  body=$(cat "$file") || { echo "jqbody: NOT MEASURED (exit 3): $file could not be read" >&2; exit 3; }
else
  body=$(cat)
  # The emptiness test is a glob, not a substitution. "${body//[[:space:]]/}" builds a copy of the entire body
  # to answer "is there one non-space character", and on the 12 MB release list it took longer than the caller
  # was willing to wait: measured 2026-12-16 on 10.9 MB of the same shape, the substitution did not finish in
  # 100 seconds and the whole check was killed at 120, while this case pattern answers in 0.16s. That was the
  # 170 seconds the PRISM deploy spent with its release list already in hand and nothing printed.
  case "$body" in
    *[![:space:]]*) ;;
    *) echo "jqbody: NOT MEASURED (exit 3): the body was empty, so no field was read. jq -e alone would have answered yes to nothing." >&2
       exit 3 ;;
  esac
fi

printf '%s' "$body" | jq -e "$@"
