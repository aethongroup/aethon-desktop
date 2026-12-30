#!/usr/bin/env node
/* A pool refusal must stop the fill, not be retried. This proves it against a door that refuses on purpose,
 * without spending a neuron: a local server answers 429 with a pool_cooling body (or a 4006 body, passed as
 * argv[2]), and the fill is pointed at it with --url. The assertions are the ones that matter: exactly one
 * request reaches the door, the STOPPED line is printed, and no second route is tried afterwards.
 *
 * Why this exists: on 2026-12-18 about 305 instruct requests answered 429 were retried three times each,
 * which cost about 9,800 neurons and spent more than half the day's allowance in thirty minutes. "It is a
 * status check and a return" was the reasoning that produced the retries; this runs the path instead.
 *
 * 
 * One lesson for whoever writes the next harness: do not use spawnSync. It blocks this process's event
 * loop, so the in-process server cannot answer while the child waits for it, and the run looks like a
 * hang in the script under test. The first version of this file did exactly that and reported 0 requests
 * and a 60-second timeout against a fill that was behaving correctly. Async spawn, then await the exit.
 *
 * Run: node tools/release/i18n-pool-refusal.test.mjs ['{"error":"pool_cooling","code":4006}']
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const body = process.argv[2] || JSON.stringify({ error: 'pool_cooling', message: 'the account pool is cooling' });
/* The refusal arrives in two shapes and only one of them was ever run. A 429 is the door saying no; a 200 whose
   every result says account_quota is the model route saying the allocation is spent, and that branch used to
   sleep two seconds and take the next attempt, so one batch could ask three times. Since 2026-12-21 the door's
   cooldown runs from the last attempt (three probes, three until-times fifteen minutes after each probe), a
   retry does not wait the window out, it restarts it. --quota-200 runs that shape. */
const quota200 = process.argv.includes('--quota-200');
let hits = 0;
const srv = http.createServer((req, res) => {
  hits += 1;
  if (quota200) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'fixture', results: [{ rejected: 'account_quota', message: 'the Workers AI allocation is spent' }] }));
    return;
  }
  res.writeHead(429, { 'content-type': 'application/json' });
  res.end(body);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

/* A fixture tree: one product, two packs, one key missing in es so the run has something to ask for. */
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'poolfix-'));
const dir = path.join(root, 'prism/desk-src/app/i18n');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify({ 'Hello there': '', 'Second key': '' }, null, 1));
fs.writeFileSync(path.join(dir, 'es.json'), JSON.stringify({ 'Hello there': 'Hola' }, null, 1));
fs.mkdirSync(path.join(root, 'tools/release'), { recursive: true });
fs.mkdirSync(path.join(root, 'tools/ci'), { recursive: true });
fs.writeFileSync(path.join(root, 'tools/ci/ai-day-total.jsonl'), JSON.stringify({ day: new Date().toISOString().slice(0,10), totalNeurons: 0, calls: 0, account: 'fixture', at: new Date().toISOString() })+'\n');
for (const f of ['i18n-key-parity-prism.json', 'prism-i18n-provenance.json'])
  fs.writeFileSync(path.join(root, 'tools/release', f), '{}');
/* The ration owner lives beside the fill and the fill asks it before spending, so the fixture tree needs it.
 * RATION_DAY_NEURONS stubs the account's day at zero so the grant covers the slice and the refusal that this
 * test is about is the one the door gives - not one the ration owner gave first. */
fs.copyFileSync(path.join(process.cwd(), 'tools/release/ration.mjs'), path.join(root, 'tools/release/ration.mjs'));

const child = spawn('node', ['tools/release/i18n-daily-fill.mjs', '--root', root, '--product', 'prism', '--url', 'http://127.0.0.1:' + port, '--limit', '1'], { cwd: process.cwd(), env: { ...process.env, RATION_DAY_NEURONS: '0' } });
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });
const code = await new Promise((r) => { const t = setTimeout(() => { child.kill(); r('timeout'); }, 30000); child.on('exit', (c) => { clearTimeout(t); r(c); }); });
srv.close();
console.log('shape:', quota200 ? '200 with every result account_quota' : '429 pool_cooling');
console.log('requests made:', hits);
console.log('exit:', code);
console.log('STOPPED line:', /STOPPED:/.test(out));
console.log(out.split('\n').filter((l) => /STOPPED|pool|refus/i.test(l)).slice(0, 3).join('\n'));

