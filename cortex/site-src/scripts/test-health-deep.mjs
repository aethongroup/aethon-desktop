// The deep health check, and the list it is checked against.
//
// Measured 2026-12-17: /health answered 200 on every probe while POST /v1/auth/session, POST /v1/auditor/auth/session
// and POST /v1/auth/register all answered 500. The first deep check proposed for this outage counted cortex_* tables
// in sqlite_master, and it would have answered healthy on that Worker - the schema was all there and the Worker still
// could not use it. So the verdict here is a round trip the sign-in path itself runs, and the count is only a detail
// reported after something has already failed. This test covers that distinction explicitly.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import worker, { __test } from '../api-d1/cortex-worker.js';

const ALLOWED = 'https://cortex.example';
const WEB = 'https://cortex-datum.pages.dev';

const OWNER_SQL = 'cortex_login_attempts WHERE email_hash';
const AUDITOR_SQL = 'cortex_auditor_users';

// A D1 stub: statements listed in `failing` throw when they are run, everything else answers.
function stub({ tables = [], failing = {} } = {}) {
  return {
    prepare(sql) {
      const fail = Object.entries(failing).find(([needle]) => sql.includes(needle));
      const stmt = {
        bind() { return stmt; },
        async first() {
          if (fail) throw new Error(fail[1]);
          return null;
        },
        async run() { return { meta: { changes: 1 } }; },
        async all() {
          if (sql.includes('sqlite_master')) return { results: tables.map((name) => ({ name })) };
          return { results: [] };
        },
      };
      return stmt;
    },
    batch: async () => [],
  };
}
const envWith = (db, origins = ALLOWED) => ({ ALLOWED_ORIGINS: origins, DB: db });
const get = (path, vars, origin = ALLOWED) =>
  worker.fetch(new Request('https://api.example' + path, { headers: origin ? { Origin: origin } : {} }), vars);

// 1. The list the Worker carries is exactly the schema the repository ships, in both directions.
const sqlFiles = ['api-d1/cortex-schema.sql'];
for (const f of (await readdir('api-d1/migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  sqlFiles.push('api-d1/migrations/' + f);
}
const created = new Set();
for (const f of sqlFiles) {
  const text = await readFile(f, 'utf8');
  for (const m of text.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z0-9_]+)/gi)) created.add(m[1]);
}
const expected = __test.EXPECTED_TABLES;
assert.ok(Array.isArray(expected) && expected.length > 0, 'the Worker must carry the expected table list');
assert.equal(new Set(expected).size, expected.length, 'the expected list carries a duplicate');
assert.deepEqual(expected.filter((t) => !created.has(t)), [], 'the Worker expects tables the schema does not create');
assert.deepEqual([...created].filter((t) => !expected.includes(t)), [], 'the schema creates tables the Worker does not expect');
console.log(`ok  the expected list matches the schema: ${expected.length} tables across ${sqlFiles.length} files`);

// 2. Both round trips answer: 200, and the count is not reported at all.
{
  const r = await get('/health?deep=1', envWith(stub({ tables: expected })));
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.ok, true);
  assert.equal(body.checks.length, 3);
  assert.deepEqual(body.checks.map((c) => c.name), ['owner_sign_in_read', 'auditor_sign_in_read', 'password_kdf']);
  assert.ok(body.checks.every((c) => c.ok === true));
  assert.equal(body.tables, undefined, 'a healthy probe must not pay for the table count');
  assert.equal(r.headers.get('access-control-allow-origin'), ALLOWED);
  console.log('ok  both round trips answering is 200, with no table count in the body');
}

// 3. The shape that mattered: every expected table present, and the sign-in statement still throws.
{
  const r = await get('/health?deep=1', envWith(stub({
    tables: expected,
    failing: { [OWNER_SQL]: 'D1_ERROR: no such table: cortex_login_attempts: SQLITE_ERROR' },
  })));
  assert.equal(r.status, 503, 'a complete schema the Worker cannot use must not answer 200');
  const body = await r.json();
  assert.equal(body.ok, false);
  assert.equal(body.error, 'auth_path_unreadable');
  const owner = body.checks.find((c) => c.name === 'owner_sign_in_read');
  assert.equal(owner.ok, false);
  assert.match(owner.error, /no such table: cortex_login_attempts/);
  assert.equal(body.checks.find((c) => c.name === 'auditor_sign_in_read').ok, true);
  assert.equal(body.checks.find((c) => c.name === 'password_kdf').ok, true);
  assert.equal(body.tables.missing.length, 0, 'the detail shows the schema is complete, which is the point');
  console.log('ok  a complete schema with a failing round trip answers 503, naming the error');
}

