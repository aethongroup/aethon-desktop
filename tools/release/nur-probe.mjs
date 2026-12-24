#!/usr/bin/env node
/* ONE CELL, ONCE, TO FIND WHERE THE REFUSAL ENDS.

 * Why this exists: the fill used to be scheduled at 02:10 EET because the Workers AI day was believed to roll
 * at 00:00 UTC. On 2026-12-23 that belief failed in a way the account's own record can show: 42 calls between
 * 00:00Z and 01:25Z, every one refused with 4006, and totalNeurons 0 for the day - while the day before had
 * served 12,918 neurons and the account has served 76,392 in a single day. So the 10,000 in the error text is
 * not a per-UTC-day budget, and no schedule built on "the day rolls at midnight UTC" is measuring anything.
 *
 * The only honest way to find the boundary is to ask the door one cell and write down the answer. This does
 * that and nothing else: one sentence, one model, one request, one line in the log. A refusal is recorded as
 * a refusal, never as a measurement of the pool - the pool is not visible from here, and inferring it from
 * refusals is how the 02:10 schedule got built in the first place. The first 200 is the boundary.
 *
 * Usage:
 *   node tools/release/nur-probe.mjs [--log /tmp/nur-probe.jsonl] [--model 8b|70b|scout] [--cell "a sentence"]
 * Exit: 0 always when the request completed (served or refused - both are answers); 2 on a transport failure.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const URL = 'https://datum-tr.aethongroup.workers.dev/translate-instruct';
const MODELS = {
  '8b': '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  '70b': '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  scout: '@cf/meta/llama-4-scout-17b-16e-instruct'
};
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const LOG = arg('log', '/tmp/nur-probe.jsonl');
const MODEL_KEY = arg('model', '8b');
const MODEL = MODELS[MODEL_KEY] || MODELS['8b'];
/* A sentence, not a fragment: the door refuses fragments by design, and a probe that is refused for being
 * short would look like a pool refusal. */
const CELL = arg('cell', 'The door is open.');

function accountDay() {
  /* The account's own served total for today, from the same dataset ration.mjs reads. Recorded beside the
   * answer so a 200 and the neurons it cost are in one place. Absent, the line says so rather than a zero. */
  try {
    const tokenPath = '/home/sandbox/.vault/cloudflare-workers-d1-token-aethon-eon-workers-d1-e3afa6/password';
    const token = fs.readFileSync(tokenPath, 'utf8').trim();
    const day = new Date().toISOString().slice(0, 10);
    const body = JSON.stringify({ query: 'query { viewer { accounts(filter: {accountTag: "958e5017e0e74e6858938ea978382ae9"}) { aiInferenceAdaptiveGroups(limit: 50, filter: {date_geq: "' + day + '", date_leq: "' + day + '"}) { sum { totalNeurons } count dimensions { modelId } } } } }' });
    const out = execFileSync('curl', ['-s', '-X', 'POST', 'https://api.cloudflare.com/client/v4/graphql', '-H', 'Authorization: Bearer ' + token, '-H', 'content-type: application/json', '--data-binary', body], { encoding: 'utf8', timeout: 20000 });
    const rows = JSON.parse(out).data.viewer.accounts[0].aiInferenceAdaptiveGroups || [];
    const total = rows.reduce((a, r) => a + (r.sum.totalNeurons || 0), 0);
    return { neurons_served_today: Math.round(total * 1000) / 1000, calls_today: rows.reduce((a, r) => a + (r.count || 0), 0) };
  } catch (e) {
    return { neurons_served_today: null, why: String(e.message || e).slice(0, 120) };
  }
}

const started = new Date();
let answer;
try {
  const r = await fetch(URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-aethon-product': 'nur-probe', 'user-agent': 'aethon-nur-probe/1' },
    body: JSON.stringify({ source: 'en', target: 'fa', strings: [CELL], purpose: 'background', model: MODEL, max_tokens: 120, product: 'nur-probe' })
  });
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch (e) { /* a non-JSON answer is recorded as text */ }
  const res = (body && (body.results || [])[0]) || {};
  /* THE REFUSAL'S OWN WORDS AND THE EDGE'S OWN HEADERS. A 429 with an HTML body is not the model's quota answer, and
     the page usually names which wall it is; the headers say whether it came from the edge (cf-ray, cf-mitigated,
     retry-after) or from the account. Recorded, not interpreted - measured 2026-12-23 on two refusals whose body was
     a hosted gateway's error page and whose counter never moved. */
  const hdr = {};
  for (const [k, v] of r.headers.entries()) {
    const n = k.toLowerCase();
    if (/^(cf-ray|cf-mitigated|retry-after|x-ratelimit|ratelimit|x-quota|cf-cache-status|server|content-type)$/.test(n)) hdr[n] = String(v).slice(0, 120);
  }
  const plain = String(body ? '' : text).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  answer = {
    http: r.status,
    verdict: r.status === 200 && res.out != null ? 'served' : 'refused',
    rejected: res.rejected || (r.status === 200 ? null : 'http_' + r.status),
    message: String(res.message || plain).slice(0, 240),
    body_text: plain.slice(0, 400),
    headers: hdr,
    out: res.out == null ? null : String(res.out).slice(0, 80)
  };
} catch (e) {
  answer = { http: 0, verdict: 'transport', rejected: 'transport', message: String(e.message || e).slice(0, 240), out: null };
}

const record = {
  ts: started.toISOString(),
  model: MODEL,
  model_key: MODEL_KEY,
  cell: CELL,
  ...answer,
  ...accountDay()
};
try {
  fs.mkdirSync(LOG.replace(/\/[^/]+$/, '') || '.', { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify(record) + '\n');
} catch (e) { console.log('probe log not written: ' + e.message); }

console.log('probe ' + record.ts + ' ' + record.model_key + ' http=' + record.http + ' ' + record.verdict +
  (record.rejected ? ' rejected=' + record.rejected : '') +
  ' neurons_served_today=' + record.neurons_served_today +
  (record.out ? ' out=' + JSON.stringify(record.out) : '') +
  (record.message ? ' message=' + JSON.stringify(record.message.slice(0, 120)) : ''));
console.log(record.verdict === 'served'
  ? 'PROBE_OK: the door served a cell at ' + record.ts + ' - the boundary is at or before this moment'
  : 'PROBE_REFUSED: a refusal is a refusal, not a measurement of the pool; the next probe is the next answer');
process.exit(record.verdict === 'transport' ? 2 : 0);
