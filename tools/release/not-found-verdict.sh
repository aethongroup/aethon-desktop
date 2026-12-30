#!/usr/bin/env bash
# The verdict on a site's not-found contract: does a path that cannot exist answer data, or the site's own page?
#
# usage: not-found-verdict.sh --base https://site.pages.dev [--deadline 300] [--interval 10]
#                             [--path /x ...] [--page /some-page] [--page-bytes N]
#
# Four endings, and the third is not a fourth kind of failure:
#
#   0  PASS             every path answered data (404 with application/json) inside the deadline
#   0  LAG              the contract did not hold, and the host's build id CHANGED between the first read and
#                       the last: the site was still moving under this check. Both ids are named and the
#                       sentence says to read it again after the next deploy settles. Not a failure.
#   1  FAIL             the host served the SAME build id on every read across the deadline and the contract
#                       still did not hold. That is this deploy's own answer, and the sentence says so: it
#                       must not tell the reader to wait for something that is not coming.
#   3  COULD-NOT-MEASURE  build.json did not answer, so whether this is a lagging edge or a broken contract
#                       is unknown. Never a pass, and never a verdict about the product.
#
# WHY IT IS A SCRIPT AND NOT A BLOCK IN THE WORKFLOW. Measured 2026-12-30: this classifier was inline bash in
# .github/workflows/maktab-library-web.yml, so the only way to exercise it was to publish the site and watch.
# A verdict you cannot run without a deploy is a verdict that is never tested - and the case it exists for, a
# deploy caught mid-rollout, is exactly the one that cannot be produced on demand. tools/tests/
# not-found-verdict-cases.sh drives this file against local hosts, including the lag case, in seconds.
#
# Same shape as tools/release/forge-host-verdict.sh, which is where this was already done right.
set -uo pipefail
BASE=""; DEADLINE=300; INTERVAL=10; PAGE=""; PAGE_BYTES=""; PATHS=()
usage() { echo "usage: not-found-verdict.sh --base URL [--deadline S] [--interval S] [--path P ...] [--page P] [--page-bytes N]" >&2; }

# --self-test fires every refusal this file can raise, because a refusal nobody has seen fire is a refusal that
# may not work. The four verdicts themselves are driven against real local hosts by
# tools/tests/not-found-verdict-cases.sh, which needs a server and therefore lives beside this file rather than
# inside it; this is the half that needs nothing but a shell.
self_test() {
  local fails=0 out rc
  out=$(bash "$0" 2>&1); rc=$?
  [ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-MEASURE: no --base' && echo "ok 1 - no base is could-not-measure, exit 3" || { echo "FAIL 1 (rc=$rc): $out"; fails=$((fails+1)); }
  out=$(bash "$0" --base http://127.0.0.1:9 --deadline abc 2>&1); rc=$?
  [ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'not a number of seconds' && echo "ok 2 - a deadline that is not a number is could-not-measure, exit 3" || { echo "FAIL 2 (rc=$rc): $out"; fails=$((fails+1)); }
  out=$(bash "$0" --base http://127.0.0.1:9 --interval x 2>&1); rc=$?
  [ $rc -eq 3 ] && printf '%s' "$out" | grep -q 'not a number of seconds' && echo "ok 3 - an interval that is not a number is could-not-measure, exit 3" || { echo "FAIL 3 (rc=$rc): $out"; fails=$((fails+1)); }
  out=$(bash "$0" --base http://127.0.0.1:9 --nonsense 2>&1); rc=$?
  [ $rc -eq 2 ] && printf '%s' "$out" | grep -q 'unknown argument' && echo "ok 4 - an unknown argument is refused as usage, exit 2" || { echo "FAIL 4 (rc=$rc): $out"; fails=$((fails+1)); }
  [ $fails -eq 0 ] && echo "not-found-verdict: 4 refusal case(s) ok" || { echo "not-found-verdict: $fails case(s) failed"; return 1; }
}
if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE=${2:-}; shift 2 ;;
    --deadline) DEADLINE=${2:-300}; shift 2 ;;
    --interval) INTERVAL=${2:-10}; shift 2 ;;
    --path) PATHS+=("${2:-}"); shift 2 ;;
    --page) PAGE=${2:-}; shift 2 ;;
    --page-bytes) PAGE_BYTES=${2:-}; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument $1" >&2; usage; exit 2 ;;
  esac
