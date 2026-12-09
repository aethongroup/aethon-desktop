import { store } from './store.js';

const KEY = 'developerIdentity';
const MAX_ACCOUNTS = 100;
const MAX_EVENTS = 200;
const ID_RE = /^[a-z][a-z0-9-]{1,47}$/;
const clean = (v, n = 120) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const read = () => { const v = store.get(KEY, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const write = v => store.set(KEY, v);
function record(s, action, id, detail = '') { s.events = [...(s.events || []), { at: Date.now(), action, id, detail: clean(detail, 160) }].slice(-MAX_EVENTS); }

export function listDeveloperAccounts() {
  const s = read();
  return (s.accounts || []).map(a => ({ ...a })).sort((a, b) => a.createdAt - b.createdAt);
}
export function getActiveDeveloperAccount() {
  const s = read();
  return (s.accounts || []).find(a => a.id === s.activeId) || null;
}
export function createDeveloperAccount(input = {}) {
  const id = clean(input.id, 48).toLowerCase();
  const displayName = clean(input.displayName, 80);
  const email = clean(input.email, 160).toLowerCase();
  const role = ['developer', 'reviewer', 'admin'].includes(input.role) ? input.role : 'developer';
  if (!ID_RE.test(id)) return { ok: false, reason: 'invalid-account-id' };
  if (!displayName) return { ok: false, reason: 'invalid-display-name' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, reason: 'invalid-email' };
  const s = read(); s.accounts ||= [];
  if (s.accounts.length >= MAX_ACCOUNTS) return { ok: false, reason: 'account-limit' };
  if (s.accounts.some(a => a.id === id)) return { ok: false, reason: 'duplicate-account' };
  if (email && s.accounts.some(a => a.email === email)) return { ok: false, reason: 'duplicate-email' };
  const account = { id, displayName, email, role, verified: false, createdAt: Date.now(), updatedAt: Date.now() };
  s.accounts.push(account); if (!s.activeId) s.activeId = id;
  record(s, 'account-created', id, role); write(s); return { ok: true, account: { ...account } };
}
export function updateDeveloperAccount(id, patch = {}) {
  const s = read(); const a = (s.accounts || []).find(x => x.id === id);
  if (!a) return { ok: false, reason: 'account-not-found' };
  if (patch.displayName != null) { const v = clean(patch.displayName, 80); if (!v) return { ok: false, reason: 'invalid-display-name' }; a.displayName = v; }
  if (patch.email != null) { const v = clean(patch.email, 160).toLowerCase(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { ok: false, reason: 'invalid-email' }; if (v && s.accounts.some(x => x.id !== id && x.email === v)) return { ok: false, reason: 'duplicate-email' }; a.email = v; }
  a.updatedAt = Date.now(); record(s, 'account-updated', id); write(s); return { ok: true, account: { ...a } };
}
export function selectDeveloperAccount(id) {
  const s = read(); if (!(s.accounts || []).some(a => a.id === id)) return { ok: false, reason: 'account-not-found' };
  s.activeId = id; record(s, 'account-selected', id); write(s); return { ok: true, account: getActiveDeveloperAccount() };
}
export function deleteDeveloperAccount(id) {
  const s = read(); const before = s.accounts || []; if (!before.some(a => a.id === id)) return { ok: false, reason: 'account-not-found' };
  if (before.length <= 1) return { ok: false, reason: 'last-account' };
  s.accounts = before.filter(a => a.id !== id); if (s.activeId === id) s.activeId = s.accounts[0].id;
  record(s, 'account-deleted', id); write(s); return { ok: true };
}
export function getDeveloperIdentityEvents() { return [...(read().events || [])].reverse().map(e => ({ ...e })); }
export function getDeveloperIdentityDiagnostics() { const s = read(); return { accounts: (s.accounts || []).length, activeAccount: s.activeId || null, events: (s.events || []).length, maxAccounts: MAX_ACCOUNTS, maxEvents: MAX_EVENTS, authentication: 'local-profile-only' }; }
