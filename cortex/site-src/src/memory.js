// CORTEX Memory Manager — bounded, app-scoped volatile cache.
// This manages CORTEX-owned cache data; it cannot measure or cap a tab's real JS heap.
const sessions = new Map();
let sequence = 0;
const DEFAULTS = { maxEntries: 128, maxBytes: 512 * 1024 };

function byteLength(value) {
  try { return new TextEncoder().encode(value).byteLength; }
  catch { return value.length * 2; }
}
function emit(type, detail = {}) {
  try { if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') document.dispatchEvent(new CustomEvent(`cortex:memory-${type}`, { detail })); } catch {}
}

export function createMemorySession(appId, windowId, resources, options = {}) {
  const id = String(options.id || `memory-${++sequence}`);
  const app = String(appId || 'unknown');
  const maxEntries = Math.max(1, Math.min(2048, Number(options.maxEntries) || DEFAULTS.maxEntries));
  const maxBytes = Math.max(1024, Math.min(8 * 1024 * 1024, Number(options.maxBytes) || DEFAULTS.maxBytes));
  const entries = new Map();
  let bytes = 0, active = true, hits = 0, misses = 0, evictions = 0;
  const expired = (entry) => entry.expiresAt !== null && entry.expiresAt <= Date.now();
  function remove(key, reason = 'removed') {
    const entry = entries.get(key);
    if (!entry) return false;
    entries.delete(key); bytes = Math.max(0, bytes - entry.bytes);
    if (reason === 'evicted') evictions++;
    return true;
  }
  function pruneExpired() { for (const [key, entry] of entries) if (expired(entry)) remove(key, 'expired'); }
  const session = {
    id, appId: app, windowId: String(windowId || ''),
    get active() { return active; },
    set(key, value, options = {}) {
      if (!active || key === undefined || key === null) return false;
      const name = String(key).slice(0, 160);
      if (!name) return false;
      let serialized;
      try { serialized = JSON.stringify(value); } catch { return false; }
      if (serialized === undefined) return false;
      const size = byteLength(serialized);
      if (size > maxBytes) return false;
      pruneExpired(); remove(name);
      while (entries.size >= maxEntries || bytes + size > maxBytes) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) return false;
        remove(oldest, 'evicted');
      }
      const ttl = Number(options.ttlMs);
      entries.set(name, { serialized, bytes: size, createdAt: Date.now(), accessedAt: Date.now(), expiresAt: Number.isFinite(ttl) && ttl > 0 ? Date.now() + ttl : null });
      bytes += size;
      emit('cache-set', { appId: app, key: name, bytes: size });
      return true;
    },
    get(key, fallback = null) {
      if (!active) return fallback;
      const name = String(key);
      const entry = entries.get(name);
      if (!entry || expired(entry)) { if (entry) remove(name, 'expired'); misses++; return fallback; }
      entry.accessedAt = Date.now();
      // Refresh insertion order for LRU eviction.
      entries.delete(name); entries.set(name, entry);
      hits++;
      try { return JSON.parse(entry.serialized); } catch { remove(name); misses++; return fallback; }
    },
    has(key) { return active && entries.has(String(key)) && !expired(entries.get(String(key))); },
    delete(key) { return remove(String(key)); },
    clear() { entries.clear(); bytes = 0; },
    stats() { pruneExpired(); return { id, appId: app, windowId: session.windowId, active, entries: entries.size, bytes, maxEntries, maxBytes, hits, misses, evictions }; },
    dispose() { if (!active) return false; active = false; entries.clear(); bytes = 0; sessions.delete(id); emit('session-disposed', { id, appId: app }); return true; },
  };
  sessions.set(id, session);
  resources?.addCleanup(() => session.dispose());
  emit('session-created', session.stats());
  return session;
}

export function getMemoryDiagnostics() {
  const list = [...sessions.values()].map(s => s.stats());
  return { activeSessions: list.length, entries: list.reduce((n, x) => n + x.entries, 0), cachedBytes: list.reduce((n, x) => n + x.bytes, 0), sessions: list };
}
export function resetMemoryManagerForTests() { for (const s of [...sessions.values()]) s.dispose(); sequence = 0; }
