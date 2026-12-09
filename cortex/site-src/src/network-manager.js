// CORTEX Network Manager — browser connectivity diagnostics and bounded retry queue.
const MAX_QUEUE = 50;
const MAX_HISTORY = 100;
const queue = new Map();
const history = [];
const listeners = new Set();
let initialized = false;
let sequence = 0;
let online = typeof navigator === 'undefined' ? null : !!navigator.onLine;
let lastChangeAt = Date.now();
let lastFlushAt = null;
let flushing = false;

function record(type, detail = {}) {
  history.unshift({ id: ++sequence, type, at: Date.now(), ...detail });
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  const snapshot = getNetworkDiagnostics();
  for (const fn of [...listeners]) { try { fn(snapshot); } catch {} }
}

export function getNetworkDiagnostics() {
  const c = typeof navigator !== 'undefined' ? navigator.connection || navigator.mozConnection || navigator.webkitConnection : null;
  return {
    online,
    browserOnline: typeof navigator === 'undefined' ? null : !!navigator.onLine,
    connection: c ? { effectiveType: c.effectiveType || null, downlink: Number.isFinite(c.downlink) ? c.downlink : null, rtt: Number.isFinite(c.rtt) ? c.rtt : null, saveData: !!c.saveData } : null,
    queuedJobs: queue.size,
    flushing,
    lastChangeAt,
    lastFlushAt,
    history: history.slice(0, 20),
    limits: { queue: MAX_QUEUE, history: MAX_HISTORY },
  };
}

export function subscribeNetwork(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  try { fn(getNetworkDiagnostics()); } catch {}
  return () => listeners.delete(fn);
}

export function initNetworkManager(target = globalThis) {
  if (initialized || !target?.addEventListener) return getNetworkDiagnostics();
  initialized = true;
  const update = (next) => {
    const value = !!next;
    if (online === value) return;
    online = value;
    lastChangeAt = Date.now();
    record(value ? 'online' : 'offline');
    if (value) flushNetworkQueue();
  };
  target.addEventListener('online', () => update(true));
  target.addEventListener('offline', () => update(false));
  const conn = target.navigator?.connection;
  conn?.addEventListener?.('change', () => record('connection-change'));
  online = typeof target.navigator?.onLine === 'boolean' ? target.navigator.onLine : online;
  record('initialized');
  return getNetworkDiagnostics();
}

// Jobs are in-memory callbacks: they are intentionally not serialized or persisted.
export function enqueueNetworkJob(id, run, options = {}) {
  if (typeof id !== 'string' || !id.trim() || typeof run !== 'function') return { ok: false, reason: 'invalid-job' };
  if (queue.has(id)) return { ok: false, reason: 'duplicate-id' };
  if (queue.size >= MAX_QUEUE) return { ok: false, reason: 'queue-full' };
  const maxAttempts = Math.max(1, Math.min(5, Number(options.maxAttempts) || 3));
  queue.set(id, { id, run, attempts: 0, maxAttempts, createdAt: Date.now() });
  record('job-queued', { jobId: id });
  if (online === true) flushNetworkQueue();
  return { ok: true, queued: true };
}

export async function flushNetworkQueue() {
  if (flushing || online === false) return { ok: false, reason: flushing ? 'already-flushing' : 'offline' };
  flushing = true;
  lastFlushAt = Date.now();
  let completed = 0, failed = 0;
  try {
    for (const [id, job] of [...queue]) {
      if (online === false) break;
      job.attempts++;
      try {
        const result = await job.run();
        if (result === false || result?.ok === false) throw new Error('job-not-confirmed');
        queue.delete(id); completed++;
        record('job-completed', { jobId: id, attempts: job.attempts });
      } catch (error) {
        failed++;
        if (job.attempts >= job.maxAttempts) {
          queue.delete(id);
          record('job-abandoned', { jobId: id, attempts: job.attempts, error: String(error?.message || error).slice(0, 120) });
        } else {
          record('job-retry', { jobId: id, attempts: job.attempts });
        }
      }
    }
  } finally { flushing = false; record('queue-flushed', { completed, failed, remaining: queue.size }); }
  return { ok: true, completed, failed, remaining: queue.size };
}

export function cancelNetworkJob(id) {
  const removed = queue.delete(id);
  if (removed) record('job-cancelled', { jobId: id });
  return { ok: removed };
}

export function clearNetworkHistory() { const removed = history.length; history.length = 0; record('history-cleared', { removed }); return { ok: true, removed }; }
