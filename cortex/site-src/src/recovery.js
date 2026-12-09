// CORTEX Recovery Manager — validated restore points and portable backups.
const STORAGE_KEY = 'cortex:system:recovery:v1';
const FORMAT = 'cortex-backup-v1';
const MAX_POINTS = 20;
const MAX_BYTES = 2 * 1024 * 1024;
const points = new Map();
let sequence = 0;

function storage() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
function safeClone(value) {
  try {
    const raw = JSON.stringify(value);
    if (raw === undefined || raw.length > MAX_BYTES) return null;
    return JSON.parse(raw);
  } catch { return null; }
}
function checksum(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
function emit(type, detail = {}) {
  try { if (typeof document !== 'undefined' && typeof CustomEvent !== 'undefined') document.dispatchEvent(new CustomEvent(`cortex:recovery-${type}`, { detail })); } catch {}
}
function persist() {
  const store = storage(); if (!store) return false;
  try {
    const rows = [...points.values()].slice(-MAX_POINTS);
    const payload = JSON.stringify(rows);
    if (payload.length > MAX_BYTES) return false;
    store.setItem(STORAGE_KEY, payload); return true;
  } catch { return false; }
}
function hydrate() {
  const store = storage(); if (!store) return;
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return;
    for (const item of parsed.slice(-MAX_POINTS)) {
      if (!item || typeof item.id !== 'string' || typeof item.label !== 'string' || !Number.isFinite(item.createdAt) || typeof item.checksum !== 'string') continue;
      const data = safeClone(item.data);
      if (data === null) continue;
      const canonical = JSON.stringify({ id: item.id, label: item.label, createdAt: item.createdAt, data });
      if (checksum(canonical) !== item.checksum) continue;
      points.set(item.id, { ...item, data });
    }
  } catch { emit('storage-corrupt'); }
}
hydrate();

export function createRestorePoint(label, data, options = {}) {
  const snapshot = safeClone(data);
  if (snapshot === null) return { ok: false, reason: 'invalid-or-too-large-data' };
  const id = `rp-${Date.now().toString(36)}-${++sequence}`;
  const record = { id, label: String(label || 'Restore point').slice(0, 80), createdAt: Date.now(), data: snapshot };
  record.checksum = checksum(JSON.stringify(record));
  points.set(id, record);
  while (points.size > MAX_POINTS) points.delete(points.keys().next().value);
  const saved = persist();
  emit('restore-point-created', { id, label: record.label, persisted: saved });
  return { ok: true, id, persisted: saved };
}
export function listRestorePoints() {
  return [...points.values()].map(({ id, label, createdAt, checksum: digest }) => ({ id, label, createdAt, checksum: digest }));
}
export function restorePoint(id) {
  const item = points.get(String(id));
  if (!item) return { ok: false, reason: 'not-found' };
  const data = safeClone(item.data);
  const canonical = JSON.stringify({ id: item.id, label: item.label, createdAt: item.createdAt, data });
  if (data === null || checksum(canonical) !== item.checksum) return { ok: false, reason: 'integrity-check-failed' };
  emit('restore-point-read', { id: item.id });
  return { ok: true, data };
}
export function deleteRestorePoint(id) { const removed = points.delete(String(id)); if (removed) persist(); return removed; }
export function exportBackup(data, metadata = {}) {
  const snapshot = safeClone(data);
  if (snapshot === null) return { ok: false, reason: 'invalid-or-too-large-data' };
  const body = { format: FORMAT, version: '5.20.0', createdAt: Date.now(), metadata: safeClone(metadata) || {}, data: snapshot };
  const canonical = JSON.stringify(body);
  if (canonical.length > MAX_BYTES) return { ok: false, reason: 'backup-too-large' };
  return { ok: true, backup: JSON.stringify({ ...body, checksum: checksum(canonical) }, null, 2) };
}
export function validateBackup(input) {
  let parsed;
  try { parsed = typeof input === 'string' ? JSON.parse(input) : safeClone(input); } catch { return { ok: false, reason: 'invalid-json' }; }
  if (!parsed || parsed.format !== FORMAT || typeof parsed.checksum !== 'string' || !Number.isFinite(parsed.createdAt) || !Object.prototype.hasOwnProperty.call(parsed, 'data')) return { ok: false, reason: 'unsupported-format' };
  const body = { format: parsed.format, version: parsed.version, createdAt: parsed.createdAt, metadata: parsed.metadata || {}, data: parsed.data };
  if (checksum(JSON.stringify(body)) !== parsed.checksum) return { ok: false, reason: 'integrity-check-failed' };
  const data = safeClone(parsed.data);
  if (data === null) return { ok: false, reason: 'invalid-or-too-large-data' };
  return { ok: true, backup: { ...body, data } };
}
export function importBackup(input, label = 'Imported backup') {
  const checked = validateBackup(input);
  if (!checked.ok) return checked;
  return createRestorePoint(label, checked.backup.data);
}
export function getRecoveryDiagnostics() {
  return { restorePoints: points.size, maxRestorePoints: MAX_POINTS, maxBackupBytes: MAX_BYTES, persistentStorageAvailable: !!storage(), format: FORMAT };
}
export function resetRecoveryManagerForTests() { points.clear(); sequence = 0; try { storage()?.removeItem(STORAGE_KEY); } catch {} }
