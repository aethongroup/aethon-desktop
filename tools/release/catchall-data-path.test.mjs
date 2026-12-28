#!/usr/bin/env node
/* A catch-all must be able to tell a miss from a page - proved locally, on every run.
 *
 * The fleet audit (tools/ci/catchall-audit.py) measures what a LIVE host answers. This is the other half: it
 * drives the handler a site actually deploys against two local hosts, one that answers every path with the
 * shell at 200 and one that answers every path with a JSON 404, and requires the handler to treat them
 * differently for a data path and identically for a page path.
 *
 * A handler that passes everything through fails "a missing .json is not the shell". A handler that answers
 * 404 to everything fails "a page route still answers the page". That is what makes this a gate rather than a
 * description: --selftest runs a deliberately naive passthrough handler and must fail it.
 *
 * usage: catchall-data-path.test.mjs [--site datum-tv|ident-web|all] [--selftest]
 * exit:  0 every case held, 1 a case failed, 3 a site's handler could not be loaded
 */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i > -1 ? argv[i + 1] : d; };
const SITE = arg('site', 'all');
const SELFTEST = argv.includes('--selftest');

/* One server per shape. The shell host is the defect: 200 and the site's own page for anything. The json
 * host is the contract: 404 and a document that names the path. The data host serves a real document at
 * /version.json, so the test can prove a genuine asset is not rewritten on the way out. */
