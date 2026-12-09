// CORTEX Security Manager — explicit app-scoped capability grants and audit trail.
// This is an application policy layer, not a browser sandbox or OS security boundary.
const VALID = new Set(['notifications', 'camera', 'microphone', 'location', 'files', 'clipboard-read', 'clipboard-write']);
const grants = new Map();
const sessions = new Map();
const audit = [];
const MAX_AUDIT = 100;
let approvalHandler = null;
let sequence = 0;

function record(action, appId, permission, outcome, windowId) {
  audit.push({ at: Date.now(), action, appId, permission, outcome, windowId: windowId || null });
  if (audit.length > MAX_AUDIT) audit.splice(0, audit.length - MAX_AUDIT);
}
function key(appId, permission) { return `${String(appId)}:${String(permission)}`; }
function valid(permission) { return VALID.has(String(permission)); }

export function setPermissionApprovalHandler(handler) {
  if (handler !== null && typeof handler !== 'function') return false;
  approvalHandler = handler;
  return true;
}

export function createSecuritySession(appId, windowId, resources) {
  const app = String(appId || 'unknown');
  const id = String(windowId || `security-${++sequence}`);
  const sessionKey = `${app}:${id}`;
  let active = true;
  const owned = new Set();
  const api = {
    appId: app,
    windowId: id,
    get active() { return active; },
    has(permission) {
      if (!active || !valid(permission)) return false;
      const grant = grants.get(key(app, permission));
      return !!grant && grant.sessions.has(sessionKey);
    },
    async request(permission, details = {}) {
      const p = String(permission || '');
      if (!active) return { granted: false, reason: 'session-inactive' };
      if (!valid(p)) { record('request', app, p.slice(0, 48), 'invalid', id); return { granted: false, reason: 'unsupported-permission' }; }
      if (api.has(p)) return { granted: true, existing: true };
      if (!approvalHandler) { record('request', app, p, 'no-approval-handler', id); return { granted: false, reason: 'approval-unavailable' }; }
      let approved = false;
      try { approved = (await approvalHandler({ appId: app, windowId: id, permission: p, details: details && typeof details === 'object' ? details : {} })) === true; }
      catch { approved = false; }
      if (!active) return { granted: false, reason: 'session-inactive' };
      if (!approved) { record('request', app, p, 'denied', id); return { granted: false, reason: 'user-denied' }; }
      const k = key(app, p);
      let grant = grants.get(k);
      if (!grant) { grant = { appId: app, permission: p, sessions: new Set(), grantedAt: Date.now() }; grants.set(k, grant); }
      grant.sessions.add(sessionKey); owned.add(p);
      record('grant', app, p, 'approved', id);
      return { granted: true, existing: false };
    },
    revoke(permission) {
      const p = String(permission || '');
      if (!valid(p)) return false;
      const k = key(app, p), grant = grants.get(k);
      const removed = !!grant?.sessions.delete(sessionKey);
      if (grant && !grant.sessions.size) grants.delete(k);
      owned.delete(p);
      if (removed) record('revoke', app, p, 'revoked', id);
      return removed;
    },
    list() { return [...VALID].map(permission => ({ permission, granted: api.has(permission) })); },
    dispose(reason = 'closed') {
      if (!active) return false;
      active = false;
      for (const p of [...owned]) api.revoke(p);
      owned.clear(); sessions.delete(sessionKey);
      record('session-dispose', app, '', String(reason).slice(0, 48), id);
      return true;
    },
    snapshot() { return { appId: app, windowId: id, active, grants: [...owned] }; },
  };
  sessions.set(sessionKey, api);
  resources?.addCleanup(() => api.dispose('resource-scope-disposed'));
  record('session-create', app, '', 'active', id);
  return api;
}

export function revokeAppPermissions(appId) {
  const app = String(appId || '');
  let count = 0;
  for (const session of sessions.values()) {
    if (session.appId !== app) continue;
    for (const item of session.list()) if (item.granted && session.revoke(item.permission)) count++;
  }
  return count;
}

export function getSecurityDiagnostics() {
  return {
    version: '5.16.0', supportedPermissions: [...VALID],
    activeSessions: [...sessions.values()].map(s => s.snapshot()),
    activeGrants: [...grants.values()].map(g => ({ appId: g.appId, permission: g.permission, sessionCount: g.sessions.size, grantedAt: g.grantedAt })),
    approvalHandlerConfigured: typeof approvalHandler === 'function', audit: audit.slice(-MAX_AUDIT),
  };
}

export function resetSecurityForTests() {
  for (const session of [...sessions.values()]) session.dispose('test-reset');
  grants.clear(); sessions.clear(); audit.length = 0; approvalHandler = null; sequence = 0;
}
