#!/usr/bin/env bash
# Refuse a dispatch input that is meant to be a URL and is a bare name, before any build starts.
#
# Why this exists: measured 2026-12-20, CORTEX 5.87.9. A dispatch passed site=cortex-datum instead of
# https://cortex-datum.pages.dev. Every step that could have judged it ran a full build first, and the run
# died in "The web layer in this APK is today's live site" with
#   TypeError: Failed to parse URL from cortex-datum/manifest-files.json
# and then a second, unrelated-looking "Input required and not supplied: path" from the upload. Two masks,
# one typo, and the cost was a whole build. The version input already refuses early when it disagrees with
# the tree; this is the same refusal for the address.
#
# usage:
#   require-url.sh <NAME> <VALUE>      exit 0 when VALUE is an http(s) URL, 1 with a named refusal when not
#   require-url.sh --self-test         proves the cases below, including the one that bit
set -uo pipefail

judge() { # <name> <value> -> prints verdict, returns 0 pass 1 fail
  local name=$1 value=${2:-}
  if [ -z "$value" ]; then
    echo "FAIL: $name is empty. This run needs a URL - a bare name cannot be fetched."
    return 1
  fi
  case "$value" in
    http://*|https://*) : ;;
    *) echo "FAIL: $name='$value' is not a URL."
       echo "      A bare name cannot be fetched: steps that read it fail with \"Failed to parse URL from"
       echo "      $value/manifest-files.json\", which reads like a product fault and costs a whole build."
       echo "      Pass the address, for example https://$value.pages.dev"
       return 1 ;;
  esac
  # A scheme with nothing after it is not an address either.
  if ! printf '%s' "$value" | grep -qE '^https?://[^/[:space:]]+'; then
    echo "FAIL: $name='$value' has a scheme and no host."
    return 1
  fi
  echo "ok: $name=$value is a URL"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  rc=0
  check() { # <want: pass|fail> <label> <value>
    local want=$1 label=$2 value=$3 got
    if judge site "$value" >/dev/null 2>&1; then got=pass; else got=fail; fi
    if [ "$got" = "$want" ]; then echo "PASS self-test: $label -> $want"
    else echo "FAIL self-test: $label -> $got, wanted $want"; rc=1; fi
  }
  check pass "a full https URL"            "https://cortex-datum.pages.dev"
  check pass "a full http URL"             "http://example.test"
  check fail "a bare project name, the case that cost a build" "cortex-datum"
  check fail "a scheme with no host"       "https://"
  check fail "an empty value"              ""
  [ $rc -eq 0 ] && echo "PASS self-test: require-url, and the bare-name case is refused"
  exit $rc
fi

judge "${1:?usage: require-url.sh <NAME> <VALUE>}" "${2:-}"
