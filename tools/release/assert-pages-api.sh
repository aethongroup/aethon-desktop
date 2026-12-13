#!/usr/bin/env bash
bash "$(dirname "$0")/../../tools/ci/require-binaries.sh" --no-install curl \
  || { echo "CANNOT MEASURE: this gate cannot measure anything without curl, and that is not a verdict on the site"; exit 3; }
# Does a deployed Pages site answer an API path as an API, or with the shell HTML?
#
# Deploying a Pages site from the repository root uploads the static files and no Functions bundle, and
# the site then answers /api/* with index.html: a 200, alive-looking, wrong, and no error anywhere. Seen
# twice on 2026-12-08/09 in different products. One request per deploy closes the class, because the
# shape of the wrong answer is unmistakable - it is the page, not data.
#
# The check does not trust the status code and does not trust the content-type alone: a misconfigured
# site can serve the shell as application/json. It fails on a 5xx, on a text/html content-type, and on
# a body whose opening bytes are an HTML document.
#
# usage: assert-pages-api.sh <base-url> <api-path> [--expect-json] [--control <url>]
#
# --control names a Function on ANOTHER project that is known to be deployed and healthy. When the
# path under test answers HTML or 404, the control is asked the same way. If the control answers HTML
# too, the account's Functions are not running - Cloudflare's Error 1027, the plan's daily allowance
# spent - and this deploy is not the thing that is broken. That case is CANNOT MEASURE (3) with the
# sentence saying which it is, not a FAIL blaming a bundle that shipped.
set -euo pipefail
BASE=${1:?usage: assert-pages-api.sh <base-url> <api-path> [--expect-json]}
APIPATH=${2:?usage: assert-pages-api.sh <base-url> <api-path> [--expect-json]}
EXPECT_JSON=${3:-}
CONTROL=""
shift 3 2>/dev/null || true
while [ $# -gt 0 ]; do case "$1" in --control) CONTROL=${2:-}; shift 2 ;; *) shift ;; esac; done
URL="${BASE%/}/${APIPATH#/}"
hdr=$(mktemp); body=$(mktemp)
trap 'rm -f "$hdr" "$body"' EXIT
# Redirects are followed, and the body that is judged is the one at the end of the chain. The mirror
# answers /version/* and /sha256/* with a 302 to the Worker on purpose - it stopped being a second source
# of truth on 2026-12-11 - so a check that refused a 302 was asserting the thing that had just been
# decided against. What this gate cares about is unchanged: the path ends somewhere that answers data,
# not the shell page. On 2026-12-11 a 302 with a 78-byte text/plain body was reported as "the API path
# did not return JSON", which named a content problem where the answer was a deliberate redirect.
# One probe, so a throttle can be retried without a second copy of this block drifting from the first.
probe() {
res=$(curl -sS -L --max-redirs 5 -D "$hdr" -o "$body" -w '%{http_code} %{num_redirects} %{url_effective}' --retry 3 --retry-all-errors "$URL" 2>/dev/null) || res="000 0 $URL"
code=$(printf '%s' "$res" | cut -d' ' -f1)
hops=$(printf '%s' "$res" | cut -d' ' -f2)
final=$(printf '%s' "$res" | cut -d' ' -f3-)
# curl prints its -w string even when the transfer failed, so `|| echo 000` appended a second 000 and the
# sentinel below never matched: an unreachable site was reported as "did not return JSON" and sent the
# next reader after a content-type problem that did not exist. The code is assigned once, and empty means
# the same thing as 000.
# defaulted-input-ok: 000 is curl's own failure sentinel, not a measurement, and the next statement
# below fails the run when it appears - nothing compares 000 as if it were an HTTP status.
code=${code:-000}
ctype=$(grep -i '^content-type:' "$hdr" 2>/dev/null | tail -1 | tr -d '\r' | sed 's/^[^:]*:[[:space:]]*//' || true)
bytes=$(stat -c%s "$body" 2>/dev/null || echo 0)
head512=$(head -c 512 "$body" 2>/dev/null | tr -d '\000' || true)
if [ "${hops:-0}" -gt 0 ]; then echo "  $URL -> $code after $hops redirect(s), landing on ${final:-?}"; else echo "  $URL -> $code"; fi
echo "    content-type '${ctype:-none}', $bytes bytes"
}

probe
# A throttle is not a verdict. On 2026-12-13 run 49107684772 this gate read the Worker host's 429
# page - HTML, because Cloudflare throttles the client and sends its own page - as "the API path
# answered with HTML, which is the shell page standing in for data", and redded a deploy that was
# fine. Cloudflare throttles per client, so the retry is short and the last word is
# COULD-NOT-MEASURE (3), not FAIL (1): nothing about the deployment was measured here.
if [ "$code" = "429" ]; then
  for attempt in 1 2 3; do
    sleep $((attempt * 5))
    echo "  retry $attempt: 429 is a throttle, not an answer about the deploy"
    probe
    [ "$code" = "429" ] || break
  done
fi
if [ "$code" = "429" ]; then
  echo "CANNOT MEASURE: $URL answered 429 on four attempts, so whether this deployment serves data at that path was not measured. Cloudflare throttles the Worker host per client and answers with an HTML page; calling that the shell page would blame the deploy for the throttle."
  exit 3
fi

fail() { echo "FAIL: $1"; exit 1; }
# The account-wide check, asked only when the path under test did not answer as data.
account_down() {
  [ -n "$CONTROL" ] || return 1
  local res code2 ctype2
  res=$(curl -sS -L --max-redirs 5 -o /dev/null -w '%{http_code} %{content_type}' --max-time 20 "$CONTROL" 2>/dev/null) || res="000 none"
  code2=$(printf '%s' "$res" | cut -d' ' -f1)
  ctype2=$(printf '%s' "$res" | cut -d' ' -f2)
  echo "  control $CONTROL -> ${code2:-000} (${ctype2:-none})"
  case "$ctype2" in *text/html*|*text/xhtml*)
    echo "CANNOT MEASURE: $URL answered $code with $ctype and so did the control $CONTROL (${code2}, $ctype2). A Function on another project that is deployed and was healthy is answering HTML too, so the account's Functions are not running - Cloudflare's Error 1027, the plan allowance spent - and this deploy is not what is broken. Nothing about this deployment's API was measured."
    exit 3 ;;
  esac
  return 1
}
[ "$code" = "000" ] && fail "the site did not answer at all, so nothing about its API was measured"
case "$code" in
  5*) fail "the API path answered $code, so the site is up but the path behind it is not" ;;
  404) account_down || fail "the API path answered 404 ($ctype). On a site whose Functions bundle should serve it, a 404 means the deploy carried no bundle or uploaded the wrong directory" ;;
esac
case "$ctype" in *text/html*|*text/xhtml*) account_down || fail "the API path answered with HTML ($ctype), which is the shell page standing in for data - the deploy carried no Functions bundle, or the wrong directory was uploaded" ;; esac
if printf '%s' "$head512" | grep -qiE '<!doctype[[:space:]]+html|<html[ >]'; then
  fail "the API path returned an HTML document (${ctype:-no content-type}), which is the shell page standing in for data"
fi
if [ "$EXPECT_JSON" = "--expect-json" ]; then
  printf '%s' "$head512" | grep -qE '^[[:space:]]*[\[{]' || fail "the API path did not return JSON, so this is not the feed"
fi
echo "PASS: $URL answers as data, not as the shell page"
