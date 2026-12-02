// AETHON account sign-in for the desktop app: talks to the AETHON auth API for the page and receives the browser return on a loopback port.
const {ipcMain, shell, net} = require('electron');
const http = require('http');
const BASE = 'https://aethongroup.pages.dev';
let pending = null;
function setup() {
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
      res.end('<!doctype html><meta charset="utf-8"><title>AETHON</title><body style="font-family:system-ui;background:#07080f;color:#eef1fa;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="text-align:center"><h2>' + (code ? 'You are signed in' : 'Sign-in did not finish') + '</h2><p style="color:#9aa4bd">You can close this tab and go back to the app.</p></div>');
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
