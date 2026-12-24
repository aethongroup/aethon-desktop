#!/usr/bin/env bash
# What LUCID spent in Workers AI, per route - and which routes can never report a count.
#
# The account shares one 10,000-neuron daily pool. LUCID's usage table now records a neuron count per call,
# taken from the response when the response carries one, and null when it does not. That null is the reason
# this report exists: a route whose rows are all null is a route whose cost cannot be named, and it must be
# visible as a list rather than hidden inside a total that looks complete.
#
#   route            calls  counted  no count  neurons  share
#
# "no count" is not an error and not a zero: it is the count of calls whose response did not carry a number.
# A total that silently treats those as free is the lie this report refuses to tell, so they are a column.
#
#   COULD-NOT-RUN   the token is missing, the project has no D1 binding, the query failed, or the window has
#                   no rows at all. An empty read says nothing about any route, so it is never a pass.
#
# usage: lucid-spend-report.sh [--days N] [--failures] [--self-test]
# needs: CLOUDFLARE_API_TOKEN, node/npx for wrangler, curl, python3
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ACCOUNT=${CLOUDFLARE_ACCOUNT_ID:-958e5017e0e74e6858938ea978382ae9}
PROJECT=${PROJECT:-lucid-aethon}
BINDING=${BINDING:-LUCID_DB}
DAYS=1
SELFTEST=0
FAILURES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --days) DAYS=${2:-1}; shift 2 ;;
    --failures) FAILURES=1; shift ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "usage: lucid-spend-report.sh [--days N] [--self-test]" >&2; exit 2 ;;
  esac
done

# The shape of the calls, because a per-route count cannot tell a popular feature from a retry loop: 438 calls
# spread over a day is usage, 438 in one ten-minute bucket is a bug that costs money. The table records a
# timestamp and an outcome per row, so the distribution and the failure count answer it without storing an IP
# or a session - which this table does not, and should not.
SQL_SHAPE_TMPL="SELECT route, CAST(ts/600000 AS INTEGER) AS b10, COUNT(*) AS calls, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) AS errors FROM usage WHERE ts >= (strftime('%s','now') - %d*86400)*1000 GROUP BY route, b10 ORDER BY calls DESC LIMIT 200"

# The failures, grouped by what the row actually says. The build path writes the chain step and the
# provider's answer into the model column on a failure ("workers-ai llama-3.1-8b http429", "no-doc len=..."
# and so on), so the table can already say WHY a call spent and returned nothing - grouped, that is the
# difference between one bug at one step and a chain walking through every provider.
SQL_FAIL_TMPL="SELECT route, model, COUNT(*) AS calls, SUM(CASE WHEN neurons IS NULL THEN 1 ELSE 0 END) AS no_count, MIN(ts) AS first_ts, MAX(ts) AS last_ts FROM usage WHERE ts >= (strftime('%s','now') - %d*86400)*1000 AND ok = 0 GROUP BY route, model ORDER BY calls DESC LIMIT 60"

SQL_TMPL="SELECT route, COUNT(*) AS calls, SUM(CASE WHEN neurons IS NULL THEN 1 ELSE 0 END) AS no_count, SUM(CASE WHEN neurons IS NULL THEN 0 ELSE 1 END) AS counted, SUM(COALESCE(neurons,0)) AS neurons FROM usage WHERE ts >= (strftime('%s','now') - %d*86400)*1000 GROUP BY route ORDER BY neurons DESC, calls DESC"

report() { # <wrangler-json>
  python3 - "$1" <<'PY'
import json, sys
raw = sys.argv[1]
try:
    doc = json.load(open(raw, encoding='utf-8'))
except Exception as e:
    # WHAT IT SAW, not only that it failed. Measured 2026-12-24: this answered "Expecting value: line 1 column 1"
    # after the node floor was cleared, which says the output was not JSON at all but not what it was - and a
    # COULD-NOT-RUN that cannot name what it saw sends the next reader to guess.
    try:
        head = open(raw, encoding='utf-8', errors='replace').read(400).replace('\n', ' ')
    except Exception:
        head = '(the file could not be read back)'
    print('COULD-NOT-RUN: the query output could not be read as JSON (%s). It began: %s' % (e, head)); sys.exit(3)
rows = None
if isinstance(doc, list) and doc:
    rows = doc[0].get('results') if isinstance(doc[0], dict) else None
elif isinstance(doc, dict):
    rows = (doc.get('result') or [{}])[0].get('results') if isinstance(doc.get('result'), list) else doc.get('results')
if rows is None:
    print('COULD-NOT-RUN: the query output carried no result rows: %s' % str(doc)[:300]); sys.exit(3)
if not rows:
    print('COULD-NOT-RUN: no usage rows in this window, so this says nothing about any route'); sys.exit(3)
total = sum((r.get('neurons') or 0) for r in rows)
print('route'.ljust(26) + 'calls'.rjust(7) + 'counted'.rjust(9) + 'no count'.rjust(10) + 'neurons'.rjust(10) + 'share'.rjust(8))
blind = []
for r in rows:
    n = r.get('neurons') or 0
    share = ('%d%%' % round(n * 100.0 / total)) if total else '-'
    print(str(r.get('route')).ljust(26) + str(r.get('calls')).rjust(7) + str(r.get('counted')).rjust(9)
          + str(r.get('no_count')).rjust(10) + ('%.0f' % n).rjust(10) + share.rjust(8))
    if (r.get('calls') or 0) and not (r.get('counted') or 0):
        blind.append(str(r.get('route')))
print('')
print('total recorded: %.0f neurons' % total)
if blind:
    print('routes that recorded no count at all (their cost cannot be named from this table): ' + ', '.join(blind))
else:
    print('every route in this window recorded at least one count')
PY
}

