#!/usr/bin/env node
/* Memory has to be visible, clearable and never invented.
 *
 * This drives the real endpoint the way the app does: a random device key in x-lucid-mem, then
 * list, save, list, forget, clear. It checks the four things a person would notice if they broke:
 *   1. what comes back is exactly what went in - no trimming, no rewriting, no filling in;
 *   2. newest first, so the list reads like a history and not a bag;
 *   3. forget removes one item and leaves the rest; clear removes all of them;
 *   4. one device key cannot see another device's memory.
 * It also checks the refusals: no key is refused, an empty save is refused, an unknown op is
 * refused - each with a code the interface can translate rather than a blank list.
 *
 * Usage:
 *   LUCID_BASE=http://127.0.0.1:8788 node tests/lucid-memory.mjs    against a local worker
 *   LUCID_BASE=https://lucid-aethon.pages.dev node tests/lucid-memory.mjs   against production, named
 *
 * The base has no default on purpose. A default here would mean a run with the variable unset
 * measured production while reporting on whatever the caller believed it was testing.
 */
const BASE = process.env.LUCID_BASE;
if (!BASE) {
  console.error('lucid-memory: LUCID_BASE is not set. Name the base to test, e.g. '
    + 'LUCID_BASE=http://127.0.0.1:8788 node tests/lucid-memory.mjs');
  process.exit(2);
}
const key = () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
const K1 = key(), K2 = key();
let pass = 0, fail = 0;

function ok(name, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' - ' + detail : '')); }
}

async function call(k, payload) {
  const headers = { 'content-type': 'application/json' };
  if (k) headers['x-lucid-mem'] = k;
  const r = await fetch(BASE + '/api/memory', { method: 'POST', headers, body: JSON.stringify(payload) });
  let j = null;
  try { j = await r.json(); } catch (e) { j = null; }
  return { status: r.status, body: j };
}

/* Text chosen so a trim or a rewrite shows: leading and trailing space, a line break, a brace
   placeholder and Arabic, because all four have been mangled by string handling before. */
const A = '  my sister is called Nour  ';
const B = 'the deploy key lives in {vault}, not in the repo\nوأنا بكتب بالعربي';

const main = async () => {
  console.log('memory: ' + BASE);

  let r = await call(null, { op: 'list' });
  ok('a request with no device key is refused with a code, not an empty list',
     r.status === 400 && r.body && r.body.error === 'no_device', JSON.stringify(r));

  r = await call(K1, { op: 'clear' });
  ok('clear on an empty store answers ok', r.status === 200 && r.body && r.body.ok === true, JSON.stringify(r));

  r = await call(K1, { op: 'list' });
  ok('a fresh device has an empty list and says so', r.status === 200 && Array.isArray(r.body.items) && r.body.items.length === 0, JSON.stringify(r));

  r = await call(K1, { op: 'save', text: A });
  ok('save returns the stored item with only its outer whitespace trimmed',
     r.status === 200 && r.body.ok === true && r.body.item && r.body.item.text === A.trim(), JSON.stringify(r));
  const idA = r.body && r.body.item && r.body.item.id;

  r = await call(K1, { op: 'save', text: B });
  const idB = r.body && r.body.item && r.body.item.id;
  ok('a second save returns its own id', !!idB && idB !== idA, JSON.stringify(r));

  /* Saving the same sentence twice must not produce two rows: the list is what a person reads and
     deletes, and duplicates there are work they did not ask for. Only an exact match counts. */
  const dupSave = await call(K1, { op: 'save', text: B });
  ok('saving the same text again returns the same item instead of a duplicate',
     dupSave.status === 200 && dupSave.body.ok === true && dupSave.body.item && dupSave.body.item.id === idB,
     JSON.stringify(dupSave));

  r = await call(K1, { op: 'list' });
  const items = (r.body && r.body.items) || [];
  ok('the list has both items', items.length === 2, JSON.stringify(r.body));
  /* The one normalisation the store makes is outer whitespace; everything inside is byte-exact,
     which is what "never invented" has to mean for a line of code or a sentence in Arabic. */
  ok('inside the item, nothing is rewritten: newline, braces, Arabic, inner spacing',
     items.some(i => i.text === B),
     JSON.stringify(items.map(i => i.text)));
  ok('outer whitespace is trimmed and nothing else',
     items.some(i => i.text === A.trim()) && !items.some(i => i.text === A),
     JSON.stringify(items.map(i => i.text)));
  ok('newest first', items[0] && items[0].id === idB, JSON.stringify(items.map(i => i.id)));

  r = await call(K1, { op: 'save', text: '   ' });
  ok('an empty save is refused with a code', r.status === 400 && r.body.error === 'empty', JSON.stringify(r));

  r = await call(K1, { op: 'wat' });
  ok('an unknown op is refused', r.status === 400 && r.body.error === 'unknown_op', JSON.stringify(r));

  r = await call(K2, { op: 'list' });
  ok('another device key sees nothing', r.status === 200 && r.body.items.length === 0, JSON.stringify(r.body));

  r = await call(K1, { op: 'forget', id: idA });
  ok('forget removes one item', r.status === 200 && r.body.ok === true, JSON.stringify(r));
  r = await call(K1, { op: 'list' });
  const after = (r.body && r.body.items) || [];
  ok('the other item survives forget', after.length === 1 && after[0].id === idB, JSON.stringify(after));

  r = await call(K1, { op: 'clear' });
  ok('clear answers ok', r.status === 200 && r.body.ok === true, JSON.stringify(r));
  r = await call(K1, { op: 'list' });
  ok('clear leaves nothing behind', r.status === 200 && r.body.items.length === 0, JSON.stringify(r.body));

  console.log((fail ? 'FAIL' : 'PASS') + ' memory: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
};

main().catch(e => { console.log('FAIL memory: the run could not finish - ' + (e && e.message)); process.exit(1); });
