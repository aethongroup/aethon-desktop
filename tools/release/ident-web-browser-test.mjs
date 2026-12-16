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
// A reported path is not a credential (2026-12-16, tools/release/gate-lessons.md). vault write-file
// returns the path whether or not a file is behind it, and a zero-byte file reaches the login handler as
// an empty password - which answers "invalid credentials" for a reason that is not the account. Both are
// "could not ask", so they stop here with the file named, rather than being reported as a failed sign-in.
const read = (flag, f) => {
  if (!f) return '';
  let st = null;
  try { st = fs.statSync(f); } catch { st = null; }
  if (st === null) {
    console.error(`COULD-NOT-RUN: ${flag} ${f} does not exist, so nothing was measured. A missing credential file is not a rejected password.`);
    process.exit(3);
  }
  if (st.size === 0) {
    console.error(`COULD-NOT-RUN: ${flag} ${f} is empty, so nothing was measured. An empty credential file is a sandbox restart or a write that did not land, not a rejected password.`);
    process.exit(3);
  }
  return fs.readFileSync(f, 'utf8').trim();
};
const email = read('--email-file', opt('--email-file'));
const password = read('--password-file', opt('--password-file'));
const code = read('--code-file', opt('--code-file'));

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
  /* --url tests a tree that is already served somewhere (the Pages deployment), which is the only way to
   * prove the thing a person actually opens: the local harness proves the tree, the served URL proves the
   * deployment, and they are not the same claim. */
  const remote = opt('--url');
  let server = null;
  if (!remote) {
    if (!fs.existsSync(path.join(root, 'index.html'))) { measure('no tree at ' + root); return finish(); }
    server = await serve();
  }
  const url = remote || ('http://127.0.0.1:' + port + '/');
  fs.mkdirSync(shots, { recursive: true });

  let browser;
  try { browser = await chrome(); } catch (e) { measure('no browser: ' + e.message); if (server) server.close(); return finish(); }
  if (!browser) { measure('no chrome binary on this machine'); if (server) server.close(); return finish(); }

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
    /* A phone, because that is where the user opens it: a desktop window hides a layout that only breaks at
     * 390 wide, and "it loaded on my laptop" is not the claim being made. */
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await page.send('Page.navigate', { url });
    const loaded = await waitFor("!!document.getElementById('authbox') && document.readyState === 'complete'");
    if (!loaded) fail('the page never rendered its auth box at ' + url);
    else pass('the tree serves the console: auth box rendered, build ' + await evaluate("(document.querySelector('meta[name=build]')||{}).content||''"));
    await shot('1-loaded');

    /* What a person actually sees, as opposed to what is in the DOM. The console shows a splash while it
     * boots; a DOM that holds an auth box behind a splash is a page that loads, not a console someone can
     * use, and the difference is the whole point of this file. */
    /* The splash is up while the app boots, so the visibility question is asked of the app, not of the
     * instant: this waits for the cover to clear (or for the auth box to be visible through it) before it
     * grades anything. Measured 2026-12-14: asked immediately, the served tree read "in the DOM but not on
     * screen" and then signed in perfectly - a timing artefact dressed as a verdict. */
    await waitFor(`(function(){
      var box=document.getElementById('authbox');
      if (box && box.offsetParent!==null && getComputedStyle(box).display!=='none') return true;
      var cover=[...document.body.querySelectorAll('div,section')].filter(function(e){
        var r=e.getBoundingClientRect(), s=getComputedStyle(e);
        return r.width>=innerWidth*0.9 && r.height>=innerHeight*0.9 && s.position==='fixed' && s.display!=='none' && Number(s.opacity)!==0;
      });
      return cover.length===0;
    })()`, 20000);
    const visible = await evaluate(`(function(){
      var box=document.getElementById('authbox');
      var shown=!!box && box.offsetParent!==null && getComputedStyle(box).display!=='none';
      var covering=[...document.body.querySelectorAll('div,section')].filter(function(e){
        var r=e.getBoundingClientRect(), s=getComputedStyle(e);
        return r.width>=innerWidth*0.9 && r.height>=innerHeight*0.9 && s.position==='fixed' && s.display!=='none' && Number(s.opacity)!==0;
      }).map(function(e){return e.id||e.className||e.tagName});
      return {box: shown, covering: covering, text: (document.body.innerText||'').replace(/\s+/g,' ').slice(0,120)};
    })()`);
    if (visible.box) pass('the auth box is on screen at 390x844 (' + JSON.stringify(visible.text.slice(0, 60)) + ')');
    else measure('the auth box is in the DOM but not on screen at 390x844; a full-viewport layer is ' + JSON.stringify(visible.covering) + ' and the page reads ' + JSON.stringify(visible.text));

    /* What the API answered, so a 429 is named as the account rather than as a broken tree. */
    const status = await evaluate("fetch('/api/auth-status').then(r => r.status).catch(() => 'no answer')");
    if (status === 429) measure('the API answered 429 through the tree - the account, not the tree; nothing below can be measured');
    else if (status !== 200) measure('/api/auth-status answered ' + status + ' through the tree');
    else pass('/api/auth-status answered 200 through the tree (same origin, proxied by _worker.js)');

    /* The console greets a first visit with a welcome layer over the app (language picker, Install app). A
     * test that stops there would report the auth box "in the DOM but not on screen" and prove nothing, so
     * the welcome is dismissed the way a person dismisses it - by pressing its own continue button. Only a
     * button whose text says continue/skip/start is pressed: a welcome that offers something else is
     * reported rather than clicked, because a test that presses unknown buttons is a test that changes what
     * it measures. */
    const welcomed = await evaluate(`(function(){
      var cover=[...document.body.querySelectorAll('div,section')].filter(function(e){
        var r=e.getBoundingClientRect(), s=getComputedStyle(e);
        return r.width>=innerWidth*0.9 && r.height>=innerHeight*0.9 && s.position==='fixed' && s.display!=='none' && Number(s.opacity)!==0;
      });
      if(!cover.length) return 'no welcome layer';
      var btns=[...cover[0].querySelectorAll('button,a')].map(function(b){return b.textContent.trim()});
      var go=[...cover[0].querySelectorAll('button,a')].find(function(b){return /^(continue|skip|start|get started|next|ابدأ|متابعة|تخطي)$/i.test(b.textContent.trim())});
      if(!go) return 'welcome layer offers ' + JSON.stringify(btns.slice(0,8)) + ' - nothing that means continue, so nothing was pressed';
      go.click(); return 'pressed ' + JSON.stringify(go.textContent.trim());
    })()`);
    console.log('note: welcome layer: ' + welcomed);
    if (/^pressed/.test(welcomed)) await waitFor("(function(){var b=document.getElementById('authbox');return !!b && b.offsetParent!==null})()", 10000);

    if (has('--sign-out-first')) {
      await evaluate("fetch('/logout',{method:'POST'}).catch(()=>{})");
      await evaluate("try{sessionStorage.removeItem('sx-key')}catch(e){}");
      await page.send('Page.navigate', { url });
      /* Wait for the form itself, not for the box that holds it: the box exists before the app has drawn
       * the inputs into it, and a test that types into a box with no inputs fails for a reason that is not
       * the tree's. */
      const formBack = await waitFor("!!document.querySelector('#authbox input[type=password]')", 25000);
      if (!formBack) measure('after signing out the sign-in form did not come back within 25s');
    }

    if (has('--signup')) {
      /* A throwaway account, created through the console's own form, because a sign-in proven with a
       * credential nobody can obtain proves nothing. The email and the password are the caller's, never
       * printed: a password in a log is a password. */
      const opened = await evaluate(`(function(){
        var box=document.getElementById('authbox'); if(!box) return 'no auth box';
        var b=[...box.querySelectorAll('button')].find(x=>/create account|sign up/i.test(x.textContent));
        if(!b) return 'the sign-up button is not on screen: '+box.textContent.slice(0,90);
        b.click(); return 'clicked '+b.textContent.trim();
      })()`);
      console.log('note: sign-up: ' + opened);
      const filled = await waitFor("!!document.querySelector('#authbox input[type=password]')", 10000)
        && await evaluate(`(function(){
          var box=document.getElementById('authbox');
          var inputs=[...box.querySelectorAll('input')];
          var em=inputs.find(i=>i.autocomplete==='username'||/email/i.test(i.placeholder));
          var pw=inputs.find(i=>i.type==='password');
          var nm=inputs.find(i=>/name/i.test(i.placeholder||''));
          if(!em||!pw||!nm) return 'the sign-up form is not on screen';
          nm.value=${JSON.stringify(opt('--name', 'IDENT web QA'))}; nm.dispatchEvent(new Event('input',{bubbles:true}));
          em.value=${JSON.stringify(email)}; em.dispatchEvent(new Event('input',{bubbles:true}));
          pw.value=${JSON.stringify(password)}; pw.dispatchEvent(new Event('input',{bubbles:true}));
          var go=[...box.querySelectorAll('button')].find(b=>/^sign up$/i.test(b.textContent.trim()));
          if(!go) return 'no Sign up button';
          go.click(); return 'submitted';
        })()`);
      if (filled !== 'submitted') fail('sign-up: ' + filled);
      else {
        const created = await waitFor("!!sessionStorage.getItem('sx-key')", 25000);
        if (created) pass('created a throwaway account through the console form and it came back signed in');
        else {
          const body = await evaluate("(document.body.innerText||'').replace(/\\s+/g,' ').slice(0,200)");
          fail('sign-up did not complete; the page says ' + JSON.stringify(body));
        }
        await shot('0-signed-up');
      }
    }

    if (email && password && !has('--signup-only')) {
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
        /* The app reloads after a sign-in and shows its splash while it boots, so a screenshot taken at the
         * instant the token appears is a picture of the logo. Wait for the splash to clear before claiming
         * what a person sees: a screenshot of a splash proves the page loads, which is the thing this test
         * exists to distinguish from a console someone can use. */
        const booted = await waitFor(`(function(){
          var cover=[...document.body.querySelectorAll('div,section')].filter(function(e){
            var r=e.getBoundingClientRect(), s=getComputedStyle(e);
            return r.width>=innerWidth*0.9 && r.height>=innerHeight*0.9 && s.position==='fixed' && s.display!=='none' && Number(s.opacity)!==0;
          });
          return cover.length===0 && document.body.innerText.trim().length>0;
        })()`, 25000);
        if (booted) pass('the console came up after sign-in: the splash cleared and the app is on screen');
        else measure('the splash did not clear within 25s of signing in, so what a person sees after signing in is the IDENT mark and nothing else');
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
    if (server) server.close();
  }
  return finish();
}

