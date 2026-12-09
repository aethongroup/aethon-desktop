import { siteSuggest, webSearchRow } from './sites.js';
import { store } from './store.js';
import { t } from './i18n.js';
import { publishWorld, unpublishWorld } from './net.js';

// cortex:// registry. This is the CORTEX protocol foundation: one address space
// for apps, worlds and identities. Local worlds resolve on-device; worlds a
// user publishes also live in the Network directory (omniverse-api).

export const BUILTIN_WORLDS = [
  {
    id: 'plaza', name: 'Genesis Plaza', nameKey: 'Genesis Plaza', kind: 'community',
    address: 'cortex://world/aethon/genesis-plaza',
    descKey: 'The first public square of CORTEX. A starting point for explorers.',
    demo: true,
  },
  {
    id: 'campus', name: 'DATUM Campus', nameKey: 'DATUM Campus', kind: 'education',
    address: 'cortex://world/aethon/campus',
    descKey: 'Education world demo: lecture halls and labs will live here.',
    demo: true,
  },
  {
    id: 'souk', name: 'Digital Souk', nameKey: 'Digital Souk', kind: 'commerce',
    address: 'cortex://world/aethon/digital-souk',
    descKey: 'Commerce world demo: storefronts and market stalls. Trading is not enabled.',
    demo: true,
  },
];

// Display name: built-in demo worlds carry a translation key; worlds a
// person creates keep the name they typed.
export function worldName(w) {
  if (!w) return '';
  return w.nameKey ? t(w.nameKey) : w.name;
}

export function allWorlds() {
  return [...BUILTIN_WORLDS, ...store.get('worlds', [])];
}

export function slug(s) {
  return (s || 'world').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'world';
}

export function createWorld({ name, template, desc, nameKey }) {
  const user = store.get('identity', null);
  const owner = user ? user.handle : 'guest';
  const worlds = store.get('worlds', []);
  const w = {
    id: 'w' + Date.now().toString(36),
    name, template, kind: template, desc: desc || '',
    ...(nameKey ? { nameKey } : {}),
    address: `cortex://world/${owner}/${slug(name)}`,
    created: Date.now(),
    local: true,
    layout: [],
  };
  worlds.push(w);
  store.set('worlds', worlds);
  if (user) publishWorld(w);
  return w;
}

export function deleteWorld(id) {
  const victim = store.get('worlds', []).find(w => w.id === id);
  store.set('worlds', store.get('worlds', []).filter(w => w.id !== id));
  store.set('recentWorlds', store.get('recentWorlds', []).filter(x => x !== id));
  if (victim) unpublishWorld(victim.address);
}

export function findWorld(id) {
  return allWorlds().find(w => w.id === id) || null;
}

export function updateWorld(id, patch) {
  const worlds = store.get('worlds', []);
  const i = worlds.findIndex(w => w.id === id);
  if (i === -1) return null;
  worlds[i] = { ...worlds[i], ...patch };
  store.set('worlds', worlds);
  if (store.get('identity', null)) publishWorld(worlds[i]);
  return worlds[i];
}

export function recentWorlds() {
  const ids = store.get('recentWorlds', []);
  const all = allWorlds();
  return ids.map(id => all.find(w => w.id === id)).filter(Boolean).slice(0, 6);
}
export function visitWorld(id) {
  const ids = store.get('recentWorlds', []).filter(x => x !== id);
  ids.unshift(id);
  store.set('recentWorlds', ids.slice(0, 10));
  const w = findWorld(id);
  if (w) {
    const v = store.get('visits', {});
    v[w.address] = (v[w.address] || 0) + 1;
    store.set('visits', v);
  }
}

export function visitCount(address) {
  return (store.get('visits', {}) || {})[address] || 0;
}

// Resolve a cortex:// address to something renderable.
export function resolveOmni(address) {
  if (address) address = address.replace(/^omni:\/\//, 'cortex://');   // old saved addresses still work
  if (!address || !address.startsWith('cortex://')) return null;
  const rest = address.slice('cortex://'.length);
  const parts = rest.split('/').filter(Boolean);
  if (!parts.length || parts[0] === 'home' || parts[0] === 'start') return { type: 'home' };
  if (parts[0] === 'app' && parts[1]) return { type: 'app', app: parts[1] };
  if (parts[0] === 'world') {
    const w = allWorlds().find(w => w.address === address);
    if (w) return { type: 'world', world: w };
    return { type: 'missing', address };
  }
  if (parts[0] === 'user') {
    const id = store.get('identity', null);
    if (id && parts[1] === id.handle) return { type: 'user', user: id };
    return { type: 'user-missing', address };
  }
  return { type: 'missing', address };
}

export function searchAll(q) {
  q = (q || '').trim().toLowerCase();
  if (!q) return [];
  const results = [];
  const { APPS } = window.__omni || {};
  if (APPS) {
    for (const [id, a] of Object.entries(APPS)) {
      const name = t(a.nameKey);
      if (name.toLowerCase().includes(q) || a.nameKey.toLowerCase().includes(q)) {
        results.push({ type: 'app', id, title: name, icon: a.icon, address: `cortex://app/${id}` });
      }
    }
  }
  for (const w of allWorlds()) {
    const dn = worldName(w);
    if (w.name.toLowerCase().includes(q) || dn.toLowerCase().includes(q) || w.address.includes(q)) {
      results.push({ type: 'world', id: w.id, title: dn, icon: '🌍', address: w.address });
    }
  }
  for (const f of (store.get('files', []) || [])) {
    if (f.name.toLowerCase().includes(q) || (f.content || '').toLowerCase().includes(q)) {
      results.push({ type: 'file', id: f.id, title: f.name, icon: f.folder ? '📁' : '📄', address: `cortex://app/files` });
    }
  }
  if ('cortex://'.startsWith(q) || q.startsWith('omni:')) {
    const r = resolveOmni(q.startsWith('cortex://') ? q : null);
    if (r && r.type !== 'missing') results.unshift({ type: 'address', title: q, icon: '🔗', address: q });
  }
  const sites = siteSuggest(q, 6); const wr = webSearchRow(q);
  return [...results.filter(r => r.type === 'address'), ...results.filter(r => r.type !== 'address').slice(0, 10), ...sites, ...(wr ? [wr] : [])].slice(0, 22);
}