// 4. The auditor statement is its own answer, so one broken path does not hide behind the other.
{
  const r = await get('/health?deep=1', envWith(stub({
    tables: expected,
    failing: { [AUDITOR_SQL]: 'D1_ERROR: no such column: status: SQLITE_ERROR' },
  })));
  assert.equal(r.status, 503);
  const body = await r.json();
  assert.equal(body.checks.find((c) => c.name === 'owner_sign_in_read').ok, true);
  const auditor = body.checks.find((c) => c.name === 'auditor_sign_in_read');
  assert.equal(auditor.ok, false);
  assert.match(auditor.error, /no such column: status/);
  console.log('ok  the auditor read fails on its own and names its own error');
}

// 5. A missing table shows up in the detail, after the failure, and not as the verdict.
{
  const short = expected.filter((t) => t !== 'cortex_login_attempts');
  const r = await get('/health?deep=1', envWith(stub({
    tables: short,
    failing: { [OWNER_SQL]: 'D1_ERROR: no such table: cortex_login_attempts: SQLITE_ERROR' },
  })));
  const body = await r.json();
  assert.equal(r.status, 503);
  assert.deepEqual(body.tables.missing, ['cortex_login_attempts']);
  assert.equal(body.tables.expected, expected.length);
  console.log('ok  the missing-table detail names the absent table after a failure');
}

// 6. An unbound or unreadable database is its own answer.
{
  const unbound = await get('/health?deep=1', { ALLOWED_ORIGINS: ALLOWED });
  assert.equal(unbound.status, 503);
  assert.equal((await unbound.json()).error, 'database_unreadable');
  const broken = await get('/health?deep=1', envWith({ prepare() { throw new Error('binding is not a database'); }, batch: async () => [] }));
  assert.equal(broken.status, 503);
  assert.equal((await broken.json()).error, 'database_unreadable');
  console.log('ok  an unbound or unreadable database answers 503 database_unreadable');
}

// 7. The plain /health is untouched: same body, no query, no new fields.
{
  let queried = false;
  const spy = { prepare() { queried = true; throw new Error('plain /health must not touch the database'); }, batch: async () => [] };
  const r = await get('/health', envWith(spy));
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(Object.keys(body).sort(), ['ok', 'service', 'time']);
  assert.equal(body.service, 'cortex-cloud-api');
  assert.equal(queried, false, 'plain /health must stay a constant');
  console.log('ok  plain /health is still a constant that opens no binding');
}

// 8. The origin gate runs before the database is touched.
{
  const r = await get('/health?deep=1', envWith(stub({ tables: expected })), 'https://evil.example');
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  console.log('ok  a foreign origin is refused before the database is touched');
}

// 9. And the live site origin can read it.
{
  const r = await get('/health?deep=1', envWith(stub({ tables: expected }), `${ALLOWED},${WEB}`), WEB);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), WEB);
  console.log('ok  the live site origin can read the deep mode');
}

// 10. The shape of 2026-12-17: the database is complete and readable, and the runtime refuses the KDF.
// Every route that hashes a password answered 500 while /health said 200. This is the case a check that only
// counts tables cannot see, and the reason the third probe runs a real derivation.
{
  const real = globalThis.crypto.subtle;
  Object.defineProperty(globalThis.crypto, 'subtle', {
    configurable: true,
    value: {
      importKey: async () => ({}),
      deriveBits: async () => {
        throw new DOMException('Pbkdf2 failed: iteration counts above 100000 are not supported (requested 210000)', 'NotSupportedError');
      },
    },
  });
  try {
    const r = await get('/health?deep=1', envWith(stub({ tables: expected })));
    assert.equal(r.status, 503, 'a refused KDF must not answer 200');
    const body = await r.json();
    assert.equal(body.error, 'auth_path_unreadable');
    assert.equal(body.checks.find((c) => c.name === 'owner_sign_in_read').ok, true);
    assert.equal(body.checks.find((c) => c.name === 'auditor_sign_in_read').ok, true);
    const kdf = body.checks.find((c) => c.name === 'password_kdf');
    assert.equal(kdf.ok, false);
    assert.match(kdf.error, /iteration counts above 100000 are not supported/);
    assert.equal(body.tables.missing.length, 0, 'the schema is complete and the check still refuses');
    console.log('ok  a refused KDF answers 503 on a complete, readable database');
  } finally {
    Object.defineProperty(globalThis.crypto, 'subtle', { value: real, configurable: true });
  }
}

console.log('deep health tests: PASS');
