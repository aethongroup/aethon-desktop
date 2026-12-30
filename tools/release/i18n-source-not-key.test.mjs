#!/usr/bin/env node
/* A CELL MUST BE TRANSLATED FROM ITS ENGLISH VALUE, NEVER FROM ITS KEY. Measured 2026-12-23: ORBIT's packs key
 * their strings by identifier (s3_reset_q, items_hier_folders_en_bestande) and the fill sent the key itself as the
 * string to translate, so 87 cells came back as the key answered in the target language ("s3_reset_q weergawe")
 * while every shape check passed. A check on the shape of an answer cannot tell whether the answer is to the
 * question asked.
 *
 * This proves the fix against a local stub, without a neuron, and grades three things: the door is sent the
 * English value and never the key; an answer that repeats its key is refused and the cell keeps its English; and
 * a key with no English value is refused by name before anything is asked, so the model is never invited to
 * invent a sentence for an identifier.
 *
 * Run: node tools/release/i18n-source-not-key.test.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const KEY1 = 's3_reset_q';
const EN1 = 'Reset ORBIT and erase everything?';
const ECHO = 's3_reset_q weergawe';            /* the defect: the key answered, in the target language */
const KEY2 = 'a_about';
const EN2 = 'About ORBIT';
const GOOD = 'Über ORBIT';                      /* an answer to the English, which keeps the brand term */
const KEY3 = 'br_ext';                          /* an identifier with no English value at all */
const UNTOUCHED = 'br_ext';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srcnotkey-'));
  fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify({ [KEY1]: EN1, [KEY2]: EN2, [KEY3]: '' }, null, 1));
  fs.writeFileSync(path.join(dir, 'de.json'), JSON.stringify({ [KEY1]: KEY1, [KEY2]: KEY2, [KEY3]: UNTOUCHED }, null, 1));
  return dir;
}
function stub() {
  const sent = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      let j = {}; try { j = JSON.parse(body); } catch { /* a body that is not JSON is a broken stub */ }
      const strings = Array.isArray(j.strings) ? j.strings.map(String) : [];
      sent.push(...strings);
      const results = strings.map((s) => (s === EN1 ? { in: s, out: ECHO } : { in: s, out: GOOD }));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ model: 'fixture', results }));
    });
  });
  return { srv, sent: () => sent };
}
async function run(dir, extra) {
  const { srv, sent } = stub();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const child = spawn('node', ['tools/release/i18n_route_fill.mjs', 'orbit', dir, 'json', '2', '--route', 'instruct', '--no-prove', '--no-spend-check', '--endpoint', 'http://127.0.0.1:' + port, ...extra], { cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: path.join(dir, 'spend.jsonl'),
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
  return { sent: sent(), code, out, after };
}

/* The fill restamps a content-addressed tree as it writes, which is right in CI and noise here. */
const statusOf = () => { try { return execFileSync('git', ['status', '--porcelain'], { cwd: process.cwd(), encoding: 'utf8' }); } catch { return ''; } };
const before = statusOf();

const bad = [];
const dir = fixture();
const staleFile = path.join(dir, 'stale.json');
fs.writeFileSync(staleFile, JSON.stringify({ de: [KEY1, KEY2, KEY3] }, null, 1));
const r = await run(dir, ['--stale-file', staleFile]);
console.log('--- fill output ---\n' + r.out + '--- end ---');
console.log('strings the door was sent: ' + JSON.stringify(r.sent));
console.log('values after: ' + JSON.stringify(r.after));

if (r.code === 'timeout') bad.push('the fill did not exit within 60s');
if (r.sent.includes(KEY1) || r.sent.includes(KEY2)) bad.push('the door was sent a key as the string to translate; it must be sent the English value');
if (!r.sent.includes(EN1) || !r.sent.includes(EN2)) bad.push('the door was not sent the English values, so the batch is not built from the source');
if (r.sent.includes(KEY3)) bad.push('a key with no English value reached the door; it must be refused before anything is asked');
if (r.after[KEY1] !== KEY1) bad.push('a value that repeats its own key was written: ' + JSON.stringify(r.after[KEY1]));
if (r.after[KEY2] !== GOOD) bad.push('a proper answer to the English was not written: ' + JSON.stringify(r.after[KEY2]));
if (r.after[KEY3] !== UNTOUCHED) bad.push('the cell with no English source was rewritten: ' + JSON.stringify(r.after[KEY3]));
if (!/no english source/.test(r.out)) bad.push('the fill did not say why the cell with no English source was kept English');

/* A PAID CELL IS NOT A RIGHT CELL. The record the fill writes says a run bought this key, not that the answer was
 * to the question asked: the 87 ORBIT cells were recorded as 'machine' by the run that wrote them, so every later
 * run skipped them as already paid and no fill could repair them. With the record marking both cells as filled, the
 * run must still ask the one whose value cannot be an answer and must still leave the good one alone. */
const provFile = path.join(dir, 'i18n-fill-record.json');
/* The record refuses to be used unless it names a commit this tree has: a record with no proof of landing describes
 * bytes that never landed. The fixture names this checkout's own HEAD. */
/* The stamp is checked against the repository the record sits in, so the fixture is given its own one-commit
 * repository: a record in a directory that is not a checkout names a commit nothing there can have. */
execFileSync('git', ['init', '-q'], { cwd: dir });
execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'fixture'], { cwd: dir });
const HEAD_SHA = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
fs.writeFileSync(provFile, JSON.stringify({ _landed_in: HEAD_SHA, de: {
  [KEY1]: { source: 'machine', at: '2026-12-22' },
  [KEY2]: { source: 'machine', at: '2026-12-22' },
  [KEY3]: { source: 'machine', at: '2026-12-22' }
} }, null, 1));
const r2 = await run(dir, ['--stale-file', staleFile, '--provenance', provFile]);
console.log("--- second run output ---\n" + r2.out + "--- end ---");
if (!r2.sent.includes(EN1)) bad.push('a paid cell whose value repeats its key was skipped as already paid; the record must not be able to forget a defect');
if (r2.sent.includes(EN2)) bad.push('a paid cell whose value is a proper answer was asked again; the record must still save that money');
if (!/asked again because the value cannot be an answer/.test(r2.out)) bad.push('the run did not say it was asking a paid cell again, so the queue line cannot be read');

