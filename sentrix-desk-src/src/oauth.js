'use strict';
// Sign-in with Google, GitHub and any OpenID Connect company login (Okta, Entra ID, Auth0, Keycloak...).
// Authorization-code flow with PKCE + state + nonce. The ID token is read straight from the provider's token endpoint over TLS.
const crypto = require('crypto');
const { httpError } = require('./engine');
const b64 = (b) => Buffer.from(b).toString('base64url');
const trim = (s) => String(s).replace(/\/+$/, '');

async function postForm(url, params, headers = {}) {
  const r = await fetch(url, { redirect: 'manual', method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json', ...headers }, body: new URLSearchParams(params), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw httpError(502, 'provider error: ' + (j.error_description || j.error || r.status));
  return j;
}
async function getJson(url, headers) {
  const r = await fetch(url, { redirect: 'manual', headers: { accept: 'application/json', 'user-agent': 'sentrix', ...headers }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw httpError(502, 'provider error: ' + r.status); return r.json();
}

class OAuth {
  constructor(env, { allowPrivate = false, orgLookup = () => null } = {}) {
    this.allowPrivate = allowPrivate; this.orgLookup = orgLookup; // orgLookup(workspaceId) -> a customer's own OpenID config
    this.cfg = {}; this.pending = new Map(); this.disc = new Map();
    const list = (s) => String(s || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (env.SENTRIX_GOOGLE_CLIENT_ID) this.cfg.google = { label: 'Google', issuer: 'https://accounts.google.com', id: env.SENTRIX_GOOGLE_CLIENT_ID, secret: env.SENTRIX_GOOGLE_CLIENT_SECRET };
    if (env.SENTRIX_GITHUB_CLIENT_ID) this.cfg.github = { label: 'GitHub', kind: 'github', id: env.SENTRIX_GITHUB_CLIENT_ID, secret: env.SENTRIX_GITHUB_CLIENT_SECRET, oauthUrl: trim(env.SENTRIX_GITHUB_OAUTH_URL || 'https://github.com'), apiUrl: trim(env.SENTRIX_GITHUB_API_URL || 'https://api.github.com') };
    if (env.SENTRIX_OIDC_ISSUER && env.SENTRIX_OIDC_CLIENT_ID) this.cfg.sso = { label: env.SENTRIX_OIDC_NAME || 'Company SSO', issuer: env.SENTRIX_OIDC_ISSUER, id: env.SENTRIX_OIDC_CLIENT_ID, secret: env.SENTRIX_OIDC_CLIENT_SECRET, domains: list(env.SENTRIX_OIDC_DOMAINS), workspace: env.SENTRIX_OIDC_WORKSPACE || 'main', role: env.SENTRIX_OIDC_ROLE || 'editor' };
  }
  has(id) { return !!this.cfg[id]; }
  cfgFor(id) { return String(id).startsWith('org:') ? this.orgLookup(String(id).slice(4)) : this.cfg[id]; }
  callback(id) { return `/auth/${String(id).startsWith('org:') ? 'org' : id}/callback`; }
  list() { return Object.entries(this.cfg).map(([id, c]) => ({ id, label: c.label })); }
  ssoPolicy() { return this.cfg.sso; }
  guard(c, url) { if (c.org) { try { require('./netguard').checkUrl(url, this.allowPrivate); } catch (e) { throw httpError(400, 'the company login URL is not allowed: ' + e.message); } } return url; }
  async discover(c) {
    if (this.disc.has(c.issuer)) return this.disc.get(c.issuer);
    const d = await getJson(this.guard(c, trim(c.issuer) + '/.well-known/openid-configuration'));
    if (trim(d.issuer) !== trim(c.issuer)) throw httpError(502, 'the OpenID issuer does not match its own configuration');
    for (const k of ['authorization_endpoint', 'token_endpoint']) this.guard(c, d[k]);
    this.disc.set(c.issuer, d); return d;
  }
  async start(id, base) {
    const c = this.cfgFor(id); if (!c) throw httpError(404, 'unknown provider');
    const state = b64(crypto.randomBytes(16)), nonce = b64(crypto.randomBytes(16)), verifier = b64(crypto.randomBytes(32));
    const now = Date.now(); for (const [k, v] of this.pending) if (now - v.t > 600000) this.pending.delete(k);
    this.pending.set(state, { id, nonce, verifier, t: now });
    const redirect_uri = base + this.callback(id);
    if (c.kind === 'github') { const u = new URL(c.oauthUrl + '/login/oauth/authorize'); u.search = new URLSearchParams({ client_id: c.id, redirect_uri, scope: 'read:user user:email', state }); return u.toString(); }
    const d = await this.discover(c), u = new URL(d.authorization_endpoint);
    u.search = new URLSearchParams({ response_type: 'code', client_id: c.id, redirect_uri, scope: 'openid email profile', state, nonce, code_challenge: b64(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256' });
    return u.toString();
  }
  async finish(id, q, base) {
    const p = this.pending.get(q.state), c = p && this.cfgFor(p.id);
    if (!c || !p || (String(p.id).startsWith('org:') ? 'org' : p.id) !== id) throw httpError(400, 'this login attempt is invalid or expired, please try again');
    this.pending.delete(q.state);
    if (q.error) throw httpError(400, 'login was cancelled: ' + q.error);
    if (!q.code) throw httpError(400, 'the provider did not return a code');
    const redirect_uri = base + this.callback(p.id);
    if (c.kind === 'github') {
      const t = await postForm(c.oauthUrl + '/login/oauth/access_token', { client_id: c.id, client_secret: c.secret, code: q.code, redirect_uri });
      const h = { authorization: 'Bearer ' + t.access_token, accept: 'application/vnd.github+json' };
      const [user, emails] = await Promise.all([getJson(c.apiUrl + '/user', h), getJson(c.apiUrl + '/user/emails', h)]);
      const e = (emails || []).find((x) => x.primary && x.verified) || (emails || []).find((x) => x.verified);
      if (!e) throw httpError(403, 'your GitHub account has no verified email');
      return { provider: id, subject: String(user.id), email: e.email, verified: true, name: user.name || user.login };
    }
    const d = await this.discover(c);
    const t = await postForm(this.guard(c, d.token_endpoint), { grant_type: 'authorization_code', code: q.code, redirect_uri, client_id: c.id, client_secret: c.secret, code_verifier: p.verifier });
    let cl; try { cl = JSON.parse(Buffer.from(String(t.id_token).split('.')[1], 'base64url').toString()); } catch { throw httpError(502, 'the provider returned no valid ID token'); }
    const aud = [].concat(cl.aud || []);
    if (trim(cl.iss || '') !== trim(c.issuer) || !aud.includes(c.id) || !(cl.exp * 1000 > Date.now()) || cl.nonce !== p.nonce) throw httpError(403, 'the ID token failed validation');
    return { provider: p.id, subject: String(cl.sub), email: cl.email, verified: cl.email_verified === true || cl.email_verified === 'true', name: cl.name };
  }
}
module.exports = { OAuth };