done
[ -n "$BASE" ] || { echo "COULD-NOT-MEASURE: no --base was given, so nothing was asked anything (exit 3)."; exit 3; }
case "$DEADLINE" in ''|*[!0-9]*) echo "COULD-NOT-MEASURE: --deadline '$DEADLINE' is not a number of seconds (exit 3)."; exit 3 ;; esac
case "$INTERVAL" in ''|*[!0-9]*) echo "COULD-NOT-MEASURE: --interval '$INTERVAL' is not a number of seconds (exit 3)."; exit 3 ;; esac
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-MEASURE: no curl on this machine, so the host was not read (exit 3)."; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-MEASURE: no jq on this machine, so build.json could not be read (exit 3)."; exit 3; }
BASE=${BASE%/}
[ ${#PATHS[@]} -gt 0 ] || PATHS=(/nope-xyz.js /missing/app.js /api/nope /nope.json)
TMP=$(mktemp -d) || { echo "COULD-NOT-MEASURE: no temporary directory (exit 3)."; exit 3; }
trap 'rm -rf "$TMP"' EXIT

build_id() {  # the host's own build id, or nothing
  curl -fsS -H 'cache-control: no-cache' "$BASE/build.json?cb=$(date +%s%N)" 2>/dev/null | jq -r '.build_id // ""' 2>/dev/null || true
}
build_bytes() { curl -fsS -H 'cache-control: no-cache' "$BASE/build.json?cb=$(date +%s%N)" 2>/dev/null | jq -r '.bytes // ""' 2>/dev/null || true; }

# check_path <path>: 0 when it answered data, 1 when it did not. One read, one sentence either way.
check_path() {
  local p=$1 read
  read=$(curl -s -o "$TMP/body.bin" -w '%{http_code} %{content_type}' -H 'cache-control: no-cache' "$BASE$p?cb=$(date +%s%N)" 2>/dev/null || echo "000 ")
  local code=${read%% *} ctype=${read#* }
  local bytes; bytes=$(wc -c < "$TMP/body.bin" | tr -d ' ')
  case "$ctype" in application/json*) local json=yes ;; *) local json=no ;; esac
  if [ "$code" = "404" ] && [ "$json" = "yes" ]; then
    echo "PASS $p -> $code $ctype ${bytes}B"; return 0
  fi
  echo "FAIL $p -> $code ${ctype:-<no content-type>} ${bytes}B (wanted 404 application/json)"; return 1
}

# check_page <path>: the handler must not have broken the site it protects - a page request still serves the
# document, at the byte count this run built (or the host's own, when the caller has no build of its own).
check_page() {
  local p=$1 read want code ctype bytes
  read=$(curl -s -o "$TMP/page.bin" -w '%{http_code} %{content_type}' -H 'cache-control: no-cache' "$BASE$p?cb=$(date +%s%N)" 2>/dev/null || echo "000 ")
  code=${read%% *}; ctype=${read#* }
  bytes=$(wc -c < "$TMP/page.bin" | tr -d ' ')
  want=$PAGE_BYTES; [ -n "$want" ] || want=$(build_bytes)
  if [ "$code" = "200" ] && [ "${ctype#text/html}" != "$ctype" ] && [ -n "$want" ] && [ "$bytes" = "$want" ]; then
    echo "PASS $p -> 200 with the document, ${bytes}B"; return 0
  fi
  echo "FAIL $p -> $code ${ctype:-<no content-type>} ${bytes}B (a page request must serve the document at ${want:-<unknown>}B)"; return 1
}

first_id=$(build_id)
if [ -z "$first_id" ]; then
  echo "COULD-NOT-MEASURE: $BASE/build.json did not answer a build id, so whether this is a lagging edge or a broken contract is unknown. NOT MEASURED - this is not a pass."
  exit 3
fi

deadline=$(( $(date +%s) + DEADLINE ))
attempt=0; held=0
while :; do
  attempt=$((attempt+1)); fail=0
  for p in "${PATHS[@]}"; do check_path "$p" || fail=1; done
  [ -n "$PAGE" ] && { check_page "$PAGE" || fail=1; }
  if [ "$fail" = "0" ]; then held=1; break; fi
  now=$(date +%s)
  [ "$now" -ge "$deadline" ] && break
  echo "re-reading in ${INTERVAL}s: the contract did not hold on read $attempt, and the deadline is $(( deadline - now ))s away"
  sleep "$INTERVAL"
done

if [ "$held" = "1" ]; then
  echo "PASS: the contract held on read $attempt, at build $first_id - every path that cannot exist answered data, and a page still served the document"
  exit 0
fi

last_id=$(build_id)
if [ -z "$last_id" ]; then
  echo "COULD-NOT-MEASURE: the host did not answer build.json on the last read, so whether this is a lagging edge or a broken contract is unknown. NOT MEASURED - this is not a pass."
  exit 3
fi
if [ "$first_id" != "$last_id" ]; then
  echo "LAG: the site was still moving while this check ran - it served build $first_id on the first read and $last_id on the last, and the not-found contract did not hold in between. This is an edge behind a deploy that has landed, not a broken contract, and it is not a failure. Read it again after the next deploy settles."
  exit 0
fi
echo "FAIL: the host served build $last_id on every read across the deadline, and it did not answer the not-found contract this site promises. That is this deploy's own answer, not a lagging edge - reading it again will give the same answer, so there is nothing to wait for."
exit 1
