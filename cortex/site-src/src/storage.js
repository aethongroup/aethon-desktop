// CORTEX Storage Manager — app-namespaced persistent JSON storage.
// Namespacing is an API boundary, not a security sandbox between same-origin scripts.
const sessions = new Map();
let sequence = 0;
const DEFAULT_QUOTA = 512 * 1024;
function bytes(value) { try { return new TextEncoder().encode(value).byteLength; } catch { return value.length * 2; } }
function storageApi() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
function prefixFor(appId) { return `cortex:v1:${encodeURIComponent(appId)}:`; }
function emit(type, detail = {}) { try { if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') document.dispatchEvent(new CustomEvent(`cortex:storage-${type}`, { detail })); } catch {} }

export function createStorageSession(appId, windowId, resources, options = {}) {
  const app = String(appId || 'unknown');
  const id = String(options.id || `storage-${++sequence}`);
  const prefix = prefixFor(app);
  const quotaBytes = Math.max(1024, Math.min(5 * 1024 * 1024, Number(options.quotaBytes) || DEFAULT_QUOTA));
  let active = true;
  function keys() {
    const store = storageApi(); if (!store) return [];
    const found = [];
    try { for (let i = 0; i < store.length; i++) { const key = store.key(i); if (key?.startsWith(prefix)) found.push(key); } } catch {}
    return found;
  }
  function usage() { const store = storageApi(); if (!store) return { entries: 0, bytes: 0 }; let total = 0, count = 0; for (const key of keys()) { const value = store.getItem(key) || ''; total += bytes(key) + bytes(value); count++; } return { entries: count, bytes: total }; }
  function fullKey(key) { return prefix + encodeURIComponent(String(key).slice(0, 160)); }
  const session = {
    id, appId: app, windowId: String(windowId || ''),
    get active() { return active; },
    get(key, fallback = null) {
      if (!active) return fallback;
      const store = storageApi(); if (!store) return fallback;
      try { const raw = store.getItem(fullKey(key)); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; }
    },
    set(key, value) {
      if (!active || key === undefined || key === null) return false;
      const store = storageApi(); if (!store) return false;
      let raw; try { raw = JSON.stringify(value); } catch { return false; }
      if (raw === undefined) return false;
      const target = fullKey(key);
      try {
        const previous = store.getItem(target) || '';
        const current = usage().bytes - (store.getItem(target) === null ? 0 : bytes(target) + bytes(previous));
        const projected = current + bytes(target) + bytes(raw);
        if (projected > quotaBytes) return false;
        store.setItem(target, raw);
        emit('value-set', { appId: app, key: String(key).slice(0, 160), bytes: bytes(raw) });
        return true;
      } catch (error) { emit('write-error', { appId: app, message: String(error?.message || error) }); return false; }
    },
    remove(key) { if (!active) return false; const store = storageApi(); if (!store) return false; try { const target = fullKey(key); const existed = store.getItem(target) !== null; store.removeItem(target); return existed; } catch { return false; } },
    keys() { if (!active) return []; return keys().map(key => { try { return decodeURIComponent(key.slice(prefix.length)); } catch { return key.slice(prefix.length); } }); },
    clear() { if (!active) return 0; const store = storageApi(); if (!store) return 0; let count = 0; for (const key of keys()) { try { store.removeItem(key); count++; } catch {} } emit('namespace-cleared', { appId: app, count }); return count; },
    stats() { return { id, appId: app, windowId: session.windowId, active, ...usage(), quotaBytes, available: !!storageApi() }; },
    dispose() { if (!active) return false; active = false; sessions.delete(id); emit('session-disposed', { id, appId: app }); return true; },
  };
  sessions.set(id, session);
  resources?.addCleanup(() => session.dispose());
  emit('session-created', session.stats());
  return session;
}
export function getStorageDiagnostics() { const list = [...sessions.values()].map(s => s.stats()); return { activeSessions: list.length, entries: list.reduce((n, x) => n + x.entries, 0), bytes: list.reduce((n, x) => n + x.bytes, 0), sessions: list }; }
export function resetStorageManagerForTests() { for (const s of [...sessions.values()]) s.dispose(); sequence = 0; }
