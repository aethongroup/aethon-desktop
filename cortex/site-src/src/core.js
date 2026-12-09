// CORTEX Core Runtime — lightweight lifecycle and diagnostics layer.
// Kept dependency-free so it can run in browsers, workers and Node tests.
const MAX_ERRORS = 40;
const startedAt = Date.now();
const appStates = new Map();
const errors = [];
const counters = { opened: 0, closed: 0, focused: 0, renderFailures: 0 };

function publish(name, detail = {}) {
  try {
    if (typeof document !== 'undefined' && typeof document.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      document.dispatchEvent(new CustomEvent(`cortex:${name}`, { detail }));
    }
  } catch { /* Diagnostics must never interrupt the shell. */ }
}

export function setAppState(appId, state, detail = {}) {
  if (!appId || typeof appId !== 'string') return false;
  const record = { appId, state, at: Date.now(), ...detail };
  appStates.set(appId, record);
  if (state === 'open') counters.opened++;
  if (state === 'closed') counters.closed++;
  if (state === 'focused') counters.focused++;
  if (state === 'error') counters.renderFailures++;
  publish('app-state', record);
  return true;
}

export function reportCoreError(scope, error) {
  const record = {
    scope: String(scope || 'runtime').slice(0, 80),
    message: String(error?.message || error || 'Unknown error').slice(0, 500),
    at: Date.now(),
  };
  errors.push(record);
  if (errors.length > MAX_ERRORS) errors.splice(0, errors.length - MAX_ERRORS);
  publish('error', record);
  return record;
}

export function getCoreDiagnostics() {
  return {
    version: '5.20.0',
    uptimeMs: Math.max(0, Date.now() - startedAt),
    counters: { ...counters },
    apps: [...appStates.values()].map((item) => ({ ...item })),
    errors: errors.map((item) => ({ ...item })),
  };
}

export function resetCoreDiagnostics() {
  appStates.clear();
  errors.length = 0;
  for (const key of Object.keys(counters)) counters[key] = 0;
  publish('diagnostics-reset');
}
