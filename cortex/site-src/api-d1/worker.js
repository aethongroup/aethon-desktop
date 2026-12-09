// OMNIVERSE API — hardened reference implementation (Cloudflare Workers + KV)
//
// Same contract the app already uses:
//   POST /identity/register   {name, handle}                       -> {ok, key, identity}
//   GET  /identity/:handle                                         -> {ok, identity, worlds}
//   POST /worlds/publish      {handle, key, world:{name,slug,kind,desc}}
//   POST /worlds/delete       {handle, key, address}
//   GET  /worlds                                                   -> {ok, worlds}
//   GET  /worlds/:owner/:slug                                      -> {ok, world}
//   POST /worlds/visit        {address}                            -> {ok, visits}
//
// Security model: everything that comes in is validated against strict
// allow-lists; everything that goes out is re-validated, so rows written by an
// older, unvalidated version of the API can never reach a client as HTML.

const KINDS = new Set([
  'community', 'commerce', 'education', 'entertainment', 'science', 'gallery', 'meeting',
]);
const DEFAULT_KIND = 'community';

// handles the network keeps for itself (new registrations only)
const RESERVED = new Set([
  'admin', 'administrator', 'root', 'system', 'omni', 'omniverse', 'aethon', 'sentrix',
  'support', 'security', 'staff', 'official', 'api', 'www', 'null', 'undefined', 'guest',
]);

const HANDLE_NEW = /^[a-z0-9][a-z0-9_-]{2,23}$/;      // new identities: 3-24
const HANDLE_ANY = /^[a-z0-9_-]{1,24}$/;               // lookups: also matches older, shorter handles
const SLUG_RE = /^[a-z0-9\u0600-\u06FF-]{1,40}$/;      // same alphabet the app's slugify() produces
const ADDR_RE = /^omni:\/\/world\/([a-z0-9_-]{1,24})\/([a-z0-9\u0600-\u06FF-]{1,40})$/;

const MAX_BODY = 4096;          // bytes
const MAX_NAME = 40;
const MAX_DESC = 200;
const MAX_WORLDS_PER_IDENTITY = 20;
const DIRECTORY_LIMIT = 300;

// per-IP limits per minute (used when the RL binding is not configured)
const LIMITS = { register: 5, publish: 10, delete: 10, visit: 30 };

// ---------- output ----------
const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

/* Which pages may call this API. A wildcard here let any page on the web read the directory and
   post under any identity, so the list is explicit: the CORTEX web origin, the Android shell's
   asset origin, and the desktop shell's app:// origin. A request with no Origin (curl, a build
   script, a health check) is not a browser and gets no CORS header either way. */
const allowedOrigins = (env) =>
  String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
function withCors(res, origin, env) {
  if (!origin || !allowedOrigins(env).includes(origin)) return res;
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', origin);
  h.set('Vary', 'Origin');
  return new Response(res.body, { status: res.status, headers: h });
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...BASE_HEADERS, 'Cache-Control': 'no-store', ...extra },
  });
}
const fail = (error, status = 400) => json({ ok: false, error }, status);

// ---------- validation / sanitising ----------
// Plain text only: no HTML angle brackets, no control or bidi-override characters.
function cleanText(v, max) {
  if (typeof v !== 'string') return null;
  const s = v
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max).trim() : s;
}

function parseAddress(addr) {
  if (typeof addr !== 'string') return null;
  const m = ADDR_RE.exec(addr);
  return m ? { owner: m[1], slug: m[2] } : null;
}

// Every world leaves the API through here, whatever is in storage.
function publicWorld(w) {
  if (!w || typeof w !== 'object') return null;
  const owner = typeof w.owner === 'string' && HANDLE_ANY.test(w.owner) ? w.owner : null;
  const pa = parseAddress(w.address);
  const slug = pa && pa.owner === owner ? pa.slug : null;
  const name = cleanText(w.name, MAX_NAME);
  if (!owner || !slug || !name) return null;
  const visits = Number.isFinite(w.visits) && w.visits > 0 ? Math.floor(w.visits) : 0;
  return {
    name,
    slug,
    owner,
    kind: KINDS.has(w.kind) ? w.kind : DEFAULT_KIND,
    desc: cleanText(w.desc, MAX_DESC) || '',
    address: `omni://world/${owner}/${slug}`,
    updated: Number.isFinite(w.updated) ? w.updated : 0,
    visits,
  };
}

function publicIdentity(rec) {
  if (!rec || typeof rec.handle !== 'string' || !HANDLE_ANY.test(rec.handle)) return null;
  return {
    handle: rec.handle,
    name: cleanText(rec.name, MAX_NAME) || rec.handle,
    address: `omni://user/${rec.handle}`,
    created: Number.isFinite(rec.created) ? rec.created : 0,
  };
}

