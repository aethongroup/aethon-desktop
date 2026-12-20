// One-command deploy: D1 database + schema + seed + Worker + cron, using the token from the vault.
// The token is read from a file and never printed.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
// Always ship the current web files: regenerate the embedded static module, then the worker bundle.
execFileSync('node', ['worker/build.mjs'], { stdio: 'inherit' });
execFileSync('node', ['build-worker.mjs'], { stdio: 'inherit' });
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
if (!TOKEN) { console.error('no token'); process.exit(1); }
const API = 'https://api.cloudflare.com/client/v4';
const H = { authorization: `Bearer ${TOKEN}` };
const j = async (res) => { const t = await res.text(); try { return JSON.parse(t); } catch { return { raw: t }; } };
const call = async (path, opts = {}) => {
  const res = await fetch(API + path, { ...opts, headers: { ...H, ...(opts.headers || {}) } });
  const body = await j(res);
  if (!res.ok || body.success === false) throw new Error(`${path} ${res.status} ${JSON.stringify(body.errors || body).slice(0, 400)}`);
  return body.result;
};

const accounts = await call('/accounts');
const account = accounts[0];
console.log('account:', account.name, account.id);

// D1
let dbList = await call(`/accounts/${account.id}/d1/database`);
let db = dbList.find(d => d.name === 'maktab');
if (!db) {
  db = await call(`/accounts/${account.id}/d1/database`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'maktab' }),
  });
  console.log('created D1', db.uuid);
} else console.log('D1 exists', db.uuid);

const runSql = async (file) => {
  const sql = fs.readFileSync(file, 'utf8');
  const statements = sql.split(/;\s*\n/).map(s => s.trim()).filter(Boolean);
  let done = 0;
  for (const stmt of statements) {
    await call(`/accounts/${account.id}/d1/database/${db.uuid}/query`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sql: stmt }),
    });
    done++;
  }
  console.log(file, statements.length, 'statements');
};

// schema is idempotent; seed only when empty
const count = await call(`/accounts/${account.id}/d1/database/${db.uuid}/query`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sql: 'SELECT count(*) AS n FROM sqlite_master' }),
});
await runSql('worker/schema.sql');
const users = await call(`/accounts/${account.id}/d1/database/${db.uuid}/query`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sql: 'SELECT count(*) AS n FROM users' }),
});
if ((users[0]?.results?.[0]?.n || 0) === 0) await runSql('worker/seed.sql');
else console.log('data already seeded');

// Worker
const bundle = fs.readFileSync('dist/worker.mjs');
const metadata = {
  main_module: 'worker.mjs',
  compatibility_date: '2026-12-01',
  bindings: [
    { type: 'd1', name: 'DB', id: db.uuid },
    { type: 'ai', name: 'AI' },
  ],
};
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }), 'metadata.json');
form.append('worker.mjs', new Blob([bundle], { type: 'application/javascript+module' }), 'worker.mjs');
await call(`/accounts/${account.id}/workers/scripts/maktab`, { method: 'PUT', body: form });
console.log('worker uploaded');

await call(`/accounts/${account.id}/workers/scripts/maktab/schedules`, {
  method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify([{ cron: '*/4 * * * *' }]),
});

const sub = await call(`/accounts/${account.id}/workers/subdomain`);
const url = `https://maktab.${sub.subdomain}.workers.dev`;
console.log('URL', url);
const check = await fetch(url + '/api/bootstrap');
const boot = await check.json();
console.log('live check:', check.status, 'users', boot.users?.length, 'conversations', boot.counts?.all);
