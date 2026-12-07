// drive-auth.js - Google Drive consent for the desktop shell, the same shape as the Android shell.
//
// Google answers an authorize request from an embedded browser with "disallowed_useragent", so the shell
// does what a desktop app does: it opens the real browser, listens on loopback for the return, exchanges
// the code itself, and hands the page an access token. The page keeps owning the folder, the resumable
// upload and the reconnect state; only the consent step moves out of the page.
//
// The client is the project's Desktop OAuth client (installed-app type): it accepts a loopback redirect
// on any port and needs no client secret. PKCE S256 is used because a public client that skips it is
// handing the code to anything that can read the redirect.
//
// Endpoints are read at call time, not at load, so a test can point them at a local stub without
// changing a shipped default.
const http = require('http');
const crypto = require('crypto');

const CLIENT_ID = '821265096039-hi27jrlqjlosmq0jrebe0b4g1phiec7g.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const AUTH_DEFAULT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_DEFAULT = 'https://oauth2.googleapis.com/token';
const WAIT_MS = 5 * 60 * 1000;

let running = false;

function authUrl() { return process.env.PRISM_DRIVE_AUTH_URL || AUTH_DEFAULT; }
function tokenUrl() { return process.env.PRISM_DRIVE_TOKEN_URL || TOKEN_DEFAULT; }
function isRunning() { return running; }

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function random(n) { return b64url(crypto.randomBytes(n)); }
function sha256(s) { return crypto.createHash('sha256').update(s, 'utf8').digest(); }
function enc(s) { return encodeURIComponent(s); }

function exchange(url, body) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch (e) { resolve(null); return; }
    const req = http.request({
      host: u.hostname, port: u.port || 80, path: u.pathname + (u.search || ''),
      method: 'POST', timeout: 30000,
      headers: {'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body)}
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        try { resolve(JSON.parse(text)); } catch (e) { resolve(null); }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.write(body);
    req.end();
  });
}

const PAGE_OK = '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">'
  + '<body style="font-family:system-ui;background:#100c12;color:#f4eef8;text-align:center;padding:48px 20px">'
  + '<h2 style="font-size:18px">PRISM is connected</h2>'
  + '<p style="color:#a89bb8;font-size:14px">You can close this tab and go back to PRISM.</p>';
const PAGE_NO = '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">'
  + '<body style="font-family:system-ui;background:#100c12;color:#f4eef8;text-align:center;padding:48px 20px">'
  + '<h2 style="font-size:18px">PRISM was not connected</h2>'
  + '<p style="color:#a89bb8;font-size:14px">You can close this tab and go back to PRISM.</p>';

/**
 * Opens the browser and hands the token back through onToken(access, expiresInMs).
 * Every failure path ends in onFail(reason) so the panel shows a real state rather than a button
 * that did nothing. opts.openBrowser(url) must open a real browser and may return a promise.
 */
function runConsent(opts) {
  const o = opts || {};
  const openBrowser = o.openBrowser;
  const onToken = o.onToken || (() => {});
  const onFail = o.onFail || (() => {});
  const trace = o.trace || (() => {});
  if (running) { onFail('already-running'); return; }
  if (typeof openBrowser !== 'function') { onFail('no-browser-opener'); return; }
  running = true;

  const verifier = random(48);
  const challenge = b64url(sha256(verifier));
  const state = random(16);
  let done = false;
  let server = null;
  let timer = null;

  const finish = (fn, a, b) => {
    if (done) return;
    done = true;
    running = false;
    try { if (timer) clearTimeout(timer); } catch (e) {}
    try { if (server) server.close(); } catch (e) {}
    try { fn(a, b); } catch (e) { trace('callback threw: ' + e); }
  };
  const fail = (why) => { trace('fail ' + why); finish(onFail, why); };

  server = http.createServer((req, res) => {
    const target = req.url || '/';
    const qs = new URLSearchParams(target.indexOf('?') >= 0 ? target.slice(target.indexOf('?') + 1) : '');
    const code = qs.get('code');
    const err = qs.get('error');
    const gotState = qs.get('state');
    const body = err == null && code != null ? PAGE_OK : PAGE_NO;
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(body), Connection: 'close'});
    res.end(body);
    trace('loopback hit code=' + (code ? 'yes' : 'no') + ' error=' + (err || 'none') + ' state=' + (gotState === state ? 'match' : 'mismatch'));
    if (err != null) { fail('google-said-' + err); return; }
    if (code == null) { fail('no-code'); return; }
    if (gotState == null || gotState !== state) { fail('state-mismatch'); return; }
    const payload = 'code=' + enc(code)
      + '&client_id=' + enc(CLIENT_ID)
      + '&code_verifier=' + enc(verifier)
      + '&grant_type=authorization_code'
      + '&redirect_uri=' + enc(redirect);
    exchange(tokenUrl(), payload).then((tok) => {
      if (!tok || !tok.access_token) { fail('token-exchange-failed'); return; }
      const ms = (Number(tok.expires_in) || 3600) * 1000;
      trace('token received, expires in ' + Math.round(ms / 1000) + ' s');
      finish(onToken, String(tok.access_token), ms);
    });
  });

  let redirect = '';
  server.on('error', (e) => fail('listen-failed: ' + (e && e.message ? e.message : e)));
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    redirect = 'http://127.0.0.1:' + port + '/';
    const url = authUrl()
      + '?client_id=' + enc(CLIENT_ID)
      + '&redirect_uri=' + enc(redirect)
      + '&response_type=code'
      + '&scope=' + enc(SCOPE)
      + '&code_challenge=' + enc(challenge)
      + '&code_challenge_method=S256'
      + '&state=' + enc(state)
      + '&prompt=consent';
    trace('opening the browser for Drive consent on port ' + port);
    timer = setTimeout(() => fail('timeout'), WAIT_MS);
    Promise.resolve()
      .then(() => openBrowser(url))
      .catch((e) => fail('browser-open-failed: ' + (e && e.message ? e.message : e)));
  });

  return {port: () => (server && server.address() ? server.address().port : null)};
}

module.exports = {runConsent, isRunning, CLIENT_ID, SCOPE};
