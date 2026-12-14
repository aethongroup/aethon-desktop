#!/usr/bin/env node
'use strict';
// IDENT server: the same engine as the browser demo, but real. Webhooks, cron, SMTP and secrets work.
// No dependencies. Run: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Tenants } = require('./tenants');
const { Accounts, RANK, ROLES } = require('./accounts');
const { OAuth } = require('./oauth');
const { OrgSso } = require('./sso');
const { Billing } = require('./billing');
const { createRegistry } = require('./connectors/index');
const { generateWorkflow } = require('./generate');
const { migrate } = require('./migrate');
const ops = require('./ops');
const release = require('./release');
const { Feedback } = require('./feedback');
const { qrSvg } = require('./qr');
const { httpError } = require('./engine');
const { handleApi } = require('./api');

const env = process.env;
const PORT = Number(env.PORT || 3000), HOST = env.HOST || '0.0.0.0';
const SIGNUP = env.SENTRIX_ALLOW_SIGNUP === '1', SELF_SERVE = SIGNUP || env.SENTRIX_SELF_SERVE === '1', TRUST_PROXY = env.SENTRIX_TRUST_PROXY === '1';
const PUBLIC_URL = (env.SENTRIX_PUBLIC_URL || '').replace(/\/+$/, '');
const API_KEY = env.SENTRIX_API_KEY || '', HOOK_TOKEN = env.SENTRIX_WEBHOOK_TOKEN || '';
const DB = env.SENTRIX_DB || path.join(__dirname, '..', 'data', 'sentrix.db');
const LEGACY_JSON = env.SENTRIX_DATA || path.join(__dirname, '..', 'data', 'sentrix.json'); // imported once into the main workspace

// {{secrets.NAME}} reads SENTRIX_SECRET_NAME. These belong to the main workspace only.
const secrets = {};
for (const [k, v] of Object.entries(env)) if (k.startsWith('SENTRIX_SECRET_')) secrets[k.slice(15)] = v;
const smtp = env.SENTRIX_SMTP_HOST ? {
  host: env.SENTRIX_SMTP_HOST, port: Number(env.SENTRIX_SMTP_PORT) || 587, user: env.SENTRIX_SMTP_USER, pass: env.SENTRIX_SMTP_PASS,
  from: env.SENTRIX_SMTP_FROM, secure: env.SENTRIX_SMTP_SECURE ? env.SENTRIX_SMTP_SECURE === '1' : undefined, requireTls: env.SENTRIX_SMTP_REQUIRE_TLS === '1',
} : undefined;

const OFF = new Set(String(env.SENTRIX_FEATURES_OFF || '').split(',').map((x) => x.trim()).filter(Boolean)); // e.g. SENTRIX_FEATURES_OFF=agent,generate: a kill switch for AI features
const tenants = new Tenants({ featuresOff: OFF, file: DB, legacyJson: LEGACY_JSON, envSecrets: secrets, smtp, retentionDays: env.SENTRIX_RETENTION_DAYS, allowPrivate: env.SENTRIX_ALLOW_PRIVATE === '1', encKey: env.SENTRIX_ENC_KEY, log: (m) => console.log('[sentrix]', m) });
const page = fs.readFileSync(path.join(__dirname, 'ui', 'console.html'), 'utf8');

