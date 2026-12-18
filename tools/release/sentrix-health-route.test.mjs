/* /api/health must answer a monitor without the key, and must not open anything else.
 *
 * The defect this exists for: the worker's key gate sits after /health and before every other /api
 * route, so /api/health fell into the 401 branch and a monitor could not tell "down" (refused, 5xx)
 * from "not allowed" (401 with the body a wrong key gets).
 *
 * Each case calls the deployed worker module's own fetch handler with a stubbed env, so it exercises
 * the routing the host runs rather than a copy of it. The first case is the planted failure: run this
 * file against the worker before the route existed and it fails.
 *
 * Usage: node tools/release/sentrix-health-route.test.mjs [path-to-worker.mjs]
 */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const file = resolve(process.argv[2] || new URL('../../sentrix-engine/deployed/worker.mjs', import.meta.url).pathname);
const mod = await import(pathToFileURL(file).href);
const handler = (mod.default && mod.default.fetch) ? mod.default : mod.handler;
if (!handler || typeof handler.fetch !== 'function') {
  console.log('FAIL the worker module exports no fetch handler, so nothing below was measured');
  process.exit(1);
}

/* No DB binding on purpose: a route that reaches D1 fails loudly here, which is how a case can tell
 * "the gate let it through" from "the gate refused it" without inventing a database. */
const env = { SENTRIX_API_KEY: 'test-key-not-used' };
const ctx = { waitUntil() {}, passThroughOnException() {} };

async function call(path, key) {
  const headers = key ? { authorization: 'Bearer ' + key } : {};
  const res = await handler.fetch(new Request('https://sentrix.test' + path, { method: 'GET', headers }), env, ctx);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* a non-JSON body is a fact this file reports, not a crash */ }
  return { status: res.status, text, json };
}

const cases = [];
function check(name, ok, detail) { cases.push({ name, ok: !!ok, detail }); }

const health = await call('/health');
const apiHealth = await call('/api/health');
const apiAppsNoKey = await call('/api/apps');
const apiAppsWithKey = await call('/api/apps', env.SENTRIX_API_KEY);

check('/health still answers 200 without a key', health.status === 200, `status ${health.status}`);
check('/api/health answers 200 without a key', apiHealth.status === 200, `status ${apiHealth.status} ${apiHealth.text.slice(0, 80)}`);
check('/api/health is not the wrong-key 401 body', !/missing or wrong API key/.test(apiHealth.text), apiHealth.text.slice(0, 80));
check('/api/health reports ok:true', apiHealth.json && apiHealth.json.ok === true, apiHealth.text.slice(0, 120));
check('/api/health names the engine', apiHealth.json && apiHealth.json.engine === 'sentrix-worker', apiHealth.text.slice(0, 120));
check('/api/health carries a version string', apiHealth.json && typeof apiHealth.json.version === 'string' && apiHealth.json.version.length > 0, apiHealth.text.slice(0, 120));
check('/api/health states whether a key is required', apiHealth.json && typeof apiHealth.json.apiKeyRequired === 'boolean', apiHealth.text.slice(0, 120));
check('/api/health says the same thing as /health', apiHealth.text === health.text, `health ${health.text.slice(0, 80)} vs api ${apiHealth.text.slice(0, 80)}`);
check('the gate still refuses /api/apps without a key', apiAppsNoKey.status === 401, `status ${apiAppsNoKey.status}`);
check('a key still reaches /api/apps past the gate', apiAppsWithKey.status !== 401, `status ${apiAppsWithKey.status} ${apiAppsWithKey.text.slice(0, 80)}`);

let bad = 0;
for (const c of cases) {
  console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : '  -> ' + c.detail));
  if (!c.ok) bad++;
}
if (bad) { console.log(`${bad} of ${cases.length} cases failed (worker: ${file})`); process.exit(1); }
console.log(`sentrix-health-route: ${cases.length} cases pass (worker: ${file})`);
