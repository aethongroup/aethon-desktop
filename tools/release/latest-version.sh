#!/usr/bin/env bash
# Ask the versions document what a product's newest published build is, instead of walking the
# releases API for it.
#
# Why this exists. Every `gh release list` costs a page of API calls (web-drift asks for --limit 1000,
# which is ten), and the token is 5000 requests an hour shared by every lane. On 2026-12-12 that budget
# ran out mid-measurement: three reads of a run's conclusion failed with a 403 and a count had to be
# abandoned. The versions document answers the same question - newest published version, its tag, its
# file URL, its size and its sha256 - in one subrequest, from the feed the router already maintains.
#
# What it will not do is guess. A product or platform the document does not carry is exit 3 with the
# reason, because "no answer" and "no release" are different facts and a caller that treats them the
# same ships a stale route. It never falls back to the API: a reader that quietly spends the budget it
# was written to save is the problem, not the fix. A caller that genuinely needs the API (uploading,
# reading a draft, listing a tag the document does not carry) should read the API and say why in one
# line at the call site.
#
# usage: latest-version.sh <product> <os> [--field version|tag|url|file|size|sha256|published|json]
#        latest-version.sh --self-test
# env:   DOC_BASE  the document's base URL - required; a caller that names none stops rather than read the live Worker
# exit:  0 answered; 2 usage; 3 the document could not answer, and the reason is on stderr
set -uo pipefail

# No default. This used to fall back to the live Worker, and a live-host default is the one case the
# defaulted-inputs rule never exempts: a run that meant to measure a fixture, or a lane that meant to ask a
# staging document, would have measured production and been believed. The caller names the document it
# wants - nur-apk-behind and web-drift pass the repository's DL_WORKER_HOST - and a caller that names
# nothing stops here and says so instead of quietly reading the live one.
doc_base() { printf '%s' "$DOC_BASE"; }

# THE TWO 429s ARE NOT THE SAME FACT, and this reader used to word both the same way. A transient throttle
# clears in seconds and is worth three attempts. The account limit (Cloudflare error code 1027) does not clear
# until the daily allowance resets, so an attempt against it buys nothing and a caller that reads the 429 as
# "the document answered" reports a product red on a host that never looked. Measured 2026-12-22: nur-apk-behind
# run 51162036541 exited 1 with "the versions document answered HTTP 429 for nur/android, so what it publishes
# is unknown", which read as "the APK is behind the site" when nothing about the APK had been measured.
# The two hosts word the same limit differently - the Worker says "error code: 1027", the edge's 53 KB page
# says "Error 1027" - so the pattern matches both, and only the body decides, never the status alone.
ACCOUNT_LIMIT='error code:?[[:space:]]*1027|error[[:space:]]*1027|\b1027\b|exceeded its (limits|daily)|account (is|has been) (suspended|limited)'
RESET_NOTE='the daily allowance resets at 00:00 UTC (02:00 Africa/Cairo)'
attempt_delay() { sleep "$1"; }

fetch() { # <product> <os> -> body on stdout, exit 3 when it cannot answer
  local product=$1 os=$2 body code attempt=0
  local delays=(0 2 8)
  while : ; do
    body=$(curl -sS --max-time 20 -w '\n%{http_code}' "$(doc_base)/version/$product/$os" 2>&1) || {
      echo "COULD-NOT-RUN: the versions document could not be reached at $(doc_base)/version/$product/$os: $body" >&2
      return 3; }
    code=${body##*$'\n'}
    body=${body%$'\n'*}
    if [ "$code" != "429" ]; then break; fi
    if printf '%s' "$body" | grep -qiE "$ACCOUNT_LIMIT"; then
      echo "COULD-NOT-RUN: the versions document answered 429 with the account limit (Cloudflare error 1027) for $product/$os, and $RESET_NOTE - so what it publishes is unknown and this is not a statement about the product" >&2
      return 3
    fi
    attempt=$(( attempt + 1 ))
    if [ "$attempt" -ge "${#delays[@]}" ]; then
      echo "COULD-NOT-RUN: the versions document answered 429 for $product/$os on every one of $attempt attempt(s) and none of them carried the account limit, so this is a transient throttle that did not clear - what it publishes is unknown" >&2
      return 3
    fi
    echo "retrying in ${delays[$attempt]}s: the versions document answered 429 for $product/$os (attempt $attempt of ${#delays[@]}, not the account limit)" >&2
    attempt_delay "${delays[$attempt]}"
  done
  case "$code" in
    200) printf '%s' "$body" ;;
    404) echo "COULD-NOT-RUN: the versions document carries no row for $product/$os (HTTP 404), so what it publishes is unknown" >&2; return 3 ;;
    *)   echo "COULD-NOT-RUN: the versions document answered HTTP $code for $product/$os, so what it publishes is unknown" >&2; return 3 ;;
  esac
}

