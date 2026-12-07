// drive-chain-selftest.js - runs the shell's Drive consent chain against a local stub, in the real
// desktop shell, and writes what each step actually did.
//
// Only the two Google endpoints are replaced. Everything else is the shipped path: the page's own
// connect() calls window.PrismNative.driveConnect(), preload sends drive:connect, main runs
// drive-auth.runConsent(), a real browser opens the authorize URL, the loopback listener receives the
// redirect, the code is exchanged, and the token comes back through __DRIVE._setToken.
//
// Every case is isolated, because shared state is what made this suite pass by luck:
//   - its own stub authorize and token servers, on their own ports;
//   - its own Chrome, with its own --user-data-dir, awaited to exit before the next case starts;
//   - a wait for any previous consent to finish before the next click, since drive-auth refuses a
//     second run with 'already-running' and that failure looks exactly like a card that rendered.
// A case only counts as passed if its own authorize hit arrived AND the panel reached the expected
// state, so a case that never reached the stub cannot pass on the previous case's card.
//
// Enabled only when PRISM_TEST_DRIVE_CHAIN names an output file. Never runs in a shipped app.
const http = require('http');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const electron = require('electron');
const driveAuth = require('../drive-auth');

function startStubs() {
  const log = {authorize: [], token: [], mode: 'ok'};
  const authSrv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const q = Object.fromEntries(u.searchParams.entries());
    log.authorize.push(q);
    const redirect = q.redirect_uri || '';
    const state = q.state || '';
    const code = 'STUB-CODE-1';
    let loc;
    if (log.mode === 'deny') loc = redirect + '?error=access_denied&state=' + encodeURIComponent(state);
    else if (log.mode === 'badstate') loc = redirect + '?code=' + code + '&state=WRONG-STATE';
    else if (log.mode === 'nocode') loc = redirect + '?state=' + encodeURIComponent(state);
    else loc = redirect + '?code=' + code + '&state=' + encodeURIComponent(state);
    res.writeHead(302, {Location: loc});
    res.end();
  });
  const tokSrv = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      log.token.push(Object.fromEntries(new URLSearchParams(body).entries()));
      if (log.mode === 'tokenfail') { res.writeHead(500, {'Content-Type': 'application/json'}); res.end('{"error":"server_error"}'); return; }
      const out = JSON.stringify({access_token: 'stub-access-token-1', expires_in: 3600, token_type: 'Bearer'});
      res.writeHead(200, {'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out)});
      res.end(out);
    });
  });
  return new Promise((resolve) => {
    authSrv.listen(0, '127.0.0.1', () => {
      tokSrv.listen(0, '127.0.0.1', () => {
        resolve({
          log,
          authPort: authSrv.address().port,
          tokenPort: tokSrv.address().port,
          close: () => new Promise((done) => {
            let n = 2;
            const tick = () => { if (--n === 0) done(); };
            try { authSrv.close(tick); } catch (e) { tick(); }
            try { tokSrv.close(tick); } catch (e) { tick(); }
          })
        });
      });
    });
  });
}

/* A real browser, not a fetch: Chrome is given the authorize URL and follows the 302 back to the
   loopback port exactly as the system browser would. Its own profile per case, and the promise does
   not settle until the process is gone, so no Chrome outlives its case. */