failures() { # <wrangler-json>
  python3 - "$1" <<'PYEOF'
import json, sys, datetime, re
try:
    doc = json.load(open(sys.argv[1], encoding='utf-8'))
except Exception as e:
    print('failures: COULD-NOT-RUN - the failure query output could not be read (%s)' % e); sys.exit(0)
rows = None
if isinstance(doc, list) and doc:
    rows = doc[0].get('results') if isinstance(doc[0], dict) else None
elif isinstance(doc, dict):
    rows = (doc.get('result') or [{}])[0].get('results') if isinstance(doc.get('result'), list) else doc.get('results')
if not rows:
    print('')
    print('failures: no failed rows in this window - which is a result, and it is not the same as "no failures were recorded"')
    sys.exit(0)


def clock(ms):
    try:
        return datetime.datetime.utcfromtimestamp(int(ms) / 1000.0).strftime('%m-%d %H:%MZ')
    except Exception:
        return '?'


print('')
print('what the failures said - the model column carries the chain step and the provider answer:')
# Control characters are stripped, and that is not cosmetic: the build path writes the last 40 characters of
# a model's answer into this column, and a carriage return in that text moves the log cursor to the start of
# the line - the first run of this section printed timestamps with no route and no message, which reads like
# a bug in the query and was a \r in the data.
def clean(v):
    return ' '.join(re.sub(r'[\x00-\x1f\x7f]+', ' ', str(v if v is not None else '')).split())

# One row per line, labelled: a column layout was tried first and the log came back with the timestamps and
# nothing else, which reads like a broken query and is a rendering problem - a labelled line cannot be
# silently eaten that way, and the model text is shown with repr() so a control character is visible rather
# than acting on the terminal.
print('%d failed row group(s)' % len(rows))
for r in rows:
    print('fail route=%s calls=%s model=%s first=%s last=%s'
          % (clean(r.get('route')), r.get('calls'), repr(clean(r.get('model')))[:90],
             clock(r.get('first_ts')), clock(r.get('last_ts'))))
PYEOF
}

shape() { # <wrangler-json> <window-days>
  python3 - "$1" "$2" <<'PYEOF'
import json, sys, datetime
raw, days = sys.argv[1], int(sys.argv[2] or 1)
try:
    doc = json.load(open(raw, encoding='utf-8'))
except Exception as e:
    print('shape: COULD-NOT-RUN - the shape query output could not be read (%s)' % e); sys.exit(0)
rows = None
if isinstance(doc, list) and doc:
    rows = doc[0].get('results') if isinstance(doc[0], dict) else None
elif isinstance(doc, dict):
    rows = (doc.get('result') or [{}])[0].get('results') if isinstance(doc.get('result'), list) else doc.get('results')
if not rows:
    print('shape: COULD-NOT-RUN - no rows in the window, so nothing is known about how the calls fell')
    sys.exit(0)
by_route = {}
for r in rows:
    rt = str(r.get('route'))
    d = by_route.setdefault(rt, {'calls': 0, 'buckets': 0, 'top': 0, 'errors': 0, 'topb': None})
    c = int(r.get('calls') or 0)
    d['calls'] += c
    d['buckets'] += 1
    d['errors'] += int(r.get('errors') or 0)
    if c > d['top']:
        d['top'], d['topb'] = c, r.get('b10')


def clock(b):
    try:
        return datetime.datetime.utcfromtimestamp(int(b) * 600).strftime('%H:%MZ')
    except Exception:
        return '?'


print('')
print('shape of the calls in the window - a count alone cannot tell usage from a retry loop:')
for rt, d in sorted(by_route.items(), key=lambda kv: -kv[1]['calls']):
    per = (d['calls'] / float(d['buckets'])) if d['buckets'] else 0
    print('  %-22s %5d calls over %3d active 10-minute buckets, %.1f per active bucket, busiest %d at %s, %d failed'
          % (rt, d['calls'], d['buckets'], per, d['top'], clock(d['topb']), d['errors']))
print('')
print('the busiest ten minutes in the window:')
for r in sorted(rows, key=lambda x: -int(x.get('calls') or 0))[:5]:
    print('  %-22s %s  %4d calls, %d failed'
          % (str(r.get('route')), clock(r.get('b10')), int(r.get('calls') or 0), int(r.get('errors') or 0)))
PYEOF
}