run() {
  local product=${1:-} os=${2:-} field=json i
  [ -n "$product" ] && [ -n "$os" ] || { echo "usage: latest-version.sh <product> <os> [--field F]" >&2; return 2; }
  shift 2
  while [ $# -gt 0 ]; do
    case "$1" in
      --field) field=${2:-}; shift 2 ;;
      *) echo "latest-version.sh: unknown argument $1" >&2; return 2 ;;
    esac
  done
  case "$field" in
    version|tag|url|file|size|sha256|published|json) ;;
    *) echo "latest-version.sh: --field must be version, tag, url, file, size, sha256, published or json" >&2; return 2 ;;
  esac
  local body value
  body=$(fetch "$product" "$os") || return $?
  if [ "$field" = json ]; then printf '%s\n' "$body"; return 0; fi
  value=$(printf '%s' "$body" | node -e '
    let s=""; process.stdin.on("data",d=>s+=d).on("end",()=>{
      let o; try { o=JSON.parse(s) } catch { console.error("COULD-NOT-RUN: the versions document answered with something that is not JSON"); process.exit(3) }
      const f=process.argv[1], v=o[f];
      if (v===undefined || v===null || v==="") { console.error("COULD-NOT-RUN: the row for "+o.product+"/"+o.os+" carries no "+f); process.exit(3) }
      process.stdout.write(String(v));
    })' "$field") || { echo "COULD-NOT-RUN: the $field could not be read out of the document's row for $product/$os" >&2; return 3; }
  printf '%s\n' "$value"
}

self_test() {
  local dir port pid rc n=0 bad=0
  dir=$(mktemp -d) || return 1
  mkdir -p "$dir/version/nur"
  printf '%s' '{"product":"nur","os":"android","version":"1.0.6","tag":"nur-android-v1.0.6","file":"Nour.apk","url":"https://example/nur.apk","size":42,"sha256":"abc","published":"2026-12-10T22:39:13Z"}' > "$dir/version/nur/android.json"
  mkdir -p "$dir/version/nur" && cp "$dir/version/nur/android.json" "$dir/version/nur/android"
  mkdir -p "$dir/version/bare"
  printf '%s' '{"product":"bare","os":"linux","tag":"bare-v1"}' > "$dir/version/bare/linux"
  ( cd "$dir" && python3 -m http.server 0 --bind 127.0.0.1 >/dev/null 2>"$dir/port.err" ) &
  pid=$!
  # python's http.server does not report the chosen port on stdout, so pick one and retry until it binds.
  kill $pid 2>/dev/null
  port=18733
  ( cd "$dir" && python3 -m http.server "$port" --bind 127.0.0.1 >/dev/null 2>&1 ) &
  pid=$!
  sleep 1
  t() { # <name> <expect rc> <expect text> <args...>
    local name=$1 want_rc=$2 want=$3 out rc; shift 3
    out=$(DOC_BASE="http://127.0.0.1:$port" bash "$0" "$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ] || ! printf '%s' "$out" | grep -qF "$want"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc (wanted $want_rc), wanted '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  t answers-the-tag 0 'nur-android-v1.0.6' nur android --field tag
  t answers-the-version 0 '1.0.6' nur android --field version
  t answers-the-url 0 'https://example/nur.apk' nur android --field url
  t answers-json 0 '"product":"nur"' nur android --field json
  t unknown-row-is-could-not-run 3 'carries no row for nur/ios' nur ios
  t missing-field-is-could-not-run 3 'carries no version' bare linux --field version
  t bad-field-is-usage 2 'must be version' nur android --field nope
  t missing-args-is-usage 2 'usage:' nur
  kill $pid 2>/dev/null; wait $pid 2>/dev/null
  pkill -f "http.server $port" 2>/dev/null || true
  # A port nothing listens on: the point of this case is that a document that cannot be reached is
  # COULD-NOT-RUN, not an empty answer a caller would read as "no release".
  out=$(DOC_BASE='http://127.0.0.1:18734' bash "$0" nur android --field tag 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -qF 'could not be reached'; then echo "PASS self-test: unreachable-is-could-not-run -> exit 3, and it said why"
  else bad=$((bad+1)); echo "SELF-TEST FAIL unreachable-is-could-not-run: exit $rc"; printf '%s\n' "$out" | sed 's/^/    /'; fi
  rm -rf "$dir"
  if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; return 1; fi
  echo "SELF-TEST PASS: $n cases - the document's own row answers version, tag, url and json; a row it does not carry is COULD-NOT-RUN rather than an empty answer; a row missing the field asked for is COULD-NOT-RUN; an unreachable document is COULD-NOT-RUN and never a quiet fallback to the API"
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
  '') echo "usage: latest-version.sh <product> <os> [--field F] | --self-test" >&2; exit 2 ;;
  *)
    # Checked here, once, rather than inside doc_base: a check in a function called from $( ) exits only
    # the subshell, and the run carried on to curl with an empty base - which is the quiet wrong answer
    # this is here to prevent.
    if [ -z "${DOC_BASE:-}" ]; then
      echo "COULD-NOT-RUN: DOC_BASE is not set, so which versions document to read is unknown. Pass the base the caller means, for example DOC_BASE=\$DL_WORKER_HOST for the live Worker." >&2
      exit 3
    fi
    run "$@"
    ;;
esac
