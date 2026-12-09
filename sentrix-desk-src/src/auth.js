'use strict';
// Users, roles and signed login tokens. Passwords are hashed with scrypt. Tokens are stateless
// (HMAC-signed, expire after 12 hours) and die when the user's password or role changes.
const crypto = require('crypto');

const ROLES = ['admin', 'editor', 'viewer'];
const TOKEN_TTL_MS = 12 * 3600 * 1000;
const MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000;
const err = (status, message) => Object.assign(new Error(message), { status });
const b64 = (b) => Buffer.from(b).toString('base64url');

class Auth {
  constructor(store, { now = () => Date.now() } = {}) { this.store = store; this.now = now; this.fails = new Map(); }
  get users() { return this.store.data.users || (this.store.data.users = []); }
  get secret() { const d = this.store.data; if (!d.authSecret) { d.authSecret = crypto.randomBytes(32).toString('hex'); this.store.save(); } return d.authSecret; }
  enabled() { return this.users.length > 0; }
  pub(u) { return { id: u.id, name: u.name, email: u.email, role: u.role, disabled: !!u.disabled, createdAt: u.createdAt }; }
  hash(password, salt = crypto.randomBytes(16).toString('hex')) { return { salt, hash: crypto.scryptSync(String(password), salt, 32).toString('hex') }; }
  checkPassword(u, password) { const { hash } = this.hash(password, u.salt); const a = Buffer.from(hash, 'hex'), b = Buffer.from(u.hash, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); }
  validate({ name, email, password, role }, { partial = false } = {}) {
    const bad = [];
    if (!partial || name !== undefined) if (!name || String(name).trim().length < 1 || String(name).length > 80) bad.push('name is required (max 80 characters)');
    if (!partial || email !== undefined) if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || ''))) bad.push('a valid email is required');
    if (!partial || password !== undefined) if (typeof password !== 'string' || password.length < 8 || password.length > 200) bad.push('password must be 8 to 200 characters');
    if (!partial || role !== undefined) if (!ROLES.includes(role)) bad.push('role must be one of ' + ROLES.join(', '));
    if (bad.length) throw Object.assign(err(400, 'invalid user'), { details: bad });
  }
  create(body) {
    this.validate(body);
    const email = String(body.email).trim().toLowerCase();
    if (this.users.some((u) => u.email === email)) throw err(409, 'a user with this email already exists');
    const u = { id: crypto.randomBytes(6).toString('hex'), name: String(body.name).trim(), email, role: body.role, ...this.hash(body.password), tv: 1, createdAt: new Date(this.now()).toISOString() };
    this.users.push(u); this.store.save(); return this.pub(u);
  }
  /** First admin, only while there are no users. */
  setup(body) { if (this.enabled()) throw err(409, 'setup is already done'); return this.create({ ...body, role: 'admin' }); }
  admins() { return this.users.filter((u) => u.role === 'admin' && !u.disabled); }
  update(id, body) {
    const u = this.users.find((x) => x.id === id); if (!u) throw err(404, 'user not found');
    this.validate(body, { partial: true });
    const wasAdmin = u.role === 'admin' && !u.disabled;
    const next = { role: body.role ?? u.role, disabled: body.disabled === undefined ? !!u.disabled : !!body.disabled };
    if (wasAdmin && (next.role !== 'admin' || next.disabled) && this.admins().length <= 1) throw err(409, 'there must be at least one active admin');
    const changed = [];
    if (body.name !== undefined) { u.name = String(body.name).trim(); changed.push('name'); }
    if (body.email !== undefined) { const e = String(body.email).trim().toLowerCase(); if (this.users.some((x) => x.id !== id && x.email === e)) throw err(409, 'a user with this email already exists'); u.email = e; changed.push('email'); }
    if (next.role !== u.role) { u.role = next.role; u.tv++; changed.push('role'); }
    if (next.disabled !== !!u.disabled) { u.disabled = next.disabled; u.tv++; changed.push('disabled'); }
    if (body.password !== undefined) { Object.assign(u, this.hash(body.password)); u.tv++; changed.push('password'); }
    this.store.save(); return { user: this.pub(u), changed };
  }
  remove(id) {
    const i = this.users.findIndex((x) => x.id === id); if (i < 0) throw err(404, 'user not found');
    const u = this.users[i];
    if (u.role === 'admin' && !u.disabled && this.admins().length <= 1) throw err(409, 'there must be at least one active admin');
    this.users.splice(i, 1); this.store.save(); return this.pub(u);
  }
  sign(u) { const p = b64(JSON.stringify({ u: u.id, tv: u.tv, exp: this.now() + TOKEN_TTL_MS })); return p + '.' + crypto.createHmac('sha256', this.secret).update(p).digest('base64url'); }
  login(email, password) {
    const key = String(email || '').trim().toLowerCase(), f = this.fails.get(key);
    if (f && f.n >= MAX_FAILS && this.now() - f.at < LOCK_MS) throw err(429, 'too many failed logins, try again in 15 minutes');
    const u = this.users.find((x) => x.email === key);
    // always run a hash so timing does not reveal whether the email exists
    const ok = u ? this.checkPassword(u, password || '') : (this.hash(password || ''), false);
    if (!ok || u.disabled) { this.fails.set(key, { n: (f && this.now() - f.at < LOCK_MS ? f.n : 0) + 1, at: this.now() }); throw err(401, 'wrong email or password'); }
    this.fails.delete(key);
    return { token: this.sign(u), expiresAt: new Date(this.now() + TOKEN_TTL_MS).toISOString(), user: this.pub(u) };
  }
  /** Returns the user for a valid token, or null. */
  verify(token) {
    const [p, sig] = String(token || '').split('.'); if (!p || !sig) return null;
    const want = crypto.createHmac('sha256', this.secret).update(p).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(want); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    let d; try { d = JSON.parse(Buffer.from(p, 'base64url').toString()); } catch { return null; }
    if (!d || d.exp < this.now()) return null;
    const u = this.users.find((x) => x.id === d.u);
    return u && !u.disabled && u.tv === d.tv ? u : null;
  }
}
/** viewer: read only. editor: also change workflows, run, resume, decide. admin: also manage users. */
function allowed(role, method, seg) {
  if (seg[0] === 'users') return role === 'admin';
  if (seg[0] === 'runs' && method === 'DELETE') return role === 'admin';
  if (method === 'GET' || method === 'HEAD') return true;
  return role === 'admin' || role === 'editor';
}
module.exports = { Auth, ROLES, allowed };