const accounts = new Accounts(tenants.db, { sessionDays: Number(env.SENTRIX_SESSION_DAYS) || 30, enc: (v) => tenants.enc(v), dec: (v) => tenants.dec(v) });
const sso = new OrgSso(tenants.db, { enc: (v) => tenants.enc(v), dec: (v) => tenants.dec(v), allowHttpLocal: env.SENTRIX_ALLOW_PRIVATE === '1' });
const oauth = new OAuth(env, { allowPrivate: env.SENTRIX_ALLOW_PRIVATE === '1', orgLookup: (wid) => sso.config(wid) });
const billing = new Billing(tenants.db, { env, publicUrl: PUBLIC_URL });
tenants.attachBilling(billing);
const feedback = new Feedback(tenants.db);
tenants.db.exec('CREATE TABLE IF NOT EXISTS platform_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
const kvGet = (k) => { const r = tenants.db.prepare('SELECT v FROM platform_kv WHERE k = ?').get(k); return r ? JSON.parse(r.v) : null; };
const kvSet = (k, v) => v === null ? tenants.db.prepare('DELETE FROM platform_kv WHERE k = ?').run(k) : tenants.db.prepare('INSERT INTO platform_kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v));
const announcement = () => { const a = kvGet('announcement'); return a && (!a.until || new Date(a.until) > new Date()) ? { message: a.message, level: a.level, until: a.until || null } : null; };
const STARTED = Date.now(), httpCount = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
// Bring the database to the version this program expects (a backup is taken first). If that is not possible, do not start.
let MIG; try { MIG = migrate(tenants.db, { dbFile: DB, log: (m) => console.log('[migrate]', m) }); } catch (e) { console.error('[fatal] ' + e.message); ops.alertSync('FATAL, not started: ' + e.message); process.exit(1); }
const MAX_OWNED = Number(env.SENTRIX_MAX_WORKSPACES_PER_USER) || 3;
const baseOf = (req) => PUBLIC_URL || `${(TRUST_PROXY && req.headers['x-forwarded-proto']) || 'http'}://${req.headers.host}`;
// When a company turns on "require company login", its people (verified domain) cannot use passwords. Platform admins always can,
// and with mode "members" so can the workspace owners (a way back in if the identity provider is down).
const mustUseSso = (email) => {
  const e = sso.enforceFor(email); if (!e) return false;
  const u = accounts.byEmail(email); if (u && u.is_admin) return false;
  if (u && e.mode === 'members') { const m = accounts.membership(u.id, e.wid); if (m && m.role === 'owner' && !m.disabled) return false; }
  return true;
};
const SSO_MSG = 'Your company requires signing in with company login.';
const memberRoom = (wid) => { try { billing.checkMembers(wid, accounts.seats(wid)); return true; } catch { return false; } };
// Mail only goes out when SMTP and SENTRIX_PUBLIC_URL are set. Links always use the public URL, never the Host header,
// so nobody can make us email a reset link that points at their own site.
const mailReady = !!(smtp && PUBLIC_URL);
async function sendMail(to, subject, text) {
  if (!mailReady) return false;
  try { await createRegistry().get('email.smtp').run({ to, subject, text }, { smtp }, { signal: AbortSignal.timeout(15000), allowPrivate: true }); return true; } catch (e) { console.log('[mail] failed:', e.message); return false; }
}
const mailInvite = (to, wsName, role) => sendMail(to, `You are invited to ${wsName} on IDENT`, `You were invited to the workspace "${wsName}" as ${role}.\nSign in with this email address: ${PUBLIC_URL}\n\nتمت دعوتك إلى مساحة العمل "${wsName}" بدور ${role}.\nسجّل الدخول بنفس هذا الإيميل: ${PUBLIC_URL}`);
const mailVerify = (u) => { const t = accounts.issueToken(u.id, 'verify', 3 * 86400000); return sendMail(u.email, 'Confirm your email for IDENT', `Confirm your email address:\n${PUBLIC_URL}/#verify=${t}\n\nأكّد إيميلك:\n${PUBLIC_URL}/#verify=${t}\n\nIf you did not sign up, ignore this email.`); };
const mailReset = (u) => { const t = accounts.issueToken(u.id, 'reset', 3600000); return sendMail(u.email, 'Reset your IDENT password', `Reset your password (the link works once, for 1 hour):\n${PUBLIC_URL}/#reset=${t}\n\nلإعادة تعيين كلمة المرور (الرابط يعمل مرة واحدة ولمدة ساعة):\n${PUBLIC_URL}/#reset=${t}\n\nIf you did not ask for this, ignore this email.`); };
const aud = (t, p, action, target, detail) => t.engine.audit(action, target, detail, p.actor); // admin actions go in the workspace audit log

const SECURITY_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN', ...(PUBLIC_URL.startsWith('https://') ? { 'strict-transport-security': 'max-age=31536000' } : {}) };
const send = (res, status, body, type, extra) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { ...SECURITY_HEADERS, ...extra, ...(status === 413 ? { connection: 'close' } : {}), 'content-type': type || (typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json'), 'cache-control': 'no-store' });
  res.end(text);
};
const readBody = (req, max = 1048576) => new Promise((ok, no) => {
  const c = []; let n = 0, over = false; // too big: keep draining (and discarding) so we can still answer with a clean 413
  req.on('data', (d) => { if (over) return; n += d.length; if (n > max) { over = true; c.length = 0; no(Object.assign(new Error('body too large'), { status: 413 })); } else c.push(d); });
  req.on('end', () => { if (!over) ok(Buffer.concat(c).toString('utf8')); }); req.on('error', no);
});
const parseBody = (raw, type = '') => {
  if (!raw) return null;
  if (/x-www-form-urlencoded/.test(type)) return Object.fromEntries(new URLSearchParams(raw));
  try { return JSON.parse(raw); } catch { return raw; }
};
const summary = (r) => { const s = r.steps || []; const last = [...s].reverse().find((x) => x.status === 'ok'); return { runId: r.id, status: r.status, error: r.error || null, output: last ? last.output : null }; };

const HOOK_RATE = Number(env.SENTRIX_HOOK_RATE) || 300; // calls per IP per minute; one workflow gets 4x that
const hookHits = new Map();
const flooded = (key, max) => { const now = Date.now(); let h = hookHits.get(key); if (!h || h.reset < now) { if (hookHits.size > 20000) for (const [k, v] of hookHits) if (v.reset < now) hookHits.delete(k); h = { n: 0, reset: now + 60000 }; hookHits.set(key, h); } return ++h.n > max; };
async function hooks(req, res, url, seg) {
  if (flooded('ip:' + clientIp(req), HOOK_RATE) || flooded('wf:' + seg.slice(1, 2).join(), HOOK_RATE * 4)) return send(res, 429, { error: 'too many requests, slow down' }, undefined, { 'retry-after': '60' });
  if (HOOK_TOKEN && req.headers['x-sentrix-token'] !== HOOK_TOKEN) return send(res, 401, { error: 'bad webhook token' });
  const body = parseBody(await readBody(req), req.headers['content-type']);
  const query = Object.fromEntries(url.searchParams); const wait = query.wait === '1'; delete query.wait;
  let started;
  if (seg[1] === 'resume') {
    const t = tenants.findWaiting(seg[2]); if (!t) return send(res, 404, { error: 'no run is waiting for this token (it may already have been used)' });
    started = t.engine.resumeEvent(seg[2], { body, query, method: req.method });
  } else {
    const t = tenants.findByWorkflow(seg[1]), wf = t && t.store.data.workflows[seg[1]];
    if (!wf || !wf.active || wf.archived) return send(res, 404, { error: 'no active workflow for this URL' });
    const hookPath = '/' + seg.slice(2).join('/');
    const node = wf.versions[wf.versions.length - 1].graph.nodes.find((n) => n.type === 'trigger.webhook' && n.params.path === hookPath && String(n.params.method || 'POST').toUpperCase() === req.method);
    if (!node) return send(res, 404, { error: 'no webhook trigger at this path and method' });
    started = t.engine.startRun(wf.id, { triggerNodeId: node.id, payload: { body, query, headers: req.headers, method: req.method }, source: 'webhook' });
  }
  if (wait) await started.done;
  send(res, wait ? 200 : 202, summary(started.run));
}


const bearer = (req) => { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); return m ? m[1] : ''; };
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const clientIp = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
// Who is calling: the server API key (platform admin), a signed-in user, or "open mode" while no accounts exist and no key is set.
function principal(req) {
  const tok = bearer(req);
  if (API_KEY && tok && safeEq(tok, API_KEY)) return { admin: true, name: 'api-key', actor: 'api-key' };
  if (tok.startsWith('sxk_')) { const t = accounts.apiToken(tok); return t ? { apiToken: true, ws: t.workspace_id, role: t.role, name: 'token:' + t.name, actor: 'token:' + t.name } : null; }
  if (tok) { const u = accounts.sessionUser(tok); return u ? { id: u.id, email: u.email, name: u.name, admin: !!u.is_admin, actor: u.email } : null; }
  return !accounts.hasUsers() && !API_KEY ? { admin: true, name: 'open', actor: 'open' } : null;
}
const roleIn = (p, wsId) => { if (p.apiToken) return wsId === p.ws ? p.role : null; if (p.admin) return 'owner'; const m = wsId && accounts.membership(p.id, wsId); return m && !m.disabled ? m.role : null; };
// viewer: read only. editor: change workflows, run, approve. admin/owner: also secrets and members.
const permitted = (role, method, sub) => {
  const r = RANK[role];
  if (sub === 'sso' || sub === 'scim') return r >= RANK.owner;
  if (sub === 'security') return r >= (method === 'GET' ? RANK.admin : RANK.owner);
  if (sub === 'billing') return r >= (method === 'GET' ? RANK.admin : RANK.owner);
  if (sub === 'secrets' || sub === 'users' || sub === 'invites' || sub === 'export' || sub === 'tokens') return r >= RANK.admin;
  return r >= (method === 'GET' ? RANK.viewer : RANK.editor);
};

async function api(req, res, url, seg) {
  const m = req.method, sub = seg[1];
  const readJson = async () => { const t = await readBody(req); if (!t) return {}; try { return JSON.parse(t); } catch { throw httpError(400, 'invalid JSON body'); } };
  if (sub === 'auth-status' && m === 'GET') return send(res, 200, { usersEnabled: accounts.hasUsers(), apiKeyRequired: !!API_KEY, signupEnabled: SIGNUP, providers: oauth.list(), orgSso: sso.any(), resetAvailable: mailReady });
  if (sub === 'login' && !seg[2] && m === 'POST') { const b = await readJson(); if (mustUseSso(b.email)) throw httpError(403, SSO_MSG); const r = await accounts.login(b.email, b.password, clientIp(req)); return send(res, 200, r.twoFactor ? { twoFactor: true, challenge: r.challenge } : { token: r.token }); }
  if (sub === 'login' && seg[2] === '2fa' && m === 'POST') { // second step of a sign-in
    accounts.rate('2fa:ip:' + clientIp(req), 30); const b = await readJson(); return send(res, 200, { token: accounts.newSession(accounts.completeChallenge(b.challenge, b.code).id) });
  }
  if (sub === 'setup' && m === 'POST') {
    if (accounts.hasUsers()) return send(res, 409, { error: 'already set up' });
    if (API_KEY && !(bearer(req) && safeEq(bearer(req), API_KEY))) return send(res, 401, { error: 'enter the server API key first' });
    const b = await readJson(); accounts.checkPassword(b.password);
    const u = await accounts.createUser({ email: b.email, name: b.name, password: b.password, isAdmin: true });
    accounts.addMember(u.id, 'main', 'owner'); return send(res, 201, { token: accounts.newSession(u.id) });
  }
  if (sub === 'signup' && m === 'POST') {
    if (!SIGNUP) return send(res, 403, { error: 'sign-up is turned off' });
    const b = await readJson(); accounts.checkPassword(b.password); if (sso.enforceFor(b.email)) throw httpError(403, SSO_MSG + ' Ask your admin to invite you.');
    const u = await accounts.createUser({ email: b.email, name: b.name, password: b.password, verified: false });
    accounts.addMember(u.id, tenants.create(`${u.name}'s workspace`).id, 'owner');
    // invites for this email are NOT applied yet: anyone can type any email, so they are claimed only after the address is confirmed
    return send(res, 201, { token: accounts.newSession(u.id), verificationSent: await mailVerify(u) });
  }
  if (sub === 'forgot' && m === 'POST') { // always the same answer, so it cannot be used to find out who has an account
    accounts.rate('fg:ip:' + clientIp(req), 10);
    const email = String((await readJson()).email || ''); accounts.rate('fg:em:' + email.toLowerCase(), 3);
    const u = accounts.byEmail(email); if (u && mailReady && !mustUseSso(email)) await mailReset(u);
    return send(res, 200, { ok: true });
  }
  if (sub === 'reset' && m === 'POST') {
    accounts.rate('rs:ip:' + clientIp(req), 20);
    const b = await readJson(); accounts.checkPassword(b.password); // check first, so a typo does not use up the link
    const u = accounts.useToken(b.token, 'reset'); if (!u) throw httpError(400, 'this link is invalid or has expired');
    if (mustUseSso(u.email)) throw httpError(403, SSO_MSG);
    await accounts.setPassword(u.id, b.password); accounts.markVerified(u); // having the link proves the address; old sessions were signed out
    if (u.totp_enabled) return send(res, 200, { ok: true, loginRequired: true }); // an email link must not replace the second factor
    return send(res, 200, { token: accounts.newSession(u.id) });
  }
  if (sub === 'verify-email' && m === 'POST') {
    accounts.rate('vf:ip:' + clientIp(req), 20);
    const u = accounts.useToken((await readJson()).token, 'verify'); if (!u) throw httpError(400, 'this link is invalid or has expired');
    accounts.markVerified(u); return send(res, 200, { ok: true });
  }
  const p = principal(req);
  if (!p) return send(res, 401, { error: 'log in first' });
  if (sub === 'version' && m === 'GET') return send(res, 200, { version: release.version(), schema: MIG.to, node: process.version });
  if (sub === 'changelog' && m === 'GET') return send(res, 200, { entries: release.changelog(20) });
  // a token can run and manage workflows of its own workspace, nothing about people, money, secrets or other tokens
  if (p.apiToken && (['secrets', 'users', 'invites', 'sso', 'billing', 'export', 'platform', 'password', 'logout', 'logout-all', '2fa', 'tokens', 'feedback', 'scim', 'resend-verification'].includes(sub) || (sub === 'workspaces' && m !== 'GET') || (sub === 'me' && m === 'DELETE'))) return send(res, 403, { error: 'API tokens cannot use this endpoint' });
  if (sub === 'logout-all' && m === 'POST') { // sign out of every device, keep this one
    if (!p.id) throw httpError(400, 'only signed-in users have sessions'); accounts.revokeSessions(p.id); return send(res, 200, { token: accounts.newSession(p.id) });
  }
  if (sub === '2fa') {
    if (!p.id) throw httpError(400, 'only signed-in users can use two-factor authentication');
    accounts.rate('2fa:u:' + p.id, 30);
    if (m === 'POST' && seg[2] === 'setup') { const r = accounts.totpBegin(p.id); return send(res, 200, { ...r, qr: 'data:image/svg+xml;base64,' + Buffer.from(qrSvg(r.uri)).toString('base64') }); }
    if (m === 'POST' && seg[2] === 'enable') return send(res, 200, { recoveryCodes: accounts.totpEnable(p.id, (await readJson()).code) });
    if (m === 'POST' && seg[2] === 'disable') {
      const b = await readJson(), u = accounts.byId(p.id); if (!u.totp_enabled) throw httpError(400, 'two-factor is not on');
      if (u.pass && !(await accounts.verify(String(b.password || ''), u.pass))) throw httpError(403, 'wrong password');
      if (!accounts.checkSecondFactor(u, b.code)) throw httpError(403, 'wrong code'); accounts.totpDisable(p.id); return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'resend-verification' && m === 'POST') {
    if (!p.id) throw httpError(400, 'only signed-in users have an email to confirm');
    accounts.rate('rv:' + p.id, 3); const u = accounts.byId(p.id); if (u.verified) return send(res, 200, { ok: true, alreadyVerified: true });
    return send(res, 200, { ok: true, sent: await mailVerify(u) });
  }
  if (sub === 'logout' && m === 'POST') { if (p.id) accounts.logout(bearer(req)); return send(res, 200, { ok: true }); }
  if (sub === 'password' && m === 'POST') {
    if (!p.id) throw httpError(400, 'only signed-in users have a password');
    const b = await readJson(); if (!(await accounts.verify(String(b.current || ''), accounts.byId(p.id).pass))) throw httpError(403, 'current password is wrong');
    await accounts.setPassword(p.id, b.password); return send(res, 200, { token: accounts.newSession(p.id) });
  }
  if (sub === 'me' && m === 'DELETE') { // delete my own account
    if (!p.id) throw httpError(400, 'only signed-in users have an account to delete');
    if (p.admin) throw httpError(400, 'platform admins cannot delete their account here, so the service is never left without one');
    const b = await readJson(), u = accounts.byId(p.id);
    if (u.pass ? !(await accounts.verify(String(b.password || ''), u.pass)) : String(b.confirm || '').toLowerCase() !== u.email) throw httpError(403, u.pass ? 'wrong password' : 'type your email to confirm');
    const sole = accounts.soleOwned(p.id).map((w) => (tenants.list().find((x) => x.id === w) || {}).name || w);
    if (sole.length) throw httpError(400, `you are the only owner of: ${sole.join(', ')}. Delete the workspace or make someone else an owner first.`);
    accounts.deleteUser(p.id); return send(res, 200, { ok: true });
  }
  if (sub === 'workspaces') {
    if (m === 'DELETE' && seg[2]) { // owners delete their workspace with all its data
      const w = tenants.list().find((x) => x.id === seg[2]); if (!w) return send(res, 404, { error: 'workspace not found' });
      if (roleIn(p, w.id) !== 'owner') return send(res, 403, { error: 'only an owner can delete a workspace' });
      const b = await readJson(); if (b.confirm !== w.name) throw httpError(400, 'type the workspace name to confirm');
      const bs = billing.state(w.id);
      if (billing.enabled && bs.subscription && ['active', 'trialing', 'past_due'].includes(bs.status) && !(p.admin && b.force)) throw httpError(409, 'this workspace has an active subscription. Cancel it first (Billing, then Manage billing), otherwise it keeps charging.');
      await tenants.remove(w.id); tenants.get('main').engine.audit('workspace.deleted', w.id, { name: w.name }, p.actor);
      return send(res, 200, { ok: true });
    }
    if (m === 'GET') {
      /* Which workspace this caller is working in, decided the way the rest of the API decides it: the
         token's own workspace, else the one the page asked for in x-workspace (only when the caller is a
         member of it), else the default. It used to answer p.ws alone, which is set for API tokens and
         never for a signed-in session - so the page was told 'no workspace' whatever it had chosen. */
      const asked = String(req.headers['x-workspace'] || '');
      /* A workspace the caller named and is not entitled to is refused, never quietly replaced by their own:
         a silent fallback is indistinguishable from honouring the choice until someone's data turns up in the
         wrong workspace, which is the failure the whole tenancy exists to prevent. */
      if (asked && !tenants.get(asked)) return send(res, 404, { error: 'workspace not found' });
      if (asked && !roleIn(p, asked)) return send(res, 403, { error: 'you do not have access to this workspace' });
      const cur = p.ws || asked || (p.admin ? 'main' : accounts.defaultWorkspace(p.id) || null);
      return send(res, 200, { workspaces: tenants.list().filter((w) => p.admin || roleIn(p, w.id)), current: cur });
    }
    if (m === 'POST') {
      if (!(p.admin || SELF_SERVE)) return send(res, 403, { error: 'only a platform admin can create workspaces' });
      if (p.id && !p.admin && accounts.ownedCount(p.id) >= MAX_OWNED) return send(res, 403, { error: `you can own up to ${MAX_OWNED} workspaces` });
      const w = tenants.create((await readJson()).name); if (p.id) accounts.addMember(p.id, w.id, 'owner'); return send(res, 201, w);
    }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'feedback' && m === 'POST') { // anyone signed in can tell us what to improve
    if (!p.id) throw httpError(400, 'only signed-in users can send feedback');
    accounts.rate('fb:' + p.id, 10); const b = await readJson(), f = feedback.add({ workspaceId: String(req.headers['x-workspace'] || accounts.defaultWorkspace(p.id) || ''), userId: p.id, email: p.email, kind: b.kind, message: b.message });
    ops.alert(`feedback (${f.kind}) from ${p.email}: ${f.message.slice(0, 400)}`); return send(res, 201, { ok: true });
  }
  if (sub === 'platform') { // the operator's view of every customer
    if (!p.admin) return send(res, 403, { error: 'platform admins only' });
    if (seg[2] === 'update' && m === 'GET') return send(res, 200, await release.checkUpdate({ url: env.SENTRIX_UPDATE_URL, repo: env.SENTRIX_REPO, allowPrivate: env.SENTRIX_ALLOW_PRIVATE === '1', force: url.searchParams.get('refresh') === '1' }));
    if (seg[2] === 'announcement' && m === 'PUT') { // a banner everybody sees, e.g. planned maintenance
      const b = await readJson(), msg = String(b.message || '').trim();
      if (!msg) { kvSet('announcement', null); tenants.get('main').engine.audit('platform.announcement_cleared', '-', {}, p.actor); return send(res, 200, { announcement: null }); }
      if (msg.length > 300) throw httpError(400, 'the message can be up to 300 characters');
      const level = b.level || 'info'; if (!['info', 'warning'].includes(level)) throw httpError(400, 'level must be info or warning');
      let until = null; if (b.until) { until = new Date(b.until); if (isNaN(until) || until < new Date() || until - Date.now() > 30 * 86400000) throw httpError(400, 'until must be a future date within 30 days'); until = until.toISOString(); }
      kvSet('announcement', { message: msg, level, until, setAt: new Date().toISOString() }); tenants.get('main').engine.audit('platform.announcement', level, { message: msg.slice(0, 100), until }, p.actor); return send(res, 200, { announcement: announcement() });
    }
    if (seg[2] === 'feedback') {
      if (m === 'GET' && !seg[3]) return send(res, 200, { feedback: feedback.list() });
      if (m === 'POST' && seg[3]) return feedback.setStatus(seg[3], (await readJson()).status) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'no such feedback' });
      return send(res, 405, { error: 'method not allowed' });
    }
    if (m !== 'GET' || seg[2]) return send(res, 404, { error: 'not found' });
    const rows = tenants.list().map((w) => {
      const t = tenants.get(w.id), wfs = Object.values(t.store.data.workflows).filter((x) => !x.archived), bs = billing.state(w.id), u = billing.used(w.id);
      return { id: w.id, name: w.name, createdAt: w.createdAt, seats: accounts.seats(w.id), workflows: wfs.length, activeWorkflows: wfs.filter((x) => x.active).length, plan: w.id === 'main' ? 'internal' : billing.view(w.id).plan, status: bs.status, runsThisMonth: u.runs, agentCallsThisMonth: u.agent };
    });
    const paying = rows.filter((r) => ['active', 'trialing', 'past_due'].includes(r.status));
    return send(res, 200, { announcement: announcement(), version: release.version(), schema: MIG.to, featuresOff: [...OFF], billingEnabled: billing.enabled, workspaces: rows, totals: { workspaces: rows.length, paying: paying.length, pastDue: rows.filter((r) => r.status === 'past_due').length, runsThisMonth: rows.reduce((n, r) => n + r.runsThisMonth, 0), users: tenants.db.prepare('SELECT COUNT(*) AS c FROM users').get().c } });
  }
  const wsId = String(req.headers['x-workspace'] || (p.apiToken ? p.ws : p.admin ? 'main' : accounts.defaultWorkspace(p.id) || ''));
  const t = wsId ? tenants.get(wsId) : null, role = t ? roleIn(p, t.id) : null;
  if (sub === 'me' && m === 'GET') return send(res, 200, { id: p.id || null, email: p.email || null, name: p.name, role: role || 'none', workspace: wsId || null, platformAdmin: !!p.admin, apiToken: !!p.apiToken, twoFactorRequired: !!(t && (t.store.data.settings || {}).require2fa), twoFactor: p.id ? !!accounts.byId(p.id).totp_enabled : false, emailVerified: p.id ? !!accounts.byId(p.id).verified : true });
  if (!t) return wsId ? send(res, 404, { error: 'workspace not found' }) : send(res, 403, { error: 'you do not have access to any workspace' });
  if (!role) return send(res, 403, { error: 'you do not have access to this workspace' });
  if (!permitted(role, m, sub)) return send(res, 403, { error: `your role (${role}) cannot do this` });
  if (p.id && !p.admin && sub !== 'security' && (t.store.data.settings || {}).require2fa) { // people with a password must have two-factor on to work in this workspace
    const u = accounts.byId(p.id); if (u.pass && !u.totp_enabled) return send(res, 403, { error: 'This workspace requires two-factor authentication. Turn it on in Settings.', code: '2fa_required' });
  }
  const rank = RANK[role];

  if (sub === 'workflows' && seg[2] === 'generate' && m === 'POST') { // describe it in words, get a valid draft (off until you turn it on)
    if (OFF.has('generate')) throw httpError(503, 'AI workflow generation is switched off on this server');
    const b = await readJson(), prompt = String(b.prompt || '').trim(), provider = b.provider || 'anthropic';
    if (prompt.length < 8 || prompt.length > 2000) throw httpError(400, 'describe the automation in 8 to 2000 characters');
    if (!['anthropic', 'openai', 'ollama', 'openai-compatible'].includes(provider)) throw httpError(400, 'provider must be anthropic, openai, ollama or openai-compatible');
    const keyName = provider === 'openai' ? 'OPENAI_KEY' : 'ANTHROPIC_KEY', apiKey = ['anthropic', 'openai'].includes(provider) ? t.secrets[keyName] : t.secrets.LLM_KEY;
    if (['anthropic', 'openai'].includes(provider) && !apiKey) throw httpError(400, `add a secret named ${keyName} first (Secrets tab)`);
    if (provider !== 'anthropic' && !b.model) throw httpError(400, 'model is required for this provider');
    accounts.rate('gen:' + t.id, 10); if (t.engine.quota) t.engine.quota.agent(); // counts like an agent call
    const g = await generateWorkflow({ engine: t.engine, prompt, provider, apiKey, model: b.model, baseUrl: b.baseUrl || env.SENTRIX_LLM_BASE_URL, signal: AbortSignal.timeout(120000), allowPrivate: t.engine.allowPrivate });
    const wf = t.engine.createWorkflow({ name: g.name, graph: g.graph }, p.actor); aud(t, p, 'workflow.generated', wf.id, { attempts: g.attempts });
    return send(res, 201, { workflow: wf, description: g.description, needs: g.needs, warnings: g.warnings, attempts: g.attempts, usage: g.usage });
  }
  if (sub === 'secrets') { // names only: values are write-only
    if (m === 'GET' && !seg[2]) return send(res, 200, { secrets: tenants.listSecrets(t) });
    if (m === 'PUT' && seg[2]) { tenants.setSecret(t, decodeURIComponent(seg[2]), (await readJson()).value); aud(t, p, 'secret.set', decodeURIComponent(seg[2]), {}); return send(res, 200, { ok: true }); }
    if (m === 'DELETE' && seg[2]) { tenants.deleteSecret(t, decodeURIComponent(seg[2])); aud(t, p, 'secret.deleted', decodeURIComponent(seg[2]), {}); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'db') { // what the AI agent's database tools wrote (read only here)
    if (m !== 'GET') return send(res, 405, { error: 'method not allowed' });
    return seg[2] ? send(res, 200, { records: t.engine.records.find(seg[2], {}, Number(url.searchParams.get('limit')) || 50) }) : send(res, 200, { collections: t.engine.records.collections() });
  }
  if (sub === 'sso') { // this workspace's own company login (OpenID Connect), owners only
    if (m === 'GET') return send(res, 200, { sso: sso.view(t.id), callbackUrl: baseOf(req) + '/auth/org/callback' });
    if (m === 'PUT') {
      const b = await readJson(), r = sso.set(t.id, b); aud(t, p, 'sso.configured', b.issuer, { domains: r.domains.map((d) => d.domain), role: b.role || 'editor', enforce: r.enforce });
      if (r.enforce !== 'off') for (const d of sso.verifiedDomains(t.id)) for (const u of accounts.usersInDomain(d)) if (mustUseSso(u.email)) accounts.revokeSessions(u.id); // everyone affected signs in again, through the company
      return send(res, 200, { sso: r });
    }
    if (m === 'POST' && seg[2] === 'verify') { const d = (await readJson()).domain, r = await sso.verify(t.id, d); aud(t, p, 'sso.domain_verified', String(d), {}); return send(res, 200, { sso: r }); }
    if (m === 'DELETE') { sso.remove(t.id); aud(t, p, 'sso.removed', t.id, {}); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'export' && m === 'GET') { // everything the customer owns except secrets and run history
    const w = t.engine.listWorkflows().map((x) => t.engine.getWorkflow(x.id)), records = {};
    for (const c of t.engine.records.collections()) records[c.name] = t.engine.records.find(c.name, {}, 100);
    return send(res, 200, { sentrix: 1, exportedAt: new Date().toISOString(), workspace: (tenants.list().find((x) => x.id === t.id) || {}).name, members: accounts.listMembers(t.id).map((u) => ({ email: u.email, role: u.role })),
      workflows: w.map((x) => ({ name: x.name, ...(x.tags && x.tags.length ? { tags: x.tags } : {}), ...(x.alert ? { alert: x.alert } : {}), active: !!x.active, archived: !!x.archived, graph: x.graph })), records });
  }
  if (sub === 'scim') { // let the identity provider (Okta, Entra ID...) add and remove people
    const cfg = sso.config(t.id), base = baseOf(req) + '/scim/v2';
    if (m === 'GET') return send(res, 200, { enabled: sso.hasScim(t.id), baseUrl: base, domains: cfg ? cfg.domains : [] });
    if (m === 'POST' && seg[2] === 'token') {
      if (!cfg || !cfg.domains.length) throw httpError(400, 'set up company login and verify a domain first');
      const tk = sso.createScimToken(t.id); aud(t, p, 'scim.token_created', t.id, {}); return send(res, 201, { token: tk, baseUrl: base });
    }
    if (m === 'DELETE') { sso.revokeScim(t.id); aud(t, p, 'scim.token_revoked', t.id, {}); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'security') { // workspace-wide security settings
    const st = t.store.data.settings || {};
    if (m === 'GET') { const mem = accounts.listMembers(t.id).map((x) => accounts.byId(x.id)).filter((x) => x.pass); return send(res, 200, { require2fa: !!st.require2fa, members: mem.length, withTwoFactor: mem.filter((x) => x.totp_enabled).length }); }
    if (m === 'PUT') {
      const b = await readJson(); if (typeof b.require2fa !== 'boolean') throw httpError(400, 'require2fa must be true or false');
      if (b.require2fa && p.id && !p.admin && !accounts.byId(p.id).totp_enabled) throw httpError(400, 'turn on two-factor for yourself first, otherwise you would lock yourself out');
      t.store.data.settings = { ...st, require2fa: b.require2fa }; t.store.save(); aud(t, p, 'security.require2fa', t.id, { on: b.require2fa }); return send(res, 200, { require2fa: b.require2fa });
    }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'tokens') {
    if (m === 'GET' && !seg[2]) return send(res, 200, { tokens: accounts.listApiTokens(t.id) });
    if (m === 'POST' && !seg[2]) {
      const b = await readJson(), r = b.role || 'editor'; if (RANK[r] > rank) throw httpError(403, 'a token cannot have a higher role than yours');
      const tk = accounts.createApiToken(t.id, b.name, r, p.id); aud(t, p, 'token.created', tk.name, { role: tk.role }); return send(res, 201, tk);
    }
    if (m === 'DELETE' && seg[2]) { if (!accounts.revokeApiToken(t.id, seg[2])) return send(res, 404, { error: 'no such token' }); aud(t, p, 'token.revoked', seg[2], {}); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'invites') {
    if (m === 'GET' && !seg[2]) return send(res, 200, { invites: accounts.listInvites(t.id) });
    if (m === 'DELETE' && seg[2]) return accounts.removeInvite(decodeURIComponent(seg[2]), t.id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'no such invite' });
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'billing') {
    if (m === 'GET' && !seg[2]) return send(res, 200, billing.view(t.id, { workflows: Object.values(t.store.data.workflows).filter((w) => !w.archived).length, members: accounts.seats(t.id) }));
    if (m === 'POST' && seg[2] === 'checkout') { const plan = (await readJson()).plan, r = await billing.checkout(t.id, plan, p.email, baseOf(req)); aud(t, p, 'billing.checkout_started', String(plan), {}); return send(res, 200, r); }
    if (m === 'POST' && seg[2] === 'portal') return send(res, 200, await billing.portal(t.id, baseOf(req)));
    return send(res, 405, { error: 'method not allowed' });
  }
  if (sub === 'users') { // members of the current workspace
    if (m === 'GET' && !seg[2]) return send(res, 200, { users: accounts.listMembers(t.id) });
    if (m === 'POST' && !seg[2]) {
      const b = await readJson(), r = b.role || 'editor';
      if (!RANK[r]) throw httpError(400, 'role must be one of ' + ROLES.join(', '));
      if (RANK[r] > rank) throw httpError(403, 'you cannot give a role higher than your own');
      let u = accounts.byEmail(b.email);
      if (u && accounts.membership(u.id, t.id)) throw httpError(409, 'this user is already in the workspace');
      billing.checkMembers(t.id, accounts.seats(t.id));
      if (!u && b.password) u = await accounts.createUser({ email: b.email, name: b.name, password: b.password });
      if (!u) { accounts.invite(b.email, t.id, r); const wsName = (tenants.list().find((w) => w.id === t.id) || {}).name || 'a workspace'; aud(t, p, 'member.invited', String(b.email).trim().toLowerCase(), { role: r }); return send(res, 201, { invited: true, emailed: await mailInvite(String(b.email).trim().toLowerCase(), wsName, r) }); } // joins when they first sign in with that email
      accounts.addMember(u.id, t.id, r); aud(t, p, 'member.added', u.email, { role: r }); return send(res, 201, { id: u.id });
    }
    const uid = seg[2], target = uid && accounts.membership(uid, t.id);
    if (!target) return send(res, 404, { error: 'no such user in this workspace' });
    if (RANK[target.role] > rank) throw httpError(403, 'you cannot change a user with a higher role than yours');
    const lastOwner = target.role === 'owner' && !target.disabled && accounts.ownerCount(t.id) <= 1;
    if (m === 'PUT') {
      const b = await readJson();
      if (b.role !== undefined) { if (!RANK[b.role]) throw httpError(400, 'role must be one of ' + ROLES.join(', ')); if (RANK[b.role] > rank) throw httpError(403, 'you cannot give a role higher than your own'); if (lastOwner && b.role !== 'owner') throw httpError(400, 'a workspace must keep at least one owner'); accounts.addMember(uid, t.id, b.role); aud(t, p, 'member.role_changed', accounts.byId(uid).email, { from: target.role, to: b.role }); }
      if (b.disabled !== undefined) { if (uid === p.id) throw httpError(400, 'you cannot disable yourself'); if (lastOwner && b.disabled) throw httpError(400, 'a workspace must keep at least one owner'); accounts.setDisabled(uid, t.id, !!b.disabled); aud(t, p, b.disabled ? 'member.disabled' : 'member.enabled', accounts.byId(uid).email, {}); }
      if (b.password !== undefined) { if (!(p.admin || uid === p.id)) throw httpError(403, "only a platform admin can set someone else's password"); await accounts.setPassword(uid, b.password); aud(t, p, 'member.password_reset', accounts.byId(uid).email, {}); }
      return send(res, 200, { ok: true });
    }
    if (m === 'DELETE') { if (lastOwner) throw httpError(400, 'a workspace must keep at least one owner'); aud(t, p, 'member.removed', accounts.byId(uid).email, { role: target.role }); accounts.removeMember(uid, t.id); return send(res, 200, { ok: true }); }
    return send(res, 405, { error: 'method not allowed' });
  }
  const r = await handleApi(t.engine, m, seg.slice(1), url.searchParams, readJson, p.actor);
  if (!r) return send(res, 404, { error: 'not found' });
  return typeof r.body === 'string' ? send(res, r.status, r.body, 'text/csv; charset=utf-8') : send(res, r.status, r.body);
}

async function oauthRoute(req, res, seg) {
  const fail = (msg) => redirect('/#sxerror=' + encodeURIComponent(msg));
  const base = PUBLIC_URL || `${(TRUST_PROXY && req.headers['x-forwarded-proto']) || 'http'}://${req.headers.host}`;
  const redirect = (loc) => { res.writeHead(302, { location: loc, 'cache-control': 'no-store' }); res.end(); };
  const url = new URL(req.url, 'http://localhost');
  if (seg[1] === 'org') { // a customer's own company login, found by the domain of the email
    if (seg[2] === 'start') {
      const email = String(url.searchParams.get('email') || ''), c = sso.byEmail(email);
      if (!c) return fail('No company login is set up for this email domain.');
      try { return redirect((await oauth.start('org:' + c.wid, base)) + '&login_hint=' + encodeURIComponent(email)); } catch (e) { return fail(e.message); }
    }
    if (seg[2] === 'callback') {
      try {
        const idn = await oauth.finish('org', Object.fromEntries(url.searchParams), base), wid = idn.provider.slice(4), c = sso.config(wid);
        if (!c || !c.domains.includes(String(idn.email || '').toLowerCase().split('@')[1])) throw httpError(403, 'this email is not in a domain this company login is verified for');
        const r = await accounts.external(idn, { allowSignup: false, sso: { domains: c.domains, workspace: wid, role: c.role, jit: !sso.hasScim(wid) }, createWorkspace: (n) => tenants.create(n), workspaceExists: (id) => !!tenants.get(id), canAddMember: memberRoom });
        return redirect('/#sxtoken=' + r.token);
      } catch (e) { return fail(e.message); }
    }
    return send(res, 404, { error: 'not found' });
  }
  if (seg[2] === 'start') return redirect(await oauth.start(seg[1], base));
  if (seg[2] === 'callback') {
    try {
      const idn = await oauth.finish(seg[1], Object.fromEntries(url.searchParams), base);
      const r = await accounts.external(idn, { allowSignup: SIGNUP, sso: seg[1] === 'sso' ? oauth.ssoPolicy() : null, createWorkspace: (n) => tenants.create(n), workspaceExists: (id) => !!tenants.get(id), canAddMember: memberRoom });
      return redirect('/#sxtoken=' + r.token); // in the URL fragment, so it never reaches server logs
    } catch (e) { return redirect('/#sxerror=' + encodeURIComponent(e.message)); }
  }
  send(res, 404, { error: 'not found' });
}

function metrics() {
  const L = []; const g = (name, help, val, labels = '') => L.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, `${name}${labels} ${val}`);
  const ws = tenants.list(), db = tenants.db, one = (q) => db.prepare(q).get().c, runs = {}; let wf = 0, active = 0, waiting = 0, usageRuns = 0, usageAgent = 0;
  const ym = new Date().toISOString().slice(0, 7);
  for (const w of ws) { const t = tenants.get(w.id); for (const x of Object.values(t.store.data.workflows)) if (!x.archived) { wf++; if (x.active) active++; } for (const r of t.store.data.runs) { runs[r.status] = (runs[r.status] || 0) + 1; if (r.status === 'waiting') waiting++; } }
  usageRuns = one(`SELECT COALESCE(SUM(runs), 0) AS c FROM usage WHERE month = '${ym}'`); usageAgent = one(`SELECT COALESCE(SUM(agent), 0) AS c FROM usage WHERE month = '${ym}'`);
  g('sentrix_info', 'Build information', 1, `{version="${release.version()}",schema="${MIG.to}"}`);
  g('sentrix_uptime_seconds', 'Seconds since the server started', Math.floor((Date.now() - STARTED) / 1000));
  g('sentrix_workspaces', 'Workspaces', ws.length); g('sentrix_users', 'User accounts', one('SELECT COUNT(*) AS c FROM users'));
  g('sentrix_workflows', 'Workflows that are not archived', wf); g('sentrix_workflows_active', 'Active workflows', active);
  L.push('# HELP sentrix_runs Runs kept in memory by status', '# TYPE sentrix_runs gauge'); for (const [s, n] of Object.entries(runs)) L.push(`sentrix_runs{status="${s}"} ${n}`);
  g('sentrix_approvals_waiting', 'Runs waiting for a human decision', waiting);
  g('sentrix_runs_this_month', 'Billable runs this month, all workspaces', usageRuns); g('sentrix_agent_calls_this_month', 'Agent calls this month, all workspaces', usageAgent);
  g('sentrix_feedback_new', 'Feedback nobody has looked at yet', one("SELECT COUNT(*) AS c FROM feedback WHERE status = 'new'"));
  L.push('# HELP sentrix_http_requests_total HTTP responses by class', '# TYPE sentrix_http_requests_total counter'); for (const [c, n] of Object.entries(httpCount)) L.push(`sentrix_http_requests_total{class="${c}"} ${n}`);
  g('sentrix_process_resident_memory_bytes', 'Resident memory', process.memoryUsage().rss);
  return L.join('\n') + '\n';
}
const LOG = env.SENTRIX_LOG !== '0';
// ---- SCIM 2.0 (users only): the identity provider keeps the member list in sync
const SCIM_USER = 'urn:ietf:params:scim:schemas:core:2.0:User', SCIM_ERR = 'urn:ietf:params:scim:api:messages:2.0:Error', SCIM_LIST = 'urn:ietf:params:scim:api:messages:2.0:ListResponse';
const scimSend = (res, status, body, extra) => { res.writeHead(status, { 'content-type': 'application/scim+json', 'cache-control': 'no-store', ...SECURITY_HEADERS, ...extra }); res.end(status === 204 ? '' : JSON.stringify(body)); };
const scimErr = (res, status, detail, scimType) => scimSend(res, status, { schemas: [SCIM_ERR], status: String(status), ...(scimType ? { scimType } : {}), detail });
const scimBool = (v) => !(v === false || String(v).toLowerCase() === 'false'); // Entra ID sends "False" as text
async function scim(req, res, url, seg) {
  accounts.rate('scim:ip:' + clientIp(req), 600);
  const wid = sso.scimWorkspace(bearer(req)); if (!wid) return scimErr(res, 401, 'invalid or missing SCIM token');
  const t = tenants.get(wid); if (!t) return scimErr(res, 401, 'invalid or missing SCIM token');
  const base = baseOf(req) + '/scim/v2', cfg = sso.config(wid), m = req.method, what = seg[2], id = seg[3];
  const res_ = (u, mem) => { const parts = String(u.name || '').split(/\s+/); return { schemas: [SCIM_USER], id: u.id, userName: u.email, name: { formatted: u.name, givenName: parts[0] || '', familyName: parts.slice(1).join(' ') }, displayName: u.name, emails: [{ value: u.email, primary: true, type: 'work' }], active: !mem.disabled, meta: { resourceType: 'User', created: u.created_at, location: `${base}/Users/${u.id}` } }; };
  const body = async () => { const raw = await readBody(req); if (!raw) return {}; try { return JSON.parse(raw); } catch { throw httpError(400, 'invalid JSON'); } };
  const nameFrom = (b) => b.displayName || (b.name && (b.name.formatted || [b.name.givenName, b.name.familyName].filter(Boolean).join(' '))) || '';
  try {
    if (m === 'GET' && what === 'ServiceProviderConfig') return scimSend(res, 200, { schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'], patch: { supported: true }, bulk: { supported: false }, filter: { supported: true, maxResults: 100 }, changePassword: { supported: false }, sort: { supported: false }, etag: { supported: false }, authenticationSchemes: [{ type: 'oauthbearertoken', name: 'Bearer token', description: 'Token created by a workspace owner' }] });
    if (m === 'GET' && what === 'ResourceTypes') return scimSend(res, 200, { schemas: [SCIM_LIST], totalResults: 1, Resources: [{ id: 'User', name: 'User', endpoint: '/Users', schema: SCIM_USER }] });
    if (m === 'GET' && what === 'Schemas') return scimSend(res, 200, { schemas: [SCIM_LIST], totalResults: 1, Resources: [{ id: SCIM_USER, name: 'User' }] });
    if (what !== 'Users') return scimErr(res, 404, 'not found');
    const member = (uid) => { const mem = uid && accounts.membership(uid, wid); return mem ? { u: accounts.byId(uid), mem } : null; };
    if (m === 'GET' && !id) {
      const f = url.searchParams.get('filter'), q = f && /^userName\s+eq\s+"([^"]+)"$/i.exec(f.trim()); if (f && !q) return scimErr(res, 400, 'only: userName eq "..."', 'invalidFilter');
      let rows = accounts.listMembers(wid); if (q) rows = rows.filter((r) => r.email === q[1].toLowerCase());
      const start = Math.max(1, Number(url.searchParams.get('startIndex')) || 1), count = Math.min(100, Math.max(0, Number(url.searchParams.get('count') ?? 100)));
      const page = rows.slice(start - 1, start - 1 + count).map((r) => res_(accounts.byId(r.id), { disabled: r.disabled }));
      return scimSend(res, 200, { schemas: [SCIM_LIST], totalResults: rows.length, startIndex: start, itemsPerPage: page.length, Resources: page });
    }
    if (m === 'GET') { const x = member(id); return x ? scimSend(res, 200, res_(x.u, x.mem)) : scimErr(res, 404, 'user not found'); }
    if (m === 'POST' && !id) {
      const b = await body(), email = String(b.userName || (b.emails && b.emails[0] && b.emails[0].value) || '').trim().toLowerCase();
      if (!cfg || !cfg.domains.includes(email.split('@')[1])) return scimErr(res, 400, 'the email is not in a domain verified for this workspace', 'invalidValue');
      let u = accounts.byEmail(email); if (u && accounts.membership(u.id, wid)) return scimErr(res, 409, 'user already exists', 'uniqueness');
      try { billing.checkMembers(wid, accounts.seats(wid)); } catch (e) { return scimErr(res, 403, e.message); }
      if (!u) u = await accounts.createUser({ email, name: nameFrom(b) || email.split('@')[0], password: null, verified: true });
      accounts.addMember(u.id, wid, cfg.role); if (b.active === false || !scimBool(b.active === undefined ? true : b.active)) accounts.setDisabled(u.id, wid, true);
      t.engine.audit('scim.user_created', email, { role: cfg.role }, 'scim'); const x = member(u.id);
      return scimSend(res, 201, res_(x.u, x.mem), { location: `${base}/Users/${u.id}` });
    }
    const x = member(id); if (!x) return scimErr(res, 404, 'user not found');
    if (x.mem.role === 'owner') return scimErr(res, 403, 'workspace owners cannot be changed through SCIM');
    const setActive = (on) => { accounts.setDisabled(id, wid, !on); if (!on) accounts.revokeSessions(id); t.engine.audit(on ? 'scim.user_enabled' : 'scim.user_disabled', x.u.email, {}, 'scim'); };
    if (m === 'PUT') { const b = await body(), n = nameFrom(b); if (n) accounts.setName(id, n); if (b.active !== undefined) setActive(scimBool(b.active)); }
    else if (m === 'PATCH') {
      const b = await body(); let given, family;
      for (const o of b.Operations || []) {
        const entries = o.path ? [[o.path, o.value]] : Object.entries(o.value && typeof o.value === 'object' ? o.value : {});
        for (const [path, v] of entries) { if (path === 'active') setActive(scimBool(v)); else if (path === 'displayName' || path === 'name.formatted') accounts.setName(id, String(v)); else if (path === 'name.givenName') given = String(v); else if (path === 'name.familyName') family = String(v); else if (path === 'name' && v && typeof v === 'object') { given = v.givenName ?? given; family = v.familyName ?? family; } }
      }
      if (given !== undefined || family !== undefined) { const parts = String(accounts.byId(id).name).split(/\s+/); accounts.setName(id, [given ?? parts[0], family ?? parts.slice(1).join(' ')].filter(Boolean).join(' ')); }
    } else if (m === 'DELETE') {
      accounts.removeMember(id, wid); accounts.revokeSessions(id); t.engine.audit('scim.user_deleted', x.u.email, {}, 'scim');
      if (!x.u.pass && !x.u.is_admin && !accounts.workspaceIds(id).length) accounts.deleteUser(id); // an account that only existed for this company
      return scimSend(res, 204, null);
    } else return scimErr(res, 405, 'method not allowed');
    const y = member(id); return scimSend(res, 200, res_(y.u, y.mem));
  } catch (e) { return scimErr(res, e.status || 500, e.message); }
}

const server = http.createServer(async (req, res) => {
  res.on('finish', () => { const c = Math.floor(res.statusCode / 100) + 'xx'; if (httpCount[c] !== undefined) httpCount[c]++; });
  if (LOG) { // one JSON line per request. Tokens in URLs are masked, bodies and headers are never logged.
    const t0 = Date.now(), path = req.url.split('?')[0].replace(/(\/hooks\/resume\/)[^/]+/, '$1*');
    if (path !== '/health') res.on('finish', () => console.log(JSON.stringify({ t: new Date().toISOString(), m: req.method, p: path, s: res.statusCode, ms: Date.now() - t0, ip: clientIp(req) })));
  }
  try {
    const url = new URL(req.url, 'http://localhost'); const seg = url.pathname.split('/').filter(Boolean);
    if (req.method === 'GET' && url.pathname === '/i18n/index.json') {
      /* The list of languages the console may offer, generated from the same file the packs come from, so
         a language added to i18n-all.json appears in the picker with nobody editing a second list. An
         index that disagreed with the packs would offer a language with no text behind it. */
      let all = {}; try { all = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui', 'i18n-all.json'), 'utf8')); } catch (e) {}
      const langs = Object.keys(all).sort();
      return send(res, langs.length ? 200 : 500, langs.length ? { languages: langs } : { error: 'the language packs could not be read' }, 'application/json; charset=utf-8');
    }
    if (req.method === 'GET' && /^\/i18n\/[A-Za-z-]+\.json$/.test(url.pathname)) { let all = {}; try { all = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui', 'i18n-all.json'), 'utf8')); } catch (e) {} const dict = all[url.pathname.slice(6, -5)]; return send(res, dict ? 200 : 404, dict || {}, 'application/json; charset=utf-8'); }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const nonce = crypto.randomBytes(16).toString('base64');
      /* The catalogue is what the page draws before anyone signs in. It is served here, with the nonce the
         policy requires, because this host is the one that has the file. */
      return send(res, 200, page.replace('</head>', `<script nonce="${nonce}" src="/catalog.js"></script></head>`).replace(/<script>/g, `<script nonce="${nonce}">`), 'text/html; charset=utf-8', { 'content-security-policy': `default-src 'self'; script-src 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline' https://www.gstatic.com https://translate.googleapis.com; img-src 'self' data: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://translate.googleapis.com; frame-src https://translate.google.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'` });
    }
    if (req.method === 'GET' && url.pathname === '/catalog.js') {
      /* The file the page's injected tag asks for. Without this route the tag is a 404 and the gallery never
         draws - which is what the packaged 2.2.45 build did: the tag was in the served page and this server
         had no route for it (measured 2026-12-14, running the released AppImage). */
      let b; try { b = fs.readFileSync(path.join(__dirname, 'ui', 'catalog.js')); } catch (e) { return send(res, 404, { error: 'no catalogue beside the page' }); }
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'content-length': b.length, 'cache-control': 'public, max-age=300' });
      return res.end(b);
    }
    if (url.pathname === '/health') return send(res, 200, { ok: true, product: 'ident', pid: process.pid });
    if (url.pathname === '/status') return send(res, 200, { ok: true, announcement: announcement() }); // public: the console shows the banner even before login
    if (url.pathname === '/metrics') { // Prometheus; off unless SENTRIX_METRICS_TOKEN is set
      const tok = env.SENTRIX_METRICS_TOKEN; if (!tok) return send(res, 404, { error: 'not found' });
      if (!safeEq(bearer(req), tok)) return send(res, 401, { error: 'bad token' });
      return send(res, 200, metrics(), 'text/plain; version=0.0.4; charset=utf-8');
    }
    if (seg[0] === 'hooks') return await hooks(req, res, url, seg);
    if (seg[0] === 'scim' && seg[1] === 'v2') return await scim(req, res, url, seg);
    if (seg[0] === 'auth' && req.method === 'GET' && (oauth.has(seg[1]) || seg[1] === 'org')) return await oauthRoute(req, res, seg);
    if (url.pathname === '/billing/stripe-webhook' && req.method === 'POST') { const r = billing.handle(await readBody(req), req.headers['stripe-signature']); if (r.type === 'invoice.payment_failed') ops.alert(`payment failed for workspace ${(tenants.list().find((w) => w.id === r.workspace) || {}).name || r.workspace}`); return send(res, 200, { received: true, ...r }); }
    if (seg[0] === 'api') return await api(req, res, url, seg);
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, e.status || 500, { error: e.message, ...(e.details ? { details: e.details } : {}) }); }
});

server.listen(PORT, HOST, () => {
  const n = tenants.list().length;
  console.log(`IDENT running on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (database: ${DB}, ${n} workspace${n === 1 ? '' : 's'})`);
  ops.alert(`started v${release.version()} (schema ${MIG.to}), ${n} workspace${n === 1 ? '' : 's'}` + (MIG.from !== MIG.to ? `. Database upgraded from schema ${MIG.from} to ${MIG.to}` + (MIG.backup ? `, backup: ${MIG.backup}` : '') : ''));
  if (!accounts.hasUsers()) console.log(API_KEY ? 'No accounts yet: open the console, enter the API key, and create the admin.' : 'WARNING: no accounts and no SENTRIX_API_KEY. Anyone who can reach this port controls the engine. Create the admin in the console first.');
  const prov = oauth.list().map((x) => x.label); if (prov.length) console.log('Sign-in with: ' + prov.join(', '));
  if (HOST !== '127.0.0.1' && !TRUST_PROXY && PUBLIC_URL.startsWith('https://')) console.log('NOTE: SENTRIX_PUBLIC_URL is https but SENTRIX_TRUST_PROXY is not 1. Behind a reverse proxy set it, or every visitor looks like the proxy to the login throttle.');
  if (API_KEY && API_KEY.length < 24) console.log('WARNING: SENTRIX_API_KEY is short. Use a long random value (openssl rand -hex 32).');
  if ((billing.enabled || oauth.list().length || sso.any()) && !PUBLIC_URL.startsWith('https://')) console.log('WARNING: billing or sign-in providers are on but SENTRIX_PUBLIC_URL is not https.');
});
const stop = async () => { try { await tenants.close(); } catch (e) { console.error(e.message); } server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
process.on('uncaughtException', async (e) => { console.error('[fatal] uncaught exception:', (e && e.stack) || e); ops.alertSync('CRASHED: ' + String((e && e.message) || e).slice(0, 300) + '. The server saves its data and restarts.'); try { await Promise.race([tenants.close(), new Promise((r) => setTimeout(r, 3000))]); } catch { /* exiting anyway */ } process.exit(1); }); // Docker/systemd restarts us with a clean state
process.on('unhandledRejection', (e) => console.error('[error] unhandled rejection:', (e && e.stack) || e));
