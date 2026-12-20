#!/usr/bin/env node
/*
 * The account's Workers AI spend for one UTC day, as one number everyone can quote.
 *
 *   node tools/release/ai-day-total.mjs --token-file <path> [--day 2026-12-16] [--write] [--json]
 *
 * Why: two lanes book their own calls and cannot read the account total, so each trusts its own arithmetic
 * and they disagree. This reads the account's own `aiInferenceAdaptiveGroups` for the day - the same dataset
 * ai-spend.mjs reads - and appends one line to tools/ci/ai-day-total.jsonl.
 *
 * The number is NOT what is left of the 10,000-neuron allowance: the dataset counts list-price equivalents
 * and counts refused work too (measured 2026-12-10: 2,366 refusals logged after 73,228.9 neurons). It is the
 * account's own account of what was spent, which is what a lane can reconcile a booked figure against.
 *
 * The conventions for the file it writes - last line for a day is that day's total, a zero is a read rather than
 * an absence, the number is list-price equivalent and can exceed the allowance - are in
 * tools/ci/ai-day-total.README.md. They are there because a JSONL cannot carry a header and because a partial read
 * once put 2,605.99 in the file where the day's total was 25,261.63.
 *
 * The token must carry Account Analytics: Read. Measured 2026-12-16: the Pages deploy token answers
 * {"code":"authz","message":"not authorized for that account"} for this dataset, and the Workers+D1 token
 * reads it. The token is read from a file and never from the environment or a flag value.
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const TOKEN_FILE = opt('token-file', '');
const ACCOUNT = opt('account', '958e5017e0e74e6858938ea978382ae9');
const DAY = opt('day', new Date().toISOString().slice(0, 10));
const OUT = opt('out', 'tools/ci/ai-day-total.jsonl');

if (!TOKEN_FILE) {
  console.error('FAIL: --token-file is required. The token is never taken from the environment or a flag value.');
  process.exit(2);
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(DAY)) {
  console.error(`FAIL: --day must be YYYY-MM-DD, got "${DAY}"`);
  process.exit(2);
}

const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
if (!token) {
  console.error(`FAIL: ${TOKEN_FILE} is empty, so no total was read`);
  process.exit(2);
}

const query = `query($account: String!, $day: Date!) {
  viewer { accounts(filter: {accountTag: $account}) {
    aiInferenceAdaptiveGroups(limit: 200, filter: {date_geq: $day, date_leq: $day}) {
      count sum { totalNeurons } dimensions { modelId }
    } } } }`;

const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ query, variables: { account: ACCOUNT, day: DAY } }),
  signal: AbortSignal.timeout(30000)
});
const body = await r.json().catch(() => null);
if (!r.ok || !body || !body.data) {
  const err = body && body.errors && body.errors[0];
  /* A token without analytics read answers authz, not an empty day: saying "0 neurons" there would be the
     worst possible answer, so the two are kept apart. */
  const why = err ? `${err.message} (${(err.extensions && err.extensions.code) || 'no code'})` : `HTTP ${r.status}`;
  console.error(`COULD-NOT-RUN: the account's AI spend for ${DAY} was not read - ${why}`);
  process.exit(3);
}
const rows = (body.data.viewer && body.data.viewer.accounts && body.data.viewer.accounts[0] &&
  body.data.viewer.accounts[0].aiInferenceAdaptiveGroups) || [];
const models = rows.map((x) => ({ model: (x.dimensions && x.dimensions.modelId) || 'unknown', calls: x.count, neurons: Math.round((x.sum.totalNeurons || 0) * 100) / 100 }))
  .sort((a, b) => b.neurons - a.neurons);
const total = Math.round(models.reduce((s, m) => s + m.neurons, 0) * 100) / 100;
const calls = models.reduce((s, m) => s + m.calls, 0);
const line = { day: DAY, totalNeurons: total, calls, models, account: ACCOUNT, at: new Date().toISOString() };

if (argv.includes('--json')) console.log(JSON.stringify(line, null, 1));
else console.log(`${DAY}: ${total} neurons over ${calls} model call(s), by model: ${models.map((m) => `${m.model} ${m.neurons} (${m.calls})`).join(', ') || 'none'}`);

if (argv.includes('--write')) {
  /* ONE LINE PER DAY, AND A RE-READ CORRECTS IT. The file said "one line per day" and did not hold it: reading
     the same running day four times a day appended four lines, so 2026-12-19 ended up with five, four of them
     partial reads with a total of 0 while the day was still running. A reader cannot tell a partial line from a
     real daily total, which makes the file worse than no file. So the writer is idempotent: a day that already
     has a line has it REPLACED by this reading, which is also how the zeros get removed honestly - by re-reading
     the day, never by editing the file by hand. Order is preserved; a new day appends at the end. */
  fs.mkdirSync('tools/ci', { recursive: true });
  const existing = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\n') : [];
  const kept = [];
  let replaced = 0;
  for (const raw of existing) {
    if (!raw.trim()) continue;
    let day = null;
    try { day = JSON.parse(raw).day; } catch { day = null; }
    if (day === DAY) { replaced += 1; continue; }
    kept.push(raw);
  }
  kept.push(JSON.stringify(line));
  fs.writeFileSync(OUT, kept.join('\n') + '\n');
  console.log(replaced
    ? `replaced ${replaced} earlier line(s) for ${DAY} in ${OUT} with this reading`
    : `appended ${DAY} to ${OUT}`);
}