/* IT ASSERTED NOTHING. This printed three observations and exited 0 whatever they said, so the sweep
   counted it as a passing test while a fill that retried the refusal three times - the defect it exists
   to catch - would have printed "requests made: 3" and still passed. A test that cannot fail is worse
   than no test, because it reads as coverage. Measured 2026-12-20 while naming the scripts the sweep does
   not run: this one ran, exited 0, and had never graded anything. */
/* THIS CHILD GETS ITS OWN RECORD, and that is the second half of why this test read as red for two different
 * reasons. Without --provenance, i18n_route_fill.mjs reads and writes a fixed /tmp/i18n-fill-record.json - the same
 * file the fill child above writes and the same one every earlier run on the machine left behind. So the same test
 * measured different things depending on what was in that file: on a clean machine it asked once and printed
 * STOPPED (measured 2026-12-25, exit 1); on a machine that had run it before it asked zero times and exited 0,
 * which broke three assertions for a fill that was behaving correctly. A test whose subject keeps state outside
 * the test is not measuring the fill. The record now lives in the fixture's own directory.
 *
 * THE SCHEDULED PATH IS A DIFFERENT SCRIPT, and it was the one with no stop at all. i18n_route_fill.mjs is what
 * the nightly run calls, and a 200 whose every result says account_quota walked straight past it: one batch after
 * another, each refused call restarting the door's fifteen-minute window for every lane. This runs that script
 * against a stub with three fillable cells at --batch=1, so a fill that keeps asking asks three times and one
 * that stops asks once. It also asserts that a stub call books nothing: a fixture run that wrote rows into a
 * ledger would put spend nobody made in front of whoever reads the day's total. */
let rfHits = 0, rfOut = '', rfCode = null;
{
  const srv2 = http.createServer((req, res) => {
    rfHits += 1;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'fixture', results: [{ rejected: 'account_quota', message: 'the Workers AI allocation is spent' }] }));
  });
  await new Promise((r) => srv2.listen(0, '127.0.0.1', r));
  const port2 = srv2.address().port;
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'routefix-'));
  fs.writeFileSync(path.join(dir2, 'sn.json'), JSON.stringify({ 'Hello there': 'Hello there', 'Second key': 'Second key', 'Third key': 'Third key' }, null, 1));
  const ledger2 = path.join(dir2, 'spend.jsonl');
  const child2 = spawn('node', ['tools/release/i18n_route_fill.mjs', 'prism', dir2, 'json', '2', '--route', 'instruct', '--locales', 'sn', '--provenance', path.join(dir2, 'record.json'), '--no-prove', '--no-spend-check', '--endpoint', 'http://127.0.0.1:' + port2], { cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: ledger2, RATION_DAY_NEURONS: '0', AI_RATION_LEDGER: path.join(dir2, 'ration.jsonl') } });
  child2.stdout.on('data', (d) => { rfOut += d; });
  child2.stderr.on('data', (d) => { rfOut += d; });
  rfCode = await new Promise((r) => { const t = setTimeout(() => { child2.kill(); r('timeout'); }, 60000); child2.on('exit', (c) => { clearTimeout(t); r(c); }); });
  srv2.close();
  rfOut += fs.existsSync(ledger2) ? '\n' + fs.readFileSync(ledger2, 'utf8') : '';
}
/* AND THE RATION IS ASKED BEFORE THE DOOR, WHICH IS THE HALF THAT WAS MISSING. Until 2026-12-30 this fill spent
 * without consulting the one owner of the account's day: it ran on 30 Dec and was refused with 429 account_quota
 * at 00:41Z while tools/release/ration.mjs - built for exactly that, and asked by i18n-daily-fill.mjs - was never
 * consulted. So a day already spent must stop this fill BEFORE a single string is sent: zero requests, the
 * REFUSED-BEFORE-SPEND line, and exit 3 (nothing was sent, so it is not a verdict on the strings).
 * The spend is stubbed at the ration owner's own seam, so this costs no neuron and reads no account. */
