#!/usr/bin/env node
/* What this account's Workers AI spend actually is, per model and per hour.
 *
 *   node tools/release/ai-spend.mjs --token-file /path/to/token [--since ISO] [--until ISO] [--script NAME] [--json]
 *
 * Why this exists: for a day the belief was that the Workers AI analytics could not be read at all, and
 * a whole night was spent guessing which caller was eating the account's 10,000 free neurons. It was
 * wrong. The dataset is `aiInferenceAdaptiveGroups`, a sibling of `workersInvocationsAdaptive` on the
 * same GraphQL endpoint, read with the same Workers token - `sum.totalNeurons` is the spend and `count`
 * is the number of model calls.
 *
 * The two facts it gives that nothing else did:
 *   1. Cost per call per model. Measured 2026-12-10: llama-3.3-70b 4.8 neurons a call, mistral-small-24b
 *      3.3, m2m100 0.33. A route choice is a 15x difference in neurons for the same short string.
 *   2. Calls per request, by dividing against `workersInvocationsAdaptive` requests per script per hour.
 *      That is how aethon-translate's 7,531 calls in one hour resolved to 653 requests, about 11.5
 *      strings each.
 *
 * The limit, stated because it is a design rule and not a gap: this cannot name a caller. Model calls
 * carry no user agent. Only a worker that writes its own Analytics Engine datapoint can name who called
 * it - datum-tr does (dataset tr_requests), aethon-translate did not, which is why its caller had to be
 * found from request counts plus source instead of from a log line. Any worker whose callers matter
 * needs an AE binding before the question is asked, not after.
 *
 * The token must be one that can read analytics: the Workers+D1 token works, the Workers AI inference
 * token returns 403 here. The token is read from a file and never from the environment or a flag value,
 * so it cannot land in a process listing or a shell history.
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ACCOUNT = opt('account', '958e5017e0e74e6858938ea978382ae9');
const TOKEN_FILE = opt('token-file', '');
const SINCE = opt('since', new Date(Date.now() - 24 * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z'));
const UNTIL = opt('until', '');
const SCRIPT = opt('script', '');
const AS_JSON = args.includes('--json');

if (!TOKEN_FILE) {
  console.error('FAIL: --token-file is required. The token is never taken from the environment or a flag value.');
  process.exit(2);
}
const token = readFileSync(TOKEN_FILE, 'utf8').trim();
if (!token) { console.error(`FAIL: ${TOKEN_FILE} is empty`); process.exit(2); }

const RANGE = `datetime_geq:"${SINCE}"` + (UNTIL ? `, datetime_leq:"${UNTIL}"` : '');

async function gql(query) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  let j = null;
  try { j = await r.json(); } catch (e) { console.error(`FAIL: the analytics endpoint returned ${r.status} and no JSON`); process.exit(1); }
  if (!r.ok || j.errors) {
    /* A 403 here is the inference token, not a missing dataset. Say which, because the two were confused
       for a day: "the token cannot read it" is a different fact from "the dataset does not exist". */
    console.error(`FAIL: ${r.status} ${JSON.stringify(j.errors || j)}` +
      (r.status === 403 ? ' - this token cannot read analytics; use the Workers+D1 token, not the inference token' : ''));
    process.exit(1);
  }
  const acct = j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
  if (!acct) { console.error('FAIL: the account returned nothing; check the account tag'); process.exit(1); }
  return acct;
}

const ai = await gql(`query { viewer { accounts(filter:{accountTag:"${ACCOUNT}"}) {
  aiInferenceAdaptiveGroups(limit:200, filter:{${RANGE}}, orderBy:[sum_totalNeurons_DESC]) {
    dimensions { datetimeHour modelId }
    sum { totalNeurons }
    count
  }
} } }`);

const rows = (ai.aiInferenceAdaptiveGroups || []).map((r) => ({
  hour: r.dimensions.datetimeHour,
  model: r.dimensions.modelId,
  calls: r.count,
  neurons: Math.round(r.sum.totalNeurons),
}));

let perRequest = null;
if (SCRIPT) {
  const w = await gql(`query { viewer { accounts(filter:{accountTag:"${ACCOUNT}"}) {
    workersInvocationsAdaptive(limit:200, filter:{${RANGE}, scriptName:"${SCRIPT}"}, orderBy:[sum_requests_DESC]) {
      dimensions { datetimeHour }
      sum { requests }
    }
  } } }`);
  const requestsByHour = {};
  for (const r of (w.workersInvocationsAdaptive || [])) requestsByHour[r.dimensions.datetimeHour] = r.sum.requests;
  perRequest = rows
    .filter((r) => requestsByHour[r.hour])
    .map((r) => ({ ...r, requests: requestsByHour[r.hour], callsPerRequest: +(r.calls / requestsByHour[r.hour]).toFixed(2) }));
}

if (AS_JSON) {
  console.log(JSON.stringify({ since: SINCE, until: UNTIL || null, account: ACCOUNT, models: rows, per_request: perRequest }, null, 1));
} else {
  const total = rows.reduce((a, r) => a + r.neurons, 0);
  console.log(`Workers AI spend, ${ACCOUNT}, ${SINCE}${UNTIL ? ' .. ' + UNTIL : ' .. now'}`);
  console.log('hour                 model                                          calls   neurons  n/call');
  for (const r of rows) {
    console.log(`${r.hour}  ${r.model.padEnd(45)} ${String(r.calls).padStart(6)} ${String(r.neurons).padStart(9)} ${(r.neurons / Math.max(1, r.calls)).toFixed(2).padStart(7)}`);
  }
  console.log(`\ntotal neurons ${total} across ${rows.reduce((a, r) => a + r.calls, 0)} model calls`);
  if (perRequest) {
    console.log(`\n${SCRIPT}: calls per request (needs the worker to be the only caller of that model in the hour)`);
    for (const r of perRequest) console.log(`${r.hour}  ${r.model.padEnd(45)} calls=${r.calls} requests=${r.requests} per-request=${r.callsPerRequest}`);
  }
}