// ---------- body ----------
async function readJson(req) {
  const ct = (req.headers.get('Content-Type') || '').toLowerCase();
  if (!ct.startsWith('application/json')) return { err: fail('bad_content_type', 415) };
  const declared = Number(req.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY) return { err: fail('too_large', 413) };
  if (!req.body) return { err: fail('bad_json') };

  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY) {
      try { await reader.cancel(); } catch { /* ignore */ }
      return { err: fail('too_large', 413) };
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }

  let data;
  try { data = JSON.parse(new TextDecoder().decode(buf)); } catch { return { err: fail('bad_json') }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { err: fail('bad_json') };
  return { data };
}

// ---------- keys ----------
function newKey() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Only the SHA-256 of a key is stored (the existing "key" column), so a database leak is not an account takeover.
async function authenticate(env, handle, key) {
  if (typeof handle !== 'string' || !HANDLE_ANY.test(handle)) return null;
  if (typeof key !== 'string' || key.length < 20 || key.length > 100) return null;
  const rec = await env.DB.prepare('SELECT handle, name, key, created FROM identities WHERE handle = ?').bind(handle).first();
  const hash = await sha256hex(key);                 // always hash, so timing does not reveal if the handle exists
  if (!rec || !safeEqual(hash, rec.key || '')) return null;
  return rec;
}

// ---------- rate limiting ----------
// Best effort, per Worker isolate (no extra D1 writes). Add the Cloudflare RL binding for a global limit.
function clientIp(req) { return req.headers.get('CF-Connecting-IP') || 'unknown'; }
const hits = new Map();
async function limited(env, req, bucket) {
  const ip = clientIp(req);
  if (env.RL && typeof env.RL.limit === 'function') {
    const { success } = await env.RL.limit({ key: `${bucket}:${ip}` });
    return !success;
  }
  const minute = Math.floor(Date.now() / 60000);
  const k = `${bucket}:${ip}:${minute}`;
  if (hits.size > 5000) hits.clear();
  const n = (hits.get(k) || 0) + 1;
  hits.set(k, n);
  return n > LIMITS[bucket];
}

