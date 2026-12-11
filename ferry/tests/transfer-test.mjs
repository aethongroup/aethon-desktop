#!/usr/bin/env node
/* FERRY transfer test. This is the measurement the report quotes, so it runs the protocol the
 * page runs - init, 8 MiB appends, done - against a real engine process, and it reads the
 * engine's own peak resident memory out of /proc to prove a 2 GB file does not go through RAM.
 *
 *   node tests/transfer-test.mjs [--size-mb 2048] [--port 8791]
 *
 * What it checks:
 *   1. a 2 GiB upload, chunked the way the page chunks it, timed, with the engine's peak RSS
 *   2. the same bytes downloaded back, timed, SHA-256 equal to the source
 *   3. an interrupted upload resumed from the offset the engine holds, ending byte-identical
 *   4. a cancel that leaves nothing behind
 *   5. an out-of-order append refused with 409 and the offset it does hold
 *   6. a Range request answered 206 with exactly the window asked for
 *   7. a folder drop recreated inside the inbox
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const argOf = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };

const PORT = parseInt(argOf('port', '8791'), 10);
const SIZE_MB = parseInt(argOf('size-mb', '2048'), 10);
const ENGINE = argOf('engine', 'node');
const CHUNK = 8 * 1024 * 1024;
const BASE = 'http://127.0.0.1:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ferry-test-'));

const results = [];
function ok(name, detail) { results.push({ name, pass: true, detail }); console.log('PASS  ' + name + (detail ? '  ' + detail : '')); }
function bad(name, detail) { results.push({ name, pass: false, detail }); console.log('FAIL  ' + name + (detail ? '  ' + detail : '')); }
const mb = (bytes, ms) => (bytes / (1024 * 1024)) + ' MiB in ' + (ms / 1000).toFixed(2) + 's = ' + (bytes / (1024 * 1024) / (ms / 1000)).toFixed(1) + ' MiB/s';

async function api(method, url, body, raw) {
  const opts = { method };
  if (body !== undefined && body !== null) {
    opts.body = raw ? body : JSON.stringify(body);
    if (!raw) opts.headers = { 'Content-Type': 'application/json' };
  }
  const res = await fetch(BASE + url, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { status: res.status, json, text, headers: res.headers };
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(file, { highWaterMark: 1024 * 1024 });
    s.on('data', (c) => h.update(c));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', reject);
  });
}

function peakRssKb(pid) {
  try {
    const status = fs.readFileSync('/proc/' + pid + '/status', 'utf8');
    const m = /VmHWM:\s+(\d+) kB/.exec(status);
    return m ? parseInt(m[1], 10) : null;
  } catch (e) { return null; }
}

async function upload(file, rel, opts) {
  const size = fs.statSync(file).size;
  const name = path.basename(file);
  const init = await api('POST', '/api/upload/init', { name, rel: rel || '', size, lastModified: Math.round(fs.statSync(file).mtimeMs) });
  if (init.status !== 200) throw new Error('init ' + init.status + ' ' + init.text);
  const id = init.json.id;
  let offset = init.json.offset || 0;
  const startedAt = offset;
  const t0 = Date.now();
  let sent = offset;
  const stopAt = opts && opts.stopAt ? opts.stopAt : size;
  while (sent < Math.min(size, stopAt)) {
    const end = Math.min(sent + CHUNK, size, stopAt);
    const buf = Buffer.alloc(end - sent);
    const fd = fs.openSync(file, 'r');
    fs.readSync(fd, buf, 0, buf.length, sent);
    fs.closeSync(fd);
    const res = await fetch(BASE + '/api/upload/' + id + '?offset=' + sent, {
      method: 'PUT', body: buf, headers: { 'Content-Type': 'application/octet-stream' }
    });
    if (res.status !== 200) throw new Error('append ' + res.status + ' ' + (await res.text()));
    const j = await res.json();
    sent = j.received;
  }
  const ms = Date.now() - t0;
  return { id, size, sent, ms, startedAt, stopAt };
}

async function main() {
  // --engine java runs the same checks against the engine the Android app ships, on a plain JVM
  const server = ENGINE === 'java'
    ? spawn('java', ['-cp', argOf('classes', '/tmp/jout'), 'app.ferry.EngineMain', '--port', String(PORT), '--data', DATA, '--page', path.join(ROOT, 'page')], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(process.execPath, [path.join(ROOT, 'engine/node/ferry-server.js'), '--port', String(PORT), '--bind', '127.0.0.1', '--data', DATA], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', (c) => { log += c; });
  server.stderr.on('data', (c) => { log += c; });

  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) break;
    } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }

  try {
    /* ---------------- 1. the big upload ---------------- */
    const big = path.join(DATA, 'source.bin');
    const want = SIZE_MB * 1024 * 1024;
    // deterministic bytes, written in 8 MiB blocks so the test itself does not need 2 GiB of RAM
    {
      const fd = fs.openSync(big, 'w');
      let written = 0;
      let seed = crypto.createHash('sha256').update('ferry').digest();
      while (written < want) {
        const n = Math.min(CHUNK, want - written);
        seed = crypto.createHash('sha256').update(seed).digest();
        const block = Buffer.alloc(n);
        for (let i = 0; i < n; i += 32) seed.copy(block, i, 0, Math.min(32, n - i));
        fs.writeSync(fd, block);
        written += n;
      }
      fs.closeSync(fd);
    }
    const sourceHash = await sha256File(big);
    const up = await upload(big, '');
    const done = await api('POST', '/api/upload/' + up.id + '/done', {});
    if (done.status === 200 && done.json.sha256 === sourceHash) ok('2 GiB upload, streamed in 8 MiB appends', mb(want, up.ms) + ', sha256 ' + sourceHash.slice(0, 12) + '…');
    else bad('2 GiB upload', 'status ' + done.status + ' sha ' + (done.json && done.json.sha256) + ' want ' + sourceHash);

    /* ---------------- 2. the same bytes back ---------------- */
    const t0 = Date.now();
    const dl = await fetch(BASE + '/api/inbox/source.bin');
    const tmp = path.join(DATA, 'back.bin');
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(tmp);
      dl.body.pipeTo(new WritableStream({
        write(chunk) { ws.write(Buffer.from(chunk)); },
        close() { ws.end(); resolve(); },
        abort(e) { reject(e); }
      })).catch(reject);
    });
    const dlMs = Date.now() - t0;
    const backHash = await sha256File(tmp);
    if (backHash === sourceHash) ok('2 GiB download, streamed', mb(want, dlMs) + ', sha256 equal');
    else bad('2 GiB download', 'sha ' + backHash + ' != ' + sourceHash);

    /* ---------------- 3. resume after an interruption ---------------- */
    const half = Math.floor(want / 2);
    const partial = await upload(big, '', { stopAt: half });
    // the connection "dies" here: no done, no delete. A fresh init with the same identity must
    // hand back what the engine already holds.
    const again = await api('POST', '/api/upload/init', { name: 'source.bin', size: want, lastModified: Math.round(fs.statSync(big).mtimeMs) });
    if (again.json && again.json.offset === partial.sent) ok('resume: a second init reports the held offset', again.json.offset + ' bytes');
    else bad('resume: held offset', JSON.stringify(again.json));
    const rest = await upload(big, '', {});
    const done2 = await api('POST', '/api/upload/' + rest.id + '/done', {});
    if (done2.status === 200 && done2.json.sha256 === sourceHash) ok('resume: the file finishes byte-identical', (rest.ms / 1000).toFixed(2) + 's for the remaining ' + ((want - partial.sent) / (1024 * 1024)).toFixed(0) + ' MiB');
    else bad('resume: byte-identical', 'status ' + done2.status + ' ' + (done2.json && done2.json.sha256));

    /* ---------------- 4. cancel ---------------- */
    const cancelRun = await upload(big, '', { stopAt: half });
    const del = await api('DELETE', '/api/upload/' + cancelRun.id, null);
    const after = await api('GET', '/api/upload/' + cancelRun.id, null);
    const leftovers = fs.readdirSync(path.join(DATA, 'parts')).filter((f) => f.indexOf(cancelRun.id) === 0);
    if (del.status === 200 && after.status === 404 && leftovers.length === 0) ok('cancel: partial and record both gone');
    else bad('cancel', 'delete ' + del.status + ' after ' + after.status + ' files ' + leftovers.join(','));

    /* ---------------- 5. out-of-order append ---------------- */
    const g = await api('POST', '/api/upload/init', { name: 'gap.bin', size: 100, lastModified: 1 });
    const gapId = g.json.id;
    const wrong = await fetch(BASE + '/api/upload/' + gapId + '?offset=50', { method: 'PUT', body: Buffer.alloc(10), headers: { 'Content-Type': 'application/octet-stream' } });
    const wrongBody = await wrong.json();
    if (wrong.status === 409 && wrongBody.received === 0) ok('a gap is refused with 409 and the real offset');
    else bad('gap refused', wrong.status + ' ' + JSON.stringify(wrongBody));
    await api('DELETE', '/api/upload/' + gapId, null);

    /* ---------------- 6. Range ---------------- */
    const range = await fetch(BASE + '/api/inbox/source.bin', { headers: { Range: 'bytes=1048576-1048591' } });
    const rb = Buffer.from(await range.arrayBuffer());
    const srcFd = fs.openSync(big, 'r');
    const expect = Buffer.alloc(16);
    fs.readSync(srcFd, expect, 0, 16, 1048576);
    fs.closeSync(srcFd);
    if (range.status === 206 && rb.length === 16 && rb.equals(expect)) ok('Range: 206 with exactly the window asked for');
    else bad('Range', range.status + ' ' + rb.length + ' bytes');

    /* ---------------- 7. folder ---------------- */
    const small = path.join(DATA, 'note.txt');
    fs.writeFileSync(small, 'ferry folder test\n');
    const fu = await upload(small, 'clips/2024');
    const fdone = await api('POST', '/api/upload/' + fu.id + '/done', {});
    const landed = path.join(DATA, 'inbox', 'clips', '2024', 'note.txt');
    if (fdone.status === 200 && fs.existsSync(landed)) ok('folder: clips/2024/note.txt recreated in the inbox');
    else bad('folder', JSON.stringify(fdone.json));

    /* ---------------- 8. peak memory ---------------- */
    const peak = peakRssKb(server.pid);
    const limitKb = 400 * 1024;
    if (peak != null && peak < limitKb) ok('engine peak memory during 2 GiB transfers', (peak / 1024).toFixed(1) + ' MiB peak RSS');
    else bad('engine peak memory', peak + ' kB');

    /* ---------------- 9. a page request ---------------- */
    const page = await fetch(BASE + '/');
    const html = await page.text();
    if (page.status === 200 && html.indexOf('<meta name="build" content="v') > 0) ok('the page is served with its build stamp');
    else bad('page served', page.status);
  } finally {
    server.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 200));
  }

  const failed = results.filter((r) => !r.pass);
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
  fs.writeFileSync(path.join(ROOT, 'tests/transfer-report.json'), JSON.stringify({ when: new Date().toISOString(), sizeMb: SIZE_MB, results }, null, 1));
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
