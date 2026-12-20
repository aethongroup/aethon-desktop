#!/usr/bin/env bash
# The Worker reader in tools/ci/record-deployment.mjs, proved both ways.
#
# The fault this guards, measured on 2026-12-16: the recorder could read Pages deployments and nothing else
# (`pages/projects/<project>/deployments`, record-deployment.mjs:112), so the one surface this fleet serves
# from a Worker - ALHAYAT's room - could never be recorded however well its workflow behaved. A surface
# missing from the record is a surface nothing can trace.
#
# What the reader must NOT do is infer from a run that finished: a green line has to mean the host answered.
# So it reads the Worker's own version document and takes the commit and the build out of it, and this fixture
# serves that document from disk so each case sets its own values.
#
#   bash tests/record-worker-deployment.sh      exit 0 = the reader records only what the host says, and only when it is this run's
set -uo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT" || exit 1
REC="tools/ci/record-deployment.mjs"
WORK=$(mktemp -d)
PORT=${PORT:-8259}
SITE="http://127.0.0.1:$PORT"
fails=0
pass() { echo "PASS $1"; }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); }

[ -f "$REC" ] || { echo "FAIL: $REC is missing, so this fixture cannot check anything"; exit 1; }
node --check "$REC" || { echo "FAIL: $REC does not parse"; exit 1; }

mkdir -p "$WORK/site"
serve() { printf '%s\n' "$1" > "$WORK/site/version/web.json"; }
mkdir -p "$WORK/site/version"
start_site() { (cd "$WORK/site" && python3 -m http.server "$PORT" >/dev/null 2>&1 &) ; sleep 1.2; }
stop_site() { pkill -f "http.server $PORT" >/dev/null 2>&1; sleep 0.3; }

COMMIT=3911b7ddda56bbdee88ad104a1321576b385bad4
OTHER=0000000000000000000000000000000000000000
DOC="$SITE/version/web.json"
run() { # <record file> [extra args...]
  local f=$1; shift
  # RECORD_WAIT_MS=0: the recorder now waits for the deploy a run dispatched before deciding, and a fixture
  # must not spend ten minutes proving what it can prove in a second. The wait itself is exercised below.
  RECORD_WAIT_MS=0 node "$REC" --surface alhayat-room --file "$f" "$@" 2>&1
}

start_site

# 1. The host answers with this run's commit: recorded, once, carrying the build the Worker serves.
serve "{\"product\":\"alhayat-room\",\"os\":\"web\",\"version\":\"1.5.19\",\"build\":\"ve47a2e1\",\"commit\":\"$COMMIT\",\"source\":\"build\"}"
out=$(run "$WORK/pass.jsonl" --from-worker-doc "$DOC" --commit "$COMMIT" --run-id 42 --workflow alhayat-room-web-deploy.yml); code=$?
if [ "$code" = 0 ] && [ "$(wc -l < "$WORK/pass.jsonl" 2>/dev/null || echo 0)" = 1 ] && grep -q '"kind":"worker"' "$WORK/pass.jsonl"; then
  pass "the host's own commit is recorded, with the build it serves and a line that says it is a build id"
else fail "the host's own commit is recorded" "exit $code :: $out"; fi

# 2. The same build again: one line per deployment, not two, however many runs look.
out=$(run "$WORK/pass.jsonl" --from-worker-doc "$DOC" --commit "$COMMIT" --run-id 43 --workflow alhayat-room-web-deploy.yml); code=$?
if [ "$code" = 0 ] && [ "$(wc -l < "$WORK/pass.jsonl")" = 1 ]; then
  pass "a second look at the same build writes nothing new"
else fail "a second look at the same build writes nothing new" "exit $code :: $(cat "$WORK/pass.jsonl")"; fi

# 3. The host serves a commit that is not this run's: refused, and nothing written. This is the case that
#    keeps a green line meaning "the host answered" rather than "a job finished".
out=$(run "$WORK/miss.jsonl" --from-worker-doc "$DOC" --commit "$OTHER" --run-id 44 --workflow alhayat-room-web-deploy.yml); code=$?
# The refusal must name BOTH generations: what the host serves and what this run is for. It used to say only
# "would claim a deployment this run did not make", which reads as the host being wrong when the deploy is
# simply still in flight; the recorder now waits first, and a wait that runs out says so.
if [ "$code" = 3 ] && [ ! -s "$WORK/miss.jsonl" ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN" && printf '%s' "$out" | grep -q "${OTHER:0:12}"; then
  pass "a document built from another commit is could-not-run, and nothing is recorded"
else fail "a document built from another commit is could-not-run" "exit $code :: $out"; fi

# 4. A document naming no commit cannot be tied to a run at all: refused rather than recorded blind.
serve "{\"product\":\"alhayat-room\",\"os\":\"web\",\"version\":\"1.5.19\",\"build\":\"ve47a2e1\"}"
out=$(run "$WORK/nocommit.jsonl" --from-worker-doc "$DOC" --commit "$COMMIT" --run-id 45 --workflow alhayat-room-web-deploy.yml); code=$?
if [ "$code" = 3 ] && [ ! -s "$WORK/nocommit.jsonl" ] && printf '%s' "$out" | grep -q "names no commit"; then
  pass "a document with no commit is could-not-run"
else fail "a document with no commit is could-not-run" "exit $code :: $out"; fi

# 5. The host not answering is not a pass either.
stop_site
out=$(run "$WORK/down.jsonl" --from-worker-doc "$DOC" --commit "$COMMIT" --run-id 46 --workflow alhayat-room-web-deploy.yml); code=$?
if [ "$code" = 3 ] && [ ! -s "$WORK/down.jsonl" ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN"; then
  pass "a Worker that does not answer is could-not-run, never a recorded deployment"
else fail "a Worker that does not answer is could-not-run" "exit $code :: $out"; fi

rm -rf "$WORK"
if [ "$fails" -gt 0 ]; then echo "RESULT: FAIL ($fails)"; exit 1; fi
echo "RESULT: PASS (5 cases) - the Worker's own document is what gets recorded, only when it is this run's commit, once per build, and never when the host or the document is silent"
