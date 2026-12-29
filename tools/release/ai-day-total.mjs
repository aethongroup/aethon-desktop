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
/* WHAT THIS NUMBER IS, SAID IN THE FILE IT WRITES. Measured 2026-12-29: every line in ai-day-total.jsonl is
   stamped mid-morning of the day it names (25th 11:45:06Z, 26th 11:39:19Z, 27th 11:45:07Z, 28th 11:53:26Z) and
   never revised, so 28 Dec reads 5,839.61 neurons while the analytics show 456 calls at 17:00Z that evening -
   spend that happened after the line was written. A reading of a running day is a FLOOR, and a file named
   "day total" made it read as a total: the 11,710-neuron hour of 29 Dec never appeared anywhere the fleet was
   reading. So there are two kinds now, and each says which it is:
     --kind reading (default)  today so far, written to ai-day-total.jsonl, a FLOOR
     --kind closed             a day that is over, written to ai-day-cost.jsonl, a TOTAL
   Two files rather than one, because a consumer that wants what yesterday cost should not have to filter a file
   whose other lines are partial readings - that filter is exactly the step that got skipped. */
const KIND = opt('kind', 'reading');
if (!['reading', 'closed'].includes(KIND)) {
  console.error(`COULD-NOT-RUN: --kind '${KIND}' is neither 'reading' (today so far, a floor) nor 'closed' (a day that is over, a total), so what this line would mean is not known`);
  process.exit(3);
}
const OUT = opt('out', KIND === 'closed' ? 'tools/ci/ai-day-cost.jsonl' : 'tools/ci/ai-day-total.jsonl');
/* A CLOSED DAY DEFAULTS TO YESTERDAY, WHICH IS THE DAY THAT IS OVER WHEN THIS RUNS. The schedule is 11:17Z
   because that is outside the window where the Workers AI door is shut, so the run that can reach the analytics
   is the one the next morning - and the day it can report completely is the one before it. */
const TODAY = new Date().toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const DAY = opt('day', KIND === 'closed' ? YESTERDAY : TODAY);
if (KIND === 'closed' && DAY >= TODAY) {
  console.error(`COULD-NOT-RUN: --kind closed was asked for ${DAY}, which is today or later in UTC (now ${TODAY}). A day that has not finished has no total - that is the reading kind's job, and it writes a floor.`);
  process.exit(3);
}
/* The endpoint is a flag and not an environment variable for the same reason the token is a file: what this
   reads should be written down in the command that ran it. It exists so the refusal below can be proved by a
   stub that answers a refusal, rather than by pointing at the real account and hoping. */
const ENDPOINT = opt('endpoint', 'https://api.cloudflare.com/client/v4/graphql');

/* THE REFUSALS, EACH WITH A CASE THAT MAKES IT FIRE. This file was written with four refusals and no case for
   any of them, and the push-path audit named it: a refusal nobody has seen fire is a sentence, not a gate. The
   cases run this same file as a child process, so what is proved is the exit code and the sentence a caller
   actually gets - not a function called directly.
   CASES_DECLARED is what this file claims to prove; the run prints what it ran, and the two are compared here
   as well as by the tree's own lint, so a case that stops running cannot quietly leave the count behind. */
const CASES_DECLARED = 5;

