#!/usr/bin/env bash
# Give a freshly created IDENT account real content, so the capture shows an app doing work rather than
# an empty shell. Every call is one the console makes itself - the same /api routes its client calls,
# through the same host the APK hardcodes (android/sentrix/src/app/sentrix/MainActivity.java) - so nothing
# is staged in the app and no control is bypassed.
#
# Usage: EMAIL=... PW=... NAME=... bash ident-seed.sh
set -euo pipefail
BASE=${BASE:-https://sentrix.aethongroup.workers.dev}
: "${EMAIL:?}" "${PW:?}" "${NAME:?}"

j() { python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get(sys.argv[1],"") if isinstance(d,dict) else "")' "$1"; }

TOK=$(curl -sS -X POST "$BASE/api/signup" -H 'content-type: application/json' \
        -d "$(printf '{"name":"%s","email":"%s","password":"%s"}' "$NAME" "$EMAIL" "$PW")" | j token)
if [ -z "$TOK" ]; then
  TOK=$(curl -sS -X POST "$BASE/api/login" -H 'content-type: application/json' \
          -d "$(printf '{"email":"%s","password":"%s"}' "$EMAIL" "$PW")" | j token)
fi
[ -n "$TOK" ] || { echo "seed: no session for $EMAIL"; exit 3; }

api() { curl -sS -X "$1" "$BASE$2" -H "Authorization: Bearer $TOK" -H 'content-type: application/json' ${3:+-d "$3"}; }
mk()  { api POST /api/workflows "$(printf '{"name":"%s","graph":%s}' "$1" "$2")" | j id; }

TRIAGE='{"nodes":[{"id":"start","type":"trigger.manual"},{"id":"classify","type":"logic.set","params":{"values":{"queue":"billing","priority":"high"}}},{"id":"note","type":"data.template","params":{"text":"Queued {{trigger.subject}} for billing"}},{"id":"done","type":"logic.set","params":{"values":{"routed":"billing"}}}],"edges":[{"from":"start","to":"classify"},{"from":"classify","to":"note"},{"from":"note","to":"done"}]}'
APPROVE='{"nodes":[{"id":"start","type":"trigger.manual"},{"id":"total","type":"logic.set","params":{"values":{"amount":1840,"vendor":"Northwind Supply"}}},{"id":"ask","type":"review.approval","params":{"title":"Approve invoice from {{nodes.total.output.vendor}}?","message":"Amount: {{nodes.total.output.amount}}","assignee":""}},{"id":"ok","type":"logic.set","params":{"values":{"result":"approved by {{nodes.ask.output.by}}"}}}],"edges":[{"from":"start","to":"total"},{"from":"total","to":"ask"},{"from":"ask","to":"ok","port":"approved"}]}'
DIGEST='{"nodes":[{"id":"start","type":"trigger.manual"},{"id":"week","type":"data.datetime","params":{"op":"now","format":"YYYY-MM-DD"}},{"id":"rows","type":"logic.set","params":{"values":{"open":12,"closed":31}}},{"id":"stop","type":"logic.stop","params":{"message":"digest sent"}}],"edges":[{"from":"start","to":"week"},{"from":"week","to":"rows"},{"from":"rows","to":"stop"}]}'

A=$(mk 'Inbox triage' "$TRIAGE"); B=$(mk 'Invoice approval' "$APPROVE"); C=$(mk 'Weekly digest' "$DIGEST")
[ -n "$A" ] && [ -n "$B" ] && [ -n "$C" ] || { echo "seed: a workflow was not created"; exit 3; }

api POST "/api/workflows/$A/run" '{"payload":{"subject":"Re: February statement"}}' > /dev/null
api POST "/api/workflows/$C/run" '{"payload":{"week":"this"}}' > /dev/null
api POST "/api/workflows/$B/run" '{"payload":{"invoice":"INV-2291"}}' > /dev/null

RUNS=$(api GET '/api/runs?limit=50' | python3 -c 'import json,sys;print(len(json.load(sys.stdin).get("runs",[])))')
APPR=$(api GET '/api/approvals' | python3 -c 'import json,sys;print(len(json.load(sys.stdin).get("approvals",[])))')
FIN=$(api GET '/api/runs?status=succeeded&limit=50' | python3 -c 'import json,sys;print(len(json.load(sys.stdin).get("runs",[])))')
echo "seed: 3 workflows, $RUNS runs ($FIN finished), $APPR waiting on a decision"
[ "$APPR" -ge 1 ] || { echo "seed: nothing is waiting at an approval"; exit 3; }
[ "$FIN" -ge 1 ] || { echo "seed: no run finished"; exit 3; }
