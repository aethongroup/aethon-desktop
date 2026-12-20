import fs from 'node:fs';
import path from 'node:path';

const tmp = '/tmp/maktab-dump.db';
for (const f of [tmp, tmp + '-wal', tmp + '-shm']) fs.rmSync(f, { force: true });
process.env.MAKTAB_DB = tmp;
const { open, seed } = await import('../server/db.mjs');
const db = open();
seed(db);

const tables = ['users', 'contacts', 'conversations', 'messages', 'products', 'orders', 'rules', 'settings'];
const q = (v) => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
let out = '-- MAKTAB demo data\n';
for (const t of tables) {
  const rows = db.prepare(`SELECT * FROM ${t}`).all();
  const cols = rows.length ? Object.keys(rows[0]) : [];
  for (const r of rows) out += `INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(c => q(r[c])).join(',')});\n`;
}
fs.writeFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'seed.sql'), out);
console.log('rows dumped', out.split('\n').length - 1);
