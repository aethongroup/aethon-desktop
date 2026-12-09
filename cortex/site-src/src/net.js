import { store } from './store.js';
import { notify } from './notifs.js';

// Network client: talks to the omniverse-api Worker (Cloudflare D1).
// Everything here is best-effort: the app keeps working fully offline/local,
// and network sync failures only affect the shared directory.
const API = 'https://omniverse-api.aethongroup.workers.dev';

// Security: neutralise HTML-significant characters in everything the shared directory returns (stored XSS).
const SAFE = { '&': '\uFF06', '<': '\u2039', '>': '\u203A', '"': '\u201D', "'": '\u2019', '`': '\u02CB' };
function clean(v) {
  if (typeof v === 'string') return v.replace(/[&<>"'`]/g, c => SAFE[c]);
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = k === 'key' ? v[k] : clean(v[k]); return o; }
  return v;
}
export function esc(v) { return String(v == null ? '' : v).replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';'); }

async function call(path, opts = {}) {
  try {
    const r = await fetch(API + path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body).replace(/cortex:\/\//g, 'omni://') : undefined,   // the shared directory still stores omni:// addresses
    });
    /* A status code is transport, not content. The edge has answered this app with its own HTML shell and
       a 200 before (a Worker route missing, a rewrite falling through, a proxy in the way). Parsing that as
       data is how a client ends up storing a web page as its state, so a body that is not JSON takes the
       same path as no answer at all - never a third path nobody tests. */
    const text = await r.text();
    let d = null;
    try { d = JSON.parse(text || '{}'); } catch (e) { d = null; }
    if (d === null || typeof d !== 'object') return { ok: false, error: 'not-json', status: r.status };
    const body = clean(JSON.parse(JSON.stringify(d).replace(/omni:\/\//g, 'cortex://')));
    if (!r.ok) return { ...body, ok: false, error: body.error || 'http-' + r.status, status: r.status };
    return body;
  } catch (e) {
    return { ok: false, error: 'offline' };
  }
}

export function netKey() {
  return store.get('netkey', null);
}

export async function registerIdentity(name, handle) {
  const d = await call('/identity/register', { method: 'POST', body: { name, handle } });
  /* Never write an identity into the store that is not the shape this app asked for: if it has no key and
     no handle it is not an identity, whatever the status said. The store is what the next cold start
     reads, and a cache is a promise. */
  const isIdentity = !!(d && d.ok && typeof d.key === 'string' && d.key && d.identity && typeof d.identity.handle === 'string' && d.identity.handle);
  if (isIdentity) {
    store.set('netkey', { handle: d.identity.handle, key: d.key });
    notify({ app: 'Network', icon: '🪪', titleKey: 'Identity registered', bodyKey: 'Your handle now resolves on the Network.' });
  } else if (d.error === 'handle_taken') {
    notify({ app: 'Network', icon: '🪪', titleKey: 'Handle already taken', bodyKey: 'This handle is registered on the network; your identity stays local.' });
  }
  return d;
}

const inflight = new Map();

export async function publishWorld(w) {
  const nk = netKey();
  if (!nk) return { ok: false, error: 'no_network_identity' };
  const key = w.address || '';
  if (inflight.has(key)) return inflight.get(key);
  const slug = key.split('/').pop();
  const p = (async () => {
    const d = await call('/worlds/publish', {
      method: 'POST',
      body: { handle: nk.handle, key: nk.key, world: { name: w.name, slug, kind: w.kind || 'community', desc: w.desc || '' } },
    });
    if (d.ok) notify({ app: 'Network', icon: '🌍', titleKey: 'Space published', bodyKey: 'Your space is listed in the shared Network directory.' });
    else notify({ app: 'Network', icon: '🌍', titleKey: 'Publish pending', bodyKey: 'Saved on this device; the network was unreachable. It will retry on the next edit.' });
    return d;
  })();
  inflight.set(key, p);
  p.finally(() => setTimeout(() => inflight.delete(key), 3000));
  return p;
}

export async function unpublishWorld(address) {
  const nk = netKey();
  if (!nk) return { ok: false, error: 'no_network_identity' };
  const d = await call('/worlds/delete', { method: 'POST', body: { handle: nk.handle, key: nk.key, address } });
  if (d.ok) notify({ app: 'Network', icon: '🗑', titleKey: 'Space removed', bodyKey: 'Your space was removed from the shared directory.' });
  return d;
}

export async function directory() {
  const d = await call('/worlds');
  return d.ok ? d.worlds : null;
}

export async function resolveWorld(owner, slug) {
  const d = await call(`/worlds/${owner}/${slug}`);
  return d.ok ? d.world : null;
}

export async function resolveIdentity(handle) {
  const d = await call(`/identity/${handle}`);
  return d.ok ? d : null;
}

export async function visitWorldRemote(address) {
  const d = await call('/worlds/visit', { method: 'POST', body: { address } });
  return d.ok ? d.visits : null;
}
