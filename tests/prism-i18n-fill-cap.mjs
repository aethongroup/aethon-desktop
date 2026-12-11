/* A cap stops this fill too, and it never quietly changes provider.
 *
 * prism-i18n-fill.mjs used to treat a worker failure as a reason to ask Google, and Google was on by
 * default. So a cap on the worker would not stop a fill: it would switch the whole run to a public
 * translation service, fill packs from a route nobody measured, send the interface strings to a third
 * party with no decision behind it, and make two runs incomparable. The rule now is the other fill's
 * rule: a cap stops the run with exit 3 and writes nothing, and Google is only used when --allow-google
 * says so, with each cell recording which provider answered it.
 *
 * Planted here against a stub route and a stub Google, so nothing leaves the machine.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const STRINGS = ['Follow the phone', 'Rename track'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-cap-'));
const packs = path.join(tmp, 'packs');
fs.mkdirSync(packs);
fs.writeFileSync(path.join(tmp, 'index.html'), '<script>const WL="en ar de";</script>\n');
fs.writeFileSync(path.join(packs, 'de.json'), JSON.stringify({ 'Other key': 'Anderer Schlüssel' }) + '\n');
fs.writeFileSync(path.join(packs, 'de.js'), 'window.__I18NPACK=' + JSON.stringify({ 'Other key': 'Anderer Schlüssel' }) + ';');
fs.writeFileSync(path.join(tmp, 'strings.json'), JSON.stringify(STRINGS));
const deBefore = fs.readFileSync(path.join(packs, 'de.json'), 'utf8');

let mode = 'cap';
let googleHits = 0;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    if (req.url.startsWith('/google')) {
      googleHits++;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify([[['Suivre le téléphone', 'Follow the phone']]]));
    }
    if (mode === 'cap') {
      res.writeHead(429, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'daily_cap_reached', message: "this route's daily ceiling is spent" }));
    }
    if (mode === 'quota') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ model: '@cf/meta/m2m100-1.2b', results: STRINGS.map((s) => ({ in: s, out: null, rejected: 'account_quota', message: 'spent' })) }));
    }
    if (mode === 'empty') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ model: '@cf/meta/m2m100-1.2b', results: [] }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: '@cf/meta/m2m100-1.2b', results: STRINGS.map((s) => ({ in: s, out: 'Übersetzt: ' + s })) }));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const run = (extra = []) => new Promise((resolve) => {
  const p = spawn(process.execPath, ['tools/release/prism-i18n-fill.mjs', '--dir', packs, '--strings', path.join(tmp, 'strings.json'),
    '--state', path.join(tmp, 'state.json'), '--sidecar', path.join(tmp, 'sidecar.json'), '--write', ...extra], {
    env: { ...process.env, PRISM_TRANSLATE_URL: base, PRISM_GOOGLE_URL: base + '/google', AI_SPEND_LEDGER: path.join(tmp, 'spend.jsonl') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => resolve({ code, out }));
});

const reset = () => { fs.writeFileSync(path.join(packs, 'de.json'), deBefore); fs.writeFileSync(path.join(packs, 'de.js'), 'window.__I18NPACK=' + JSON.stringify({ 'Other key': 'Anderer Schlüssel' }) + ';'); try { fs.rmSync(path.join(tmp, 'state.json')); } catch (e) {} googleHits = 0; };
let bad = 0;
const ok = (name, cond, detail) => { console.log((cond ? 'ok: ' : 'FAIL: ') + name + (cond ? '' : '\n    ' + String(detail).split('\n').slice(0, 8).join('\n    '))); if (!cond) bad++; };
const deNow = () => fs.readFileSync(path.join(packs, 'de.json'), 'utf8');

// 1. a cap stops the run, writes nothing, and does not reach for Google
{
  reset(); mode = 'cap';
  const r = await run();
  ok('a 429 cap exits 3 and leaves the pack byte-identical', r.code === 3 && deNow() === deBefore, 'exit=' + r.code + '\n' + r.out);
  ok('and it does not ask Google', googleHits === 0, 'google hits=' + googleHits);
}

// 2. a spent allocation inside a 200 is the same stop
{
  reset(); mode = 'quota';
  const r = await run();
  ok('account_quota inside a 200 exits 3 and leaves the pack alone', r.code === 3 && deNow() === deBefore && googleHits === 0, 'exit=' + r.code + '\n' + r.out);
}

// 3. a worker answer still fills, so cases 1 and 2 are not passing because nothing ever writes
{
  reset(); mode = 'ok';
  const r = await run();
  const pack = JSON.parse(deNow());
  ok('a worker answer still fills the pack', r.code === 0 && pack[STRINGS[0]] === 'Übersetzt: ' + STRINGS[0], 'exit=' + r.code + '\n' + r.out);
}

// 4. Google is off unless asked for: an empty worker answer fails the cell and never calls Google
{
  reset(); mode = 'empty';
  const r = await run();
  ok('without --allow-google an unanswered cell is failed-empty and Google is not called',
    r.code === 1 && googleHits === 0 && /failed-empty 2/.test(r.out), 'exit=' + r.code + ' google=' + googleHits + '\n' + r.out);
}

// 5. and with the flag it is used, and the record says so
{
  reset(); mode = 'empty';
  const r = await run(['--allow-google']);
  const pack = JSON.parse(deNow());
  const st = JSON.parse(fs.readFileSync(path.join(tmp, 'state.json'), 'utf8'));
  const providers = Object.values(st.cells.de || {}).map((c) => c.provider);
  ok('with --allow-google the cell is filled and recorded as google',
    r.code === 0 && googleHits > 0 && !!pack[STRINGS[0]] && providers.includes('google'), 'exit=' + r.code + ' google=' + googleHits + ' providers=' + JSON.stringify(providers) + '\n' + r.out);
}

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? 'FAIL: ' + bad + ' case(s)' : 'PASS: a cap stops this fill with exit 3 and writes nothing, Google is opt-in, and a real answer still fills');
process.exit(bad ? 1 : 0);
