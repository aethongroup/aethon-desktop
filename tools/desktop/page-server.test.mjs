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
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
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

/* The same launch with the port named, which is how the shell starts it: the product's config carries the number. */
function startNamed(dir, port) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SERVER], { env: { ...process.env, PAGE_DIR: dir, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => resolve({ child, port: 0, out, err }), 12000);
    child.stdout.on('data', (d) => {
      out += d;
      const m = /on http:\/\/127\.0\.0\.1:(\d+)/.exec(out);
      if (m) { clearTimeout(timer); resolve({ child, port: Number(m[1]), out, err }); }
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', () => { clearTimeout(timer); resolve({ child, port: 0, out, err }); });
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const p = srv.address().port; srv.close(() => resolve(p)); });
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

/* THE PORT IS THE ORIGIN, AND THE ORIGIN IS WHERE THE PERSON'S SIGN-IN LIVES. localStorage is keyed by origin, so two
   launches must be one origin and a taken port must be refused rather than replaced. This is the case worth more than
   the serve cases: those prove the page arrives, these prove the person is still the same person. */
const namedPort = await freePort();
const first = await startNamed(page, namedPort);
ok(first.port === namedPort, 'a named port is the port it listens on (' + namedPort + ')', 'the server was given port ' + namedPort + ' and reported ' + first.port + '; stderr ' + JSON.stringify(first.err.trim().slice(0, 200)));
try { first.child.kill(); } catch {}
await new Promise((r) => setTimeout(r, 300));
const second = await startNamed(page, namedPort);
ok(second.port === namedPort, 'and the second launch is the same origin, not a new one', 'the second launch moved to port ' + second.port + ' instead of ' + namedPort + ', so everything the page stored under the first is gone');

/* A TAKEN PORT IS REFUSED, NOT RE-ROUTED. A different port is not a fallback; it is a new empty account. The second
   launch is stopped first: the holder has to be the only thing on that number, or this case would be measuring our
   own server and calling it the obstruction. */
try { second.child.kill(); } catch {}
await new Promise((r) => setTimeout(r, 400));
const holder = net.createServer();
await new Promise((resolve, reject) => { holder.once('error', reject); holder.listen(namedPort, '127.0.0.1', resolve); });
const blocked = await startNamed(page, namedPort);
try { holder.close(); } catch {}
ok(blocked.port === 0, 'a port that is already taken does not produce a server on some other port', 'a taken port produced a listening server on port ' + blocked.port);
ok(/is not a fallback/.test(blocked.err + blocked.out), 'and the refusal says why in words: ' + JSON.stringify((blocked.err || blocked.out).trim().split('\n').pop().slice(0, 120)), 'the taken-port refusal did not explain itself: ' + JSON.stringify((blocked.err || blocked.out).trim().slice(0, 200)));
await new Promise((r) => setTimeout(r, 300));

/* THE STORED VALUE SURVIVES THE SECOND LAUNCH, which is the whole claim. A real Chromium, a real persistent profile,
   two servers, and one localStorage value that has to still be there - the same shape as the complaint: sign in, close,
   open again. It needs puppeteer-core and a browser; without either it says COULD-NOT-RUN and the run has no verdict,
   because a storage proof that never opened a browser is a comment. */
let storageVerdict = 0;
{
  const req = createRequire(import.meta.url);
  let puppeteer = null;
  try { puppeteer = req('puppeteer-core'); } catch (_) {}
  const CHROME = process.env.CHROME_PATH || (() => { try { return execFileSync('bash', ['-lc', 'command -v google-chrome || command -v chromium'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
  if (!puppeteer || !CHROME) {
    say('COULD-NOT-RUN: ' + (!puppeteer ? 'puppeteer-core is not installed' : 'no chrome binary was found') + ', so the stored-value case never opened a browser');
    storageVerdict = 3;
  } else {
    const profile = mkdtempSync(path.join(tmpdir(), 'pagesrv-profile-'));
    const launch = () => puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: profile, args: ['--no-sandbox'] });
    const srvA = await startNamed(page, namedPort);
    let readBack = null;
    try {
      const b1 = await launch();
      const p1 = await b1.newPage();
      await p1.goto('http://127.0.0.1:' + namedPort + '/', { waitUntil: 'load', timeout: 20000 });
      await p1.evaluate(() => localStorage.setItem('ah.token', 'tok-survives'));
      await b1.close();
    } finally { try { srvA.child.kill(); } catch {} }
    await new Promise((r) => setTimeout(r, 500));
    const srvB = await startNamed(page, namedPort);
    try {
      const b2 = await launch();
      const p2 = await b2.newPage();
      await p2.goto('http://127.0.0.1:' + namedPort + '/', { waitUntil: 'load', timeout: 20000 });
      readBack = await p2.evaluate(() => localStorage.getItem('ah.token'));
      await b2.close();
    } finally { try { srvB.child.kill(); } catch {} }
    ok(readBack === 'tok-survives', 'the value the page stored is still there after the app is closed and opened again (origin http://127.0.0.1:' + namedPort + ')', 'the second launch read ' + JSON.stringify(readBack) + ' instead of the stored token, which is the sign-in-at-every-launch defect');
    rmSync(profile, { recursive: true, force: true });
  }
}

rmSync(work, { recursive: true, force: true });
say(fails ? 'FAIL: ' + fails + ' case(s)' : 'page-server: serves the page\'s own bytes over loopback, refuses a directory that has no page, and keeps one origin across two launches so the store survives');
process.exit(fails ? 1 : storageVerdict);
