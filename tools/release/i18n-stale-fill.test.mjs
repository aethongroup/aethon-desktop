#!/usr/bin/env node
/* A STALE CELL MUST BE ASKABLE, OR THE GATE IS ONLY AN OPINION. The fill's default candidate set is the cells whose
 * value still equals the English key. A cell that translates an older sentence of the same key has a translated
 * value, so that set excludes it - which is how 96 SENTRIX cells sat behind every gate on 2026-12-21 while the fill
 * kept reporting nothing to do. --stale-file is the drift gate's list of exactly those cells.
 *
 * This proves the difference against a local stub, without a neuron: the same fixture, run once without the stale
 * file (0 requests, the value stays), and once with it (1 request, the value is replaced). A test that only ran the
 * second case would pass on a fill that asked everything, which is the expensive failure this fleet keeps paying
 * for, so both cases are graded.
 *
 * Run: node tools/release/i18n-stale-fill.test.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const KEY = 'Signed: calls need the x-sentrix-signature header, kept under its old product name for compatibility, so the test button below will be rejected. Use your own client.';
const STALE = 'Signiert: Anrufe benoetigen den x-sentrix-signature-Header, daher wird die Testschaltflaeche abgelehnt.';
const FRESH = 'Signiert: Anrufe benoetigen den x-sentrix-signature-Header; er bleibt unter dem alten Produktnamen, daher wird die Testschaltflaeche abgelehnt.';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stalefill-'));
  fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify({ [KEY]: '' }, null, 1));
  fs.writeFileSync(path.join(dir, 'de.json'), JSON.stringify({ [KEY]: STALE }, null, 1));
  return dir;
}
function stub() {
  let hits = 0;
  const srv = http.createServer((req, res) => {
    hits += 1;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'fixture', results: [{ in: KEY, out: FRESH }] }));
  });
  return { srv, hits: () => hits };
}
async function run(dir, extra) {
  const { srv, hits } = stub();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const child = spawn('node', ['tools/release/i18n_route_fill.mjs', 'sentrix', dir, 'json', '2', '--route', 'instruct', '--no-prove', '--no-spend-check', '--endpoint', 'http://127.0.0.1:' + port, ...extra], { cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: path.join(dir, 'spend.jsonl'),
    /* THE RATION OWNER IS STUBBED THE WAY ITS OWN FILE SAYS TO STUB IT. The fill asks ration.mjs for a
     * grant before every batch, and ration.mjs reads the account's day through the door's token, which a
     * stub run does not have - so without this seam the fill refuses "could not read the account: no
     * token" and exits 3 before a single request, and this proof measures the refusal instead of its own
     * rule. RATION_DAY_NEURONS is ration.mjs's documented way "a test can run the real fill against the
     * real owner without a token"; AI_RATION_LEDGER keeps the ledger out of the tree, the same reason
     * AI_SPEND_LEDGER is set. Measured 2026-12-30: without it, 4 of 11 assertions here failed with
     * "the door was asked 0 time(s)". */
    AI_RATION_LEDGER: path.join(dir, 'ration.jsonl'), RATION_DAY_NEURONS: '0' } });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((r) => { const t = setTimeout(() => { child.kill(); r('timeout'); }, 60000); child.on('exit', (c) => { clearTimeout(t); r(c); }); });
  srv.close();
  const after = JSON.parse(fs.readFileSync(path.join(dir, 'de.json'), 'utf8'));
  return { hits: hits(), code, out, value: after[KEY] };
}

/* The fill restamps a content-addressed tree as it writes, which is right in CI and noise in a test: this
 * checkout is not the subject. Snapshot the repository's status and put back anything the two runs touched
 * outside the fixture, so running the test leaves the tree as it found it. */
const statusOf = () => { try { return execFileSync('git', ['status', '--porcelain'], { cwd: process.cwd(), encoding: 'utf8' }); } catch { return ''; } };
const before = statusOf();

const bad = [];
const a = await run(fixture(), []);
console.log('without the stale file: requests', a.hits, 'value changed:', a.value !== STALE);
if (a.hits !== 0) bad.push(`a fill with no stale file asked the door ${a.hits} time(s); a stale cell is not in its default candidate set`);
if (a.value !== STALE) bad.push('a fill with no stale file rewrote a cell it was never asked to touch');

const dir = fixture();
const staleFile = path.join(dir, 'stale.json');
fs.writeFileSync(staleFile, JSON.stringify({ de: [KEY] }, null, 1));
const b = await run(dir, ['--stale-file', staleFile]);
console.log('with the stale file: requests', b.hits, 'value replaced:', b.value === FRESH);
console.log('--- fill output ---\n' + b.out + '--- end ---');
if (b.code === 'timeout') bad.push('the fill with a stale file did not exit within 60s');
if (b.hits !== 1) bad.push(`a fill with the stale file asked the door ${b.hits} time(s); the one stale cell is one request`);
if (b.value !== FRESH) bad.push('the stale cell was not replaced by the answer the stub gave');
if (!/stale-file: .*1 locale\(s\), 1 cell\(s\)/.test(b.out)) bad.push('the fill did not say how many stale cells it was given');

const after = statusOf();
const touched = after.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => !before.includes(f));
for (const f of touched) { try { execFileSync('git', ['checkout', '--', f], { cwd: process.cwd() }); } catch { /* an untracked stamp is reported, not removed silently */ } }
if (touched.length) console.log('restored after the fill restamped them: ' + touched.join(' '));

/* A REFUSAL BEFORE SPEND IS ITS OWN FAILURE AND MUST BE NAMED AS ITSELF, for the reason given in
   i18n-rate-skip.test.mjs: without it every assertion below reports "the door was asked 0 time(s)". */
for (const [tag, o] of [['no-stale-file', a], ['stale-file', b]]) {
  const early = ((o && o.out || '').match(/REFUSED-BEFORE-SPEND[^\n]*/) || [])[0];
  if (early) bad.push(`the ${tag} run refused before spending (${early.slice(0, 160)}) - the ration day is stubbed here, so a refusal means the seam stopped working, not a defect in the fill`);
}

for (const m of bad) console.log('FAIL: ' + m);
console.log(bad.length ? `FAIL: ${bad.length} assertion(s) broke` : 'PASS: a stale cell is invisible to a fill with no stale file and is asked once, and written, when the drift gate names it');
process.exit(bad.length ? 1 : 0);