// ---------- handlers ----------
async function register(req, env) {
  if (await limited(env, req, 'register')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;
  const handle = typeof data.handle === 'string' ? data.handle.trim().toLowerCase() : '';
  if (!HANDLE_NEW.test(handle)) return fail('invalid_handle');
  if (RESERVED.has(handle)) return fail('handle_taken', 409);
  const name = cleanText(data.name, MAX_NAME);
  if (!name) return fail('invalid_name');
  const existing = await env.DB.prepare('SELECT handle, name FROM identities WHERE handle = ?').bind(handle).first();
  if (existing) return fail('handle_taken', 409);
  const key = newKey();
  const created = Date.now();
  try {
    await env.DB.prepare('INSERT INTO identities (handle, name, address, key, created) VALUES (?,?,?,?,?)')
      .bind(handle, name, `omni://user/${handle}`, await sha256hex(key), created).run();
  } catch { return fail('handle_taken', 409); }          // PRIMARY KEY makes the race safe
  return json({ ok: true, key, identity: publicIdentity({ handle, name, created }) }, 201);
}

async function getIdentity(env, handle) {
  if (!HANDLE_ANY.test(handle)) return fail('not_found', 404);
  const rec = await env.DB.prepare('SELECT handle, name, created FROM identities WHERE handle = ?').bind(handle).first();
  const identity = publicIdentity(rec);
  if (!identity) return fail('not_found', 404);
  const rows = await env.DB.prepare('SELECT address, owner, name, kind, desc, updated, visits FROM worlds WHERE owner = ? ORDER BY updated DESC LIMIT ?').bind(handle, MAX_WORLDS_PER_IDENTITY).all();
  const worlds = (rows.results || []).map(publicWorld).filter(Boolean);
  return json({ ok: true, identity, worlds }, 200, { 'Cache-Control': 'public, max-age=30' });
}

async function publish(req, env) {
  if (await limited(env, req, 'publish')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;
  const rec = await authenticate(env, data.handle, data.key);
  if (!rec) return fail('unauthorized', 403);
  const w = data.world;
  if (!w || typeof w !== 'object') return fail('invalid_world');
  const slug = typeof w.slug === 'string' ? w.slug.toLowerCase().trim() : '';
  if (!SLUG_RE.test(slug)) return fail('invalid_world');
  const name = cleanText(w.name, MAX_NAME);
  if (!name) return fail('invalid_world');
  const kind = KINDS.has(w.kind) ? w.kind : DEFAULT_KIND;
  const desc = cleanText(w.desc, MAX_DESC) || '';
  const address = `omni://world/${rec.handle}/${slug}`;
  const existing = await env.DB.prepare('SELECT address FROM worlds WHERE address = ?').bind(address).first();
  if (!existing) {
    const c = await env.DB.prepare('SELECT count(*) AS n FROM worlds WHERE owner = ?').bind(rec.handle).first();
    if (c && c.n >= MAX_WORLDS_PER_IDENTITY) return fail('too_many_worlds', 409);
  }
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO worlds (address, owner, name, kind, desc, created, updated) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(address) DO UPDATE SET name=excluded.name, kind=excluded.kind, desc=excluded.desc, updated=excluded.updated`)
    .bind(address, rec.handle, name, kind, desc, now, now).run();
  const row = await env.DB.prepare('SELECT address, owner, name, kind, desc, updated, visits FROM worlds WHERE address = ?').bind(address).first();
  return json({ ok: true, world: publicWorld(row) });
}

async function remove(req, env) {
  if (await limited(env, req, 'delete')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;
  const rec = await authenticate(env, data.handle, data.key);
  if (!rec) return fail('unauthorized', 403);
  const a = parseAddress(data.address);
  if (!a) return fail('invalid_address');
  if (a.owner !== rec.handle) return fail('forbidden', 403);
  await env.DB.prepare('DELETE FROM worlds WHERE address = ? AND owner = ?').bind(`omni://world/${a.owner}/${a.slug}`, rec.handle).run();
  return json({ ok: true });
}

async function directory(env) {
  const rows = await env.DB.prepare('SELECT address, owner, name, kind, desc, updated, visits FROM worlds ORDER BY updated DESC LIMIT ?').bind(DIRECTORY_LIMIT).all();
  const worlds = (rows.results || []).map(publicWorld).filter(Boolean);
  return json({ ok: true, worlds }, 200, { 'Cache-Control': 'public, max-age=30' });
}

async function getWorld(env, owner, slug) {
  if (!HANDLE_ANY.test(owner) || !SLUG_RE.test(slug)) return fail('not_found', 404);
  const row = await env.DB.prepare('SELECT address, owner, name, kind, desc, updated, visits FROM worlds WHERE address = ?').bind(`omni://world/${owner}/${slug}`).first();
  const w = publicWorld(row);
  if (!w) return fail('not_found', 404);
  return json({ ok: true, world: w }, 200, { 'Cache-Control': 'public, max-age=30' });
}

// the live API counted every visit; keep that, but per-isolate de-dup one visit per IP per world per hour
const seen = new Map();
async function visit(req, env) {
  if (await limited(env, req, 'visit')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;
  const a = parseAddress(data.address);
  if (!a) return fail('invalid_address');
  const address = `omni://world/${a.owner}/${a.slug}`;
  const row = await env.DB.prepare('SELECT visits FROM worlds WHERE address = ?').bind(address).first();
  if (!row) return fail('not_found', 404);
  const hour = Math.floor(Date.now() / 3600000);
  const sk = `${clientIp(req)}|${address}|${hour}`;
  if (seen.size > 5000) seen.clear();
  if (seen.has(sk)) return json({ ok: true, visits: row.visits || 0 });
  seen.set(sk, 1);
  await env.DB.prepare('UPDATE worlds SET visits = visits + 1 WHERE address = ?').bind(address).run();
  return json({ ok: true, visits: (row.visits || 0) + 1 });
}

// ---------- router ----------
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    if (origin && !allowedOrigins(env).includes(origin)) return json({ ok: false, error: 'origin_not_allowed' }, 403);
    return withCors(await handleRequest(req, env), origin, env);
  },
};
async function handleRequest(req, env) {
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: BASE_HEADERS });

      const url = new URL(req.url);
      let path = url.pathname.replace(/\/+$/, '') || '/';
      const seg = path.split('/').filter(Boolean).map((s) => {
        try { return decodeURIComponent(s); } catch { return '\u0000'; }
      });

      if (req.method === 'GET') {
        if (path === '/' || path === '/health') return json({ ok: true, service: 'omniverse-api' });
        if (seg[0] === 'worlds' && seg.length === 1) return directory(env);
        if (seg[0] === 'worlds' && seg.length === 3) return getWorld(env, seg[1], seg[2]);
        if (seg[0] === 'identity' && seg.length === 2) return getIdentity(env, seg[1]);
      } else if (req.method === 'POST') {
        if (path === '/identity/register') return register(req, env);
        if (path === '/worlds/publish') return publish(req, env);
        if (path === '/worlds/delete') return remove(req, env);
        if (path === '/worlds/visit') return visit(req, env);
      }
      return fail('not_found', 404);
    } catch (e) {
      return fail('server_error', 500);   // never leak stack traces
    }
}
