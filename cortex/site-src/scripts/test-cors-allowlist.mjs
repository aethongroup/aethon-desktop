// CORS origin allowlist tests.
// The Worker serves three shipped clients, so the allowlist is a list, not one string:
// the web portal, the desktop shell (app://omniverse) and the Android shell.
// A foreign origin must still get no Access-Control-Allow-Origin header at all.
import assert from 'node:assert/strict';
import worker from '../api-d1/cortex-worker.js';

const WEB = 'https://cortex-datum.pages.dev';
const DESK = 'app://omniverse';
const ANDROID = 'https://appassets.androidplatform.net';
const ACAO = 'access-control-allow-origin';

class Stmt { constructor(s){ this.s = s; } bind(){ return this; } async first(){ return null; } async run(){ return { meta: { changes: 1 } }; } async all(){ return { results: [] }; } }
const db = { prepare: (s) => new Stmt(s), batch: async () => [] };
const env = (vars) => ({ DB: db, ...vars });
const LIST = { ALLOWED_ORIGINS: `${WEB},${ANDROID},${DESK}` };

const call = (origin, path, method, vars) => {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (method === 'OPTIONS') { headers['Access-Control-Request-Method'] = 'POST'; headers['Access-Control-Request-Headers'] = 'content-type'; }
  return worker.fetch(new Request('https://api.example' + path, { method, headers }), vars);
};

// 1. Every shipped client origin is served and echoed back exactly.
for (const origin of [WEB, DESK, ANDROID]) {
  const r = await call(origin, '/health', 'GET', env(LIST));
  assert.equal(r.status, 200, `${origin} should be served`);
  assert.equal(r.headers.get(ACAO), origin, `${origin} should be echoed as the allow-origin`);
  assert.equal(r.headers.get('vary'), 'Origin');
}

// 2. Preflight from each shipped client origin is answered with the full CORS shape.
for (const origin of [WEB, DESK, ANDROID]) {
  const r = await call(origin, '/v1/auditor/decisions', 'OPTIONS', env(LIST));
  assert.equal(r.status, 204, `${origin} preflight should be 204`);
  assert.equal(r.headers.get(ACAO), origin);
  assert.equal(r.headers.get('access-control-allow-methods'), 'GET,POST,PUT,DELETE,OPTIONS');
  assert.equal(r.headers.get('access-control-allow-headers'), 'Authorization,Content-Type');
  assert.equal(r.headers.get('access-control-max-age'), '86400');
  assert.equal(r.headers.get('vary'), 'Origin');
}

// 3. A foreign origin is refused and gets no allow-origin header, on the request and the preflight.
for (const origin of ['https://evil.example', 'https://omniverse-6av.pages.dev', 'null', 'http://localhost', `${WEB}.evil.example`, 'https://cortex-datum.pages.dev:8443']) {
  const r = await call(origin, '/health', 'GET', env(LIST));
  assert.equal(r.status, 403, `${origin} must be refused`);
  assert.equal(r.headers.get(ACAO), null, `${origin} must not receive an allow-origin header`);
  assert.equal((await r.json()).error, 'origin_not_allowed');
  const p = await call(origin, '/v1/auditor/decisions', 'OPTIONS', env(LIST));
  assert.equal(p.status, 403, `${origin} preflight must be refused`);
  assert.equal(p.headers.get(ACAO), null);
}

// 4. An allowed origin passes the gate and reaches the route (it must not be refused as an origin).
for (const [origin, method] of [[WEB, 'GET'], [DESK, 'POST'], [ANDROID, 'GET']]) {
  const r = await call(origin, '/v1/auditor/decisions', method, env(LIST));
  assert.notEqual(r.status, 403, `${origin} must reach the route`);
  assert.equal(r.headers.get(ACAO), origin);
  const body = await r.json();
  assert.notEqual(body.error, 'origin_not_allowed');
}

// 5. A request with no Origin header still works and receives no allow-origin header.
{
  const r = await worker.fetch(new Request('https://api.example/health'), env(LIST));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get(ACAO), null);
}

// 6. The older single-origin variable still works, and it does not widen to the other clients.
{
  const single = env({ ALLOWED_ORIGIN: WEB });
  assert.equal((await call(WEB, '/health', 'GET', single)).headers.get(ACAO), WEB);
  assert.equal((await call(DESK, '/health', 'GET', single)).status, 403);
  assert.equal((await call(ANDROID, '/health', 'GET', single)).status, 403);
}

// 7. Misconfiguration is refused outright, never opened up.
for (const vars of [{}, { ALLOWED_ORIGINS: '' }, { ALLOWED_ORIGINS: '*' }, { ALLOWED_ORIGINS: `${WEB},*` }, { ALLOWED_ORIGIN: '*' }, { ALLOWED_ORIGINS: '   ' }]) {
  const r = await call(WEB, '/health', 'GET', env(vars));
  assert.equal(r.status, 503, `misconfiguration ${JSON.stringify(vars)} must be refused`);
  assert.equal((await r.json()).error, 'server_origin_not_configured');
  assert.equal(r.headers.get(ACAO), null);
}

// 8. Spaces, empties and duplicates in the list are tolerated.
{
  const messy = env({ ALLOWED_ORIGINS: ` ${WEB} , ${DESK},,${WEB} ` });
  assert.equal((await call(DESK, '/health', 'GET', messy)).headers.get(ACAO), DESK);
  assert.equal((await call(WEB, '/health', 'GET', messy)).headers.get(ACAO), WEB);
}

console.log('CORS allowlist tests: PASS');
