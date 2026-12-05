'use strict';
// Accounts, per-workspace roles, sessions and invites. Passwords use scrypt; session tokens are stored hashed.
const crypto = require('crypto'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const { httpError } = require('./engine');
const totp = require('./totp');

const RANK = { viewer: 1, editor: 2, admin: 3, owner: 4 };
const ROLES = Object.keys(RANK);
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT, is_admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships (user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, role TEXT NOT NULL, disabled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, workspace_id));
CREATE INDEX IF NOT EXISTS memberships_ws ON memberships (workspace_id);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (provider, subject));
CREATE TABLE IF NOT EXISTS recovery_codes (user_id TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (user_id, hash));
CREATE TABLE IF NOT EXISTS login_challenges (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS api_tokens (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, workspace_id TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL, last_used INTEGER);
CREATE TABLE IF NOT EXISTS email_tokens (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites (email TEXT NOT NULL, workspace_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (email, workspace_id));`;

const norm = (e) => String(e || '').trim().toLowerCase();
const okEmail = (e) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

class Accounts {
  constructor(db, { sessionDays = 30, enc, dec } = {}) {
    this.db = db; this.enc = enc; this.dec = dec; db.exec(SCHEMA);
    for (const c of ['totp_secret TEXT', 'totp_pending TEXT', 'totp_enabled INTEGER NOT NULL DEFAULT 0', 'totp_last INTEGER NOT NULL DEFAULT 0']) { try { db.exec(`ALTER TABLE users ADD COLUMN ${c}`); } catch { /* already there */ } }
    try { db.exec('ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 1'); } catch { /* already there. Accounts that existed before are treated as verified */ } this.ttl = sessionDays * 86400000; this.fails = new Map(); }
  hasUsers() { return !!this.db.prepare('SELECT 1 FROM users LIMIT 1').get(); }
  byEmail(e) { return this.db.prepare('SELECT * FROM users WHERE email = ?').get(norm(e)); }
  byId(id) { return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id); }

  async hash(pw) { const salt = crypto.randomBytes(16); const h = await scrypt(pw, salt, 64); return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`; }
  async verify(pw, stored) {
    const [k, s, h] = String(stored || '').split('$'); if (k !== 'scrypt') return false;
    const got = await scrypt(pw, Buffer.from(s, 'base64'), 64), want = Buffer.from(h, 'base64');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  checkPassword(pw) { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw httpError(400, 'password must be 8 to 200 characters'); }
  async createUser({ email, name, password, isAdmin = false, verified = true }) {
    email = norm(email); if (!okEmail(email)) throw httpError(400, 'a valid email is required');
    if (this.byEmail(email)) throw httpError(409, 'an account with this email already exists');
    let pass = null; if (password) { this.checkPassword(password); pass = await this.hash(password); }
    const id = crypto.randomBytes(8).toString('hex');
    this.db.prepare('INSERT INTO users (id, email, name, pass, is_admin, created_at, verified) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, email, String(name || '').trim().slice(0, 80) || email.split('@')[0], pass, isAdmin ? 1 : 0, new Date().toISOString(), verified ? 1 : 0);
    return this.byId(id);
  }
  async setPassword(uid, pw) { this.checkPassword(pw); this.db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(await this.hash(pw), uid); this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid); }

  // one-time links sent by email: confirm the address, or reset a forgotten password
  issueToken(uid, kind, ttlMs) {
    const token = 'sxe_' + crypto.randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM email_tokens WHERE user_id = ? AND kind = ?').run(uid, kind);
    this.db.prepare('INSERT INTO email_tokens (hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)').run(sha(token), uid, kind, Date.now() + ttlMs);
    this.db.prepare('DELETE FROM email_tokens WHERE expires_at < ?').run(Date.now());
    return token;
  }
  useToken(token, kind) { // single use
    const h = sha(String(token)), r = this.db.prepare('SELECT user_id, expires_at FROM email_tokens WHERE hash = ? AND kind = ?').get(h, kind);
    if (!r) return null;
    this.db.prepare('DELETE FROM email_tokens WHERE hash = ?').run(h);
    return r.expires_at > Date.now() ? this.byId(r.user_id) : null;
  }
  // API tokens: for scripts and integrations of one workspace. Stored hashed, shown once, never able to manage people, secrets, billing or tokens.
  createApiToken(wid, name, role, by) {
    name = String(name || '').trim(); if (!name || name.length > 60) throw httpError(400, 'give the token a name (up to 60 characters)');
    if (!['viewer', 'editor', 'admin'].includes(role)) throw httpError(400, 'role must be viewer, editor or admin');
    if (this.db.prepare('SELECT COUNT(*) AS c FROM api_tokens WHERE workspace_id = ?').get(wid).c >= 20) throw httpError(400, 'a workspace can have up to 20 tokens');
    const token = 'sxk_' + crypto.randomBytes(32).toString('base64url'), id = crypto.randomBytes(5).toString('hex');
    this.db.prepare('INSERT INTO api_tokens (id, hash, workspace_id, name, role, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, sha(token), wid, name, role, by || null, new Date().toISOString());
    return { id, token, name, role };
  }
  listApiTokens(wid) { return this.db.prepare('SELECT id, name, role, created_at AS createdAt, last_used AS lastUsed FROM api_tokens WHERE workspace_id = ? ORDER BY created_at').all(wid); }
  revokeApiToken(wid, id) { return this.db.prepare('DELETE FROM api_tokens WHERE workspace_id = ? AND id = ?').run(wid, String(id)).changes > 0; }
  apiToken(token) {
    if (!String(token).startsWith('sxk_')) return null;
    const r = this.db.prepare('SELECT id, workspace_id, role, name, last_used FROM api_tokens WHERE hash = ?').get(sha(token)); if (!r) return null;
    if (!r.last_used || Date.now() - r.last_used > 60000) this.db.prepare('UPDATE api_tokens SET last_used = ? WHERE id = ?').run(Date.now(), r.id); // at most one write a minute
    return r;
  }
  /** the address is proven: from now on pending invites for it may be claimed */
  markVerified(u) { this.db.prepare('UPDATE users SET verified = 1 WHERE id = ?').run(u.id); this.applyInvites(u); }
  rate(key, max) { this.throttle(key, max); this.fail(key); } // counts every call, for endpoints that must not be hammered

  // sign-in with a small throttle against password guessing
  throttle(key, max) { const f = this.fails.get(key); if (f && f.reset > Date.now() && f.n >= max) throw httpError(429, 'too many attempts, try again in a few minutes'); }
  fail(key) { if (this.fails.size > 5000) this.fails.clear(); const now = Date.now(), f = this.fails.get(key); if (!f || f.reset < now) this.fails.set(key, { n: 1, reset: now + 600000 }); else f.n++; }
  async login(email, password, ip) {
    email = norm(email); this.throttle('ip:' + ip, 20); this.throttle('em:' + email, 8);
    const u = this.byEmail(email);
    if (!this.dummy) this.dummy = await this.hash('timing-equalizer');
    const ok = await this.verify(String(password || ''), u && u.pass ? u.pass : this.dummy);
    if (!u || !u.pass || !ok) { this.fail('ip:' + ip); this.fail('em:' + email); throw httpError(401, 'wrong email or password'); }
    if (!this.hasAccess(u)) throw httpError(403, 'this account has no active workspace access');
    this.fails.delete('em:' + email);
    if (u.totp_enabled) return { twoFactor: true, challenge: this.issueChallenge(u.id), user: u }; // password was right: now the second step
    return { token: this.newSession(u.id), user: u };
  }
  // two-factor (authenticator app + one-time recovery codes)
  totpBegin(uid) {
    const u = this.byId(uid); if (u.totp_enabled) throw httpError(409, 'two-factor is already on');
    const secret = totp.newSecret(); this.db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(this.enc(secret), uid); return { secret, uri: totp.uri(u.email, secret) };
  }
  totpEnable(uid, code) {
    const u = this.byId(uid); if (!u.totp_pending) throw httpError(400, 'start the setup first');
    const st = totp.verify(this.dec(u.totp_pending), String(code || '').replace(/\s/g, ''), 0); if (st === null) throw httpError(400, 'that code is not right. Check the time on your phone and try again');
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex').replace(/^(.{5})(.{5})$/, '$1-$2'));
    this.db.prepare('UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled = 1, totp_last = ? WHERE id = ?').run(st, uid);
    this.db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(uid); for (const c of codes) this.db.prepare('INSERT INTO recovery_codes (user_id, hash) VALUES (?, ?)').run(uid, sha(c.replace('-', '')));
    return codes;
  }
  totpDisable(uid) { this.db.prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = 0, totp_last = 0 WHERE id = ?').run(uid); this.db.prepare('DELETE FROM recovery_codes WHERE user_id = ?').run(uid); }
  /** an authenticator code (each one only once) or a recovery code (burned when used) */
  checkSecondFactor(u, raw) {
    raw = String(raw || '').trim(); const digits = raw.replace(/\s/g, '');
    if (/^\d{6}$/.test(digits)) { const st = totp.verify(this.dec(u.totp_secret), digits, u.totp_last); if (st === null) return false; this.db.prepare('UPDATE users SET totp_last = ? WHERE id = ?').run(st, u.id); return true; }
    const norm = raw.toLowerCase().replace(/[^0-9a-f]/g, ''); return norm.length === 10 && this.db.prepare('DELETE FROM recovery_codes WHERE user_id = ? AND hash = ?').run(u.id, sha(norm)).changes > 0;
  }
  issueChallenge(uid) {
    const t = 'sxc_' + crypto.randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM login_challenges WHERE expires_at < ?').run(Date.now());
    this.db.prepare('INSERT INTO login_challenges (hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(t), uid, Date.now() + 300000); return t;
  }
  completeChallenge(token, code) {
    const h = sha(String(token)), c = this.db.prepare('SELECT user_id, expires_at, tries FROM login_challenges WHERE hash = ?').get(h);
    if (!c || c.expires_at < Date.now()) { if (c) this.db.prepare('DELETE FROM login_challenges WHERE hash = ?').run(h); throw httpError(401, 'this sign-in expired, please start again'); }
    if (c.tries >= 5) { this.db.prepare('DELETE FROM login_challenges WHERE hash = ?').run(h); throw httpError(429, 'too many wrong codes, please sign in again'); }
    const u = this.byId(c.user_id);
    if (!u || !u.totp_enabled || !this.checkSecondFactor(u, code)) { this.db.prepare('UPDATE login_challenges SET tries = tries + 1 WHERE hash = ?').run(h); throw httpError(401, 'wrong code'); }
    this.db.prepare('DELETE FROM login_challenges WHERE hash = ?').run(h); return u;
  }
  usersInDomain(domain) { return this.db.prepare('SELECT * FROM users WHERE email LIKE ?').all('%@' + String(domain).toLowerCase()); }
  revokeSessions(uid) { this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid); }
  hasAccess(u) { return !!u.is_admin || !!this.db.prepare('SELECT 1 FROM memberships WHERE user_id = ? AND disabled = 0').get(u.id); }
  newSession(uid) {
    const token = 'sxs_' + crypto.randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), uid, Date.now() + this.ttl);
    if (Math.random() < 0.02) this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    return token;
  }
  sessionUser(token) {
    if (!String(token).startsWith('sxs_')) return null;
    const r = this.db.prepare('SELECT user_id, expires_at FROM sessions WHERE hash = ?').get(sha(token));
    return r && r.expires_at > Date.now() ? this.byId(r.user_id) : null;
  }
  logout(token) { this.db.prepare('DELETE FROM sessions WHERE hash = ?').run(sha(token)); }

  membership(uid, wid) { return this.db.prepare('SELECT role, disabled FROM memberships WHERE user_id = ? AND workspace_id = ?').get(uid, wid); }
  addMember(uid, wid, role) {
    if (!RANK[role]) throw httpError(400, 'role must be one of ' + ROLES.join(', '));
    this.db.prepare('INSERT INTO memberships (user_id, workspace_id, role) VALUES (?, ?, ?) ON CONFLICT(user_id, workspace_id) DO UPDATE SET role = excluded.role').run(uid, wid, role);
  }
  setDisabled(uid, wid, d) { this.db.prepare('UPDATE memberships SET disabled = ? WHERE user_id = ? AND workspace_id = ?').run(d ? 1 : 0, uid, wid) }
  removeMember(uid, wid) { this.db.prepare('DELETE FROM memberships WHERE user_id = ? AND workspace_id = ?').run(uid, wid); }
  listMembers(wid) { return this.db.prepare('SELECT u.id, u.name, u.email, m.role, m.disabled FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY u.created_at').all(wid).map((r) => ({ ...r, disabled: !!r.disabled })); }
  ownerCount(wid) { return this.db.prepare("SELECT COUNT(*) AS c FROM memberships WHERE workspace_id = ? AND role = 'owner' AND disabled = 0").get(wid).c; }
  defaultWorkspace(uid) { const r = this.db.prepare("SELECT workspace_id AS w FROM memberships WHERE user_id = ? AND disabled = 0 ORDER BY (workspace_id = 'main') DESC, rowid LIMIT 1").get(uid); return r && r.w; }
  workspaceIds(uid) { return this.db.prepare('SELECT workspace_id AS w FROM memberships WHERE user_id = ? AND disabled = 0').all(uid).map((r) => r.w); }
  /** billable seats: members plus pending invites, not counting platform admins who run the service */
  seats(wid) { return this.db.prepare('SELECT COUNT(*) AS c FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? AND u.is_admin = 0').get(wid).c + this.db.prepare('SELECT COUNT(*) AS c FROM invites WHERE workspace_id = ?').get(wid).c; }
  /** workspaces where this user is the only owner: they must be deleted or handed over before the account can go */
  soleOwned(uid) { return this.db.prepare("SELECT workspace_id AS w FROM memberships m WHERE user_id = ? AND role = 'owner' AND disabled = 0 AND (SELECT COUNT(*) FROM memberships WHERE workspace_id = m.workspace_id AND role = 'owner' AND disabled = 0) = 1").all(uid).map((r) => r.w); }
  deleteUser(uid) { for (const t of ['sessions', 'email_tokens', 'identities', 'memberships']) this.db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(uid); this.db.prepare('DELETE FROM users WHERE id = ?').run(uid); }
  listInvites(wid) { return this.db.prepare('SELECT email, role FROM invites WHERE workspace_id = ? ORDER BY email').all(wid); }
  removeInvite(email, wid) { return this.db.prepare('DELETE FROM invites WHERE email = ? AND workspace_id = ?').run(norm(email), wid).changes > 0; }
  ownedCount(uid) { return this.db.prepare("SELECT COUNT(*) AS c FROM memberships WHERE user_id = ? AND role = 'owner'").get(uid).c; }
  invite(email, wid, role) { if (!RANK[role]) throw httpError(400, 'role must be one of ' + ROLES.join(', ')); email = norm(email); if (!okEmail(email)) throw httpError(400, 'a valid email is required'); this.db.prepare('INSERT INTO invites (email, workspace_id, role) VALUES (?, ?, ?) ON CONFLICT(email, workspace_id) DO UPDATE SET role = excluded.role').run(email, wid, role); }
  applyInvites(u) {
    for (const i of this.db.prepare('SELECT workspace_id, role FROM invites WHERE email = ?').all(u.email)) { if (!this.membership(u.id, i.workspace_id)) this.addMember(u.id, i.workspace_id, i.role); }
    this.db.prepare('DELETE FROM invites WHERE email = ?').run(u.email);
  }

  // Google / GitHub / company SSO. Accounts are only linked by email when the provider says the email is verified.
  async external(idn, { allowSignup, sso, createWorkspace, workspaceExists, canAddMember }) {
    const full = () => { throw httpError(402, 'this workspace reached its member limit, ask an admin to upgrade the plan'); };
    const email = norm(idn.email); if (!okEmail(email)) throw httpError(403, 'the provider did not return a usable email');
    let u = this.db.prepare('SELECT u.* FROM identities i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.subject = ?').get(idn.provider, String(idn.subject));
    if (!u) {
      if (!idn.verified) throw httpError(403, 'your email is not verified with this provider');
      u = this.byEmail(email);
      if (!u) {
        const invited = this.db.prepare('SELECT 1 FROM invites WHERE email = ?').get(email);
        const ssoOk = !!(sso && sso.domains.length && sso.domains.includes(email.split('@')[1]));
        if (ssoOk && canAddMember && !canAddMember(sso.workspace)) full();
        if (!invited && !allowSignup && !ssoOk) throw httpError(403, 'no account for this email. Ask an admin to invite you.');
        u = await this.createUser({ email, name: idn.name });
        if (!invited && !ssoOk && allowSignup) this.addMember(u.id, createWorkspace(`${u.name}'s workspace`).id, 'owner');
      }
      this.db.prepare('INSERT OR IGNORE INTO identities (provider, subject, user_id) VALUES (?, ?, ?)').run(idn.provider, String(idn.subject), u.id);
    }
    this.applyInvites(u); // an explicit invite (and its role) wins over the company-login default
    if (sso && sso.domains.includes(email.split('@')[1]) && workspaceExists(sso.workspace) && !this.membership(u.id, sso.workspace)) { if (canAddMember && !canAddMember(sso.workspace)) full(); this.addMember(u.id, sso.workspace, sso.role); }
    if (!this.hasAccess(u)) throw httpError(403, 'this account has no active workspace access');
    return { token: this.newSession(u.id), user: u };
  }
}
module.exports = { Accounts, RANK, ROLES };
