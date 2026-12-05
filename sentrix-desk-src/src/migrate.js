'use strict';
// Database schema versions. Every change to a table after the first release is a numbered step here, so updating the program
// updates the database safely: a backup is taken first, each step runs in a transaction, and a program refuses to open a
// database that a NEWER version already changed (so a bad update can be rolled back from the backup instead of corrupting data).
const fs = require('fs'), path = require('path');
const cols = (db, t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
const addColumn = (db, table, def) => { if (!cols(db, table).includes(def.split(/\s+/)[0])) db.exec(`ALTER TABLE ${table} ADD COLUMN ${def}`); }; // safe to run twice

const MIGRATIONS = [
  { v: 1, name: 'baseline', up() {} },
  { v: 2, name: 'users: email verification', up: (db) => addColumn(db, 'users', 'verified INTEGER NOT NULL DEFAULT 1') },
  { v: 3, name: 'users: two-factor', up(db) { for (const c of ['totp_secret TEXT', 'totp_pending TEXT', 'totp_enabled INTEGER NOT NULL DEFAULT 0', 'totp_last INTEGER NOT NULL DEFAULT 0']) addColumn(db, 'users', c); } },
  { v: 4, name: 'sso: enforcement', up: (db) => addColumn(db, 'sso_configs', "enforce TEXT NOT NULL DEFAULT 'off'") },
];
const LATEST = MIGRATIONS[MIGRATIONS.length - 1].v;

function migrate(db, { dbFile, log = () => {} } = {}) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, updated_at TEXT NOT NULL)');
  const row = db.prepare('SELECT version FROM schema_meta WHERE id = 1').get(), current = row ? row.version : 0;
  if (current > LATEST) throw new Error(`the database is at schema version ${current}, but this program only understands up to ${LATEST}. A newer version of Sentrix has used it. Update the program, or restore a backup made before that update.`);
  const pending = MIGRATIONS.filter((m) => m.v > current);
  if (!pending.length) return { from: current, to: current, backup: null };
  let backup = null;
  const n = (t) => { try { return db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c; } catch { return 0; } };
  if (dbFile && (n('users') || n('workflows'))) { // only worth a backup when there is something to lose
    const dir = path.join(path.dirname(dbFile), 'backups'); fs.mkdirSync(dir, { recursive: true });
    backup = path.join(dir, `pre-migrate-v${current}-to-v${LATEST}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    db.exec(`VACUUM INTO '${backup.replace(/'/g, "''")}'`);
    for (const f of fs.readdirSync(dir).filter((x) => x.startsWith('pre-migrate-')).sort().slice(0, -5)) fs.unlinkSync(path.join(dir, f)); // keep the last 5
  }
  for (const m of pending) {
    db.exec('BEGIN');
    try {
      m.up(db); db.prepare('INSERT INTO schema_meta (id, version, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at').run(m.v, new Date().toISOString()); db.exec('COMMIT'); log(`step ${m.v}: ${m.name}`);
    } catch (e) { try { db.exec('ROLLBACK'); } catch { /* nothing open */ } throw new Error(`migration ${m.v} (${m.name}) failed: ${e.message}.${backup ? ` A backup from before the update is at ${backup}.` : ''}`); }
  }
  return { from: current, to: LATEST, backup };
}
module.exports = { migrate, LATEST, MIGRATIONS };
