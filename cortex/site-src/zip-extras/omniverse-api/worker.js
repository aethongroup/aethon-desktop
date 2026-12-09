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
  'Access-Control-Allow-Origin': '*',          // no cookies / credentials are used, so * is fine
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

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
  const slug = typeof w.slug === 'string' && SLUG_RE.test(w.slug) ? w.slug : null;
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
    visits,
  };
}

function publicIdentity(rec) {
  if (!rec || typeof rec.handle !== 'string' || !HANDLE_ANY.test(rec.handle)) return null;
  return {
    handle: rec.handle,
    name: cleanText(rec.name, MAX_NAME) || rec.handle,
    address: `omni://user/${rec.handle}`,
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

// Only the SHA-256 of a key is stored, so a database leak is not an account takeover.
async function authenticate(env, handle, key) {
  if (typeof handle !== 'string' || !HANDLE_ANY.test(handle)) return null;
  if (typeof key !== 'string' || key.length < 20 || key.length > 100) return null;
  const rec = await env.OMNI_KV.get(`id:${handle}`, 'json');
  const hash = await sha256hex(key);                 // always hash, so timing doesn't reveal if the handle exists
  if (!rec) return null;
  if (rec.keyHash) return safeEqual(hash, rec.keyHash) ? rec : null;

  // Identities written by an older version stored the key in clear (`key`).
  // On the first successful use, upgrade the record in place: keep only the hash.
  if (typeof rec.key === 'string' && safeEqual(rec.key, key)) {
    const upgraded = { ...rec, keyHash: hash };
    delete upgraded.key;
    await env.OMNI_KV.put(`id:${handle}`, JSON.stringify(upgraded));
    return upgraded;
  }
  return null;
}

// ---------- rate limiting ----------
function clientIp(req) { return req.headers.get('CF-Connecting-IP') || 'unknown'; }

async function limited(env, req, bucket) {
  const ip = clientIp(req);
  if (env.RL && typeof env.RL.limit === 'function') {           // Cloudflare Rate Limiting binding (preferred)
    const { success } = await env.RL.limit({ key: `${bucket}:${ip}` });
    return !success;
  }
  const minute = Math.floor(Date.now() / 60000);                // fallback: soft KV counter
  const k = `rl:${bucket}:${await sha256hex(ip)}:${minute}`;
  const n = Number(await env.OMNI_KV.get(k)) || 0;
  if (n >= LIMITS[bucket]) return true;
  await env.OMNI_KV.put(k, String(n + 1), { expirationTtl: 120 });
  return false;
}

// ---------- handlers ----------
async function register(req, env) {
  if (await limited(env, req, 'register')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;

  const handle = typeof data.handle === 'string' ? data.handle.trim().toLowerCase() : '';
  if (!HANDLE_NEW.test(handle)) return fail('invalid_handle');
  if (RESERVED.has(handle)) return fail('handle_taken', 409);   // same answer the app already understands
  const name = cleanText(data.name, MAX_NAME);
  if (!name) return fail('invalid_name');

  if (await env.OMNI_KV.get(`id:${handle}`)) return fail('handle_taken', 409);

  const key = newKey();
  const rec = { handle, name, keyHash: await sha256hex(key), created: Date.now() };
  await env.OMNI_KV.put(`id:${handle}`, JSON.stringify(rec));
  return json({ ok: true, key, identity: publicIdentity(rec) }, 201);
}

async function getIdentity(env, handle) {
  if (!HANDLE_ANY.test(handle)) return fail('not_found', 404);
  const rec = await env.OMNI_KV.get(`id:${handle}`, 'json');
  const identity = publicIdentity(rec);
  if (!identity) return fail('not_found', 404);

  const list = await env.OMNI_KV.list({ prefix: `w:${handle}/`, limit: MAX_WORLDS_PER_IDENTITY });
  const worlds = [];
  for (const k of list.keys) {
    const w = publicWorld(k.metadata);
    if (w) worlds.push({ name: w.name, kind: w.kind, address: w.address });
  }
  return json({ ok: true, identity, worlds }, 200, { 'Cache-Control': 'public, max-age=30' });
}

async function publish(req, env) {
  if (await limited(env, req, 'publish')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;

  const rec = await authenticate(env, data.handle, data.key);
  if (!rec) return fail('unauthorized', 401);

  const w = data.world;
  if (!w || typeof w !== 'object') return fail('invalid_world');
  const slug = typeof w.slug === 'string' ? w.slug : '';
  if (!SLUG_RE.test(slug)) return fail('invalid_slug');
  const name = cleanText(w.name, MAX_NAME);
  if (!name) return fail('invalid_name');
  const kind = KINDS.has(w.kind) ? w.kind : DEFAULT_KIND;
  const desc = cleanText(w.desc, MAX_DESC) || '';

  const k = `w:${rec.handle}/${slug}`;
  const existing = await env.OMNI_KV.get(k, 'json');
  if (!existing) {
    const mine = await env.OMNI_KV.list({ prefix: `w:${rec.handle}/`, limit: MAX_WORLDS_PER_IDENTITY + 1 });
    if (mine.keys.length >= MAX_WORLDS_PER_IDENTITY) return fail('too_many_worlds', 409);
  }

  const world = {
    owner: rec.handle, slug, name, kind, desc,
    visits: existing && Number.isFinite(existing.visits) ? existing.visits : 0,
    created: existing && existing.created ? existing.created : Date.now(),
    updated: Date.now(),
  };
  // the listing metadata is what /worlds returns, so one KV list() serves the whole directory
  await env.OMNI_KV.put(k, JSON.stringify(world), {
    metadata: { owner: world.owner, slug, name, kind, visits: world.visits },
  });
  return json({ ok: true, world: publicWorld(world) });
}

async function remove(req, env) {
  if (await limited(env, req, 'delete')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;

  const rec = await authenticate(env, data.handle, data.key);
  if (!rec) return fail('unauthorized', 401);
  const a = parseAddress(data.address);
  if (!a) return fail('invalid_address');
  if (a.owner !== rec.handle) return fail('forbidden', 403);     // you can only delete your own worlds

  await env.OMNI_KV.delete(`w:${a.owner}/${a.slug}`);
  return json({ ok: true });
}

async function directory(env) {
  const list = await env.OMNI_KV.list({ prefix: 'w:', limit: 1000 });
  const worlds = [];
  for (const k of list.keys) {
    const w = publicWorld(k.metadata);
    if (w) worlds.push({ name: w.name, kind: w.kind, address: w.address, visits: w.visits });
  }
  worlds.sort((a, b) => b.visits - a.visits);
  return json({ ok: true, worlds: worlds.slice(0, DIRECTORY_LIMIT) }, 200, { 'Cache-Control': 'public, max-age=30' });
}

async function getWorld(env, owner, slug) {
  if (!HANDLE_ANY.test(owner) || !SLUG_RE.test(slug)) return fail('not_found', 404);
  const w = publicWorld(await env.OMNI_KV.get(`w:${owner}/${slug}`, 'json'));
  if (!w) return fail('not_found', 404);
  return json({ ok: true, world: w }, 200, { 'Cache-Control': 'public, max-age=30' });
}

// one counted visit per IP per world per hour
async function visit(req, env) {
  if (await limited(env, req, 'visit')) return fail('rate_limited', 429);
  const { data, err } = await readJson(req);
  if (err) return err;
  const a = parseAddress(data.address);
  if (!a) return fail('invalid_address');

  const k = `w:${a.owner}/${a.slug}`;
  const world = await env.OMNI_KV.get(k, 'json');
  if (!world) return fail('not_found', 404);

  const seenKey = `seen:${await sha256hex(`${clientIp(req)}|${k}`)}`;
  if (!(await env.OMNI_KV.get(seenKey))) {
    world.visits = (Number.isFinite(world.visits) ? world.visits : 0) + 1;
    await env.OMNI_KV.put(k, JSON.stringify(world), {
      metadata: { owner: a.owner, slug: a.slug, name: world.name, kind: world.kind, visits: world.visits },
    });
    await env.OMNI_KV.put(seenKey, '1', { expirationTtl: 3600 });
  }
  return json({ ok: true, visits: world.visits || 0 });
}

// ---------- router ----------
export default {
  async fetch(req, env) {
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
  },
};
