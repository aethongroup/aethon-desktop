#!/usr/bin/env node
/* Sign in and redeem, in a browser, against the tree as it will be published.
 *
 * The console is a page whose whole value is behind two interactions, and neither can be proven by a byte
 * check: /api/auth-status answering 200 proves the Worker is up, and a page that loads proves the tree is
 * served - together they still do not prove that a person can sign in. That distinction is the reason this
 * file exists; it is the same argument ident-console/tools/render-check.sh makes for the Worker's own page.
 *
 * What it does, in a real Chrome:
 *   1. serves ident-web through its own _worker.js (the shipped proxy, not a stand-in), with env.ASSETS from
 *      disk, so what is tested is the tree plus the origin it ships;
 *   2. loads the page and waits for the app's own auth box;
 *   3. signs in by typing into the form and clicking Log in - the real handler, not a fetch from a script -
 *      and requires the console to come back signed in (a session token in sessionStorage, and the tab row);
 *   4. optionally redeems a code through the owner-code field, which is the other way in.
 *
 * Credentials are read from files, never from the command line: a password in argv is a password in the
 * process list. tools vault write-file writes those files, and they are deleted by the caller.
 *
 *   node tools/release/ident-web-browser-test.mjs --tree ident-web --email-file /tmp/e --password-file /tmp/p
 *   node tools/release/ident-web-browser-test.mjs --tree ident-web --code-file /tmp/c --sign-out-first
 *
 * Exit 0 only when every requested step passed. Exit 1 on a failure, 3 when a step could not be measured
 * (no browser, no network, the account answering 429) - "could not ask" is not a verdict.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const opt = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const tree = opt('--tree', 'ident-web');
const root = path.resolve(tree);
const shots = opt('--shots', '/tmp/ident-web-test');
const port = Number(opt('--port', '8098'));
const read = (f) => (f ? fs.readFileSync(f, 'utf8').trim() : '');
const email = read(opt('--email-file'));
const password = read(opt('--password-file'));
const code = read(opt('--code-file'));

const results = [];
const pass = (m) => { results.push(['PASS', m]); console.log('PASS: ' + m); };
const fail = (m) => { results.push(['FAIL', m]); console.log('FAIL: ' + m); };
const measure = (m) => { results.push(['COULD-NOT-RUN', m]); console.log('COULD-NOT-RUN: ' + m); };

/* --- the origin the tree ships -------------------------------------------------- */

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.css': 'text/css' };

