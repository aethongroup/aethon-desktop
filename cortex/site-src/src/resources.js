// CORTEX Resource Manager — app-scoped cleanup and lightweight runtime telemetry.
// Apps opt in through the third argument passed to app.render(); legacy apps remain compatible.
const scopes = new Map();
const recoveryHandlers = new Map();
let nextScope = 0;

function emit(type, detail = {}) {
  try {
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      document.dispatchEvent(new CustomEvent(`cortex:${type}`, { detail }));
    }
  } catch { /* Telemetry must never interrupt the shell. */ }
}

function safeCleanup(fn) {
  try { fn(); } catch (error) { emit('resource-cleanup-error', { message: String(error?.message || error) }); }
}

export function createResourceScope(appId, options = {}) {
  const id = String(options.id || `scope-${++nextScope}`);
  const scope = {
    id, appId: String(appId || 'unknown'), createdAt: Date.now(), active: true,
    cleanups: new Set(), timers: new Map(), listeners: new Set(),
    addCleanup(fn) {
      if (typeof fn !== 'function') return () => {};
      if (!scope.active) { safeCleanup(fn); return () => {}; }
      scope.cleanups.add(fn);
      return () => scope.cleanups.delete(fn);
    },
    timeout(fn, delay, ...args) {
      if (!scope.active || typeof fn !== 'function') return null;
      const token = setTimeout(() => { scope.timers.delete(token); if (scope.active) fn(...args); }, delay);
      scope.timers.set(token, 'timeout');
      return token;
    },
    interval(fn, delay, ...args) {
      if (!scope.active || typeof fn !== 'function') return null;
      const token = setInterval(() => { if (scope.active) fn(...args); }, delay);
      scope.timers.set(token, 'interval');
      return token;
    },
    clearTimer(token) {
      const kind = scope.timers.get(token);
      if (kind === 'interval') clearInterval(token);
      else if (kind === 'timeout') clearTimeout(token);
      scope.timers.delete(token);
    },
    listen(target, type, handler, listenerOptions) {
      if (!scope.active || !target?.addEventListener || typeof handler !== 'function') return () => {};
      target.addEventListener(type, handler, listenerOptions);
      const remove = () => {
        try { target.removeEventListener(type, handler, listenerOptions); } catch {}
        scope.listeners.delete(remove);
      };
      scope.listeners.add(remove);
      return remove;
    },
    dispose(reason = 'closed') { return disposeResourceScope(id, reason); },
    snapshot() {
      return { id, appId: scope.appId, active: scope.active, ageMs: Math.max(0, Date.now() - scope.createdAt), timers: scope.timers.size, listeners: scope.listeners.size, cleanups: scope.cleanups.size };
    },
  };
  scopes.set(id, scope);
  emit('resource-scope-created', scope.snapshot());
  return scope;
}

export function disposeResourceScope(id, reason = 'closed') {
  const scope = scopes.get(String(id));
  if (!scope || !scope.active) return false;
  scope.active = false;
  for (const [token, kind] of scope.timers) {
    if (kind === 'interval') clearInterval(token); else clearTimeout(token);
  }
  scope.timers.clear();
  for (const remove of [...scope.listeners]) safeCleanup(remove);
  scope.listeners.clear();
  for (const cleanup of [...scope.cleanups].reverse()) safeCleanup(cleanup);
  scope.cleanups.clear();
  scopes.delete(scope.id);
  emit('resource-scope-disposed', { id: scope.id, appId: scope.appId, reason });
  return true;
}

export function registerAppRecovery(appId, handler) {
  if (!appId || typeof handler !== 'function') return () => {};
  recoveryHandlers.set(String(appId), handler);
  return () => { if (recoveryHandlers.get(String(appId)) === handler) recoveryHandlers.delete(String(appId)); };
}

export async function recoverApp(appId, context = {}) {
  const handler = recoveryHandlers.get(String(appId));
  if (!handler) return { ok: false, reason: 'no-recovery-handler' };
  try {
    const result = await handler(context);
    emit('app-recovered', { appId: String(appId) });
    return { ok: true, result };
  } catch (error) {
    emit('app-recovery-failed', { appId: String(appId), message: String(error?.message || error) });
    return { ok: false, reason: 'recovery-failed', message: String(error?.message || error) };
  }
}

export function getResourceDiagnostics() {
  let timers = 0, listeners = 0, cleanups = 0;
  const activeScopes = [...scopes.values()].map(scope => {
    const item = scope.snapshot(); timers += item.timers; listeners += item.listeners; cleanups += item.cleanups;
    return item;
  });
  let memory = null;
  try {
    const m = performance?.memory;
    if (m && Number.isFinite(m.usedJSHeapSize)) memory = { usedBytes: m.usedJSHeapSize, totalBytes: m.totalJSHeapSize, limitBytes: m.jsHeapSizeLimit };
  } catch {}
  return { activeScopes: activeScopes.length, timers, listeners, cleanups, recoveryHandlers: recoveryHandlers.size, memory, scopes: activeScopes };
}

export function resetResourceManagerForTests() {
  for (const id of [...scopes.keys()]) disposeResourceScope(id, 'test-reset');
  recoveryHandlers.clear();
  nextScope = 0;
}
