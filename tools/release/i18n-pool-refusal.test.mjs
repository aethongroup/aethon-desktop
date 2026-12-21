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
let hits = 0;
const srv = http.createServer((req, res) => {
  hits += 1;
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
console.log('requests made:', hits);
console.log('exit:', code);
console.log('STOPPED line:', /STOPPED:/.test(out));
console.log(out.split('\n').filter((l) => /STOPPED|pool|refus/i.test(l)).slice(0, 3).join('\n'));

/* IT ASSERTED NOTHING. This printed three observations and exited 0 whatever they said, so the sweep
   counted it as a passing test while a fill that retried the refusal three times - the defect it exists
   to catch - would have printed "requests made: 3" and still passed. A test that cannot fail is worse
   than no test, because it reads as coverage. Measured 2026-12-20 while naming the scripts the sweep does
   not run: this one ran, exited 0, and had never graded anything. */
const bad = [];
if (code === 'timeout') {
  console.log('COULD-NOT-RUN: the fill did not exit within 30s, so nothing about the refusal was measured');
  process.exit(3);
}
if (hits !== 1) bad.push(`the door was asked ${hits} time(s); a refusal must stop the fill after one`);
if (!/STOPPED:/.test(out)) bad.push('no STOPPED line was printed, so the refusal did not stop the fill');
if (code !== 0) bad.push(`the fill exited ${code}; a refusal is a clean stop, not a crash`);
for (const b of bad) console.log('FAIL: ' + b);
console.log(bad.length ? `FAIL: ${bad.length} of 3 assertion(s) broke` : 'PASS: one request, a STOPPED line, and a clean exit');
process.exit(bad.length ? 1 : 0);
