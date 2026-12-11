/* A cap is not a verdict on a string.
 *
 * The worker now refuses with 429 rate_limited / daily_cap_reached when this address or this route has
 * spent its share, and a cell comes back rejected account_quota when the day's allocation is gone. The
 * fill used to treat every non-ok answer as a transient error, retry it, and then write the English
 * string into the pack as a declared fallback. A fallback written for a cap outlives the cap and reads
 * afterwards like a translation that failed, which is the one thing the fill exists to prevent.
 *
 * So: on a cap it must stop with exit 3 (could-not-measure, the fleet's code) and write nothing. On a
 * real answer it must still write. Both are planted here against a stub route.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const KEY = 'Follow the phone';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fill-cap-'));
const packs = path.join(tmp, 'packs');
fs.mkdirSync(packs);
fs.writeFileSync(path.join(packs, 'en.json'), JSON.stringify({ [KEY]: KEY }, null, 1) + '\n');
for (const code of ['ar', 'de']) fs.writeFileSync(path.join(packs, code + '.json'), JSON.stringify({ [KEY]: KEY }, null, 1) + '\n');
const sidecar = path.join(tmp, 'sidecar.json');

let mode = 'cap';
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    if (mode === 'cap') {
      res.writeHead(429, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'daily_cap_reached', message: "this route's daily ceiling is spent", cap_neurons: 4000 }));
    }
    if (mode === 'quota') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ source: 'en', model: '@cf/meta/m2m100-1.2b', results: [{ in: KEY, out: null, rejected: 'account_quota', message: "the account's daily Workers AI allocation is spent" }] }));
    }
    // a real answer: per-target shape for the batched request, results shape for the single one
    const parsed = JSON.parse(body || '{}');
    const out = 'Suivre le téléphone';
    if (parsed.targets) {
      const byTarget = {};
      for (const t of parsed.targets) byTarget[t] = { target: t, requested: 1, translated: 1, results: [{ in: KEY, out }] };
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ source: 'en', model: '@cf/meta/m2m100-1.2b', byTarget }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ source: 'en', model: '@cf/meta/m2m100-1.2b', results: [{ in: KEY, out }] }));
  });
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const run = () => new Promise((resolve) => {
  const p = spawn(process.execPath, ['tools/release/prism-fill-keys.mjs', '--key', KEY, '--write', '--packs', packs, '--sidecar', sidecar], {
    env: { ...process.env, PRISM_TRANSLATE_URL: `http://127.0.0.1:${port}`, AI_SPEND_LEDGER: path.join(tmp, 'spend.jsonl') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => resolve({ code, out }));
});

let bad = 0;
const ok = (name, cond, detail) => { console.log((cond ? 'ok: ' : 'FAIL: ') + name + (cond ? '' : '\n    ' + String(detail).split('\n').slice(0, 6).join('\n    '))); if (!cond) bad++; };

// 1. a 429 cap stops the run and writes nothing
{
  mode = 'cap';
  const r = await run();
  const ar = fs.readFileSync(path.join(packs, 'ar.json'), 'utf8');
  ok('a 429 daily_cap_reached exits 3 and leaves the packs alone',
    r.code === 3 && JSON.parse(ar)[KEY] === KEY && !/STOPPED/.test(r.out) === false, 'exit=' + r.code + '\n' + r.out);
  ok('and it says why it stopped', /STOPPED: the worker refused with daily_cap_reached/.test(r.out), r.out);
}

// 2. a spent allocation inside a 200 is the same stop
{
  mode = 'quota';
  const r = await run();
  const ar = JSON.parse(fs.readFileSync(path.join(packs, 'ar.json'), 'utf8'));
  ok('account_quota inside a 200 exits 3 and leaves the packs alone', r.code === 3 && ar[KEY] === KEY, 'exit=' + r.code + '\n' + r.out);
}

// 3. a real answer still fills, so the test is not passing because the fill never writes.
// The exit is 1 here and that is the fill's own rule, not this test's: a filled value only gets its
// provenance record from --verify, which back-translates every value, and this test does not run it.
// What matters is that the pack changed - a script that stopped writing would pass cases 1 and 2 for
// the wrong reason.
{
  mode = 'ok';
  const r = await run();
  const ar = JSON.parse(fs.readFileSync(path.join(packs, 'ar.json'), 'utf8'));
  ok('a real answer still writes the value into the pack', ar[KEY] === 'Suivre le téléphone', 'exit=' + r.code + '\n' + r.out);
  ok('and the run ends on the provenance rule, not on a cap', r.code === 1 && /have no record/.test(r.out), 'exit=' + r.code + '\n' + r.out);
}

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? 'FAIL: ' + bad + ' case(s)' : 'PASS: a cap stops the fill with exit 3 and writes nothing, and a real answer still fills');
process.exit(bad ? 1 : 0);
