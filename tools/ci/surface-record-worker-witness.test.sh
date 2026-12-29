#!/usr/bin/env bash
# A WORKER HAS NO DEPLOYMENT LIST, SO ASKING FOR ONE ASKS THE WRONG WITNESS.
#
# Measured 2026-12-30 on surface-record dispatch 52627610560: alhayat-room is a Worker, the listener step asked
# the Pages API for a deployment of it, got a deployment that was not this run's, and refused with a sentence
# about a list that surface does not have - while the host was serving the build the run had deployed. The
# 1.5.338 line stayed unwritten.
#
# The second witness is the host's own version document, and the condition does not weaken: the document must
# NAME this run's commit. This fixture holds both halves - a document that names it produces a line, a document
# that names another commit is refused with both commits in the sentence - against a local server, so it needs
# no network and no credential.
#
#   bash tools/ci/surface-record-worker-witness.test.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")/../.." && pwd)
T=$(mktemp -d)
SRV=""
cleanup() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; rm -rf "$T"; }
trap cleanup EXIT
fails=0
say() { printf '%s %s\n' "$1" "$2"; }

SHA=13d24c8d313d0fd02851c05bafa43b3ca166d549
OTHER=2fd8d251aaaabbbbccccddddeeeeffff00001111
PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOC="http://127.0.0.1:$PORT/doc.json"
printf '{"product":"alhayat-room","version":"1.5.338","build":"vTESTBUILD","commit":"%s"}\n' "$SHA" > "$T/doc.json"
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$T" >/dev/null 2>&1 &
SRV=$!
for _ in $(seq 1 40); do curl -sf -o /dev/null "$DOC" && break; sleep 0.25; done
curl -sf -o /dev/null "$DOC" || { say FAIL "the local document server did not come up on port $PORT"; exit 1; }

rec() { ( cd "$HERE" && RECORD_WAIT_MS=0 node tools/ci/record-deployment.mjs "$@" ); }

# 1. THE DOCUMENT NAMES THIS RUN'S COMMIT: a line, kind worker, and the id is the build the host serves.
rec --surface alhayat-room --from-worker-doc "$DOC" --commit "$SHA" --run-id 123 \
    --workflow alhayat-room-web-deploy.yml --file "$T/rec1.jsonl" > "$T/o1" 2>&1; rc=$?
[ "$rc" = 0 ] || { fails=$((fails+1)); say FAIL "a document naming the run's commit exited $rc, not 0"; sed -n '1,4p' "$T/o1"; }
if [ -s "$T/rec1.jsonl" ]; then
  got=$(tail -1 "$T/rec1.jsonl" | jq -r '[.kind // "", .deployment_id // "", .commit // ""] | @tsv')
  [ "$got" = "$(printf 'worker\tvTESTBUILD\t%s' "$SHA")" ] \
    || { fails=$((fails+1)); say FAIL "the line says '$got', not kind=worker id=vTESTBUILD commit=$SHA"; }
else
  fails=$((fails+1)); say FAIL "no line was written for a document that names the run's commit"
fi

# 2. THE DOCUMENT NAMES ANOTHER COMMIT: refused, and the sentence carries both commits.
printf '{"product":"alhayat-room","version":"1.5.340","build":"vOTHER","commit":"%s"}\n' "$OTHER" > "$T/doc.json"
rec --surface alhayat-room --from-worker-doc "$DOC" --commit "$SHA" --run-id 124 \
    --workflow alhayat-room-web-deploy.yml --file "$T/rec2.jsonl" > "$T/o2" 2>&1; rc=$?
[ "$rc" = 3 ] || { fails=$((fails+1)); say FAIL "a document naming a different commit exited $rc, not 3"; }
grep -q "${OTHER:0:12}" "$T/o2" || { fails=$((fails+1)); say FAIL "the refusal does not name the commit the host names (${OTHER:0:12})"; }
grep -q "${SHA:0:12}" "$T/o2" || { fails=$((fails+1)); say FAIL "the refusal does not name the commit the run carried (${SHA:0:12})"; }
[ -s "$T/rec2.jsonl" ] && { fails=$((fails+1)); say FAIL "a refused witness still wrote a line"; }

# 3. THE WRONG WITNESS IS NAMED, NOT ANSWERED. A Worker asked for its Pages deployment list is refused with the
#    reader it needs, instead of a sentence about a deployment that belongs to someone else.
rec --surface alhayat-room --from-host --commit "$SHA" --run-id 125 --file "$T/rec3.jsonl" > "$T/o3" 2>&1; rc=$?
[ "$rc" = 3 ] || { fails=$((fails+1)); say FAIL "--from-host on a Worker exited $rc, not 3"; }
grep -q "no Pages deployment list" "$T/o3" || { fails=$((fails+1)); say FAIL "the refusal does not say a Worker has no Pages deployment list"; }
grep -q -- "--from-worker-doc" "$T/o3" || { fails=$((fails+1)); say FAIL "the refusal does not name the reader to use instead"; }

# 4. THE LISTENER PICKS THE READER FROM THE SURFACE'S OWN ROW. The step body is read out of the workflow, not
#    copied here, so a rewrite that drops the worker arm fails this case instead of drifting quietly.
python3 - "$HERE/.github/workflows/surface-record.yml" "$T/step.sh" <<'PY' || exit 1
import sys, yaml
d = yaml.safe_load(open(sys.argv[1]))
body = next(s["run"] for s in d["jobs"]["record"]["steps"] if s.get("name") == "Record it, from the host's own answer")
open(sys.argv[2], "w").write(body)
PY
grep -q 'from-worker-doc "\$DOC"' "$T/step.sh" || { fails=$((fails+1)); say FAIL "the listener step never passes --from-worker-doc, so a Worker surface is still asked for a deployment list"; }
grep -q '"kind"' "$T/step.sh" || { fails=$((fails+1)); say FAIL "the listener step does not read the surface's kind from tools/ci/surfaces.json"; }

# 5. THE ROW THE STEP READS EXISTS AND IS A WORKER WITH A DOCUMENT.
row=$(jq -r '.surfaces[] | select(.surface=="alhayat-room") | [.kind // "", .doc // ""] | @tsv' "$HERE/tools/ci/surfaces.json")
case "$row" in
  worker$'\t'https://*) : ;;
  *) fails=$((fails+1)); say FAIL "tools/ci/surfaces.json's alhayat-room row is '$row', not a worker with a document" ;;
esac

if [ "$fails" -eq 0 ]; then
  say PASS "a Worker is witnessed by its own document: the line is written when the document names the run's commit, refused with both commits when it names another, and the deployment list is not asked for a surface that has none"
fi
[ "$fails" -eq 0 ]
