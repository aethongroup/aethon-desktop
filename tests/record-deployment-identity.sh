#!/usr/bin/env bash
# Who a record line says deployed the surface, proved in both directions.
#
# Two faults measured on 2026-12-18, both found by surface provenance run 50395177525:
#
#  1. nur-bpc's lines carried runs 50304067105 and 50338081189, and both of those are this repository's own
#     Surface record runs - the clock naming itself as the deployer. aethongroup/nur-web has never run an
#     Actions job at all (actions/runs total_count 0), so there was no run to name and provenance read the
#     surface as "recorded, but run 50338081189 concluded failure".
#  2. alhayat-789's line named commit 2e63b9ef, which exists in aethongroup/bench-alhayat and in no
#     aethon-desktop history, because that workflow deploys a checked-out product tree. Provenance called the
#     record a commit nobody made.
#
#   bash tests/record-deployment-identity.sh   exit 0 = the reader never names itself, and a vendored surface
#                                              names its deploying commit beside the source tree the host names
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
REC="$ROOT/tools/ci/record-deployment.mjs"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
fails=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); }

[ -f "$REC" ] || { echo "FAIL: $REC is missing, so this fixture cannot check anything"; exit 1; }
node --check "$REC" || { echo "FAIL: $REC does not parse"; exit 1; }

mkdir -p "$WORK/tools/ci" "$WORK/rec"
cat > "$WORK/tools/ci/surfaces.json" <<'JSON'
{"surfaces":[
  {"surface":"hw-test","project":"hw","repo":"aethongroup/aethon-desktop","workflow":"","host":"hw.test","doc":"https://hw.test/version.json"},
  {"surface":"vend-test","project":"vend","repo":"aethongroup/aethon-desktop","workflow":"","host":"vend.test","doc":"https://vend.test/version.json","vendored":true}
]}
JSON

# The host, stubbed: one production deployment, made from the commit this fixture says the host names.
HOST_COMMIT=${HOST_COMMIT:-e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7}
cat > "$WORK/stub-fetch.mjs" <<JS
const body = { result: [ { id: 'dep-1', created_on: '2026-12-18T17:44:00Z',
  deployment_trigger: { metadata: { commit_hash: '${HOST_COMMIT}' } } } ] };
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => body });
JS

# record <label> <expected-exit> <file> <args...>
record() {
  local label=$1 want=$2 file=$3; shift 3
  ( cd "$WORK" && CF_API_TOKEN=x CLOUDFLARE_ACCOUNT_ID=acct GITHUB_REPOSITORY=aethongroup/aethon-desktop \
      GITHUB_RUN_ID=99999999999 node --import ./stub-fetch.mjs "$REC" "$@" --from-host --file "$file" ) > "$WORK/out.txt" 2>&1
  local rc=$?
  if [ "$rc" != "$want" ]; then fail "$label" "wanted exit $want, got $rc: $(tail -2 "$WORK/out.txt" | tr '\n' ' ')"; return 1; fi
  pass "$label"
}

# 1. A host watch must not name the reader's own run, even though GITHUB_RUN_ID is set in this shell.
record "a host watch records the host and names no run" 0 "$WORK/rec/hw.jsonl" --surface hw-test --by host-watch
LINE=$(cat "$WORK/rec/hw.jsonl" 2>/dev/null | tail -1)
case "$LINE" in
  *99999999999*) fail "a host watch names no run" "the line carries this shell's GITHUB_RUN_ID: $LINE" ;;
  *'"by":"host-watch"'*) pass "the line is marked host-watch and carries no run id" ;;
  *) fail "the line is marked host-watch" "unexpected line: $LINE" ;;
esac

# 2. The same field must still work when a caller does pass one: otherwise case 1 proves nothing.
record "a caller that passes --run-id still gets it" 0 "$WORK/rec/hw2.jsonl" --surface hw-test --by host-watch --run-id 424242
grep -q '"run_id":424242' "$WORK/rec/hw2.jsonl" 2>/dev/null \
  && pass "an explicit run id is recorded" \
  || fail "an explicit run id is recorded" "no run_id 424242 in $(cat "$WORK/rec/hw2.jsonl" 2>/dev/null)"

# 3. A vendored surface whose host names the source tree: the deploying commit goes on the line, the host's
#    commit beside it as the source. This is the alhayat-789 case with its ids replaced.
DEPLOYING=52ce60b3241e52ce60b3241e52ce60b3241e52ce60
record "a vendored surface accepts the host naming its source tree" 0 "$WORK/rec/vend.jsonl" \
  --surface vend-test --by local --operator tester --commit "$DEPLOYING" --source-commit "$HOST_COMMIT" --run-id 7
VLINE=$(cat "$WORK/rec/vend.jsonl" 2>/dev/null | tail -1)
case "$VLINE" in
  *"\"commit\":\"$DEPLOYING\""*) pass "the line names the deploying commit" ;;
  *) fail "the line names the deploying commit" "unexpected line: $VLINE" ;;
esac
case "$VLINE" in
  *"\"source_commit\":\"$HOST_COMMIT\""*) pass "the line names the source commit the host serves" ;;
  *) fail "the line names the source commit" "unexpected line: $VLINE" ;;
esac

# 4. The refusal that must survive is covered by tests/record-worker-deployment.sh, which runs the same
#    comparison through the Worker reader; this fixture is about who a line says deployed the surface.

echo
if [ "$fails" -eq 0 ]; then echo "ALL PASS"; exit 0; fi
echo "$fails case(s) failed"; exit 1
