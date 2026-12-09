// CORTEX Kernel — app runtime registry and namespaced event fabric.
// This is lifecycle coordination inside the shared JS realm, not a security sandbox.
const runtimes = new Map();
const listeners = new Map();
const MAX_LISTENERS_PER_APP = 64;
const MAX_EVENT_NAME = 48;
let sequence = 0;

function safeCall(fn, value) { try { fn(value); } catch { /* One subscriber must not interrupt other runtimes. */ } }

export function publishKernelEvent(type, detail = {}) {
  const key = String(type || '').slice(0, 96);
  const bucket = listeners.get(key);
  if (!bucket?.size) return 0;
  const payload = detail && typeof detail === 'object' ? detail : { value: detail };
  for (const fn of [...bucket]) safeCall(fn, payload);
  return bucket.size;
}

export function subscribeKernelEvent(type, handler) {
  const key = String(type || '').slice(0, 96);
  if (!key || typeof handler !== 'function') return () => {};
  if (!listeners.has(key)) listeners.set(key, new Set());
  const bucket = listeners.get(key);
  bucket.add(handler);
  return () => { bucket.delete(handler); if (!bucket.size) listeners.delete(key); };
}

export function createKernelSession(appId, windowId, resources) {
  const app = String(appId || 'unknown');
  const id = String(windowId || `kernel-${++sequence}`);
  const key = `${app}:${id}`;
  const createdAt = Date.now();
  let active = true;
  let state = 'starting';
  const ownedListeners = new Set();
  const ownedCleanups = new Set();

  const session = {
    id, appId: app,
    get active() { return active; },
    setState(next) {
      if (!active) return false;
      state = String(next || 'unknown').slice(0, 32);
      publishKernelEvent('kernel:runtime-state', { appId: app, windowId: id, state });
      return true;
    },
    emit(type, detail = {}) {
      if (!active) return false;
      const event = String(type || '').replace(/[^a-z0-9._-]/gi, '').slice(0, MAX_EVENT_NAME);
      if (!event) return false;
      publishKernelEvent(`app:${app}:${event}`, { appId: app, windowId: id, detail });
      return true;
    },
    subscribe(type, handler) {
      if (!active || typeof handler !== 'function' || ownedListeners.size >= MAX_LISTENERS_PER_APP) return () => {};
      const event = String(type || '').replace(/[^a-z0-9._-]/gi, '').slice(0, MAX_EVENT_NAME);
      if (!event) return () => {};
      const remove = subscribeKernelEvent(`app:${app}:${event}`, handler);
      ownedListeners.add(remove);
      const dispose = () => { remove(); ownedListeners.delete(remove); };
      resources?.addCleanup(dispose);
      return dispose;
    },
    onCleanup(fn) {
      if (typeof fn !== 'function') return () => {};
      if (!active) { try { fn(); } catch {} return () => {}; }
      let registered = true;
      ownedCleanups.add(fn);
      const remove = () => { registered = false; ownedCleanups.delete(fn); };
      resources?.addCleanup(() => {
        if (!registered) return;
        remove();
        try { fn(); } catch (error) { publishKernelEvent('kernel:cleanup-error', { appId: app, message: String(error?.message || error) }); }
      });
      return remove;
    },
    snapshot() { return { id, appId: app, state, active, ageMs: Math.max(0, Date.now() - createdAt), listeners: ownedListeners.size, cleanups: ownedCleanups.size }; },
    dispose(reason = 'closed') {
      if (!active) return false;
      active = false;
      for (const remove of [...ownedListeners]) remove();
      ownedListeners.clear();
      // Cleanup callbacks are owned and executed by the Resource Manager.
      ownedCleanups.clear();
      runtimes.delete(key);
      publishKernelEvent('kernel:runtime-disposed', { appId: app, windowId: id, reason });
      return true;
    },
  };
  runtimes.set(key, session);
  resources?.addCleanup(() => session.dispose('resource-scope-disposed'));
  publishKernelEvent('kernel:runtime-created', session.snapshot());
  return session;
}

export function getKernelDiagnostics() {
  const sessions = [...runtimes.values()].map(session => session.snapshot());
  let subscriberCount = 0;
  for (const bucket of listeners.values()) subscriberCount += bucket.size;
  return { version: '5.15.0', activeRuntimes: sessions.length, eventTopics: listeners.size, subscribers: subscriberCount, sessions };
}

export function resetKernelForTests() {
  for (const session of [...runtimes.values()]) session.dispose('test-reset');
  listeners.clear();
  sequence = 0;
}
