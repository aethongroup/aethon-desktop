// The password iteration count is capped by the runtime, and this test is the thing that says so.
//
// Measured 2026-12-17: the Worker asked for 210,000 iterations, the hosted runtime refuses PBKDF2 above 100,000
// with `NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported`, and every route that
// hashes a password answered 500 for every caller while every test in this repository passed - because workerd
// and `wrangler dev` carry no such cap. A local test cannot see the limit, so the limit is asserted here instead.
//
// api-d1/PASSWORD-HASHING.md carries the trade-off, the mitigations that are now load-bearing, and what would move
// this off 100,000.
import assert from 'node:assert/strict';
import worker, { __test } from '../api-d1/cortex-worker.js';

const WORKERS_PBKDF2_CAP = 100_000;

// 1. The ceiling. This is the rule; everything else in this file is the evidence around it.
assert.ok(
  __test.ITERATIONS <= WORKERS_PBKDF2_CAP,
  `ITERATIONS is ${__test.ITERATIONS} and the Cloudflare Workers runtime refuses PBKDF2 above ` +
  `${WORKERS_PBKDF2_CAP} with "NotSupportedError: Pbkdf2 failed: iteration counts above ${WORKERS_PBKDF2_CAP} ` +
  `are not supported". workerd and wrangler dev do not enforce it, so no local test can catch this - which is how ` +
  `sign-in broke for every caller on 2026-12-17. Read cortex/site-src/api-d1/PASSWORD-HASHING.md before raising ` +
  `this: moving the work factor up means moving the hashing off the Worker, not editing this number.`,
);
console.log(`ok  ITERATIONS is ${__test.ITERATIONS}, at or below the runtime cap of ${WORKERS_PBKDF2_CAP}`);

// 2. The KDF is usable at the configured count, and a hash written at that count verifies.
{
  const salt = __test.b64 ? __test.b64(new Uint8Array(16)) : null;
  const useSalt = salt || Buffer.from(new Uint8Array(16)).toString('base64url');
  const hash = await __test.passwordHash('a-probe-password', useSalt, __test.ITERATIONS);
  const again = await __test.passwordHash('a-probe-password', useSalt, __test.ITERATIONS);
  assert.equal(hash, again, 'the same password and salt must derive the same hash');
  const other = await __test.passwordHash('a-different-password', useSalt, __test.ITERATIONS);
  assert.notEqual(hash, other, 'a different password must derive a different hash');
  console.log('ok  the configured count derives a stable hash');
}

// 3. Verification uses the count stored with the hash, not the current constant. That is what makes a later move to
//    a stronger work factor a rehash-on-next-sign-in instead of a lockout, so it is asserted rather than assumed.
{
  const salt = Buffer.from(new Uint8Array(16)).toString('base64url');
  const stored = 1_000; // deliberately far below the constant: a row written by an older build
  const storedHash = await __test.passwordHash('correct horse battery staple', salt, stored);

  const rows = {
    'FROM cortex_login_attempts': { n: 0, oldest: null },
    "FROM cortex_users WHERE email=? AND status='active'": {
      id: 'user-1', email: 'someone@example.test', display_name: 'Someone',
      password_hash: storedHash, password_salt: salt, password_iterations: stored, status: 'active',
    },
    'SELECT revoked_at FROM cortex_devices': null,
    'COUNT(*) AS n FROM cortex_devices': { n: 0 },
    'FROM cortex_security_policies': null,
  };
  const stmt = (sql) => {
    const hit = Object.keys(rows).find((k) => sql.includes(k));
    const s = {
      bind() { return s; },
      async first() { return hit ? rows[hit] : null; },
      async all() { return { results: [] }; },
      async run() { return { meta: { changes: 1 } }; },
    };
    return s;
  };
  const env = { ALLOWED_ORIGINS: 'https://cortex.example', DB: { prepare: stmt, batch: async () => [] } };
  const res = await worker.fetch(new Request('https://api.example/v1/auth/session', {
    method: 'POST',
    headers: { Origin: 'https://cortex.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'someone@example.test',
      password: 'correct horse battery staple',
      deviceId: '00000000-0000-4000-8000-000000000000',
    }),
  }), env);
  const body = await res.json();
  assert.equal(res.status, 200, `sign-in at a stored count of ${stored} must succeed, got ${res.status}: ${JSON.stringify(body)}`);
  assert.equal(typeof body.accessToken, 'string');
  console.log(`ok  a hash stored at ${stored} iterations verifies, so a future work factor can rehash per account`);
}

// 4. A wrong password at that same stored count is still refused.
{
  const salt = Buffer.from(new Uint8Array(16)).toString('base64url');
  const storedHash = await __test.passwordHash('the real password here', salt, 1_000);
  const rows = {
    'FROM cortex_login_attempts': { n: 0, oldest: null },
    "FROM cortex_users WHERE email=? AND status='active'": {
      id: 'user-1', email: 'someone@example.test', display_name: 'Someone',
      password_hash: storedHash, password_salt: salt, password_iterations: 1_000, status: 'active',
    },
  };
  const stmt = (sql) => {
    const hit = Object.keys(rows).find((k) => sql.includes(k));
    const s = {
      bind() { return s; },
      async first() { return hit ? rows[hit] : null; },
      async all() { return { results: [] }; },
      async run() { return { meta: { changes: 1 } }; },
    };
    return s;
  };
  const env = { ALLOWED_ORIGINS: 'https://cortex.example', DB: { prepare: stmt, batch: async () => [] } };
  const res = await worker.fetch(new Request('https://api.example/v1/auth/session', {
    method: 'POST',
    headers: { Origin: 'https://cortex.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'someone@example.test',
      password: 'the wrong password',
      deviceId: '00000000-0000-4000-8000-000000000000',
    }),
  }), env);
  assert.equal(res.status, 401, 'a wrong password must not sign in');
  assert.equal((await res.json()).error, 'invalid_credentials');
  console.log('ok  a wrong password at the same stored count is refused');
}

console.log('password iteration tests: PASS');