let rfSpentHits = 0, rfSpentOut = '', rfSpentCode = null;
{
  const srv3 = http.createServer((req, res) => { rfSpentHits += 1; res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ results: [{ out: 'x' }] })); });
  await new Promise((r) => srv3.listen(0, '127.0.0.1', r));
  const port3 = srv3.address().port;
  const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'rationfix-'));
  fs.writeFileSync(path.join(dir3, 'sn.json'), JSON.stringify({ 'Hello there': 'Hello there', 'Second key': 'Second key' }, null, 1));
  const child3 = spawn('node', ['tools/release/i18n_route_fill.mjs', 'prism', dir3, 'json', '2', '--route', 'instruct', '--locales', 'sn', '--provenance', path.join(dir3, 'record.json'), '--no-prove', '--no-spend-check', '--endpoint', 'http://127.0.0.1:' + port3], { cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: path.join(dir3, 'spend.jsonl'), RATION_DAY_NEURONS: '999999999', AI_RATION_LEDGER: path.join(dir3, 'ration.jsonl') } });
  child3.stdout.on('data', (d) => { rfSpentOut += d; });
  child3.stderr.on('data', (d) => { rfSpentOut += d; });
  rfSpentCode = await new Promise((r) => { const t = setTimeout(() => { child3.kill(); r('timeout'); }, 60000); child3.on('exit', (c) => { clearTimeout(t); r(c); }); });
  srv3.close();
}
console.log('route fill on a spent day: requests', rfSpentHits, 'exit:', rfSpentCode);

console.log('route fill requests:', rfHits, 'exit:', rfCode);
console.log('route fill STOPPED line:', /STOPPED after one attempt/.test(rfOut));

const bad = [];
if (code === 'timeout') {
  console.log('COULD-NOT-RUN: the fill did not exit within 30s, so nothing about the refusal was measured');
  process.exit(3);
}
if (hits !== 1) bad.push(`the door was asked ${hits} time(s); a refusal must stop the fill after one`);
if (!/STOPPED:/.test(out)) bad.push('no STOPPED line was printed, so the refusal did not stop the fill');
if (code !== 0) bad.push(`the fill exited ${code}; a refusal is a clean stop, not a crash`);
if (rfCode === 'timeout') bad.push('the scheduled fill did not exit within 60s, so its refusal path was not measured');
if (rfHits !== 1) bad.push(`the scheduled fill asked the door ${rfHits} time(s); a refusal must stop it after one`);
if (!/STOPPED after one attempt/.test(rfOut)) bad.push('the scheduled fill printed no STOPPED line, so the refusal did not stop it');
if (rfCode === 0) bad.push('the scheduled fill exited 0 after a refusal; a stopped run is not a quiet night');
if (rfSpentCode === 'timeout') bad.push('the fill on a spent day did not exit within 60s, so the ration gate was not measured');
if (rfSpentHits !== 0) bad.push(`the fill on a spent day sent ${rfSpentHits} request(s) to the door; the ration is asked before the money`);
if (!/REFUSED-BEFORE-SPEND ration:/.test(rfSpentOut)) bad.push('the fill on a spent day printed no REFUSED-BEFORE-SPEND ration line, so the gate did not fire');
if (rfSpentCode !== 3) bad.push(`the fill on a spent day exited ${rfSpentCode}; nothing was sent, so it is 3 (could not run), not a pass and not a red`);
if (/"ok":true/.test(rfOut)) bad.push('a stub call was booked to the spend ledger as a real one');
for (const b of bad) console.log('FAIL: ' + b);
console.log(bad.length ? `FAIL: ${bad.length} assertion(s) broke` : 'PASS: one request and a STOPPED line from both fills, a clean exit from the retrying one, a non-zero exit from the stopped one, no stub spend booked, and a spent day stopped before the door with zero requests and exit 3');
process.exit(bad.length ? 1 : 0);
