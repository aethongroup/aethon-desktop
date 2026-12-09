#!/usr/bin/env bash
# Why did the fetch fail: the site, or this runner?
#
# A fetch that fails inside a runner has three different causes and they need three different actions:
# the site answered with an error, the site answered nothing at all, or this runner could not reach it.
# The first message this replaced - "either the site did not answer or it answered with something the
# fetcher refused" - said all three at once and could not tell "the site is down" from "this machine
# could not reach it", which is what happened on 2026-12-09: three Nur legs failed within six seconds of
# each other while the same URL answered 200 with the right build stamp from another machine in the same
# minute. A reader cannot act on that; they have to re-run it to find out what happened.
#
# So this probes the same URL several times from the machine that failed, prints the HTTP status, curl's
# own error, and the elapsed time for each attempt, and then says which of the three it was. If a later
# attempt succeeds, that is stated as the finding: the earlier failure was this runner or the path to it,
# not the site being down.
#
# Usage: probe-site.sh <url> [attempts] [seconds-between]

set -u
URL="${1:?usage: probe-site.sh <url> [attempts] [gap-seconds]}"
ATTEMPTS="${2:-3}"
GAP="${3:-5}"

codes=()
fails=0
got_2xx=0
got_status=0
first_ok_at=""
for i in $(seq 1 "$ATTEMPTS"); do
  body=$(mktemp)
  err=$(mktemp)
  out=$(curl -sS --max-time 30 -o "$body" -w '%{http_code} %{time_total} %{size_download}' "$URL" 2>"$err")
  rc=$?
  code=$(echo "$out" | cut -d' ' -f1)
  # No HTTP response means curl printed 000; that is the "the runner never got an answer" marker this
  # script reports, so it is set once here rather than defaulted inside every comparison below.
  [ -z "$code" ] && code=000
  secs=$(echo "$out" | cut -d' ' -f2)
  bytes=$(echo "$out" | cut -d' ' -f3)
  msg=$(tr '\n' ' ' < "$err" | cut -c1-200)
  stamp=$(grep -o '<meta name="build" content="[^"]*"' "$body" 2>/dev/null | head -1 | sed 's/.*content="//;s/"$//')
  printf 'attempt %s/%s: curl exit %s, HTTP %s, %ss, %s bytes%s%s\n' \
    "$i" "$ATTEMPTS" "$rc" "$code" "${secs:-0}" "${bytes:-0}" \
    "${stamp:+ , stamp $stamp}" "${msg:+ , error: $msg}"
  if [ "$rc" -eq 0 ] && [ "$code" -ge 200 ] 2>/dev/null && [ "$code" -lt 300 ] 2>/dev/null; then
    got_2xx=$((got_2xx+1))
    [ -z "$first_ok_at" ] && first_ok_at="$i"
  elif [ "$code" != "000" ]; then
    got_status=$((got_status+1))
    codes+=("$code")
  else
    fails=$((fails+1))
  fi
  rm -f "$body" "$err"
  [ "$i" -lt "$ATTEMPTS" ] && sleep "$GAP"
done

if [ "$got_2xx" -gt 0 ]; then
  echo "VERDICT: $URL answered 200 from this runner on attempt $first_ok_at of $ATTEMPTS. The failure above was this runner or the path to it, not the site being down - the site answered from the same machine inside the same minute."
  exit 0
fi
if [ "$got_status" -gt 0 ]; then
  echo "VERDICT: $URL answered HTTP ${codes[*]} - the site itself answered with an error. This is a site or deployment fault, not a network failure from the runner."
  exit 2
fi
echo "VERDICT: no attempt got an HTTP response at all ($fails of $ATTEMPTS failed at the connection). This runner could not reach the site: a network, DNS or TLS failure on the way, not the site answering with an error. If the site answers from elsewhere, the fault is in this runner's egress."
exit 3