if (argv.includes('--self-test')) {
  const { spawn } = await import('node:child_process');
  const os = await import('node:os');
  const path = await import('node:path');
  const http = await import('node:http');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-day-total-'));
  const empty = path.join(dir, 'empty');
  fs.writeFileSync(empty, '');
  const tok = path.join(dir, 'tok');
  fs.writeFileSync(tok, 'not-a-token');
  let cases = 0;
  /* ASYNCHRONOUS ON PURPOSE. execFileSync blocks the event loop, and one of the cases is answered by a stub
     server living in this very process - so the synchronous version deadlocked for its full 30 s timeout and
     reported a failure that was the harness, not the file. A self-test that cannot be answered by its own
     fixture proves nothing about the file. */
  const run = (args) => new Promise((ok) => {
    const ch = spawn(process.execPath, [new URL(import.meta.url).pathname, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    ch.stdout.on('data', (d) => { out += d; });
    ch.stderr.on('data', (d) => { out += d; });
    ch.on('close', (code) => ok({ code: code == null ? -1 : code, out }));
  });
  const check = async (name, args, wantCode, wantText) => {
    const r = await run(args);
    const ok = r.code === wantCode && r.out.includes(wantText);
    /* the words "self-test:" are load-bearing: the tree's coverage lint counts a case by the shape of the line
       that reports it, and a case it cannot see is a case that does not exist to it. */
    console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name} -> exit ${r.code}${ok ? '' : `, wanted ${wantCode} and "${wantText}"`}`);
    if (ok) cases += 1;
  };
  await check('no --token-file is refused', ['--day', '2026-12-20'], 2, '--token-file is required');
  await check('a day that is not YYYY-MM-DD is refused', ['--token-file', tok, '--day', '2026-12-20T00:00'], 2, '--day must be YYYY-MM-DD');
  await check('an empty token file is refused', ['--token-file', empty], 2, 'is empty, so no total was read');
  /* the one that needs a server: a stub that answers 403 with a GraphQL authz error, which is the shape the
     Pages deploy token really returns for this dataset. */
  const stub = http.createServer((req, res) => {
    res.writeHead(403, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ errors: [{ message: 'not authorized for that account', extensions: { code: 'authz' } }] }));
  });
  await new Promise((ok) => stub.listen(0, '127.0.0.1', ok));
  const port = stub.address().port;
  await check('a token without analytics read is COULD-NOT-RUN, not a zero', ['--token-file', tok, '--endpoint', `http://127.0.0.1:${port}/graphql`], 3, 'COULD-NOT-RUN');
  await new Promise((ok) => stub.close(ok));
  /* THE ONE THAT MATTERS MOST: a read that comes back with nothing in it. On 2026-12-26 this file wrote zero at
     05:48 on a day the account had already spent 1,819 neurons on the 70B model alone - the read had failed and
     the row said "nothing happened". A stub that answers 200 with an empty group list is exactly that shape. */
  const emptyStub = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: [] }] } } }));
  });
  await new Promise((ok) => emptyStub.listen(0, '127.0.0.1', ok));
  const emptyPort = emptyStub.address().port;
  await check('a 200 with no groups is COULD-NOT-RUN, not a zero', ['--token-file', tok, '--endpoint', `http://127.0.0.1:${emptyPort}/graphql`], 3, 'no traffic');
  await new Promise((ok) => emptyStub.close(ok));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`CASES RUN: ${cases} of ${CASES_DECLARED}`);
  process.exit(cases === CASES_DECLARED ? 0 : 1);
}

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

/* A TIMEOUT IS NOT A VERDICT. This used to be a bare await: a slow or unreachable endpoint threw a
   DOMException out of the file with exit 1, which reads exactly like a defect in the tree and says nothing
   about the day. The abort is caught with the same words as a refused read, because it is the same fact -
   the number was not read. */
let r, body;
try {
  r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { account: ACCOUNT, day: DAY } }),
    signal: AbortSignal.timeout(30000)
  });
  body = await r.json().catch(() => null);
} catch (e) {
  const why = (e && e.name === 'TimeoutError') ? 'the endpoint did not answer within 30 s' : String((e && e.message) || e);
  console.error(`COULD-NOT-RUN: the account's AI spend for ${DAY} was not read - ${why}`);
  process.exit(3);
}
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
/* A READ THAT COMES BACK EMPTY IS NOT A DAY THAT SPENT NOTHING. Measured 2026-12-26: this file wrote a zero at
   05:48 on a day the account had already spent 1,819 neurons on the 70B model alone, and the row read afterwards
   like a spend spike from nowhere. Nothing in the response distinguishes "the account had no traffic" from "the
   read did not see the traffic", so this refuses and prints what it got instead of choosing the flattering one.
   A day with calls and zero neurons is NOT this case: the README records that shape as a real early read of a
   running day, and it stays a row. */
if (rows.length === 0 || (calls === 0 && total === 0)) {
  console.error(`COULD-NOT-RUN: the account's AI spend for ${DAY} read as no traffic at all (${rows.length} group(s) in the response), and a zero here cannot be told apart from a read that failed. Nothing was written. The response was: ${JSON.stringify(body).slice(0, 400)}`);
  process.exit(3);
}
if (calls > 0 && total === 0) {
  console.error(`note: ${calls} call(s) and zero neurons for ${DAY} - the shape the README records as an early read of a running day, so this is a row and not a refusal`);
}
const line = {
  day: DAY,
  totalNeurons: total,
  calls,
  models,
  account: ACCOUNT,
  at: new Date().toISOString(),
  /* WHICH NUMBER THIS IS. A floor read while the day was running, or the total of a day that is over. The field
     is on the line rather than only in the README because the README is not what a consumer parses. */
  kind: KIND,
  means: KIND === 'closed' ? 'the day is over: this is what it cost' : 'a floor: the day was still running when this was read',
};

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
