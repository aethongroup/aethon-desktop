'use strict';
// Per-workspace store on SQLite. Same small interface as the JSON store (data, save, flush), so the engine is unchanged:
// it keeps working on plain objects, and only what changed is written (workflows, runs, and other keys like audit).
const TERMINAL = new Set(['succeeded', 'failed', 'canceled', 'resolved']);
const sig = (r) => [r.status, r.finishedAt, r.resolvedBy, r.resumedBy, r.resumedFrom, (r.steps || []).length, !!r.waiting].join('|');

class SqliteStore {
  constructor(db, workspaceId) {
    this.db = db; this.ws = workspaceId; this.timer = null;
    this.data = { workflows: Object.create(null), runs: [] }; // no prototype: an id like "__proto__" or "constructor" is just a missing key
    this.resetSeen();
    for (const r of db.prepare('SELECT id, json FROM workflows WHERE workspace_id = ?').all(workspaceId)) { this.data.workflows[r.id] = JSON.parse(r.json); this.seen.wf.set(r.id, r.json); }
    for (const r of db.prepare('SELECT id, json FROM runs WHERE workspace_id = ? ORDER BY rowid DESC').all(workspaceId)) { const run = JSON.parse(r.json); this.data.runs.push(run); this.seen.run.set(r.id, { sig: sig(run), json: r.json }); }
    for (const r of db.prepare('SELECT k, json FROM kv WHERE workspace_id = ?').all(workspaceId)) { this.data[r.k] = JSON.parse(r.json); this.seen.kv.set(r.k, r.json); }
  }
  resetSeen() { this.seen = { wf: new Map(), run: new Map(), kv: new Map() }; }
  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; try { this.flush(); } catch (e) { console.error('[store] save failed:', e.message); } }, 50);
    if (this.timer.unref) this.timer.unref();
  }
  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const db = this.db, ws = this.ws, seen = this.seen;
    db.exec('BEGIN');
    try {
      const upWf = db.prepare('INSERT INTO workflows (id, workspace_id, json) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json');
      for (const [id, wf] of Object.entries(this.data.workflows)) { const j = JSON.stringify(wf); if (seen.wf.get(id) !== j) { upWf.run(id, ws, j); seen.wf.set(id, j); } }
      for (const id of [...seen.wf.keys()]) if (!(id in this.data.workflows)) { db.prepare('DELETE FROM workflows WHERE id = ? AND workspace_id = ?').run(id, ws); seen.wf.delete(id); }
      const upRun = db.prepare('INSERT INTO runs (id, workspace_id, workflow_id, status, started_at, json) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET status = excluded.status, started_at = excluded.started_at, json = excluded.json');
      const live = new Set();
      for (let i = this.data.runs.length - 1; i >= 0; i--) { // oldest first, so the newest run gets the highest rowid
        const r = this.data.runs[i]; live.add(r.id);
        const s = sig(r), prev = seen.run.get(r.id);
        if (prev && prev.sig === s && TERMINAL.has(r.status)) continue;
        const j = JSON.stringify(r);
        if (prev && prev.json === j) { prev.sig = s; continue; }
        upRun.run(r.id, ws, r.workflowId, r.status, r.startedAt, j); seen.run.set(r.id, { sig: s, json: j });
      }
      for (const id of [...seen.run.keys()]) if (!live.has(id)) { db.prepare('DELETE FROM runs WHERE id = ? AND workspace_id = ?').run(id, ws); seen.run.delete(id); }
      const upKv = db.prepare('INSERT INTO kv (workspace_id, k, json) VALUES (?, ?, ?) ON CONFLICT(workspace_id, k) DO UPDATE SET json = excluded.json');
      for (const k of Object.keys(this.data)) { if (k === 'workflows' || k === 'runs') continue; const j = JSON.stringify(this.data[k]); if (seen.kv.get(k) !== j) { upKv.run(ws, k, j); seen.kv.set(k, j); } }
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch {} this.resetSeen(); throw e; }
  }
}
module.exports = { SqliteStore };
