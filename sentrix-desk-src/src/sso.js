'use strict';
// Company login per workspace: each customer connects their own OpenID Connect provider (Okta, Entra ID, Auth0, Keycloak...).
// A workspace can only use an email domain after it proves it owns it with a DNS TXT record, so one customer can never
// log in as people from another company's domain.
const crypto = require('crypto');
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const { httpError } = require('./engine');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sso_configs (workspace_id TEXT PRIMARY KEY, issuer TEXT NOT NULL, client_id TEXT NOT NULL, secret_enc TEXT NOT NULL, role TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sso_domains (workspace_id TEXT NOT NULL, domain TEXT NOT NULL, token TEXT NOT NULL, verified_at TEXT, PRIMARY KEY (workspace_id, domain));
CREATE TABLE IF NOT EXISTS scim_tokens (workspace_id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS sso_domains_verified ON sso_domains (domain) WHERE verified_at IS NOT NULL;`;
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const ROLES = ['viewer', 'editor', 'admin']; // company login never hands out owner

class OrgSso {
  constructor(db, { enc, dec, allowHttpLocal = false }) {
    this.db = db; this.enc = enc; this.dec = dec; this.allowHttpLocal = allowHttpLocal; db.exec(SCHEMA);
  }
  any() { return !!this.db.prepare('SELECT 1 FROM sso_configs LIMIT 1').get(); }
  view(wid) {
    const c = this.db.prepare('SELECT issuer, client_id AS clientId, role, enforce FROM sso_configs WHERE workspace_id = ?').get(wid);
    if (!c) return null;
    const domains = this.db.prepare('SELECT domain, token, verified_at AS verifiedAt FROM sso_domains WHERE workspace_id = ? ORDER BY domain').all(wid)
      .map((d) => ({ domain: d.domain, verified: !!d.verifiedAt, txtName: `_sentrix-verify.${d.domain}`, txtValue: `sentrix-verify=${d.token}` }));
    return { ...c, hasSecret: true, domains };
  }
  set(wid, b) {
    let issuer; try { issuer = new URL(String(b.issuer)); } catch { throw httpError(400, 'issuer must be a URL like https://login.example.com'); }
    const local = ['localhost', '127.0.0.1'].includes(issuer.hostname);
    if (issuer.protocol !== 'https:' && !(this.allowHttpLocal && local && issuer.protocol === 'http:')) throw httpError(400, 'issuer must start with https://');
    const clientId = String(b.clientId || '').trim(); if (!clientId || clientId.length > 300) throw httpError(400, 'clientId is required');
    const role = b.role || 'editor'; if (!ROLES.includes(role)) throw httpError(400, 'role must be one of ' + ROLES.join(', '));
    const old = this.db.prepare('SELECT secret_enc, enforce FROM sso_configs WHERE workspace_id = ?').get(wid);
    const enforce = b.enforce === undefined ? (old ? old.enforce : 'off') : b.enforce; if (!['off', 'members', 'all'].includes(enforce)) throw httpError(400, 'enforce must be off, members or all');
    const secret = b.clientSecret ? this.enc(String(b.clientSecret)) : old && old.secret_enc;
    if (!secret) throw httpError(400, 'clientSecret is required');
    const domains = [...new Set((Array.isArray(b.domains) ? b.domains : String(b.domains || '').split(',')).map((d) => String(d).trim().toLowerCase()).filter(Boolean))];
    if (!domains.length || domains.length > 5 || domains.some((d) => !DOMAIN.test(d))) throw httpError(400, 'give 1 to 5 valid domains, like acme.com');
    this.db.exec('BEGIN');
    try {
      this.db.prepare('INSERT INTO sso_configs (workspace_id, issuer, client_id, secret_enc, role, enforce) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id) DO UPDATE SET issuer = excluded.issuer, client_id = excluded.client_id, secret_enc = excluded.secret_enc, role = excluded.role, enforce = excluded.enforce').run(wid, issuer.toString().replace(/\/+$/, ''), clientId, secret, role, enforce);
      this.db.prepare(`DELETE FROM sso_domains WHERE workspace_id = ? AND domain NOT IN (${domains.map(() => '?').join(',')})`).run(wid, ...domains);
      for (const d of domains) this.db.prepare('INSERT OR IGNORE INTO sso_domains (workspace_id, domain, token) VALUES (?, ?, ?)').run(wid, d, crypto.randomBytes(16).toString('hex'));
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    return this.view(wid);
  }
  async verify(wid, domain) {
    domain = String(domain || '').toLowerCase();
    const row = this.db.prepare('SELECT token, verified_at AS v FROM sso_domains WHERE workspace_id = ? AND domain = ?').get(wid, domain);
    if (!row) throw httpError(404, 'this domain is not on the list');
    if (row.v) return this.view(wid);
    let txt = []; try { txt = (await require('dns').promises.resolveTxt(`_sentrix-verify.${domain}`)).map((x) => x.join('')); } catch { /* no record yet */ }
    if (!txt.includes(`sentrix-verify=${row.token}`)) throw httpError(400, `TXT record not found. Add a TXT record named _sentrix-verify.${domain} with the value sentrix-verify=${row.token}, wait for DNS, then try again.`);
    try { this.db.prepare('UPDATE sso_domains SET verified_at = ? WHERE workspace_id = ? AND domain = ?').run(new Date().toISOString(), wid, domain); }
    catch { throw httpError(409, 'another workspace already verified this domain'); }
    return this.view(wid);
  }
  remove(wid) { this.db.prepare('DELETE FROM sso_configs WHERE workspace_id = ?').run(wid); this.db.prepare('DELETE FROM sso_domains WHERE workspace_id = ?').run(wid); }
  // SCIM: the identity provider adds and removes people itself. One token per workspace, stored hashed, shown once.
  createScimToken(wid) { const t = 'sxm_' + crypto.randomBytes(32).toString('base64url'); this.db.prepare('INSERT INTO scim_tokens (workspace_id, hash, created_at) VALUES (?, ?, ?) ON CONFLICT(workspace_id) DO UPDATE SET hash = excluded.hash, created_at = excluded.created_at').run(wid, sha(t), new Date().toISOString()); return t; }
  scimWorkspace(token) { if (!String(token).startsWith('sxm_')) return null; const r = this.db.prepare('SELECT workspace_id AS w FROM scim_tokens WHERE hash = ?').get(sha(token)); return r ? r.w : null; }
  hasScim(wid) { return !!this.db.prepare('SELECT 1 FROM scim_tokens WHERE workspace_id = ?').get(wid); }
  revokeScim(wid) { return this.db.prepare('DELETE FROM scim_tokens WHERE workspace_id = ?').run(wid).changes > 0; }
  /** { wid, mode } when this email's (verified) company domain requires company login */
  enforceFor(email) {
    const d = String(email || '').toLowerCase().split('@')[1]; if (!d) return null;
    return this.db.prepare("SELECT c.workspace_id AS wid, c.enforce AS mode FROM sso_domains d JOIN sso_configs c ON c.workspace_id = d.workspace_id WHERE d.domain = ? AND d.verified_at IS NOT NULL AND c.enforce != 'off'").get(d) || null;
  }
  verifiedDomains(wid) { return this.db.prepare('SELECT domain FROM sso_domains WHERE workspace_id = ? AND verified_at IS NOT NULL').all(wid).map((r) => r.domain); }
  /** the workspace login config for this email, but only when its domain is verified */
  byEmail(email) {
    const d = String(email || '').toLowerCase().split('@')[1]; if (!d) return null;
    const r = this.db.prepare('SELECT workspace_id AS wid FROM sso_domains WHERE domain = ? AND verified_at IS NOT NULL').get(d);
    return r ? this.config(r.wid) : null;
  }
  config(wid) {
    const c = this.db.prepare('SELECT issuer, client_id AS id, secret_enc, role FROM sso_configs WHERE workspace_id = ?').get(wid); if (!c) return null;
    return { wid, issuer: c.issuer, id: c.id, secret: this.dec(c.secret_enc), role: c.role, label: 'Company login', org: true,
      domains: this.db.prepare('SELECT domain FROM sso_domains WHERE workspace_id = ? AND verified_at IS NOT NULL').all(wid).map((x) => x.domain) };
  }
}
module.exports = { OrgSso };