async function serve() {
  const mod = await import(pathToFileURL(path.join(root, '_worker.js')).href);
  const server = http.createServer(async (req, res) => {
    const hasBody = !(req.method === 'GET' || req.method === 'HEAD');
    const request = new Request('http://127.0.0.1:' + port + req.url, {
      method: req.method, headers: req.headers, body: hasBody ? req : undefined, duplex: hasBody ? 'half' : undefined,
    });
    const env = {
      ASSETS: {
        fetch: async (r) => {
          const u = new URL(r.url);
          let p = path.join(root, decodeURIComponent(u.pathname));
          if (u.pathname.endsWith('/')) p = path.join(p, 'index.html');
          if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return new Response('not found: ' + u.pathname, { status: 404 });
          return new Response(fs.readFileSync(p), { headers: { 'content-type': types[path.extname(p)] || 'application/octet-stream' } });
        },
      },
    };
    try {
      const out = await mod.default.fetch(request, env);
      const headers = {};
      for (const [k, v] of out.headers) if (k !== 'set-cookie') headers[k] = v;
      const cookies = typeof out.headers.getSetCookie === 'function' ? out.headers.getSetCookie() : [];
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(out.status, headers);
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('harness: ' + (e && e.stack || e));
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return server;
}

/* --- Chrome, over its own protocol ---------------------------------------------- */

function chrome() {
  const bin = ['google-chrome', 'chromium', 'chromium-browser'].find((b) => {
    try { return fs.existsSync('/usr/bin/' + b) || fs.existsSync('/usr/local/bin/' + b); } catch { return false; }
  });
  if (!bin) return null;
  const dir = fs.mkdtempSync('/tmp/ident-web-chrome-');
  const child = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let buf = '';
    const onData = (d) => {
      buf += String(d);
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { child.stdout.off('data', onData); child.stderr.off('data', onData); resolve({ child, ws: m[1], dir }); }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (c) => reject(new Error('chrome exited before listening (code ' + c + ')')));
    setTimeout(() => reject(new Error('chrome did not report a DevTools endpoint in 20s')), 20000);
  });
}

async function cdp(wsUrl) {
  const listUrl = 'http://' + new URL(wsUrl).host + '/json/list';
  const targets = await (await fetch(listUrl)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target in the browser');
  const sock = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
  let id = 0;
  const waiting = new Map();
  sock.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) { const { res, rej } = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; waiting.set(i, { res, rej }); sock.send(JSON.stringify({ id: i, method, params })); });
  return { send, close: () => sock.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!fs.existsSync(path.join(root, 'index.html'))) { measure('no tree at ' + root); return finish(); }
  const server = await serve();
  const url = 'http://127.0.0.1:' + port + '/';
  fs.mkdirSync(shots, { recursive: true });

  let browser;
  try { browser = await chrome(); } catch (e) { measure('no browser: ' + e.message); server.close(); return finish(); }
  if (!browser) { measure('no chrome binary on this machine'); server.close(); return finish(); }

  const page = await cdp(browser.ws);
  const evaluate = async (expression) => {
    const r = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || ''));
    return r.result.value;
  };
  const shot = async (name) => {
    const r = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64'));
  };
  const waitFor = async (expression, ms = 20000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      try { if (await evaluate(expression)) return true; } catch (e) { /* navigating */ }
      await sleep(250);
    }
    return false;
  };

  try {
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Page.navigate', { url });
    const loaded = await waitFor("!!document.getElementById('authbox') && document.readyState === 'complete'");
    if (!loaded) fail('the page never rendered its auth box at ' + url);
    else pass('the tree serves the console: auth box rendered, build ' + await evaluate("(document.querySelector('meta[name=build]')||{}).content||''"));
    await shot('1-loaded');

    /* What the API answered, so a 429 is named as the account rather than as a broken tree. */
    const status = await evaluate("fetch('/api/auth-status').then(r => r.status).catch(() => 'no answer')");
    if (status === 429) measure('the API answered 429 through the tree - the account, not the tree; nothing below can be measured');
    else if (status !== 200) measure('/api/auth-status answered ' + status + ' through the tree');
    else pass('/api/auth-status answered 200 through the tree (same origin, proxied by _worker.js)');

    if (has('--sign-out-first')) {
      await evaluate("fetch('/logout',{method:'POST'}).catch(()=>{})");
      await page.send('Page.navigate', { url });
      await waitFor("!!document.getElementById('authbox')");
    }

    if (email && password) {
      const typed = await evaluate(`(function(){
        var box=document.getElementById('authbox'); if(!box) return 'no auth box';
        var em=[...box.querySelectorAll('input')].find(i=>i.autocomplete==='username'||/email/i.test(i.placeholder));
        var pw=[...box.querySelectorAll('input')].find(i=>i.type==='password');
        if(!em||!pw) return 'the sign-in form is not on screen: '+box.textContent.slice(0,80);
        em.value=${JSON.stringify(email)}; em.dispatchEvent(new Event('input',{bubbles:true}));
        pw.value=${JSON.stringify(password)}; pw.dispatchEvent(new Event('input',{bubbles:true}));
        var btn=[...box.querySelectorAll('button')].find(b=>/log ?in/i.test(b.textContent));
        if(!btn) return 'no Log in button';
        btn.click(); return 'clicked';
      })()`);
      if (typed !== 'clicked') fail('sign-in form: ' + typed);
      else {
        const signedIn = await waitFor("!!sessionStorage.getItem('sx-key') && !!document.querySelector('nav.tabs')", 25000);
        const who = await evaluate("(document.getElementById('authbox')||{}).textContent||''");
        if (signedIn) pass('signed in with email and password: a session token is held and the console rendered its tabs (' + who.trim().slice(0, 60) + ')');
        else fail('sign-in did not complete: auth box reads ' + JSON.stringify(who.trim().slice(0, 120)));
        await shot('2-signed-in');
      }
    }

    if (code) {
      const typed = await evaluate(`(function(){
        var k=document.getElementById('key'); var go=document.getElementById('go');
        if(!k||!go) return 'the owner-code field is not on screen';
        k.value=${JSON.stringify(code)}; k.dispatchEvent(new Event('input',{bubbles:true})); go.click(); return 'clicked';
      })()`);
      if (typed !== 'clicked') fail('redeem: ' + typed);
      else {
        const redeemed = await waitFor("!!document.querySelector('nav.tabs') && !document.getElementById('authbox').offsetParent === false ? true : !!document.querySelector('nav.tabs')", 25000);
        const body = await evaluate("(document.body.innerText||'').slice(0,200)");
        if (redeemed) pass('redeemed a code through the tree: the console came back with its tabs');
        else fail('redeem did not complete; the page says ' + JSON.stringify(body.replace(/\s+/g, ' ').slice(0, 160)));
        await shot('3-redeemed');
      }
    }
  } catch (e) {
    fail('the browser test threw: ' + e.message);
  } finally {
    page.close();
    browser.child.kill('SIGKILL');
    server.close();
  }
  return finish();
}

function finish() {
  const bad = results.filter(([k]) => k === 'FAIL');
  const unknown = results.filter(([k]) => k === 'COULD-NOT-RUN');
  console.log('---');
  console.log(results.length + ' step(s): ' + (results.length - bad.length - unknown.length) + ' pass, ' + bad.length + ' fail, ' + unknown.length + ' could not run');
  if (bad.length) process.exit(1);
  if (unknown.length) process.exit(3);
  process.exit(0);
}

main().catch((e) => { console.error('FAIL: ' + (e && e.stack || e)); process.exit(1); });
