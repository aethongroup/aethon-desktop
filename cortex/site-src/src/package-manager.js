import { store } from './store.js';

const KEY = 'packageManager';
const MAX_HISTORY = 100;
const BUILTIN_CATALOG = [
  { id: 'cortex-notes', name: 'CORTEX Notes', version: '1.2.0', channel: 'stable', description: 'A lightweight notes app package.', source: 'builtin' },
  { id: 'cortex-weather', name: 'CORTEX Weather', version: '1.1.0', channel: 'stable', description: 'A weather dashboard package.', source: 'builtin' },
  { id: 'cortex-player', name: 'CORTEX Player', version: '1.0.0', channel: 'stable', description: 'A local media player package.', source: 'builtin' },
];
const read = () => { const v = store.get(KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const write = v => { store.set(KEY, v); };
const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9._-]{1,63}$/.test(id);
export function validPackageManifest(m) {
  return !!m && typeof m === 'object' && !Array.isArray(m) && validId(m.id) &&
    typeof m.name === 'string' && m.name.trim().length > 0 && m.name.length <= 80 &&
    typeof m.version === 'string' && /^\d+\.\d+\.\d+$/.test(m.version) &&
    (m.channel == null || ['stable', 'beta', 'dev'].includes(m.channel));
}
export function comparePackageVersions(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  if (pa.length !== 3 || pb.length !== 3 || [...pa, ...pb].some(n => !Number.isSafeInteger(n) || n < 0)) return null;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  return 0;
}
function log(state, action, id, detail = '') {
  state.history = [...(state.history || []), { at: Date.now(), action, id, detail: String(detail).slice(0, 120) }].slice(-MAX_HISTORY);
}
export function listPackageCatalog() { return BUILTIN_CATALOG.map(x => ({ ...x })); }
export function listInstalledPackages() { return Object.values(read().installed || {}).map(x => ({ ...x })); }
export function getPackageHistory() { return [...(read().history || [])].reverse(); }
export function checkPackageUpdates(catalog = BUILTIN_CATALOG) {
  if (!Array.isArray(catalog) || catalog.some(x => !validPackageManifest(x))) return { ok: false, reason: 'invalid-catalog' };
  const installed = read().installed || {};
  const updates = [];
  for (const item of catalog) {
    const current = installed[item.id];
    if (current && comparePackageVersions(item.version, current.version) === 1) updates.push({ id: item.id, name: item.name, current: current.version, available: item.version });
  }
  return { ok: true, checkedAt: Date.now(), updates };
}
export function installPackage(manifest) {
  if (!validPackageManifest(manifest)) return { ok: false, reason: 'invalid-manifest' };
  const state = read(); state.installed ||= {};
  if (state.installed[manifest.id]) return { ok: false, reason: 'already-installed' };
  state.installed[manifest.id] = { id: manifest.id, name: manifest.name.trim(), version: manifest.version, channel: manifest.channel || 'stable', installedAt: Date.now(), source: manifest.source || 'imported' };
  log(state, 'install', manifest.id, manifest.version); write(state);
  return { ok: true, package: { ...state.installed[manifest.id] } };
}
export function updatePackage(manifest) {
  if (!validPackageManifest(manifest)) return { ok: false, reason: 'invalid-manifest' };
  const state = read(); state.installed ||= {};
  const current = state.installed[manifest.id];
  if (!current) return { ok: false, reason: 'not-installed' };
  const cmp = comparePackageVersions(manifest.version, current.version);
  if (cmp === null || cmp <= 0) return { ok: false, reason: cmp === 0 ? 'already-current' : 'version-not-newer' };
  current.previousVersions = [...(current.previousVersions || []), { version: current.version, at: Date.now() }].slice(-10);
  current.version = manifest.version; current.updatedAt = Date.now(); current.name = manifest.name.trim();
  log(state, 'update', manifest.id, `${manifest.version}`); write(state);
  return { ok: true, package: { ...current } };
}
export function rollbackPackage(id) {
  if (!validId(id)) return { ok: false, reason: 'invalid-id' };
  const state = read(), current = state.installed?.[id];
  if (!current || !current.previousVersions?.length) return { ok: false, reason: 'no-rollback-version' };
  const previous = current.previousVersions.pop(); const from = current.version;
  current.version = previous.version; current.rolledBackAt = Date.now();
  log(state, 'rollback', id, `${from} -> ${current.version}`); write(state);
  return { ok: true, package: { ...current } };
}
export function uninstallPackage(id) {
  if (!validId(id)) return { ok: false, reason: 'invalid-id' };
  const state = read(); if (!state.installed?.[id]) return { ok: false, reason: 'not-installed' };
  delete state.installed[id]; log(state, 'uninstall', id); write(state); return { ok: true };
}
export function exportPackageState() {
  const state = read();
  return { schema: 'cortex.package-state', schemaVersion: 1, exportedAt: Date.now(), installed: state.installed || {}, history: state.history || [] };
}
export function validatePackageState(payload) {
  if (!payload || payload.schema !== 'cortex.package-state' || payload.schemaVersion !== 1 || !payload.installed || typeof payload.installed !== 'object' || Array.isArray(payload.installed)) return { ok: false, reason: 'invalid-backup' };
  for (const [id, item] of Object.entries(payload.installed)) if (!validId(id) || !validPackageManifest(item) || item.id !== id) return { ok: false, reason: 'invalid-package-entry' };
  if (payload.history != null && (!Array.isArray(payload.history) || payload.history.length > MAX_HISTORY)) return { ok: false, reason: 'invalid-history' };
  return { ok: true };
}
export function importPackageState(payload) {
  const check = validatePackageState(payload); if (!check.ok) return check;
  const state = read(); state.installed = Object.fromEntries(Object.entries(payload.installed).map(([id, p]) => [id, { id, name: p.name, version: p.version, channel: p.channel || 'stable', installedAt: Number(p.installedAt) || Date.now(), source: p.source || 'backup' }]));
  log(state, 'import-state', '*', `${Object.keys(state.installed).length} packages`); write(state); return { ok: true, count: Object.keys(state.installed).length };
}
