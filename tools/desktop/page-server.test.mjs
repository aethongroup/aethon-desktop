#!/usr/bin/env node
/* Proves the shared page server SERVES, not that it starts.
 *
 * A server that binds a port and answers a blank shell is the empty-download shape: it looks up, the window opens,
 * and there is nothing in it. So every case here fetches over loopback and compares the bytes with the file on disk,
 * and the two refusals are pointed at a directory that has no page: an empty one, and one with no index.html.
 *
 * No dependencies: node's own http and child_process, because the file under test is standard library only and a
 * test that needed a package would not run where the app has to.
 *
 * usage: node tools/desktop/page-server.test.mjs
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/* --server points at a doctored copy, which is how this test's own failing direction is proved: a server that
   answers a blank 200 must fail the byte comparison rather than pass because it bound a port. */
const SERVER = (() => { const i = process.argv.indexOf('--server'); return i > 0 ? path.resolve(process.argv[i + 1]) : path.join(HERE, 'page-server.js'); })();
let fails = 0;
const say = (m) => console.log(m);
const ok = (cond, good, bad) => { if (cond) say('PASS: ' + good); else { say('FAIL: ' + bad); fails++; } };

function start(dir) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PAGE_DIR: dir, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => resolve({ child, port: 0, out, err }), 8000);
    child.stdout.on('data', (d) => {
      out += d;
      const m = /on http:\/\/127\.0\.0\.1:(\d+)/.exec(out);
      if (m) { clearTimeout(timer); resolve({ child, port: Number(m[1]), out, err }); }
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', () => { clearTimeout(timer); resolve({ child, port: 0, out, err }); });
  });
}

function get(port, p) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
  });
}

const work = mkdtempSync(path.join(tmpdir(), 'pagesrv-'));
const page = path.join(work, 'page');
mkdirSync(path.join(page, 'assets'), { recursive: true });
const index = '<!DOCTYPE html><html><head><link rel=stylesheet href="/assets/app.css"></head><body>hello</body></html>\n';
const css = 'body{color:#030c1b}\n';
const bin = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x10, 0x80]);
writeFileSync(path.join(page, 'index.html'), index);
writeFileSync(path.join(page, 'assets', 'app.css'), css);
writeFileSync(path.join(page, 'assets', 'mark.png'), bin);
writeFileSync(path.join(work, 'secret.txt'), 'not for the page\n');
const sha = (b) => createHash('sha256').update(b).digest('hex');

const run = await start(page);
try {
  ok(run.port > 0, 'the server says which port it is on: ' + JSON.stringify(run.out.trim()), 'no port line was printed; stdout ' + JSON.stringify(run.out) + ' stderr ' + JSON.stringify(run.err));
  if (run.port) {
    const r1 = await get(run.port, '/');
    ok(r1.status === 200 && r1.body.toString() === index, 'GET / answers the page\'s own index.html byte for byte (sha256 ' + sha(r1.body).slice(0, 12) + ')', 'GET / answered ' + r1.status + ' with ' + r1.body.length + ' bytes');
    ok(/text\/html/.test(String(r1.headers['content-type'])), 'the page is served as text/html', 'content-type was ' + JSON.stringify(r1.headers['content-type']));
    const r2 = await get(run.port, '/assets/app.css');
    ok(r2.status === 200 && r2.body.toString() === css && /text\/css/.test(String(r2.headers['content-type'])), 'a stylesheet comes back with its own bytes and type', 'CSS answered ' + r2.status + ' ' + JSON.stringify(r2.headers['content-type']));
    const r3 = await get(run.port, '/assets/mark.png');
    ok(r3.status === 200 && sha(r3.body) === sha(bin), 'a binary comes back byte for byte (sha256 ' + sha(bin).slice(0, 12) + ')', 'the PNG answered ' + r3.status + ' with a different digest');
    const r4 = await get(run.port, '/nope.js');
    ok(r4.status === 404, 'a file that is not there is a 404, not an empty 200', 'a missing file answered ' + r4.status);
    const r5 = await get(run.port, '/../secret.txt');
    ok(r5.status === 403 || r5.status === 404, 'a path that climbs out of the page directory is refused (' + r5.status + ')', 'a traversal answered ' + r5.status + ' with ' + r5.body.length + ' bytes');
    ok(!r5.body.toString().includes('not for the page'), 'and the file outside the page was not served', 'the traversal served a file from outside the page');
  }
} finally { try { run.child.kill(); } catch {} }

/* THE TWO REFUSALS. A server that starts on a directory with no page is the defect this file exists to prevent. */
const empty = path.join(work, 'empty'); mkdirSync(empty, { recursive: true });
const rEmpty = await start(empty);
ok(rEmpty.port === 0, 'an empty directory does not start a server', 'an empty directory produced a listening server on port ' + rEmpty.port);
ok(/carries no index\.html/.test(rEmpty.err) || /carries no index\.html/.test(rEmpty.out), 'and it says why: ' + JSON.stringify((rEmpty.err || rEmpty.out).trim().slice(0, 140)), 'the refusal did not name the missing index.html: ' + JSON.stringify(rEmpty.err || rEmpty.out));

const noIndex = path.join(work, 'noindex'); mkdirSync(noIndex, { recursive: true }); writeFileSync(path.join(noIndex, 'other.txt'), 'x');
const rNo = await start(noIndex);
ok(rNo.port === 0, 'a directory with files but no index.html does not start either', 'a directory without index.html produced a listening server');

const missing = path.join(work, 'not-here');
const rMissing = await start(missing);
ok(rMissing.port === 0 && /is not there/.test(rMissing.err || rMissing.out), 'a directory that does not exist is named as such rather than started', 'a missing directory was not refused in words: ' + JSON.stringify(rMissing.err || rMissing.out));

rmSync(work, { recursive: true, force: true });
say(fails ? 'FAIL: ' + fails + ' case(s)' : 'page-server: serves the page\'s own bytes over loopback, and refuses a directory that has no page to serve');
process.exit(fails ? 1 : 0);
