'use strict';
const http = require('http');
const crypto = require('crypto');
const { render } = require('./template');
const { handleApi } = require('./api');
const { Auth, allowed } = require('./auth');

const MAX_BODY = 1024 * 1024;
const DROP_HEADERS = new Set(['authorization', 'cookie', 'x-api-key', 'proxy-authorization']);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('body too large (max 1 MB)'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const send = (res, status, obj, extra = {}) => { const b = JSON.stringify(obj); res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(b), 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra }); res.end(b); };
const { RateLimiter } = require('./ratelimit');
const eq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function createServer(engine, { apiKey, log = () => {}, auth = new Auth(engine.store), trustProxy = false, hookRate = 300, authFailRate = 20, rateNow } = {}) {
  const hookLimit = new RateLimiter({ limit: hookRate, now: rateNow }), failLimit = new RateLimiter({ limit: authFailRate, now: rateNow });
  const ipOf = (req) => { if (trustProxy) { const f = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim(); if (f) return f; } return req.socket.remoteAddress || 'unknown'; };
  const tooMany = (res, r) => send(res, 429, { error: 'too many requests, slow down' }, { 'retry-after': String(r.retryAfterSec) });
  const server = http.createServer(async (req, res) => {
    try {
      const ip = ipOf(req);
      const url = new URL(req.url, 'http://x');
      const p = url.pathname.replace(/\/+$/, '') || '/';
      if (req.method === 'GET' && (p === '/' || p === '/console')) { const html = require('fs').readFileSync(require('path').join(__dirname, 'ui', 'console.html'), 'utf8');
        /* The page asks for the built-in template library before it asks anyone to sign in. The web tree
           ships it beside the page; this server is the desk's host, so it does the same - one script tag,
           same file, so a signed-out console on the desk shows the product instead of "Log in first". */
        const b = Buffer.from(html.replace('</head>', '<script src="/catalog.js"></script></head>'), 'utf8');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': b.length, 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; img-src data: 'self'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'" }); return res.end(b); }
      if (req.method === 'GET' && p === '/catalog.js') { let b; try { b = require('fs').readFileSync(require('path').join(__dirname, 'ui', 'catalog.js')); } catch (e) { return send(res, 404, { error: 'no catalogue beside the page' }); } res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'content-length': b.length, 'cache-control': 'public, max-age=300' }); return res.end(b); }
      if (req.method === 'GET' && /^\/i18n\/[A-Za-z-]+\.json$/.test(p)) { let all; try { all = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'ui', 'i18n-all.json'), 'utf8')); } catch (e) { all = {}; } const dict = all[p.slice(6, -5)]; const b = Buffer.from(JSON.stringify(dict || {})); res.writeHead(dict ? 200 : 404, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, 'cache-control': 'public, max-age=86400' }); return res.end(b); }
      if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true, workflows: Object.keys(engine.store.data.workflows).length });

      // ---- public webhook endpoint: /hooks/<workflowId>/<path> ----
      if (p.startsWith('/hooks/')) {
        { const r = hookLimit.hit(ip); if (!r.ok) return tooMany(res, r); }
        const rest = p.slice('/hooks/'.length);
        if (rest.startsWith('resume/')) {
          if (req.method !== 'POST') return send(res, 405, { error: 'use POST' });
          const raw = await readBody(req); let body = raw.toString('utf8');
          if ((req.headers['content-type'] || '').includes('json')) { try { body = JSON.parse(body); } catch { return send(res, 400, { error: 'invalid JSON' }); } }
          const { run, done } = engine.resumeEvent(rest.slice('resume/'.length), { body, query: Object.fromEntries(url.searchParams), method: req.method });
          if (url.searchParams.get('wait') === '1') { await done; return send(res, run.status === 'succeeded' || run.status === 'waiting' ? 200 : 500, { runId: run.id, status: run.status, output: run.output, error: run.error }); }
          return send(res, 202, { runId: run.id, status: run.status });
        }
        const i = rest.indexOf('/');
        const wid = i === -1 ? rest : rest.slice(0, i), hpath = i === -1 ? '/' : rest.slice(i);
        const wf = engine.store.data.workflows[wid];
        const g = wf && wf.active ? wf.versions[wf.versions.length - 1].graph : null;
        const node = g && g.nodes.find((n) => n.type === 'trigger.webhook' && (n.params.path.replace(/\/+$/, '') || '/') === hpath);
        if (!node) return send(res, 404, { error: 'no active webhook here' });
        const method = (node.params.method || 'POST').toUpperCase();
        if (req.method !== method) return send(res, 405, { error: `use ${method}` });
        const raw = await readBody(req);
        if (node.params.secret) {
          const secret = render(node.params.secret, { secrets: engine.secrets });
          const sig = String(req.headers['x-sentrix-signature'] || req.headers['x-hub-signature-256'] || '').replace(/^sha256=/, '');
          const want = crypto.createHmac('sha256', String(secret)).update(raw).digest('hex');
          if (!secret || !eq(sig, want)) return send(res, 401, { error: 'bad signature' });
        }
        let body = raw.toString('utf8');
        if ((req.headers['content-type'] || '').includes('json')) { try { body = JSON.parse(body); } catch { return send(res, 400, { error: 'invalid JSON' }); } }
        const headers = {}; for (const [k, v] of Object.entries(req.headers)) if (!DROP_HEADERS.has(k)) headers[k] = v;
        const { run, done } = engine.startRun(wid, { triggerNodeId: node.id, source: 'webhook', payload: { body, query: Object.fromEntries(url.searchParams), headers, method: req.method } });
        if (url.searchParams.get('wait') === '1' || node.params.respond === 'sync') { await done; return send(res, run.status === 'succeeded' ? 200 : 500, { runId: run.id, status: run.status, output: run.output, error: run.error }); }
        return send(res, 202, { runId: run.id, status: run.status });
      }

      // ---- authenticated management API ----
      if (p.startsWith('/api/')) {
        const seg = p.split('/').filter(Boolean).slice(1); // after "api"
        const readJson = async () => { const b = await readBody(req); if (!b.length) return {}; try { return JSON.parse(b.toString('utf8')); } catch { throw Object.assign(new Error('invalid JSON body'), { status: 400 }); } };
        // public auth routes
        if (req.method === 'GET' && seg[0] === 'auth-status') return send(res, 200, { usersEnabled: auth.enabled(), apiKeyRequired: !!apiKey });
        if (req.method === 'POST' && seg[0] === 'setup') { const u = auth.setup(await readJson()); engine.audit('user.created', u.id, { email: u.email, role: u.role, setup: true }, u.email); return send(res, 201, u); }
        if (req.method === 'POST' && seg[0] === 'login') { const b = await readJson(); try { const r = auth.login(b.email, b.password); engine.audit('user.login', r.user.id, {}, r.user.email); return send(res, 200, r); } catch (e) { if (e.status === 401 || e.status === 429) engine.audit('user.login_failed', String(b.email || '').slice(0, 80), { status: e.status }, 'anonymous'); throw e; } }
        // who is calling
        const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.headers['x-api-key'] || '';
        let user = null, actor = String(req.headers['x-sentrix-actor'] || 'api').slice(0, 80), role = 'admin';
        if (apiKey && given && eq(given, apiKey)) { /* machine key: admin, actor label from the header */ }
        else if (auth.enabled()) { user = auth.verify(given); if (!user) { const r = failLimit.hit(ip); if (!r.ok) return tooMany(res, r); } if (!user) return send(res, 401, { error: 'log in first (POST /api/login) or send the API key' }); actor = user.email; role = user.role; }
        else if (apiKey) { const r = failLimit.hit(ip); if (!r.ok) return tooMany(res, r); return send(res, 401, { error: 'missing or wrong API key' }); }
        if (!allowed(role, req.method, seg)) return send(res, 403, { error: `your role (${role}) cannot do this` });
        if (seg[0] === 'me' && req.method === 'GET') return send(res, 200, user ? auth.pub(user) : { id: 'api-key', name: actor, role: 'admin' });
        if (seg[0] === 'users') {
          if (!seg[1] && req.method === 'GET') return send(res, 200, { users: auth.users.map((u) => auth.pub(u)) });
          if (!seg[1] && req.method === 'POST') { const u = auth.create(await readJson()); engine.audit('user.created', u.id, { email: u.email, role: u.role }, actor); return send(res, 201, u); }
          if (seg[1] && req.method === 'PUT') { const r = auth.update(seg[1], await readJson()); engine.audit('user.updated', seg[1], { changed: r.changed }, actor); return send(res, 200, r.user); }
          if (seg[1] && req.method === 'DELETE') { const u = auth.remove(seg[1]); engine.audit('user.deleted', seg[1], { email: u.email }, actor); return send(res, 200, { deleted: seg[1] }); }
        }
        const r = await handleApi(engine, req.method, seg, url.searchParams, readJson, actor);
        if (r) return send(res, r.status, r.body);
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) log('error', e.stack || e);
      send(res, status, { error: e.message, ...(e.details ? { details: e.details } : {}) });
    }
  });
  // slow or stalled clients cannot hold sockets forever
  server.headersTimeout = 15000; server.requestTimeout = 30000; server.keepAliveTimeout = 5000; server.maxHeadersCount = 100;
  return server;
}
module.exports = { createServer };
