// AETHON account sign-in for the desktop app: talks to the AETHON auth API for the page and receives the browser return on a loopback port.
const {ipcMain, shell, net} = require('electron');
const http = require('http');
const BASE = 'https://aethongroup.pages.dev';
let pending = null;

// DATUM sign-in for CORTEX. The provider has exactly one desktop redirect registered for this client,
// so it is a constant: not derived from the window, no trailing slash, and no fallback port.
const DATUM_CLIENT = 'datum_27d0786c097dcf16';
const DATUM_REDIRECT = 'http://127.0.0.1:8765/auth';
const DATUM_BASE = 'https://datumhq.pages.dev/api/auth/oauth/datum/';
let datumSrv = null;
function datumSignIn() {
  const crypto = require('crypto');
  const b64 = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return new Promise((resolve) => {
    if (datumSrv) { try { datumSrv.close(); } catch (e) {} datumSrv = null; }
    const verifier = b64(crypto.randomBytes(48));
    const challenge = b64(crypto.createHash('sha256').update(verifier).digest());
    const state = b64(crypto.randomBytes(16));
    let done = false;
    const finish = (r) => { if (done) return; done = true; try { srv.close(); } catch (e) {} datumSrv = null; resolve(r); };
    const page = (t) => '<!doctype html><meta charset="utf-8"><title>CORTEX</title><body style="font-family:system-ui;background:#07130f;color:#eef1fa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>' + t + '</h2><p style="color:#9aa4bd">You can close this tab and go back to CORTEX.</p></div>';
    const srv = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/auth') { res.writeHead(404); res.end(); return; }
      const code = u.searchParams.get('code');
      const err = u.searchParams.get('error');
      if (err) { res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(page('Sign-in was refused')); finish({ok: false, error: 'The provider refused the sign-in: ' + err}); return; }
      if (!code) { res.writeHead(400, {'content-type': 'text/html; charset=utf-8'}); res.end(page('No code in this link')); return; }
      if (u.searchParams.get('state') !== state) { res.writeHead(400, {'content-type': 'text/html; charset=utf-8'}); res.end(page('Sign-in did not match this attempt')); finish({ok: false, error: 'The state did not match, so the sign-in was not used.'}); return; }
      try {
        const form = new URLSearchParams({grant_type: 'authorization_code', code, redirect_uri: DATUM_REDIRECT, client_id: DATUM_CLIENT, code_verifier: verifier});
        const tr = await net.fetch(DATUM_BASE + 'token', {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: form.toString()});
        if (!tr.ok) throw new Error(DATUM_BASE + 'token returned ' + tr.status);
        const tok = await tr.json();
        if (!tok || !tok.access_token) throw new Error('the token step answered without an access_token');
        const ur = await net.fetch(DATUM_BASE + 'userinfo', {headers: {authorization: 'Bearer ' + tok.access_token}});
        if (!ur.ok) throw new Error(DATUM_BASE + 'userinfo returned ' + ur.status);
        const user = await ur.json();
        if (!user || !(user.sub || user.id || user.email)) throw new Error('the userinfo step answered without an account');
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(page('You are signed in'));
        finish({ok: true, session: {user, accessToken: tok.access_token, scope: tok.scope || '', at: Date.now(), expiresIn: tok.expires_in || null}});
      } catch (e) {
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(page('Sign-in did not finish'));
        finish({ok: false, error: 'Sign-in failed: ' + e.message});
      }
    });
    datumSrv = srv;
    srv.on('error', (e) => finish({ok: false, error: e && e.code === 'EADDRINUSE' ? 'Sign-in needs port 8765 on this computer, and another program is using it. Close it and try again.' : 'Sign-in could not listen on port 8765: ' + (e && e.message)}));
    srv.listen(8765, '127.0.0.1', () => {
      const a = new URL(DATUM_BASE + 'authorize');
      a.searchParams.set('response_type', 'code'); a.searchParams.set('client_id', DATUM_CLIENT);
      a.searchParams.set('redirect_uri', DATUM_REDIRECT); a.searchParams.set('code_challenge', challenge);
      a.searchParams.set('code_challenge_method', 'S256'); a.searchParams.set('state', state);
      shell.openExternal(a.toString());
      setTimeout(() => finish({ok: false, error: 'Sign-in timed out after five minutes.'}), 5 * 60 * 1000);
    });
  });
}
function setup() {
  ipcMain.handle('datum:signin', () => datumSignIn());
  ipcMain.handle('aethon:fetch', async (_e, url, method, auth, body) => {
    try {
      if (typeof url !== 'string' || !url.startsWith(BASE + '/api/auth/')) return {status: 0, text: ''};
      const headers = {};
      if (auth) headers.authorization = 'Bearer ' + auth;
      if (body) headers['content-type'] = 'application/json';
      const r = await net.fetch(url, {method: method === 'POST' ? 'POST' : 'GET', headers, body: body || undefined});
      return {status: r.status, text: await r.text()};
    } catch (e) { return {status: 0, text: ''}; }
  });
  ipcMain.handle('aethon:begin', () => new Promise((resolve) => {
    if (pending) { try { pending.close(); } catch (e) {} pending = null; }
    let done = false;
    const finish = (code) => { if (done) return; done = true; try { srv.close(); } catch (e) {} pending = null; resolve(code || ''); };
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const code = u.pathname === '/auth' ? u.searchParams.get('code') : null;
      res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
      res.end('<!doctype html><meta charset="utf-8"><title>DATUM</title><body style="font-family:system-ui;background:#07080f;color:#eef1fa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>' + (code ? 'You are signed in' : 'Sign-in did not finish') + '</h2><p style="color:#9aa4bd">You can close this tab and go back to the app.</p></div>');
      if (code && /^[0-9a-f]{64}$/.test(code)) finish(code);
    });
    pending = srv;
    srv.on('error', () => finish(''));
    srv.listen(0, '127.0.0.1', () => {
      const ret = 'http://127.0.0.1:' + srv.address().port + '/auth';
      shell.openExternal(BASE + '/?return=' + encodeURIComponent(ret));
      setTimeout(() => finish(''), 5 * 60 * 1000);
    });
  }));
}
module.exports = {setup};