/* The verdict, as a value rather than three process.exit calls, so a case can fire it. A run that saw a
   FAIL is 1; a run whose only problem is that something could not be measured is 3; a clean run is 0. The
   order matters: one measured failure outranks any number of unmeasured steps, because a measured failure
   is a finding and an unmeasured step is only a gap. */
export function verdictOf(rows) {
  const bad = rows.filter(([k]) => k === 'FAIL');
  const unknown = rows.filter(([k]) => k === 'COULD-NOT-RUN');
  if (bad.length) return 1;
  if (unknown.length) return 3;
  return 0;
}

function finish() {
  const bad = results.filter(([k]) => k === 'FAIL');
  const unknown = results.filter(([k]) => k === 'COULD-NOT-RUN');
  console.log('---');
  console.log(results.length + ' step(s): ' + (results.length - bad.length - unknown.length) + ' pass, ' + bad.length + ' fail, ' + unknown.length + ' could not run');
  process.exit(verdictOf(results));
}

/* This file had no self-test at all, which the coverage lint named: three refusals and no case that made any
   of them fire. The cases below are the verdict itself - the part that decides whether a run of this browser
   check is a pass, a finding or a gap. The browser work above cannot be fixtured without a browser, and
   pretending otherwise would be a case that proves nothing; what can be proved is that the thing which turns
   results into an exit code is not always saying "fine". */
if (process.argv.includes('--self-test')) {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.log('FAIL: ' + what); process.exitCode = 1; } else { console.log('  ok ' + what); n++; } };
  ok(verdictOf([['PASS', 'a'], ['PASS', 'b']]) === 0, 'a run whose every step passed is a pass');
  ok(verdictOf([['PASS', 'a'], ['COULD-NOT-RUN', 'b']]) === 3, 'a run with an unmeasured step is COULD-NOT-RUN, not a pass');
  ok(verdictOf([['PASS', 'a'], ['COULD-NOT-RUN', 'b'], ['FAIL', 'c']]) === 1, 'a run with a measured failure is a failure, whatever else could not be measured');
  ok(verdictOf([]) === 0, 'no steps at all is a pass by this rule, which is why the caller has to say what it ran');
  console.log('\nself-test: ' + n + ' case(s) passed');
  process.exit(process.exitCode || 0);
}

main().catch((e) => { console.error('FAIL: ' + (e && e.stack || e)); process.exit(1); });
