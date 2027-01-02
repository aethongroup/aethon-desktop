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
 *   - the limited locale is asked three times: refused twice, answered on the third, and filled;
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
let kuHits = 0;
let kuRefusals = 0;
let tgHits = 0;
const srv = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    let j = {};
    try { j = JSON.parse(body || '{}'); } catch (e) { j = {}; }
    const target = String(j.target || '');
    asked.push(target);
    /* THE DOOR IS BUSY TWICE AND THEN ANSWERS. A limiter that never clears measures the skip; a limiter that clears
       after two refusals measures the back-off, which is the thing that was missing: run 53289242710 skipped twelve
       locales at the limiter and 732 of 889 queued cells belonged to them. */
    if (target === 'tg') {
      /* A DOOR THAT NEVER CLEARS, so the other half of the rule is proved too: the run backs off, exhausts what the
         budget allows, and only then records the locale as owed - with its cells marked so the next run asks again. */
      tgHits += 1;
      res.writeHead(429, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'rate_limited', message: 'too many requests' }));
      return;
    }
    if (target === 'ku') {
      kuHits += 1;
      if (kuHits <= 2) {
        kuRefusals += 1;
        res.writeHead(429, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'rate_limited', message: 'too many requests' }));
        return;
      }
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

/* THE OTHER HALF: A DOOR THAT NEVER CLEARS. Same stub, one locale the limiter never releases, a one-minute budget and
   a 0.05s base so the doubling is over in seconds rather than minutes. What must be true: the run keeps asking until
   the budget cannot fit another wait, records the locale's cells as owed rather than lost, and still exits 0. */
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'rateskip-owed-'));
const pack2 = { 'Hello there': 'Hello there' };
fs.writeFileSync(path.join(dir2, 'en.json'), JSON.stringify(pack2, null, 1));
fs.writeFileSync(path.join(dir2, 'tg.json'), JSON.stringify(pack2, null, 1));
/* one locale that answers, so this is the real shape: a run that filled what it could and owed one language, which
   is the case the PARTIAL sentence exists for and the case that must exit 0. */
fs.writeFileSync(path.join(dir2, 'ky.json'), JSON.stringify(pack2, null, 1));
const rec2 = path.join(dir2, 'record.json');
const child2 = spawn('node', ['tools/release/i18n_route_fill.mjs', 'prism', dir2, 'json', '1',
  '--route', 'instruct', '--locales', 'tg,ky', '--provenance', rec2, '--no-prove', '--no-spend-check',
  '--rate-limited-gap', '0.05', '--endpoint', 'http://127.0.0.1:' + port],
{ cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: path.join(dir2, 'spend.jsonl'), AI_RATION_LEDGER: path.join(dir2, 'ration.jsonl'), RATION_DAY_NEURONS: '0' } });
let out2 = '';
child2.stdout.on('data', (d) => { out2 += d; });
child2.stderr.on('data', (d) => { out2 += d; });
const code2 = await new Promise((r) => { const t = setTimeout(() => { child2.kill(); r('timeout'); }, 90000); child2.on('exit', (c) => { clearTimeout(t); r(c); }); });
srv.close();
let record2 = {};
try { record2 = JSON.parse(fs.readFileSync(rec2, 'utf8')); } catch (e) { record2 = {}; }
const tg = JSON.parse(fs.readFileSync(path.join(dir2, 'tg.json'), 'utf8'));
const tgRefused = Object.values(record2.tg || {}).filter((v) => v && v.source === 'refused' && v.code === 'rate_limited').length;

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
if (code !== 0) bad.push(`the fill exited ${code}; a busy door must not fail the run that filled the others`);
if (kuAsked < 3) bad.push(`the limited locale was asked ${kuAsked} time(s); it must be asked at least three times - two refusals and the answer that follows them, not skipped after the second`);
if (kuRefusals !== 2) bad.push(`the stub refused ${kuRefusals} time(s); this fixture is about a door that clears after two, so the count it measured is not the one it set up`);
const kuWritten = Object.values(record.ku || {}).filter((v) => v && v.source && v.source !== 'refused').length;
if (!kuWritten) bad.push('the record carries no written cell for the locale the limiter cleared for, so the fill and the record disagree');
if (!kyAsked || !teAsked) bad.push(`the other locales were asked ${kyAsked} and ${teAsked} time(s); a rate limit in one language must not stop the queue`);
if (ky['Hello there'] === 'Hello there' || te['Hello there'] === 'Hello there') bad.push('the other locales were asked but their cells were not written');
if (ku['Hello there'] === 'Hello there') bad.push('the locale the limiter cleared for was never filled: the run backed off and then gave up on a door that was open');
if (kuRefused) bad.push('the locale was filled and still recorded as refused/rate_limited, so the next run would pay for it twice');

if (/still owed: ku\b/.test(out)) bad.push('the run still reports ku as owed although the door answered and its cells were written');
if (!/backing off \d+s and asking the same batch again/.test(out)) bad.push('the run never said it was backing off, so a log with three attempts explains nothing');
if (code2 === 'timeout') bad.push('the never-clearing run did not exit within 90s, so its half was not measured');
if (code2 !== 0) bad.push(`the never-clearing run exited ${code2}; a limiter that outlasts the budget must not fail the run`);
if (tgHits < 2) bad.push(`the never-clearing locale was asked ${tgHits} time(s); it must be asked more than once before the budget is called spent`);
if (tg['Hello there'] !== 'Hello there') bad.push('the never-clearing locale was written to, which means a refusal was recorded as an answer');
if (!tgRefused) bad.push('the never-clearing locale\'s cells are not recorded as owed, so the next run will never ask them again');
if (!/budget left/.test(out2)) bad.push('the never-clearing run never said how much budget it had left when it stopped');
for (const b of bad) console.log('FAIL: ' + b);
console.log(bad.length ? `FAIL: ${bad.length} assertion(s) broke` : 'PASS: a locale refused twice is backed off and filled on the third ask with nothing recorded owed, and a door that never clears is asked until the budget cannot fit another wait, then recorded owed, with the run exiting 0 both times');
process.exit(bad.length ? 1 : 0);
