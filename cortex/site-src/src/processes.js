// CORTEX Process Manager — observable app-window lifecycle coordination.
// This is cooperative JavaScript process management, not OS-level process isolation.
const processes = new Map();
let sequence = 0;
const VALID = new Set(['starting', 'running', 'background', 'suspended', 'crashed', 'terminated']);
const TERMINAL = new Set(['crashed', 'terminated']);
const MAX_HISTORY = 120;
const history = [];

function emit(type, detail) {
  try {
    if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') {
      document.dispatchEvent(new CustomEvent(`cortex:process-${type}`, { detail }));
    }
  } catch { /* Process telemetry must not break the shell. */ }
}
function record(process, from, to, reason = '') {
  history.push({ at: Date.now(), pid: process.pid, appId: process.appId, windowId: process.windowId, from, to, reason: String(reason).slice(0, 96) });
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
  emit('state', history[history.length - 1]);
}

export function createProcess(appId, windowId, resources, hooks = {}) {
  const app = String(appId || 'unknown');
  const win = String(windowId || `window-${++sequence}`);
  const pid = `proc-${++sequence}`;
  const startedAt = Date.now();
  let state = 'starting';
  let endedAt = null;
  let reason = '';
  const listeners = new Set();
  const process = {
    pid, appId: app, windowId: win,
    get state() { return state; },
    get active() { return !TERMINAL.has(state); },
    setState(next, why = '') {
      const target = String(next || '');
      if (!VALID.has(target) || TERMINAL.has(state)) return false;
      if (target === state) return true;
      const previous = state;
      state = target;
      reason = String(why).slice(0, 96);
      if (TERMINAL.has(target)) endedAt = Date.now();
      record(process, previous, target, reason);
      for (const listener of [...listeners]) { try { listener(process.snapshot()); } catch {} }
      try { hooks.onState?.(process.snapshot()); } catch (error) { emit('hook-error', { pid, message: String(error?.message || error) }); }
      return true;
    },
    onState(listener) {
      if (typeof listener !== 'function' || TERMINAL.has(state)) return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    suspend() {
      if (!process.active || state === 'suspended') return false;
      try { hooks.onSuspend?.(); } catch (error) { emit('hook-error', { pid, message: String(error?.message || error) }); }
      return process.setState('suspended', 'requested');
    },
    resume() {
      if (!process.active || state !== 'suspended') return false;
      try { hooks.onResume?.(); } catch (error) { emit('hook-error', { pid, message: String(error?.message || error) }); }
      return process.setState('running', 'resumed');
    },
    terminate(why = 'closed') {
      if (!process.active) return false;
      try { hooks.onTerminate?.(why); } catch (error) { emit('hook-error', { pid, message: String(error?.message || error) }); }
      return process.setState('terminated', why);
    },
    crash(error) {
      if (!process.active) return false;
      const message = String(error?.message || error || 'unknown error').slice(0, 240);
      try { hooks.onCrash?.(message); } catch {}
      return process.setState('crashed', message);
    },
    snapshot() {
      return { pid, appId: app, windowId: win, state, active: process.active, ageMs: Math.max(0, (endedAt ?? Date.now()) - startedAt), startedAt, endedAt, reason };
    },
  };
  pruneTerminatedProcesses({ keep: 80 });
  processes.set(pid, process);
  record(process, null, 'starting', 'created');
  process.setState('running', 'initialized');
  resources?.addCleanup(() => process.terminate('resource-scope-disposed'));
  return process;
}

export function getProcess(pid) { return processes.get(String(pid)) || null; }
export function listProcesses({ includeTerminated = false } = {}) {
  return [...processes.values()].filter(p => includeTerminated || p.active).map(p => p.snapshot());
}
export function terminateAppProcesses(appId, reason = 'app-terminated') {
  const app = String(appId || '');
  let count = 0;
  for (const process of processes.values()) if (process.appId === app && process.terminate(reason)) count++;
  return count;
}
export function getProcessDiagnostics() {
  const active = [...processes.values()].filter(p => p.active);
  const counts = { starting: 0, running: 0, background: 0, suspended: 0, crashed: 0, terminated: 0 };
  for (const p of processes.values()) counts[p.state] = (counts[p.state] || 0) + 1;
  return { version: '5.17.0', activeCount: active.length, totalTracked: processes.size, counts, processes: active.map(p => p.snapshot()), history: history.slice(-MAX_HISTORY) };
}
export function pruneTerminatedProcesses({ keep = 40 } = {}) {
  const limit = Math.max(0, Math.min(200, Number(keep) || 0));
  const ended = [...processes.values()].filter(p => !p.active);
  const remove = Math.max(0, ended.length - limit);
  for (const p of ended.slice(0, remove)) processes.delete(p.pid);
  return remove;
}
export function resetProcessManagerForTests() {
  for (const p of processes.values()) if (p.active) p.terminate('test-reset');
  processes.clear(); history.length = 0; sequence = 0;
}
