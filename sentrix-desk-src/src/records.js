'use strict';
// A small JSON record store per workspace. This is what the AI agent's database tools read and write.
// It is deliberately NOT raw SQL: the agent only gets insert / find / update / delete on named collections.
const crypto = require('crypto');
const { httpError } = require('./engine');
const NAME = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_RECORD = 16 * 1024, MAX_ROWS = 50000;

class Records {
  constructor(db, workspaceId) {
    this.db = db; this.ws = workspaceId;
    db.exec('CREATE TABLE IF NOT EXISTS records (workspace_id TEXT NOT NULL, collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (workspace_id, collection, id))');
  }
  check(c) { if (!NAME.test(String(c))) throw httpError(400, 'collection must be 1-40 letters, digits, - or _'); return String(c); }
  collections() { return this.db.prepare('SELECT collection AS name, COUNT(*) AS count FROM records WHERE workspace_id = ? GROUP BY collection ORDER BY collection').all(this.ws); }
  insert(collection, data) {
    this.check(collection);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw httpError(400, 'data must be an object');
    const json = JSON.stringify(data); if (json.length > MAX_RECORD) throw httpError(400, 'record is larger than 16 KB');
    if (this.db.prepare('SELECT COUNT(*) AS c FROM records WHERE workspace_id = ?').get(this.ws).c >= MAX_ROWS) throw httpError(400, 'this workspace reached its record limit');
    const id = crypto.randomBytes(6).toString('hex');
    this.db.prepare('INSERT INTO records (workspace_id, collection, id, json, updated_at) VALUES (?, ?, ?, ?, ?)').run(this.ws, collection, id, json, new Date().toISOString());
    return { id, ...data };
  }
  find(collection, filter = {}, limit = 20) {
    this.check(collection); limit = Math.min(100, Math.max(1, Number(limit) || 20));
    const f = Object.entries(filter && typeof filter === 'object' ? filter : {});
    const out = [];
    for (const r of this.db.prepare('SELECT id, json FROM records WHERE workspace_id = ? AND collection = ? ORDER BY rowid DESC LIMIT 2000').all(this.ws, collection)) {
      const d = JSON.parse(r.json);
      if (f.every(([k, v]) => JSON.stringify(d[k]) === JSON.stringify(v))) { out.push({ id: r.id, ...d }); if (out.length >= limit) break; }
    }
    return out;
  }
  update(collection, id, patch) {
    this.check(collection);
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw httpError(400, 'patch must be an object');
    const row = this.db.prepare('SELECT json FROM records WHERE workspace_id = ? AND collection = ? AND id = ?').get(this.ws, collection, String(id));
    if (!row) throw httpError(404, 'record not found');
    const merged = { ...JSON.parse(row.json), ...patch }; delete merged.id; const json = JSON.stringify(merged);
    if (json.length > MAX_RECORD) throw httpError(400, 'record is larger than 16 KB');
    this.db.prepare('UPDATE records SET json = ?, updated_at = ? WHERE workspace_id = ? AND collection = ? AND id = ?').run(json, new Date().toISOString(), this.ws, collection, String(id));
    return { id: String(id), ...merged };
  }
  delete(collection, id) {
    this.check(collection);
    const r = this.db.prepare('DELETE FROM records WHERE workspace_id = ? AND collection = ? AND id = ?').run(this.ws, collection, String(id));
    if (!r.changes) throw httpError(404, 'record not found'); return { deleted: String(id) };
  }
}
module.exports = { Records };
