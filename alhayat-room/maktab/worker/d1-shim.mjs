// Minimal D1 surface over node:sqlite, so the Worker can be exercised without deploying.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

export function makeD1(file) {
  const db = new DatabaseSync(file);
  const norm = (v) => v === undefined ? null : (typeof v === 'boolean' ? (v ? 1 : 0) : v);
  const stmt = (sql, args = []) => ({
    async all() { return { results: db.prepare(sql).all(...args.map(norm)) }; },
    async first() { return db.prepare(sql).get(...args.map(norm)) ?? null; },
    async run() { return { success: true, meta: db.prepare(sql).run(...args.map(norm)) }; },
  });
  return {
    prepare(sql) {
      return {
        bind(...args) { return stmt(sql, args); },
        async all() { return stmt(sql).all(); },
        async first() { return stmt(sql).first(); },
        async run() { return stmt(sql).run(); },
      };
    },
    exec(sql) { db.exec(sql); },
  };
}

export function freshDb(file) {
  for (const f of [file, file + '-wal', file + '-shm']) fs.rmSync(f, { force: true });
  const db = new DatabaseSync(file);
  const schema = fs.readFileSync(new URL('../server/db.mjs', import.meta.url).pathname, 'utf8');
  return db;
}
