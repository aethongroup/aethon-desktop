'use strict';
// Workspaces: every customer gets their own engine, data and secrets inside one SQLite file.
// The engine itself stays single-tenant; isolation comes from giving each workspace its own Engine + store.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { Engine, httpError } = require('./engine');
const { Scheduler } = require('./scheduler');
const { createRegistry } = require('./connectors/index');
const { SqliteStore } = require('./sqlite-store');
const { Records } = require('./records');

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workflows (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS workflows_ws ON workflows (workspace_id);
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, workflow_id TEXT, status TEXT, started_at TEXT, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS runs_ws ON runs (workspace_id, status);
CREATE TABLE IF NOT EXISTS kv (workspace_id TEXT NOT NULL, k TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (workspace_id, k));
CREATE TABLE IF NOT EXISTS secrets (workspace_id TEXT NOT NULL, name TEXT NOT NULL, enc TEXT NOT NULL, PRIMARY KEY (workspace_id, name));`;

function loadKey(dbFile, envKey) {
  if (envKey) return crypto.createHash('sha256').update(envKey).digest();
  const f = path.join(path.dirname(dbFile), '.sentrix.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'hex');
}

class Tenants {
  constructor({ file, legacyJson, envSecrets = {}, smtp, allowPrivate = false, retentionDays, encKey, featuresOff = new Set(), maxWorkspaces = 2000, log = () => {} }) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file); this.db.exec(SCHEMA);
    this.key = loadKey(file, encKey); this.o = { envSecrets, smtp, allowPrivate, retentionDays, featuresOff, maxWorkspaces, log }; this.map = new Map();
    if (!this.db.prepare('SELECT 1 FROM workspaces LIMIT 1').get()) this.insert('main', 'Main');
    // The rename moves %APPDATA%\Sentrix to %APPDATA%\IDENT, and a build that kept its flows in the JSON
    // file leaves them in that file. This import used to run only when the database had no workspace at
    // all, so a database that arrived with a 'main' row and no flows never imported anything: every file
    // was copied, the folder was deleted, and the app answered an empty list - the workflow a person had
    // built was gone from their screen while nothing reported an error. The question is whether the flows
    // are here, not whether the workspace row is.
    if (legacyJson && fs.existsSync(legacyJson)) {
      const s = new SqliteStore(this.db, 'main');
      if (!Object.keys(s.data.workflows || {}).length) {
        const old = JSON.parse(fs.readFileSync(legacyJson, 'utf8')), n = Object.keys(old.workflows || {}).length;
        if (n) {
          s.data.workflows = Object.assign(Object.create(null), old.workflows || {}); s.data.runs = old.runs || []; if (old.audit) s.data.audit = old.audit;
          s.flush(); fs.renameSync(legacyJson, legacyJson + '.imported'); log(`imported ${n} workflows from ${legacyJson} into a main workspace that had none`);
        }
      }
    }
    for (const w of this.list()) this.get(w.id);
  }
  enc(v) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', this.key, iv); const ct = Buffer.concat([c.update(String(v), 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.'); }
  dec(s) { const [iv, tag, ct] = s.split('.').map((x) => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', this.key, iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); }
  insert(id, name) { this.db.prepare('INSERT INTO workspaces (id, name, created_at) VALUES (?, ?, ?)').run(id, name, new Date().toISOString()); }
  list() { return this.db.prepare('SELECT id, name, created_at AS createdAt FROM workspaces ORDER BY rowid').all(); }
  create(name) {
    name = String(name || '').trim();
    if (!name || name.length > 60) throw httpError(400, 'name is required (max 60 characters)');
    // Every workspace keeps an engine in memory, so an unbounded sign-up route is a memory bound with no
    // ceiling. The limit is a setting, not a constant, because the ceiling is the machine's, not ours.
    if (this.list().length >= this.o.maxWorkspaces) throw httpError(503, 'this server is not accepting new workspaces right now');
    const id = crypto.randomBytes(6).toString('hex'); this.insert(id, name); this.get(id); return { id, name };
  }
  get(id) {
    if (this.map.has(id)) return this.map.get(id);
    if (typeof id !== 'string' || !this.db.prepare('SELECT 1 FROM workspaces WHERE id = ?').get(id)) return null;
    const main = id === 'main', o = this.o;
    const secrets = main ? { ...o.envSecrets } : {}; // other workspaces never see the server's own env secrets
    for (const r of this.db.prepare('SELECT name, enc FROM secrets WHERE workspace_id = ?').all(id)) { try { secrets[r.name] = this.dec(r.enc); } catch { o.log(`cannot decrypt secret ${r.name} in ${id} (wrong SENTRIX_ENC_KEY?)`); } }
    const store = new SqliteStore(this.db, id);
    const engine = new Engine({ store, registry: createRegistry(), secrets, smtp: main ? o.smtp : undefined, retentionDays: o.retentionDays, allowPrivate: main && o.allowPrivate, autoResume: true });
    // autoResume is on, and the engine decides which runs it may touch: a run whose completed steps were all
    // logic, data or trigger nodes starts again by itself, because repeating those sends nothing and changes
    // nothing outside the app. A run that had already reached outside - a sent email, a webhook, a request to
    // someone else's system - stays "interrupted" and visible until a person presses Resume, and the reason is
    // left on the run (autoResumeSkipped) so the app can say why instead of going quiet. Before that rule the
    // app either restarted everything on launch, which repeats a step whose effect already happened, or
    // restarted nothing, which made a person resume work that had never reached anyone.
    engine.records = new Records(this.db, id); engine.featureOff = (n) => o.featuresOff.has(n); // switched off by the operator (SENTRIX_FEATURES_OFF)
    const ag = store.data.agent; if (ag) for (const k of Object.keys(ag)) if (!store.data.runs.some((r) => r.id === k && r.status === 'waiting')) delete ag[k]; // agent states of runs that are gone
    const sched = new Scheduler(engine, { log: (m) => o.log(`[${id}] ${m}`) }); sched.start();
    const t = { id, engine, store, sched, secrets, envNames: main ? new Set(Object.keys(o.envSecrets)) : new Set() };
    if (this.billing) engine.quota = this.quotaFor(t);
    this.map.set(id, t); return t;
  }
  quotaFor(t) { const b = this.billing; return { run: () => b.consume(t.id, 'runs'), agent: () => b.consume(t.id, 'agent'), workflow: (n) => b.checkWorkflows(t.id, n) }; }
  attachBilling(b) { this.billing = b; for (const t of this.map.values()) t.engine.quota = this.quotaFor(t); }
  findByWorkflow(wfId) { for (const t of this.map.values()) if (t.store.data.workflows[wfId]) return t; return null; }
  findWaiting(token) { for (const t of this.map.values()) if (t.store.data.runs.some((r) => r.status === 'waiting' && r.waiting && r.waiting.token === token)) return t; return null; }
  listSecrets(t) {
    const own = this.db.prepare('SELECT name FROM secrets WHERE workspace_id = ? ORDER BY name').all(t.id).map((r) => ({ name: r.name, source: 'workspace' }));
    return [...[...t.envNames].filter((n) => !own.some((x) => x.name === n)).map((name) => ({ name, source: 'env' })), ...own];
  }
  setSecret(t, name, value) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name)) throw httpError(400, 'secret name must be letters, digits and _ (max 64)');
    if (typeof value !== 'string' || !value || value.length > 8192) throw httpError(400, 'value is required (a string, max 8192 characters)');
    this.db.prepare('INSERT INTO secrets (workspace_id, name, enc) VALUES (?, ?, ?) ON CONFLICT(workspace_id, name) DO UPDATE SET enc = excluded.enc').run(t.id, name, this.enc(value));
    t.secrets[name] = value;
  }
  deleteSecret(t, name) { this.db.prepare('DELETE FROM secrets WHERE workspace_id = ? AND name = ?').run(t.id, name); if (t.envNames.has(name)) t.secrets[name] = this.o.envSecrets[name]; else delete t.secrets[name]; }
  /** delete a workspace and everything in it */
  async remove(id) {
    if (id === 'main') throw httpError(400, 'the main workspace cannot be deleted');
    const t = this.map.get(id); if (!t) throw httpError(404, 'workspace not found');
    t.sched.stop(); try { await Promise.race([t.engine.idle(), new Promise((r) => setTimeout(r, 5000))]); } catch { /* going away anyway */ }
    if (t.store.timer) { clearTimeout(t.store.timer); t.store.timer = null; }
    this.map.delete(id); this.db.exec('BEGIN');
    try {
      for (const tbl of ['workflows', 'runs', 'kv', 'secrets', 'records', 'memberships', 'invites', 'sso_configs', 'sso_domains', 'billing', 'usage', 'api_tokens', 'scim_tokens']) { try { this.db.prepare(`DELETE FROM ${tbl} WHERE workspace_id = ?`).run(id); } catch { /* table not created in this setup */ } }
      try { this.db.prepare('DELETE FROM identities WHERE provider = ?').run('org:' + id); } catch { /* none */ }
      this.db.prepare('DELETE FROM workspaces WHERE id = ?').run(id); this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  async close() {
    for (const t of this.map.values()) { t.sched.stop(); try { await Promise.race([t.engine.idle(), new Promise((r) => setTimeout(r, 8000))]); } catch {} t.store.flush(); }
    this.db.close();
  }
}
module.exports = { Tenants };
