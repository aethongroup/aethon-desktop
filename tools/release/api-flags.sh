#!/usr/bin/env bash
# Translate `gh release edit` flags into the arguments `gh api` accepts, in one place.
#
# Why this exists: on 2026-12-19 promote-release.sh forwarded the caller's --latest straight to `gh api`,
# which has no such flag, and the promote died with "unknown flag: --latest" AFTER every check had passed -
# a green release left as a draft, reported as a failed publish. That is the third helper fault of the day
# with the same shape: a wrapper passing a flag to a tool that spells it differently, discovered in a
# publish step instead of by a fixture.
#
# So the translation is a script with its own cases (api-flags-test.sh), and it refuses a flag it does not
# know rather than forwarding it: a wrapper that cannot prove what it passed on should not pass it on.
#
# usage: api-flags.sh [--latest] [--notes-file PATH] ...   (one argument per line on stdout)
# exit: 0 translated, 2 a flag this script does not know
set -uo pipefail
rc=0
while [ $# -gt 0 ]; do
  case "$1" in
    --latest)        printf '%s\n' -F make_latest=true ;;
    --notes-file)    [ $# -ge 2 ] || { echo "FAIL: --notes-file needs a path" >&2; exit 2; }
                     printf '%s\n' -F "body=@$2"; shift ;;
    --name)          [ $# -ge 2 ] || { echo "FAIL: --name needs a value" >&2; exit 2; }
                     printf '%s\n' -f "name=$2"; shift ;;
    -F|-f|--field|--raw-field)
                     [ $# -ge 2 ] || { echo "FAIL: $1 needs a value" >&2; exit 2; }
                     printf '%s\n' "$1" "$2"; shift ;;
    *)               echo "REFUSED: api-flags.sh does not know how to pass '$1' to gh api. Add it here with its own case in api-flags-test.sh, or the wrapper will forward a flag the tool may not have." >&2
                     rc=2 ;;
  esac
  shift
done
exit $rc