if [ "$SELFTEST" = 1 ]; then
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  mkdir -p "$ST/bin"
  PASSED=0; FAILED=0
  ok() { PASSED=$((PASSED+1)); echo "selftest ok: $1"; }
  no() { FAILED=$((FAILED+1)); echo "selftest FAIL: $1"; printf '%s\n' "$2" | tail -5 | sed 's/^/    /'; }

  # a fake curl: the Pages project document with a D1 binding
  cat > "$ST/bin/curl" <<'EOF'
#!/usr/bin/env bash
if [ -n "${FAKE_CURL_FAIL:-}" ]; then echo '{"success":false,"errors":[{"message":"no access"}]}'; exit 0; fi
case "$*" in
  */d1/database/*) echo '{"success":true,"result":{"uuid":"db-lucid-test","name":"lucid-usage"}}' ;;
  *) echo '{"success":true,"result":{"deployment_configs":{"production":{"d1_databases":{"LUCID_DB":{"id":"db-lucid-test"}}}}}}' ;;
esac
EOF
  # a fake wrangler: three routes, one of which never reported a count
  cat > "$ST/bin/wrangler" <<'EOF'
#!/usr/bin/env bash
if [ -n "${FAKE_WRANGLER_FAIL:-}" ]; then echo '{"success":false}' >&2; exit 1; fi
if [ -n "${FAKE_WRANGLER_EMPTY:-}" ]; then echo '[{"results":[],"success":true}]'; exit 0; fi
case "$*" in
  *"ok = 0"*) echo '[{"results":[{"route":"build","model":"gemini-flash http429","calls":300,"no_count":300,"first_ts":1765700000000,"last_ts":1765780000000},{"route":"build","model":"workers-ai llama no-doc len=210","calls":44,"no_count":44,"first_ts":1765700000000,"last_ts":1765780000000}],"success":true}]' ;;
  *b10*) echo '[{"results":[{"route":"chat","b10":29700000,"calls":9,"errors":0},{"route":"chat","b10":29700001,"calls":3,"errors":0},{"route":"tts","b10":29700000,"calls":4,"errors":4}],"success":true}]' ;;
  *) echo '[{"results":[{"route":"chat","calls":12,"no_count":2,"counted":10,"neurons":84},{"route":"image","calls":3,"no_count":0,"counted":3,"neurons":204},{"route":"tts","calls":4,"no_count":4,"counted":0,"neurons":0}],"success":true}]' ;;
esac
EOF
  chmod +x "$ST/bin/curl" "$ST/bin/wrangler"

  out=$(env -u CLOUDFLARE_API_TOKEN PATH="$ST/bin:$PATH" bash "$0" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "COULD-NOT-RUN: no CLOUDFLARE_API_TOKEN"; then ok "no token is COULD-NOT-RUN, not an empty table"; else no "a missing token did not read as COULD-NOT-RUN" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x bash "$0" 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q "tts" && printf '%s' "$out" | grep -q "routes that recorded no count at all.*tts"; then ok "a route with no counted calls is named rather than folded into the total"; else no "a blind route was not named" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x bash "$0" 2>&1)
  if printf '%s' "$out" | grep -q "busiest 9 at" && printf '%s' "$out" | grep -q "the busiest ten minutes"; then ok "the shape says how the calls fell, not only how many"; else no "the shape did not print" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x bash "$0" --failures 2>&1)
  if printf '%s' "$out" | grep -q "gemini-flash http429" && printf '%s' "$out" | grep -q "workers-ai llama no-doc"; then ok "--failures groups the failed rows by what they said, not by count alone"; else no "the failures section did not print what the rows said" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x FAKE_WRANGLER_EMPTY=1 bash "$0" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q "no usage rows"; then ok "an empty window is COULD-NOT-RUN, never a pass over zero rows"; else no "an empty read passed" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x FAKE_WRANGLER_FAIL=1 bash "$0" 2>&1); rc=$?
  if [ "$rc" = 3 ]; then ok "a failed query is COULD-NOT-RUN"; else no "a failed query did not read as COULD-NOT-RUN (exit $rc)" "$out"; fi

  out=$(PATH="$ST/bin:$PATH" WRANGLER="$ST/bin/wrangler" CLOUDFLARE_API_TOKEN=x FAKE_CURL_FAIL=1 bash "$0" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -qi "binding"; then ok "a project with no readable D1 binding is COULD-NOT-RUN and names the binding"; else no "a missing binding was not reported" "$out"; fi

  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  echo "COULD-NOT-RUN: no CLOUDFLARE_API_TOKEN in the environment, so nothing could be read from the account"
  exit 3
fi

DB=$(curl -sS --max-time 30 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
      "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT/pages/projects/$PROJECT" \
      | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: print(""); raise SystemExit
cfg=((d.get("result") or {}).get("deployment_configs") or {})
for env in ("production","preview"):
    b=((cfg.get(env) or {}).get("d1_databases") or {}).get("'"$BINDING"'")
    if b and b.get("id"): print(b["id"]); break
')
if [ -z "$DB" ]; then
  echo "COULD-NOT-RUN: the Pages project $PROJECT published no readable $BINDING D1 binding, so there is no table to read"
  exit 3
fi
# wrangler resolves a database by NAME, and a binding id is not a name: passing the id gave "Couldn't find DB
# with name 'cec7628e-...'" on the first run of this report. So the name is read from the database itself, and
# the id stays in the message so a reader can tell which database answered.
DBNAME=$(curl -sS --max-time 30 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
      "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT/d1/database/$DB" \
      | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: raise SystemExit
print(((d.get("result") or {}).get("name") or ""))')
if [ -z "$DBNAME" ]; then
  echo "COULD-NOT-RUN: the database behind $BINDING ($DB) has no readable name, so wrangler cannot be pointed at it"
  exit 3
fi

# WRANGLER lets the self-test plant a stand-in, and lets a machine with wrangler installed skip npx.
run_wrangler() { # <db-id> <sql>
  if [ -n "${WRANGLER:-}" ]; then
    "$WRANGLER" d1 execute "$1" --remote --json --command "$2"
  else
    bash "$HERE/wrangler.sh" d1 execute "$1" --remote --json --command "$2"
  fi
}
TMP=$(mktemp); trap 'rm -f "$TMP"' EXIT
if ! run_wrangler "$DBNAME" "$(printf "$SQL_TMPL" "$DAYS")" > "$TMP" 2>"$TMP.err"; then
  # Both streams: wrangler puts some failures on stdout and the token's refusal on stderr, and a message with
  # the reason cut off is the one thing a COULD-NOT-RUN must never be.
  echo "COULD-NOT-RUN: the query failed against $BINDING ($DBNAME, $DB): $( (tail -4 "$TMP.err"; tail -4 "$TMP") | tr '\n' ' ' | cut -c1-600)"
  exit 3
fi
# A failed or empty table read ends the report here: the shape of calls that were not counted is not an answer
# to anything, and letting the shape query's exit code become the script's would turn COULD-NOT-RUN into a pass.
report "$TMP" || exit $?
if [ "$FAILURES" = 1 ]; then
  FAIL_TMP=$(mktemp)
  if run_wrangler "$DBNAME" "$(printf "$SQL_FAIL_TMPL" "$DAYS")" > "$FAIL_TMP" 2>"$FAIL_TMP.err"; then
    failures "$FAIL_TMP"
  else
    echo "failures: COULD-NOT-RUN - the failure query failed: $( (tail -2 "$FAIL_TMP.err"; tail -2 "$FAIL_TMP") | tr '\n' ' ' | cut -c1-300)"
  fi
  rm -f "$FAIL_TMP" "$FAIL_TMP.err"
fi
SHAPE_TMP=$(mktemp); trap 'rm -f "$TMP" "$SHAPE_TMP"' EXIT
if run_wrangler "$DBNAME" "$(printf "$SQL_SHAPE_TMPL" "$DAYS")" > "$SHAPE_TMP" 2>"$SHAPE_TMP.err"; then
  shape "$SHAPE_TMP" "$DAYS"
else
  echo "shape: COULD-NOT-RUN - the shape query failed: $( (tail -2 "$SHAPE_TMP.err"; tail -2 "$SHAPE_TMP") | tr '\n' ' ' | cut -c1-300)"
fi
