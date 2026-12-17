import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
globalThis.crypto ??= webcrypto;
const worker = await import('../api-d1/cortex-worker.js');
const { clean, EMAIL_RE, passwordHash, ITERATIONS } = worker.__test;
assert.equal(clean('  Cortex <Admin>  '), 'Cortex Admin');
assert.equal(clean('a\u0000b'), 'ab');
assert.equal(EMAIL_RE.test('dev@example.com'), true);
assert.equal(EMAIL_RE.test('bad-email'), false);
// v5.28 pinned this at 210,000. On 2026-12-17 that value was found to be above the Cloudflare Workers PBKDF2
// ceiling: the hosted runtime refuses more than 100,000, workerd and wrangler dev do not enforce it, so every
// local test passed while every sign-in route answered 500 in production. The rule is now the cap rather than a
// literal, and scripts/test-password-iterations.mjs owns the reasoning and the trade-off note.
assert.ok(ITERATIONS <= 100_000, `ITERATIONS must stay at or below the Workers PBKDF2 cap of 100000, is ${ITERATIONS}`);
assert.ok(ITERATIONS >= 50_000, `ITERATIONS fell below a sane floor, is ${ITERATIONS}`);
const salt = Buffer.alloc(16, 7).toString('base64url');
const a = await passwordHash('correct horse battery staple', salt, 1000);
const b = await passwordHash('correct horse battery staple', salt, 1000);
const c = await passwordHash('different password', salt, 1000);
assert.equal(a, b);
assert.notEqual(a, c);
assert.equal((await import('../api-d1/cortex-worker.js')).default.fetch instanceof Function, true);
const schema = await (await import('node:fs/promises')).readFile(new URL('../api-d1/cortex-schema.sql', import.meta.url), 'utf8');
for (const table of ['cortex_users','cortex_sessions','cortex_changes','cortex_audit']) assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`));
const workerText = await (await import('node:fs/promises')).readFile(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');
for (const route of ['/v1/auth/register','/v1/auth/session','/v1/auth/me','/v1/auth/logout','/v1/sync/changes']) assert.ok(workerText.includes(route));
console.log('v5.28 backend tests: PASS');