function serve(kind) {
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://127.0.0.1').pathname;
    if (kind === 'shell') {
      const body = '<!doctype html><html><body>the shell</body></html>';
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(body);
      return;
    }
    if (kind === 'file') {
      if (p === '/style.css') { res.writeHead(200, { 'content-type': 'text/css; charset=utf-8' }); res.end('body{color:#000}'); return; }
      if (p === '/app.js') { res.writeHead(200, { 'content-type': 'application/javascript' }); res.end('console.log(1)'); return; }
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body>the shell</body></html>');
      return;
    }
    if (kind === 'data' && (p === '/version.json' || p === '/version/web.json')) {
      /* /version/web.json is the identity document a deploy writes as a real file (alroom's is written by
       * .github/workflows/alhayat-handout.yml). The data host serves it so the test can prove a genuine
       * document on that path is passed through rather than rewritten into a 404. */
      const body = JSON.stringify({ version: '9.9.9', commit: '9c030dbb' });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(body);
      return;
    }
    const body = JSON.stringify({ error: 'not found', path: p });
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const base = (s) => 'http://127.0.0.1:' + s.address().port;

/* The handlers under test, loaded from the trees that deploy them. Each returns a function (url, hostBase) ->
 * Response, standing in for Cloudflare's routing: a more specific route wins, so /api/* goes to the api
 * catch-all and everything else to the root one. */
async function loadDatumTv() {
  const root = await import(pathToFileURL(path.join(ROOT, 'datum-tv/functions/[[path]].js')).href);
  const api = await import(pathToFileURL(path.join(ROOT, 'datum-tv/functions/api/[[path]].js')).href);
  return async (p, host) => {
    const request = new Request(host + p);
    const context = { request, next: async () => fetch(host + p) };
    if (p.startsWith('/api/')) return api.onRequest(context);
    return root.onRequest(context);
  };
}

async function loadIdentWeb() {
  const mod = await import(pathToFileURL(path.join(ROOT, 'ident-web/_worker.js')).href);
  return async (p, host) => {
    const request = new Request(host + p);
    const env = {
      ASSETS: { fetch: (r) => fetch(host + new URL(r.url).pathname) },
      IDENT_API_UPSTREAM: host,
    };
    return mod.default.fetch(request, env);
  };
}

async function loadAlroom() {
  const mod = await import(pathToFileURL(path.join(ROOT, 'alhayat-handout/functions/[[path]].js')).href);
  return async (p, host) => {
    const request = new Request(host + p);
    const context = { request, next: async () => fetch(host + p) };
    return mod.onRequest(context);
  };
}

/* A handler that does nothing, kept as the negative case: if the gate cannot fail on this, it is not a gate. */
const passthrough = async (p, host) => fetch(host + p);

const CASES = {
  // [name, path, host, wantStatus, wantType, a passthrough handler must fail this one]
  'datum-tv': [
    ['a missing .json is not the shell', '/nope.json', 'shell', 404, 'application/json', true],
    ['a missing .js is not the shell', '/missing/app.js', 'shell', 404, 'application/json', true],
    ['an unmatched /api route answers JSON', '/api/nope', 'shell', 404, 'application/json', true],
    ['a page route still answers the page', '/pricing', 'shell', 200, 'text/html', false],
    ['the site root still answers the page', '/', 'shell', 200, 'text/html', false],
    ['a real document is not touched', '/version.json', 'data', 200, 'application/json', false],
    ['a JSON 404 stays a JSON 404', '/nope.json', 'json', 404, 'application/json', false],
  ],
  'ident-web': [
    ['a missing .json is not the shell', '/nope.json', 'shell', 404, 'application/json', true],
    ['a missing .js is not the shell', '/missing/app.js', 'shell', 404, 'application/json', true],
    ['a page route still answers the page', '/pricing', 'shell', 200, 'text/html', false],
    ['the site root still answers the page', '/', 'shell', 200, 'text/html', false],
    ['a real document is not touched', '/version.json', 'data', 200, 'application/json', false],
    ['a JSON 404 stays a JSON 404', '/nope.json', 'json', 404, 'application/json', false],
  ],
  'alroom': [
    ['a missing .json is not the shell', '/nope.json', 'shell', 404, 'application/json', true],
    ['a missing .js is not the shell', '/missing/app.js', 'shell', 404, 'application/json', true],
    ['a missing .css is not the shell', '/nope.css', 'shell', 404, 'application/json', true],
    ['a real stylesheet passes through', '/style.css', 'file', 200, 'text/css', false],
    ['a real script passes through', '/app.js', 'file', 200, 'application/javascript', false],
    ['an unmatched /api route answers JSON', '/api/nope', 'shell', 404, 'application/json', true],
    ['a page route still answers the page', '/pricing', 'shell', 200, 'text/html', false],
    ['the site root still answers the page', '/', 'shell', 200, 'text/html', false],
    ['the identity document is not touched', '/version/web.json', 'data', 200, 'application/json', false],
    ['a real document is not touched', '/version.json', 'data', 200, 'application/json', false],
    ['a JSON 404 stays a JSON 404', '/nope.json', 'json', 404, 'application/json', false],
  ],
};

async function run() {
  const shell = await serve('shell');
  const json = await serve('json');
  const data = await serve('data');
  const file = await serve('file');
  const hosts = { shell: base(shell), json: base(json), data: base(data), file: base(file) };
  const sites = SITE === 'all' ? Object.keys(CASES) : [SITE];
  let fails = 0, total = 0, mustFailTotal = 0, mustFailPassed = 0;

  const handlers = SELFTEST ? {} : { 'datum-tv': await loadDatumTv(), 'ident-web': await loadIdentWeb(), 'alroom': await loadAlroom() };
  for (const site of sites) {
    const handler = SELFTEST ? passthrough : handlers[site];
    if (!handler) { console.log('COULD NOT LOAD: ' + site); fails++; continue; }
    for (const [name, p, hostKind, wantStatus, wantType, mustFail] of CASES[site]) {
      total++;
      let gotStatus = 0, gotType = '';
      try {
        const res = await handler(p, hosts[hostKind]);
        gotStatus = res.status;
        gotType = (res.headers.get('content-type') || '').split(';')[0].trim();
      } catch (e) {
        gotType = 'THREW: ' + e.message;
      }
      const ok = gotStatus === wantStatus && gotType === wantType;
      if (!ok) fails++;
      if (mustFail) { mustFailTotal++; if (ok) mustFailPassed++; }
      console.log('%s %s %s %s want %d %s, got %d %s',
        (ok ? 'PASS' : 'FAIL').padEnd(4), site.padEnd(10), name.padEnd(38), p.padEnd(20),
        wantStatus, wantType, gotStatus, gotType || '(none)');
    }
  }
  shell.close(); json.close(); data.close(); file.close();

  /* The gate's own proof: a handler that changes nothing must fail every case that asks it to change
   * something, and must pass the ones that ask it to leave the answer alone. A passthrough that "fails
   * everything" would be just as broken as one that passes everything - it would mean the page routes are
   * being rewritten too, which is the constraint this fix must not break. */
  if (SELFTEST) {
    const ok = mustFailPassed === 0 && fails === mustFailTotal;
    console.log('%s --selftest: a passthrough handler failed %d of %d case(s) it must fail, and %d of %d it must leave alone',
      ok ? 'PASS' : 'FAIL', mustFailTotal - mustFailPassed, mustFailTotal, fails - (mustFailTotal - mustFailPassed), total - mustFailTotal);
    return ok ? 0 : 1;
  }
  console.log('%d/%d case(s) passed', total - fails, total);
  return fails ? 1 : 0;
}

run().then((rc) => process.exit(rc)).catch((e) => { console.log('COULD NOT RUN: ' + e.message); process.exit(3); });
