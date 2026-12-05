'use strict';
// What people using Sentrix tell us: ideas, bugs, questions. The platform admin reads them in the Platform tab.
const { httpError } = require('./engine');
const KINDS = ['idea', 'bug', 'question', 'praise'], STATUS = ['new', 'seen', 'done'];
class Feedback {
  constructor(db) { this.db = db; db.exec("CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT, user_id TEXT, email TEXT, kind TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL)"); }
  add({ workspaceId, userId, email, kind, message }) {
    kind = kind || 'idea'; message = String(message || '').trim();
    if (!KINDS.includes(kind)) throw httpError(400, 'kind must be one of ' + KINDS.join(', '));
    if (message.length < 5 || message.length > 2000) throw httpError(400, 'write 5 to 2000 characters');
    const r = this.db.prepare('INSERT INTO feedback (workspace_id, user_id, email, kind, message, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(workspaceId || null, userId || null, email || null, kind, message, new Date().toISOString());
    return { id: Number(r.lastInsertRowid), kind, message };
  }
  list(limit = 200) { return this.db.prepare('SELECT id, workspace_id AS workspaceId, email, kind, message, status, created_at AS createdAt FROM feedback ORDER BY id DESC LIMIT ?').all(limit); }
  setStatus(id, status) { if (!STATUS.includes(status)) throw httpError(400, 'status must be one of ' + STATUS.join(', ')); return this.db.prepare('UPDATE feedback SET status = ? WHERE id = ?').run(status, Number(id)).changes > 0; }
}
module.exports = { Feedback };