let liveChrome = null;
function openWithChrome(url) {
  const bin = process.env.PRISM_TEST_BROWSER || 'google-chrome';
  const profile = fs.mkdtempSync('/tmp/prism-drive-chrome-');
  return new Promise((resolve, reject) => {
    const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, url];
    const p = spawn(bin, args, {stdio: 'ignore', detached: false});
    liveChrome = {p, profile};
    const kill = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 15000);
    p.on('error', (e) => { clearTimeout(kill); reject(e); });
    p.on('exit', () => {
      clearTimeout(kill);
      try { fs.rmSync(profile, {recursive: true, force: true}); } catch (e) {}
      liveChrome = null;
      resolve('chrome-exit');
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function driveChainRun(win, app) {
  const outFile = process.env.PRISM_TEST_DRIVE_CHAIN;
  const result = {started: new Date().toISOString(), cases: []};
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name) => {
    try {
      const img = await win.webContents.capturePage();
      const p = path.join('/tmp', name);
      fs.writeFileSync(p, img.toPNG());
      return p;
    } catch (e) { return null; }
  };
  const write = () => { try { fs.writeFileSync(outFile, JSON.stringify(result, null, 2)); } catch (e) {} };

  /* Only the launcher is swapped: main.js still calls shell.openExternal(url) exactly as it ships, but
     here that opens a real Chrome on the stub's authorize URL. */
  const realOpen = electron.shell.openExternal;
  electron.shell.openExternal = (url) => openWithChrome(url);

  const openPanel = () => js("(function(){ if(!document.getElementById('drvSt')) window.__DRIVE.open(); return !!document.getElementById('drvSt'); })()");
  const clickConnect = () => js("(function(){var bs=[].slice.call(document.querySelectorAll('#drvSt button'));var b=bs.filter(function(x){return /connect/i.test(x.textContent);})[0];if(!b)return 'no-connect-button: '+bs.map(function(x){return x.textContent;}).join(' | ');b.click();return 'clicked';})()");
  const stateOf = () => js("JSON.stringify({state:window.__DRIVE.state(), shell:window.__DRIVE._shell(), native:!!(window.PrismNative&&window.PrismNative.driveConnect), status:(document.querySelector('#drvSt .state')||{}).textContent, warn:(document.querySelector('#drvSt .warn')||{}).innerText||null})");
  const waitFor = async (pred, ms) => {
    const end = Date.now() + ms;
    let last = null;
    while (Date.now() < end) {
      const raw = await stateOf();
      try { last = JSON.parse(raw); } catch (e) { last = {raw}; }
      if (pred(last)) return last;
      await sleep(250);
    }
    return last;
  };

  try { result.shellPresent = JSON.parse(await stateOf() || '{}'); } catch (e) {}

  const runCase = async (name, mode, expect) => {
    const c = {name, mode, expect, ok: false};

    /* A previous consent must be finished before this case starts: drive-auth answers a second start
       with 'already-running', which renders the same card as a real failure. */
    const idleEnd = Date.now() + 20000;
    while (driveAuth.isRunning() && Date.now() < idleEnd) await sleep(150);
    c.previousStillRunning = driveAuth.isRunning();
    if (liveChrome) { try { liveChrome.p.kill('SIGKILL'); } catch (e) {} await sleep(300); }

    const stubs = await startStubs();
    stubs.log.mode = mode;
    process.env.PRISM_DRIVE_AUTH_URL = 'http://127.0.0.1:' + stubs.authPort + '/authorize';
    process.env.PRISM_DRIVE_TOKEN_URL = 'http://127.0.0.1:' + stubs.tokenPort + '/token';
    c.stubPorts = [stubs.authPort, stubs.tokenPort];

    await js("(function(){ try{window.__DRIVE._reset();}catch(e){} var o=document.getElementById('drvSt'); if(o)o.remove(); window.__DRIVE.open(); return true; })()");
    await sleep(400);
    c.clicked = await clickConnect();
    const after = await waitFor(
      (s) => (mode === 'ok' ? (s.state && s.state.connected) : (s.warn && String(s.warn).length > 0)),
      mode === 'ok' ? 20000 : 12000
    );
    c.after = after;
    c.authorizeSeen = stubs.log.authorize.length > 0;
    c.authorizeParams = stubs.log.authorize[0] || null;
    c.tokenParams = stubs.log.token[0] || null;
    if (c.authorizeParams) {
      const crypto = require('crypto');
      const got = crypto.createHash('sha256').update(String((c.tokenParams || {}).code_verifier || ''), 'utf8').digest('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      c.checks = {
        clientIdIsDesktop: c.authorizeParams.client_id === '821265096039-hi27jrlqjlosmq0jrebe0b4g1phiec7g.apps.googleusercontent.com',
        scopeIsDriveFile: c.authorizeParams.scope === 'https://www.googleapis.com/auth/drive.file',
        responseTypeCode: c.authorizeParams.response_type === 'code',
        pkceS256: c.authorizeParams.code_challenge_method === 'S256',
        redirectIsLoopback: /^http:\/\/127\.0\.0\.1:\d+\/$/.test(c.authorizeParams.redirect_uri || ''),
        promptConsent: c.authorizeParams.prompt === 'consent',
        verifierMatchesChallenge: c.tokenParams ? got === c.authorizeParams.code_challenge : null,
        grantIsAuthCode: c.tokenParams ? c.tokenParams.grant_type === 'authorization_code' : null,
        codeIsStubCode: c.tokenParams ? c.tokenParams.code === 'STUB-CODE-1' : null
      };
    }
    c.screenshot = await shot('drive-chain-' + name + '.png');

    if (mode === 'ok') c.ok = !!(c.authorizeSeen && after && after.state && after.state.connected === true);
    else c.ok = !!(c.authorizeSeen && after && after.warn && String(after.warn).indexOf(expect) >= 0);
    result.cases.push(c);
    write();

    /* Teardown before the next case: the stub ports close, and this case's Chrome is gone. */
    if (liveChrome) { try { liveChrome.p.kill('SIGKILL'); } catch (e) {} }
    const goneEnd = Date.now() + 5000;
    while (liveChrome && Date.now() < goneEnd) await sleep(100);
    const settleEnd = Date.now() + 5000;
    while (driveAuth.isRunning() && Date.now() < settleEnd) await sleep(100);
    await stubs.close();
    await sleep(200);
    return c;
  };

  await runCase('consent-ok', 'ok', null);
  await runCase('google-denied', 'deny', 'The connection did not finish. Try again.');
  await runCase('state-mismatch', 'badstate', 'The connection did not finish. Try again.');
  await runCase('no-code', 'nocode', 'The connection did not finish. Try again.');
  await runCase('token-exchange-500', 'tokenfail', 'The connection did not finish. Try again.');

  result.finished = new Date().toISOString();
  write();
  electron.shell.openExternal = realOpen;
  setTimeout(() => { try { app.quit(); } catch (e) {} }, 500);
};