const after = statusOf();
const touched = after.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => !before.includes(f));
for (const f of touched) { try { execFileSync('git', ['checkout', '--', f], { cwd: process.cwd() }); } catch { /* an untracked stamp is reported, not removed silently */ } }
if (touched.length) console.log('restored after the fill restamped them: ' + touched.join(' '));

/* A REFUSAL BEFORE SPEND IS ITS OWN FAILURE AND MUST BE NAMED AS ITSELF: when the ration owner refused,
   every assertion above read "the door was asked 0 time(s)", which blames the fill's own rule for a
   gate that never let it start. One fault, one sentence. */
for (const [tag, o] of [['first', r], ['second', r2]]) {
  const early = ((o && o.out || '').match(/REFUSED-BEFORE-SPEND[^\n]*/) || [])[0];
  if (early) bad.push(`the ${tag} run refused before spending (${early.slice(0, 160)}) - the ration day is stubbed here, so a refusal means the seam stopped working, not a defect in the fill`);
}

for (const m of bad) console.log('FAIL: ' + m);
console.log(bad.length ? `FAIL: ${bad.length} assertion(s) broke` : 'PASS: the door is sent the English value and never the key, a key-echo is refused and kept English, a key with no English value is refused by name before anything is asked, and a paid cell that repeats its key is asked again while a paid cell with a proper answer is left alone');
process.exit(bad.length ? 1 : 0);
