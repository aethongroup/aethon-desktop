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
  const child = spawn('node', ['tools/release/i18n_route_fill.mjs', 'orbit', dir, 'json', '2', '--route', 'instruct', '--no-prove', '--no-spend-check', '--endpoint', 'http://127.0.0.1:' + port, ...extra], { cwd: process.cwd(), env: { ...process.env, AI_SPEND_LEDGER: path.join(dir, 'spend.jsonl') } });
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

const after = statusOf();
const touched = after.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => !before.includes(f));
for (const f of touched) { try { execFileSync('git', ['checkout', '--', f], { cwd: process.cwd() }); } catch { /* an untracked stamp is reported, not removed silently */ } }
if (touched.length) console.log('restored after the fill restamped them: ' + touched.join(' '));

for (const m of bad) console.log('FAIL: ' + m);
console.log(bad.length ? `FAIL: ${bad.length} of 8 assertion(s) broke` : 'PASS: the door is sent the English value and never the key, a key-echo is refused and kept English, and a key with no English value is refused by name before anything is asked');
process.exit(bad.length ? 1 : 0);
