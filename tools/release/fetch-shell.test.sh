#!/bin/sh
# Self-test for fetch-shell.sh, and for the claim that all three legs use it.
#
# The rule this protects: a cut that starts while its site is still deploying waits for the page it wraps,
# and every other refusal is reported at once with the fetcher's own sentence. A wrapper that retried
# everything would turn a wrong page into a slow wrong page; a wrapper that retried nothing is what cost
# the room's 1.5.248 linux leg on 2026-12-26.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
FAILS=0
CASES=0
ok()  { CASES=$((CASES + 1)); printf 'ok   %s\n' "$1"; }
bad() { CASES=$((CASES + 1)); FAILS=$((FAILS + 1)); printf 'FAIL %s\n' "$1"; }

# A fetcher that reads its behaviour from $STUB_MODE and counts its own calls.
cat > "$TMP/fetcher.py" <<'PY'
import os, sys
n = int(open(os.environ['STUB_COUNT']).read() or 0) + 1
open(os.environ['STUB_COUNT'], 'w').write(str(n))
mode = os.environ['STUB_MODE'].split(',')
behaviour = mode[n - 1] if n - 1 < len(mode) else mode[-1]
if behaviour == 'ok':
    print('fetched 1200 bytes from %s' % (sys.argv[1] or 'committed:page'))
    sys.exit(0)
if behaviour == 'lag':
    print("FAIL: the served page says it is 'alhat-room-web-1.5.247', and this cut is 'alhayat-room-web-1.5.248'.")
    sys.exit(1)
if behaviour == 'pin':
    print("FAIL: the served page says it is 'abc123', the pin expects 'def456'")
    sys.exit(1)
print('FAIL: the page asks for 3 files the host does not serve')
sys.exit(1)
PY

run() { # run <mode> <attempts> -> sets OUT_TXT and RC
  STUB_MODE=$1 STUB_COUNT="$TMP/count" FETCH_SHELL_ATTEMPTS=${2:-8} FETCH_SHELL_WAIT=0 \
    GITHUB_WORKSPACE="$TMP" sh "$HERE/fetch-shell.sh" "$TMP/fetcher.py" "" "$TMP" > "$TMP/out" 2>&1
  RC=$?
  OUT_TXT=$(cat "$TMP/out")
}

: > "$TMP/count"; run ok 8
[ "$RC" -eq 0 ] && ok "a fetcher that accepts the page on the first ask succeeds" || bad "first-ask success exited $RC"
case "$OUT_TXT" in *"attempt 1 of"*) bad "a first-ask success printed a retry line" ;; *) ok "no retry line on a first-ask success" ;; esac

: > "$TMP/count"; run lag,lag,ok 8
[ "$RC" -eq 0 ] && ok "a page one deploy behind is waited for, then accepted" || bad "wait-then-accept exited $RC"
[ "$(cat "$TMP/count")" = 3 ] && ok "it asked three times: twice refused, once accepted" || bad "it asked $(cat "$TMP/count") times, expected 3"

: > "$TMP/count"; run other 8
[ "$RC" -eq 1 ] && ok "a refusal that is not the ordering fails" || bad "a non-ordering refusal exited $RC"
[ "$(cat "$TMP/count")" = 1 ] && ok "a refusal that is not the ordering is not retried" || bad "it retried a non-ordering refusal $(cat "$TMP/count") times"
case "$OUT_TXT" in *"the page asks for 3 files the host does not serve"*) ok "the fetcher's own sentence is the verdict" ;; *) bad "the fetcher's sentence was not quoted" ;; esac

: > "$TMP/count"; run pin 8
[ "$RC" -eq 1 ] && ok "a pin mismatch fails" || bad "a pin mismatch exited $RC"
[ "$(cat "$TMP/count")" = 1 ] && ok "a pin mismatch is not waited for: it is not the ordering" || bad "a pin mismatch was retried $(cat "$TMP/count") times"

: > "$TMP/count"; run lag 3
[ "$RC" -eq 1 ] && ok "a page that never arrives fails" || bad "an exhausted wait exited $RC"
[ "$(cat "$TMP/count")" = 3 ] && ok "the wait is bounded at the number of asks it was given" || bad "it asked $(cat "$TMP/count") times, expected 3"
case "$OUT_TXT" in *"asked 3 times"*) ok "the exhausted wait says how many times it asked" ;; *) bad "the exhausted wait did not say how many times it asked" ;; esac
case "$OUT_TXT" in *"the served page says it is"*) ok "the exhausted wait keeps the fetcher's own sentence" ;; *) bad "the exhausted wait lost the fetcher's sentence" ;; esac

# ALL THREE LEGS, OR THE RULE IS TWO COPIES SHORT. The linux leg is where the race was measured; windows and
# mac call the same file or they do not wait at all.
W="$ROOT/.github/workflows/desktop-release.yml"
n=$(grep -c 'fetch-shell.sh" "\$FETCHER"' "$W" || true)
[ "$n" = 3 ] && ok "all three legs call fetch-shell.sh" || bad "$n of 3 legs call fetch-shell.sh"
n=$(grep -c 'python3 "\$FETCHER" "\$SITE"' "$W" || true)
[ "$n" = 0 ] && ok "no leg runs the fetcher directly any more" || bad "$n leg(s) still run the fetcher directly"

# THE SUMMARY LINE IS THE RECORD, not the exit code alone: a case that stopped being counted would keep the
# exit code green, so the workflow that runs this reads the count as well.
printf 'self-test: %s/%s\n' "$((CASES - FAILS))" "$CASES"
if [ "$FAILS" -ne 0 ]; then printf '%s case(s) did not behave\n' "$FAILS"; exit 1; fi
echo "fetch-shell: ok ($CASES cases)"
