#!/usr/bin/env node
/* A 429 IS A BACKOFF, NOT A STOP - and the run still commits what it filled.
 *
 * Measured 2026-12-26, run 51897152505: a fill of 3,377 cells across 97 locales ended on two refusals ninety
 * seconds apart in ku, and twelve locales were never asked. The retry was already there; what was missing is
 * what happens when the retry is refused too - the run set the run-wide stop and left every other language
 * unfilled. One language hitting a rate limiter is a fact about that language's slot in the queue, not about
 * the queue.
 *
 * This runs the scheduled fill against a stub that rate-limits exactly one target and answers the others, and
 * grades what the run says and what it wrote:
 *   - the limited locale is asked exactly twice (one retry, not one attempt and not three);
 *   - the other locales are asked and filled;
 *   - the run exits 0, because a non-zero exit in the workflow stops the commit and would throw the filled
 *     packs away to report a limiter;
 *   - the PARTIAL line names the skipped locale, and the record carries its cells as refused/rate_limited so
 *     the next run asks them again.
 *
 * Run: node tools/release/i18n-rate-skip.test.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const asked = [];
const srv = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    let j = {};
    try { j = JSON.parse(body || '{}'); } catch (e) { j = {}; }
    const target = String(j.target || '');
    asked.push(target);
    if (target === 'ku') {
      res.writeHead(429, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'rate_limited', message: 'too many requests' }));
      return;
    }
    const n = (j.strings || []).length;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'fixture', results: Array.from({ length: n }, (_, i) => ({ out: 'TR ' + target + ' ' + i })) }));
  });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rateskip-'));
const pack = { 'Hello there': 'Hello there', 'Second key': 'Second key' };
fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify(pack, null, 1));
for (const c of ['ku', 'ky', 'te']) fs.writeFileSync(path.join(dir, c + '.json'), JSON.stringify(pack, null, 1));
const rec = path.join(dir, 'record.json');
const ledger = path.join(dir, 'spend.jsonl');

/* THE RATION OWNER IS STUBBED THE WAY ITS OWN FILE SAYS TO STUB IT. The fill asks ration.mjs for a grant
 * before every batch, and ration.mjs reads the account's day through the door's token - which a stub run
 * does not have. Without the seam it refuses "could not read the account: no token" and exits 3 before a
 * single request, so this proof measured the refusal instead of the skip: measured 2026-12-30 in run
 * 52744859082, where the limited locale was asked 0 times and nothing was written. ration.mjs documents
 * RATION_DAY_NEURONS as the way "a test can run the real fill against the real owner without a token", so
 * the seam is set here rather than the fill being taught to skip its own gate. AI_RATION_LEDGER moves the
 * ledger out of the tree for the same reason AI_SPEND_LEDGER does: a proof may not write to a real one. */
const rationLedger = path.join(dir, 'ration.jsonl');
const child = spawn('node', ['tools/release/i18n_route_fill.mjs', 'prism', dir, 'json', '2',
  '--route', 'instruct', '--locales', 'ku,ky,te', '--provenance', rec, '--no-prove', '--no-spend-check',
  '--rate-limited-gap', '1', '--endpoint', 'http://127.0.0.1:' + port],
{ cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: ledger, AI_RATION_LEDGER: rationLedger, RATION_DAY_NEURONS: '0' } });
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });
const code = await new Promise((r) => { const t = setTimeout(() => { child.kill(); r('timeout'); }, 90000); child.on('exit', (c) => { clearTimeout(t); r(c); }); });
srv.close();

const kuAsked = asked.filter((t) => t === 'ku').length;
const kyAsked = asked.filter((t) => t === 'ky').length;
const teAsked = asked.filter((t) => t === 'te').length;
const ky = JSON.parse(fs.readFileSync(path.join(dir, 'ky.json'), 'utf8'));
const te = JSON.parse(fs.readFileSync(path.join(dir, 'te.json'), 'utf8'));
const ku = JSON.parse(fs.readFileSync(path.join(dir, 'ku.json'), 'utf8'));
let record = {};
try { record = JSON.parse(fs.readFileSync(rec, 'utf8')); } catch (e) { record = {}; }
const kuRefused = Object.values(record.ku || {}).filter((v) => v && v.source === 'refused' && v.code === 'rate_limited').length;

console.log('exit:', code);
console.log('asked:', JSON.stringify(asked));
console.log('filled ky:', ky['Hello there'], '| te:', te['Hello there'], '| ku left alone:', ku['Hello there']);
console.log('ku cells recorded refused/rate_limited:', kuRefused);
console.log(out.split('\n').filter((l) => /PARTIAL|rate limited|STOPPED/i.test(l)).slice(0, 4).join('\n'));

const bad = [];
if (code === 'timeout') { console.log('COULD-NOT-RUN: the fill did not exit within 90s, so nothing was measured'); process.exit(3); }
/* A refusal before spend is its own failure and must be named as itself: when this fired, every assertion
 * below it reported "asked 0 times", which reads like the skip logic being wrong when in fact nothing was
 * ever asked. One fault, one sentence. */
const refusedEarly = (out.match(/REFUSED-BEFORE-SPEND[^\n]*/) || [])[0];
if (refusedEarly) bad.push(`the fill refused before spending (${refusedEarly.slice(0, 160)}) - the ration day is stubbed here, so a refusal means the seam stopped working, not that a locale was skipped`);
if (code !== 0) bad.push(`the fill exited ${code}; a skipped locale must not fail the run that filled the others`);
if (kuAsked !== 2) bad.push(`the limited locale was asked ${kuAsked} time(s); it must be asked twice - one attempt, one retry, then skipped`);
if (!kyAsked || !teAsked) bad.push(`the other locales were asked ${kyAsked} and ${teAsked} time(s); a rate limit in one language must not stop the queue`);
if (ky['Hello there'] === 'Hello there' || te['Hello there'] === 'Hello there') bad.push('the other locales were asked but their cells were not written');
if (ku['Hello there'] !== 'Hello there') bad.push('the skipped locale was written to, which means it was not skipped');
if (!/PARTIAL: filled \d+ cell\(s\) across \d+ locale\(s\) reached.*still owed: ku/.test(out)) bad.push('no PARTIAL line naming the skipped locale and the count');
if (!/STOPPED|still rate limited/.test(out)) bad.push('the run never said why the locale was skipped');
if (!kuRefused) bad.push('the skipped locale\'s cells are not recorded as refused/rate_limited, so the next run will not ask them again');
for (const b of bad) console.log('FAIL: ' + b);
console.log(bad.length ? `FAIL: ${bad.length} assertion(s) broke` : 'PASS: one locale skipped after its retry, the rest filled, the run exits 0, the PARTIAL line names it and the record keeps its cells owed');
process.exit(bad.length ? 1 : 0);
