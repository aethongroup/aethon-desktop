#!/usr/bin/env node
/* Prove the PKCE the client actually ships, against the RFC's own test vector.
 *
 * Loads lucid-web/datum-oauth.js into a sandbox with just enough browser, then checks the parts that
 * are decidable without a session: the S256 challenge against RFC 7636 appendix B, the verifier's
 * length and character set over many draws, state mismatch being refused, the code leaving the URL, and
 * the session landing in both keys the app reads. The network half needs a real code and is not claimed.
 *
 *   node tests/lucid-pkce.mjs          # check
 *   node tests/lucid-pkce.mjs --fault  # break the padding rule and prove the vector fails
 */
import fs from 'node:fs';
import vm from 'node:vm';

const FILE = 'lucid-web/datum-oauth.js';
const read = () => fs.readFileSync(FILE, 'utf8');

function sandbox(src, search = '', store = {}) {
  const calls = { replaced: [], fetched: [], redirect: null };
  const ctx = {
    crypto: globalThis.crypto,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    TextEncoder,
    URLSearchParams,
    console,
    location: { href: 'https://lucid-aethon.pages.dev/auth' + search, pathname: '/auth', search },
    history: { replaceState: (_a, _b, p) => calls.replaced.push(p) },
    sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    fetch: (u, o) => { calls.fetched.push([u, o]); return Promise.resolve({ ok: true, json: () => Promise.resolve({ access_token: 'TOK', email: 'a@b.c' }), text: () => Promise.resolve('') }); },
    setTimeout, Promise, Uint8Array, Error, String, JSON, Object
  };
  ctx.window = ctx;
  /* The file runs its own callback at parse time when the URL carries a code; the test drives finish()
     itself, so it says so explicitly instead of racing it. */
  ctx.__datumOAuthNoAuto = true;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { api: ctx.DatumOAuth, calls, store };
}

const fault = process.argv.includes('--fault');
if (fault) {
  const keep = read();
  fs.writeFileSync(FILE, keep.replace(".replace(/=+$/, '')", ''));
  let red = false;
  try {
    const { api } = sandbox(read());
    const got = await api._internals.challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
    red = got !== 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    console.log('with padding left on, the challenge is ' + JSON.stringify(got));
  } finally { fs.writeFileSync(FILE, keep); }
  console.log(red ? 'fault detected: the vector catches a padding mistake' : 'NO FAULT DETECTED');
  process.exit(red ? 0 : 1);
}

let bad = 0;
const check = (name, ok, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); if (!ok) bad++; };

const { api } = sandbox(read());
const I = api._internals;

/* RFC 7636 appendix B: the verifier and the challenge it must produce. */
const v = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const c = await I.challenge(v);
check('S256 against the RFC vector', c === 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', c);

let lens = new Set(), chars = new Set();
for (let i = 0; i < 500; i++) { const s = I.randomString(64); lens.add(s.length); for (const ch of s) chars.add(ch); }
check('verifier length 43-128', [...lens].every((n) => n >= 43 && n <= 128), 'lengths ' + [...lens].join(','));
check('verifier uses only unreserved characters', [...chars].every((ch) => /[A-Za-z0-9\-._~]/.test(ch)), [...chars].length + ' distinct characters');

/* A wrong state must be refused, and the code must leave the URL either way. */
{
  const store = { 'lucid.pkce.v': 'VERIFIER', 'lucid.pkce.s': 'RIGHT' };
  const { api: a2, calls } = sandbox(read(), '?code=ABC&state=WRONG', store);
  const r = await a2.finish();
  check('state mismatch refused', r.ok === false && /state/.test(r.error), JSON.stringify(r));
  check('code removed from the URL', calls.replaced.length === 1 && calls.replaced[0] === '/auth', JSON.stringify(calls.replaced));
}

/* The happy path with a stubbed fetch: both keys written, no secret in the request body. */
{
  const store = { 'lucid.pkce.v': 'VERIFIER', 'lucid.pkce.s': 'RIGHT' };
  const { api: a3, calls } = sandbox(read(), '?code=ABC&state=RIGHT', store);
  const r = await a3.finish();
  check('exchange succeeds and stores the session', r.ok === true && store.aethon_token === 'TOK' && /a@b\.c/.test(store.aethon_auth_v1 || ''), JSON.stringify(r));
  const body = String((calls.fetched[0] || [])[1] && calls.fetched[0][1].body || '');
  check('form POST, no secret, verifier sent', /grant_type=authorization_code/.test(body) && /code_verifier=VERIFIER/.test(body) && !/client_secret/.test(body));
  check('redirect_uri is the registered one', /redirect_uri=https%3A%2F%2Flucid-aethon\.pages\.dev%2Fauth/.test(body));
}

console.log(bad ? 'RED: ' + bad + ' check(s) failed' : 'all PKCE checks passed');
process.exit(bad ? 1 : 0);
