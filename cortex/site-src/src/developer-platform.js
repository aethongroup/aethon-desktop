import { store } from './store.js';
import { getActiveDeveloperAccount } from './developer-identity.js';

const KEY = 'developerPlatform';
const MAX_PROJECTS = 100;
const MAX_EVENTS = 120;
const ID_RE = /^[a-z][a-z0-9-]{1,47}$/;
const read = () => { const value = store.get(KEY, {}); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; };
const write = value => store.set(KEY, value);
const cleanText = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function validateAppManifest(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return { ok: false, reason: 'invalid-manifest' };
  if (typeof manifest.id !== 'string' || !ID_RE.test(manifest.id)) return { ok: false, reason: 'invalid-id' };
  if (!cleanText(manifest.name, 80)) return { ok: false, reason: 'invalid-name' };
  if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)) return { ok: false, reason: 'invalid-version' };
  if (manifest.entry != null && (typeof manifest.entry !== 'string' || !/^[a-zA-Z0-9_./-]{1,100}$/.test(manifest.entry) || manifest.entry.includes('..'))) return { ok: false, reason: 'invalid-entry' };
  if (manifest.permissions != null && (!Array.isArray(manifest.permissions) || manifest.permissions.length > 20 || manifest.permissions.some(p => !['storage', 'notifications', 'network', 'filesystem'].includes(p)))) return { ok: false, reason: 'invalid-permissions' };
  return { ok: true };
}
function record(state, action, id, detail = '') {
  state.events = [...(state.events || []), { at: Date.now(), action, id, detail: cleanText(String(detail), 140) }].slice(-MAX_EVENTS);
}
export function listDeveloperProjects() { return (read().projects || []).map(p => ({ ...p, manifest: { ...p.manifest, permissions: [...(p.manifest.permissions || [])] } })); }
export function getDeveloperEvents() { return [...(read().events || [])].reverse(); }
export function createDeveloperProject(input = {}) {
  const manifest = { id: cleanText(input.id, 48), name: cleanText(input.name, 80), version: cleanText(input.version || '0.1.0', 24), entry: cleanText(input.entry || 'src/main.js', 100), permissions: Array.isArray(input.permissions) ? input.permissions : [] };
  const check = validateAppManifest(manifest); if (!check.ok) return check;
  const state = read(); state.projects ||= [];
  if (state.projects.length >= MAX_PROJECTS) return { ok: false, reason: 'project-limit' };
  if (state.projects.some(p => p.manifest.id === manifest.id)) return { ok: false, reason: 'duplicate-id' };
  const publisher = getActiveDeveloperAccount();
  const project = { manifest, publisherId: publisher?.id || null, createdAt: Date.now(), updatedAt: Date.now(), status: 'draft' };
  state.projects.push(project); record(state, 'create', manifest.id, manifest.version); write(state);
  return { ok: true, project: { ...project } };
}
export function deleteDeveloperProject(id) {
  const state = read(); const before = state.projects || []; const next = before.filter(p => p.manifest?.id !== id);
  if (next.length === before.length) return { ok: false, reason: 'not-found' };
  state.projects = next; record(state, 'delete', id); write(state); return { ok: true };
}
export function exportDeveloperProject(id) {
  const project = listDeveloperProjects().find(p => p.manifest.id === id);
  if (!project) return { ok: false, reason: 'not-found' };
  return { ok: true, file: { schema: 'cortex.developer-project', schemaVersion: 1, exportedAt: Date.now(), project } };
}
export function validateDeveloperProjectFile(file) {
  if (!file || file.schema !== 'cortex.developer-project' || file.schemaVersion !== 1 || !file.project) return { ok: false, reason: 'invalid-project-file' };
  return validateAppManifest(file.project.manifest);
}
export function importDeveloperProject(file) {
  const check = validateDeveloperProjectFile(file); if (!check.ok) return check;
  const p = file.project; return createDeveloperProject({ ...p.manifest });
}

// SDK facade intentionally exposes only documented, non-evaluating host operations.
export function createDeveloperSDK(appId) {
  const id = cleanText(appId, 48);
  if (!ID_RE.test(id)) throw new TypeError('Invalid application id');
  return Object.freeze({
    app: Object.freeze({ id }),
    storage: Object.freeze({
      get(key, fallback = null) { const values = store.get(`devapp.${id}`, {}); return Object.hasOwn(values, key) ? values[key] : fallback; },
      set(key, value) { if (typeof key !== 'string' || key.length > 80) return false; const values = store.get(`devapp.${id}`, {}); values[key] = value; store.set(`devapp.${id}`, values); return true; },
      remove(key) { const values = store.get(`devapp.${id}`, {}); delete values[key]; store.set(`devapp.${id}`, values); },
    }),
    events: Object.freeze({ emit(name, detail = {}) { if (typeof name !== 'string' || !/^[a-z][a-z0-9:._-]{0,63}$/i.test(name)) return false; document.dispatchEvent(new CustomEvent(`cortex:dev:${id}:${name}`, { detail })); return true; } }),
  });
}
export function getDeveloperDiagnostics() { const state = read(); return { projectCount: (state.projects || []).length, eventCount: (state.events || []).length, maxProjects: MAX_PROJECTS, maxEvents: MAX_EVENTS }; }
