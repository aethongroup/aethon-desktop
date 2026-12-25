#!/usr/bin/env bash
# THE DIGEST OF NO BYTES IS NOT A DIGEST OF ANYTHING, and the helper has to prove both directions.
#
# `curl ... | sha256sum` answers the sha256 of the empty stream when the fetch fails, and three workflows
# compared that value with a release's digest and blamed the host for bytes they never received (measured
# 2026-12-25 in the shape-B sweep). tools/release/fetched-digest.sh exists so that value can never be
# produced, and this drives it against a local host with four cases:
#
#   a served file  -> its real digest, exit 0
#   a 404          -> COULD-NOT-RUN, exit 3 (a 404 page hashes happily; -f is what stops it)
#   an empty body  -> COULD-NOT-RUN, exit 3
#   a refused port -> COULD-NOT-RUN, exit 3
#
# A fixture that only proved the refusals would pass on a helper that never fetches anything, so the first
# case is the one that keeps it honest.
#
# Exit 0 when all of it holds, 1 when it does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
HELPER="$ROOT/tools/release/fetched-digest.sh"
[ -r "$HELPER" ] || { echo "COULD-NOT-RUN: $HELPER is not readable"; exit 3; }
command -v curl >/dev/null || { echo "COULD-NOT-RUN: curl is not on this machine, so nothing can be fetched"; exit 3; }
command -v sha256sum >/dev/null || { echo "COULD-NOT-RUN: sha256sum is not on this machine"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/www"
printf 'the bytes a release carries\n' > "$TMP/www/asset.bin"
: > "$TMP/www/empty.bin"
WANT=$(sha256sum "$TMP/www/asset.bin" | cut -d' ' -f1)
EMPTY_DIGEST=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855

PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$TMP/www" >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; rm -rf "$TMP"' EXIT
for _ in $(seq 1 50); do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/asset.bin" && break
  sleep 0.1
done

fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

out=$(bash "$HELPER" "http://127.0.0.1:$PORT/asset.bin" 2>&1); rc=$?
if [ "$rc" = "0" ] && [ "$out" = "$WANT" ]; then ok "a served body gives its own digest and exits 0"
else bad "a served body gave rc=$rc out='$out' want='$WANT'"; fi

out=$(bash "$HELPER" "http://127.0.0.1:$PORT/absent.bin" 2>&1); rc=$?
if [ "$rc" = "3" ]; then ok "a 404 is could-not-run, not a digest of the error page"
else bad "a 404 gave rc=$rc out='$out'"; fi
case "$out" in *"$EMPTY_DIGEST"*) bad "a 404 produced the empty-stream digest: $out";; *) ok "a 404 never produced a digest at all";; esac

out=$(bash "$HELPER" "http://127.0.0.1:$PORT/empty.bin" 2>&1); rc=$?
if [ "$rc" = "3" ]; then ok "an empty body is could-not-run, not $EMPTY_DIGEST"
else bad "an empty body gave rc=$rc out='$out'"; fi
case "$out" in *"$EMPTY_DIGEST"*) bad "an empty body still printed the empty-stream digest: $out";; *) ok "an empty body printed no digest";; esac

out=$(bash "$HELPER" --max-time 2 "http://127.0.0.1:9/never" 2>&1); rc=$?
if [ "$rc" = "3" ]; then ok "a refused connection is could-not-run"
else bad "a refused connection gave rc=$rc out='$out'"; fi

out=$(bash "$HELPER" 2>&1); rc=$?
if [ "$rc" = "3" ]; then ok "no URL at all is could-not-run"
else bad "no URL gave rc=$rc out='$out'"; fi

if [ "$fails" = "0" ]; then echo "fixture passed: 7 case(s), a local host, no network"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
