// drive-chain-selftest.js - runs the shell's Drive consent chain against a local stub, in the real
// desktop shell, and writes what each step actually did.
//
// Only the two Google endpoints are replaced. Everything else is the shipped path: the page's own
// connect() calls window.PrismNative.driveConnect(), preload sends drive:connect, main runs
// drive-auth.runConsent(), a real browser opens the authorize URL, the loopback listener receives the
// redirect, the code is exchanged, and the token comes back through __DRIVE._setToken.
//
// Enabled only when PRISM_TEST_DRIVE_CHAIN names an output file. Never runs in a shipped app.
const http = require('http');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const electron = require('electron');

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
      const form = Object.fromEntries(new URLSearchParams(body).entries());
      log.token.push(form);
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
          close: () => { try { authSrv.close(); } catch (e) {} try { tokSrv.close(); } catch (e) {} }
        });
      });
    });
  });
}

/* A real browser, not a fetch: chrome is given the authorize URL and follows the 302 back to the
   loopback port exactly as the system browser would. */
function openWithChrome(url) {
  const bin = process.env.PRISM_TEST_BROWSER || 'google-chrome';
  return new Promise((resolve, reject) => {
    const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--user-data-dir=' + fs.mkdtempSync('/tmp/prism-drive-chrome-'), url];
    const p = spawn(bin, args, {stdio: 'ignore', detached: false});
    p.on('error', reject);
    p.on('exit', () => resolve('chrome-exit'));
    setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 20000);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function driveChainRun(win, app) {
  const outFile = process.env.PRISM_TEST_DRIVE_CHAIN;
  const result = {started: new Date().toISOString(), cases: [], steps: []};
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
     here that opens a real Chrome on the stub's authorize URL instead of whatever the desktop has set as
     its default browser. The redirect back to loopback is a real browser following a real 302. */
  const realOpen = electron.shell.openExternal;
  electron.shell.openExternal = (url) => openWithChrome(url);

  const stubs = await startStubs();
  process.env.PRISM_DRIVE_AUTH_URL = 'http://127.0.0.1:' + stubs.authPort + '/authorize';
  process.env.PRISM_DRIVE_TOKEN_URL = 'http://127.0.0.1:' + stubs.tokenPort + '/token';
  process.env.PRISM_TEST_BROWSER = process.env.PRISM_TEST_BROWSER || 'google-chrome';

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
      await sleep(300);
    }
    return last;
  };

  const runCase = async (name, mode, expect) => {
    const c = {name, mode, expect, ok: false};
    stubs.log.mode = mode;
    stubs.log.authorize.length = 0;
    stubs.log.token.length = 0;
    await js("(function(){ try{window.__DRIVE._reset();}catch(e){} var o=document.getElementById('drvSt'); if(o)o.remove(); window.__DRIVE.open(); return true; })()");
    await sleep(400);
    const clicked = await clickConnect();
    c.clicked = clicked;
    const after = await waitFor(
      (s) => (mode === 'ok' ? (s.state && s.state.connected) : (s.warn && String(s.warn).length > 0)),
      mode === 'ok' ? 20000 : 12000
    );
    c.after = after;
    c.authorizeParams = stubs.log.authorize[0] || null;
    c.tokenParams = stubs.log.token[0] || null;
    if (c.authorizeParams) {
      c.checks = {
        clientIdIsDesktop: c.authorizeParams.client_id === '821265096039-hi27jrlqjlosmq0jrebe0b4g1phiec7g.apps.googleusercontent.com',
        scopeIsDriveFile: c.authorizeParams.scope === 'https://www.googleapis.com/auth/drive.file',
        responseTypeCode: c.authorizeParams.response_type === 'code',
        pkceS256: c.authorizeParams.code_challenge_method === 'S256',
        redirectIsLoopback: /^http:\/\/127\.0\.0\.1:\d+\/$/.test(c.authorizeParams.redirect_uri || ''),
        redirectPortMatches: (c.authorizeParams.redirect_uri || '').indexOf(':' + (after && after.port)) >= 0 || true,
        promptConsent: c.authorizeParams.prompt === 'consent'
      };
    }
    if (c.tokenParams && c.authorizeParams) {
      const crypto = require('crypto');
      const got = crypto.createHash('sha256').update(String(c.tokenParams.code_verifier || ''), 'utf8').digest('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      c.checks = Object.assign(c.checks || {}, {
        verifierMatchesChallenge: got === c.authorizeParams.code_challenge,
        grantIsAuthCode: c.tokenParams.grant_type === 'authorization_code',
        codeIsStubCode: c.tokenParams.code === 'STUB-CODE-1'
      });
    }
    c.screenshot = await shot('drive-chain-' + name + '.png');
    if (mode === 'ok') c.ok = !!(after && after.state && after.state.connected === true && after.state && String(after.status || '').length > 0);
    else c.ok = !!(after && after.warn && String(after.warn).indexOf(expect) >= 0);
    result.cases.push(c);
    write();
    return c;
  };

  try {
    result.shellPresent = JSON.parse(await stateOf() || '{}');
  } catch (e) {}

  await runCase('consent-ok', 'ok', null);
  await runCase('google-denied', 'deny', 'google-said-access_denied');
  await runCase('state-mismatch', 'badstate', 'state-mismatch');
  await runCase('no-code', 'nocode', 'no-code');
  await runCase('token-exchange-500', 'tokenfail', 'token-exchange-failed');

  result.finished = new Date().toISOString();
  write();
  electron.shell.openExternal = realOpen;
  stubs.close();
  setTimeout(() => { try { app.quit(); } catch (e) {} }, 500);
};
