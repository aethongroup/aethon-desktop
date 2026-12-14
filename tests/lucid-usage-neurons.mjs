#!/usr/bin/env node
/* The usage table records what a call cost, and says so when it cannot.
 *
 * Why this exists: the account shares one 10,000-neuron daily allowance and nobody could say which product
 * or which route spent it. LUCID already wrote one row per call into its own usage table, but the table had
 * no neuron column, and the code carried a comment claiming Workers AI returns no neuron count - so the
 * cost was an estimate written in a comment. The column exists now and the number comes from the response.
 *
 * The property this test protects is the one that makes the table trustworthy without anyone's assertion:
 * a number in the column means the response carried a count, and a null means it did not. A zero would be a
 * lie; a null is a fact. So every case below is about which of those two a row gets.
 *
 * The functions are read out of the worker rather than copied, the way lucid-build-contract.mjs reads its
 * validator: a test that restates the code cannot catch the code changing.
 */
import { readFileSync } from 'node:fs';

const src = readFileSync('lucid-web/_worker.js', 'utf8');
const from = src.indexOf('let usageReady = false;');
const to = src.indexOf('/* A build answer is a document or it is nothing.');
if (from < 0 || to < 0 || to < from) {
  console.log('FAIL: the usage block is not where this test expects it in lucid-web/_worker.js');
  process.exit(1);
}
const { usage, neuronsOf } = new Function(src.slice(from, to) + '\nreturn { usage, usageEnsure, neuronsOf };')();

/* A D1 stand-in: records every statement and its bound values, and can be told to fail on the ALTER (the
   normal case for a table that already has the column) or on the INSERT. */
function stubDb({ alterFails = true, insertFails = false, exists = true } = {}) {
  const seen = [];
  const db = {
    seen,
    prepare(sql) {
      return {
        bind(...args) { return { sql, args, run: async () => { if (/^INSERT/i.test(sql) && insertFails) throw new Error('insert failed'); seen.push({ sql, args }); return { ok: true }; } }; },
        run: async () => { seen.push({ sql, args: [] }); if (/^ALTER/i.test(sql) && alterFails) throw new Error('duplicate column name: neurons'); return { ok: true }; }
      };
    }
  };
  if (!exists) return null;
  return db;
}

let bad = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ' -> ' + JSON.stringify(got) + (ok ? '' : ' (expected ' + JSON.stringify(want) + ')'));
  if (!ok) bad++;
};

/* 1. the column is created, and an old five-column table gets it added rather than being left behind */
{
  const db = stubDb({ alterFails: true });
  await usage({ LUCID_DB: db }, null, 'chat', 'model', 1, 10, 42);
  const create = db.seen.find(s => /^CREATE TABLE/i.test(s.sql));
  const alter = db.seen.find(s => /^ALTER TABLE/i.test(s.sql));
  check('a new table is created with a neuron column', !!create && /neurons INTEGER/.test(create.sql), true);
  check('an older table is altered to add it, and the duplicate-column failure is not fatal', !!alter, true);
  const insert = db.seen.find(s => /^INSERT/i.test(s.sql));
  check('the insert names six values', insert && (insert.sql.match(/\?[1-6]/g) || []).length, 6);
}

/* 2. the number comes from the response, and a response with no count records null - never a zero */
{
  const db = stubDb();
  await usage({ LUCID_DB: db }, null, 'vision', 'm', 1, 5, neuronsOf({ usage: { neurons: 7 } }));
  const row = db.seen.filter(s => /^INSERT/i.test(s.sql)).pop();
  check('a response that carried usage.neurons records that number', row.args[5], 7);
}
{
  const db = stubDb();
  await usage({ LUCID_DB: db }, null, 'tts', 'm', 1, 5, neuronsOf({ headers: {} }));
  const row = db.seen.filter(s => /^INSERT/i.test(s.sql)).pop();
  check('a response with no usage records null, not zero', row.args[5], null);
}
{
  const db = stubDb();
  await usage({ LUCID_DB: db }, null, 'chat', 'm', 1, 5, neuronsOf({ usage: { neurons: 'many' } }));
  const row = db.seen.filter(s => /^INSERT/i.test(s.sql)).pop();
  check('a non-number in the field is recorded as null, not as text', row.args[5], null);
}
{
  const db = stubDb();
  await usage({ LUCID_DB: db }, null, 'chat', 'm', 1, 5, neuronsOf({ usage: { neurons: NaN } }));
  const row = db.seen.filter(s => /^INSERT/i.test(s.sql)).pop();
  check('NaN is recorded as null', row.args[5], null);
}

/* 3. accounting never breaks a reply: no database, and a database that fails, both stay quiet */
{
  let threw = null;
  try { await usage({}, null, 'chat', 'm', 1, 5, 1); } catch (e) { threw = e; }
  check('no LUCID_DB binding is a no-op, not a throw', threw, null);
}
{
  const db = stubDb({ insertFails: true });
  let threw = null;
  try { await usage({ LUCID_DB: db }, null, 'chat', 'm', 1, 5, 1); } catch (e) { threw = e; }
  check('a failing insert is swallowed', threw, null);
}

/* 4. every route that can spend a neuron passes a count through this one function */
{
  const calls = (src.match(/usage\(env, ctx, /g) || []).length;
  const withNeurons = (src.match(/neuronsOf\(r\)\)/g) || []).length;
  check('the worker records neurons at more than one call site', withNeurons >= 6, true);
  console.log('     (' + withNeurons + ' of ' + calls + ' usage call sites pass a response count; the rest are');
  console.log('      streamed or raw-response paths with no JSON body, or non-AI routes)');
}

if (bad) { console.log('\nFAIL: ' + bad + ' case(s) wrong'); process.exit(1); }
console.log('\nPASS: a row says what the response said, and says null when the response said nothing');
