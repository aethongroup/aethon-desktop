/* A Durable Object's SQLite, faked over node:sqlite, speaking the same contract as the real one.
 *
 * The real class is deploy/src/maktab-db.js: it answers one POST of {mode, sql, args} with JSON, and creates
 * the schema on first use. This shim does the same over node:sqlite so the inbox's own queries can be run
 * through the adapter in worker.mjs and the real schema, without a deployment and without a D1 database.
 *
 * What it proves and what it does not: it proves the adapter, the contract, the schema and every query the
 * ten routes make. It does not prove Cloudflare's sql.exec behaves like node:sqlite's, which is why the
 * deploy is still proved from the public host afterwards.
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const statements = (sql) => sql.split(';').map((s) => s.trim()).filter(Boolean);

export function makeDoStub(file, schemaSql) {
  return namespaceOf(makeStub(file, schemaSql));
}

/* Production hands the Worker a Durable Object namespace, so the shim hands over one too: get(idFromName(name))
 * is the call the Worker makes there, and a shim that returned the stub directly would skip that line. */
function namespaceOf(stub) {
  return { idFromName: (n) => n, get: () => stub, get calls() { return stub.calls; } };
}

function makeStub(file, schemaSql) {
  for (const f of [file, file + '-wal', file + '-shm']) fs.rmSync(f, { force: true });
  const db = new DatabaseSync(file);
  const norm = (v) => (v === undefined ? null : (typeof v === 'boolean' ? (v ? 1 : 0) : v));
  let ready = false;
  const ensure = () => {
    if (ready) return;
    db.exec('CREATE TABLE IF NOT EXISTS _maktab_schema (k TEXT PRIMARY KEY, v TEXT)');
    const row = db.prepare("SELECT v FROM _maktab_schema WHERE k = 'schema'").get();
    if (!row) {
      for (const st of statements(schemaSql)) db.exec(st);
      db.prepare("INSERT INTO _maktab_schema (k, v) VALUES ('schema', '1')").run();
    }
    ready = true;
  };
  return {
    calls: { all: 0, first: 0, run: 0 },
    async fetch(url, init = {}) {
      ensure();
      const { mode = 'all', sql, args = [] } = JSON.parse(init.body || '{}');
      this.calls[mode] = (this.calls[mode] || 0) + 1;
      try {
        const st = db.prepare(sql);
        if (mode === 'run') {
          const info = st.run(...args.map(norm));
          return { ok: true, status: 200, async json() { return { ok: true, meta: { changes: info.changes, rowsRead: 0 } }; } };
        }
        if (mode === 'first') {
          const row = st.get(...args.map(norm));
          return { ok: true, status: 200, async json() { return { row: row === undefined ? null : row }; } };
        }
        const rows = st.all(...args.map(norm));
        return { ok: true, status: 200, async json() { return { rows }; } };
      } catch (e) {
        return { ok: false, status: 500, async json() { return { error: String((e && e.message) || e) }; } };
      }
    },
  };
}
