// A room the app can join on this box, with nothing behind it.
//
// The notes-to-self surface only paints inside a signed-in session on a live room, and a live room is a classroom -
// so a click-through had nowhere to happen. This is that place: one local origin serving the built app and the few
// routes the app asks for, so there is no cross-origin anything and no production in the loop.
//
// It is a FIXTURE, not a mode: nothing in the app knows about it, it is started by a test, and it answers on
// 127.0.0.1 only. There is no flag to refuse in a production build because there is no flag - the app cannot reach
// this server unless something starts it.
//
//   node tools/tests/fixture-room.mjs [--port 8124] [--root alhayat-room/deploy/public]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 8124));
const ROOT = path.resolve(arg('root', 'alhayat-room/deploy/public'));

const accounts = new Map();   // name -> { name, pin, token }
const tokens = new Map();     // token -> name
const clients = new Set();

const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(obj));
};
const body = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 200000) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const send = (res, event, data) => { try { res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'); } catch {} };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:' + PORT);
  const p = url.pathname;

  if (process.env.FIXTURE_LOG) console.log(req.method + ' ' + p + (url.search ? url.search.replace(/token=[^&]+/, 'token=***') : ''));
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' }); return res.end(); }

  if (p === '/account' && req.method === 'POST') {
    const m = await body(req);
    if (process.env.FIXTURE_LOG) console.log('account body: ' + JSON.stringify(m).replace(/"pin":"[^"]*"/, '"pin":"***"'));
    const name = String(m.name || '').trim().slice(0, 40);
    const pin = String(m.pin || '').trim();
    if (name.length < 2 || !/^[0-9]{4,8}$/.test(pin)) return json(res, 400, { ok: false, error: 'bad_input' });
    const acc = accounts.get(name);
    if (m.mode === 'create') {
      if (acc) return json(res, 200, { ok: false, error: 'taken' });
      const token = crypto.randomBytes(16).toString('hex');
      accounts.set(name, { name, pin, token }); tokens.set(token, name);
      return json(res, 200, { ok: true, created: true, token, name, role: 'student', office: false, progress: {}, view: {}, pic: null, picAt: 0 });
    }
    /* the app comes back with a token rather than a pin on a reload: an account that still holds the token is signed in */
    if (m.token) {
      const who = tokens.get(String(m.token));
      const a = who ? accounts.get(who) : null;
      if (!a) return json(res, 200, { ok: false, error: 'no_account' });
      return json(res, 200, { ok: true, token: a.token, name: a.name, role: 'student', office: false, progress: {}, view: {}, pic: null, picAt: 0 });
    }
    if (!acc || acc.pin !== pin) return json(res, 200, { ok: false, error: 'no_account' });
    const token = acc.token;
    return json(res, 200, { ok: true, token, name, role: 'student', office: false, progress: {}, view: {}, pic: null, picAt: 0 });
  }

  if (p === '/events') {
    const tok = String(url.searchParams.get('token') || '');
    const who = tokens.get(tok) || null;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'access-control-allow-origin': '*' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    send(res, 'hello', { you: String(url.searchParams.get('device') || 'fixture'), people: [], history: [], groups: [] });
    const beat = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 15000);
    req.on('close', () => { clearInterval(beat); clients.delete(res); });
    return;
  }

  /* THE PROBE THAT DECIDES WHICH SCREEN THE APP SHOWS. Measured on the first run of this fixture: after a successful
     sign-in the app asks HEAD /classroom.html three times and then paints its welcome screen, because nothing answered.
     In the product that file is the classroom page the app wraps; here the same app answers it, so the room screen is
     the one under test rather than the wrapper. */
  if (p === '/classroom.html') {
    if (req.method === 'HEAD') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(); }
    return fs.readFile(path.join(ROOT, 'index.html'), (err, buf) => {
      if (err) { res.writeHead(500); return res.end('no index'); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(buf);
    });
  }

  // the handful of reads the app makes on the way in, answered empty rather than 404 so a screen can paint
  if (p === '/groups') return json(res, 200, { ok: true, groups: [] });
  if (p === '/group/msgs') return json(res, 200, { ok: true, msgs: [] });
  if (p === '/stats') return json(res, 200, { ok: false });
  if (p === '/self') return json(res, 200, { ok: true, notes: [] });
  if (p.startsWith('/self/') || p.startsWith('/group/') || p === '/send' || p === '/dm' || p === '/msg/state') return json(res, 200, { ok: true });

  // the app itself, from the same origin: no CORS, no proxy, no second port
  const rel = p === '/' ? '/index.html' : p;
  const file = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('no'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not here'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  });
});

server.listen(PORT, '127.0.0.1', () => console.log('fixture room on http://127.0.0.1:' + PORT + ' serving ' + ROOT));
