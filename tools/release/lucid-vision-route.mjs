#!/usr/bin/env node
/* The vision route's rules, driven through the worker's own /api/vision-read path with a fake env, a
 * fake D1 and a fake network. No keys, no network, no money.
 *
 * The paper reader depends on this route telling it the truth about why a read failed, because the
 * caller acts differently on each answer: a spent model means try the next one, a spent day means
 * stop, a real failure means the scan is broken. So:
 *   1. an image and a prompt come back as the model's raw text;
 *   2. a spent model is named, and the next model in the chain answers;
 *   3. every model spent is model_spent, not a broken scan and not a pass;
 *   4. the route's own day stops it before any model call;
 *   5. the shared model-call allowance stops it before any model call, and says which cap it was;
 *   6. no second key means no request, and never the chat key;
 *   7. it never touches the chat limit's table;
 *   8. a bad request is a bad request, not a model failure.
 * --selftest plants the chat-key borrow and the empty-answer-as-success faults and requires both to
 * be caught.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-vis-'));
function variant(name, mutate) {
  const s = fs.readFileSync('lucid-web/_worker.js', 'utf8');
  const out = mutate ? mutate(s) : s;
  if (mutate && out === s) throw new Error('planted fault did not apply: ' + name);
  const p = path.join(dir, name + '.mjs');
  fs.writeFileSync(p, out);
  return p;
}
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function fakeDb(seed) {
  const visreq = new Map(Object.entries((seed && seed.visreq) || {}));
  const aibudget = new Map(Object.entries((seed && seed.aibudget) || {}));
  /* per caller, keyed day:route:ip - the cap that stops one caller spending the route's day */
  const ipday = new Map(Object.entries((seed && seed.ipday) || {}));
  const sqls = [];
  const st = (sql) => ({
    async run() { sqls.push(sql); return {}; },
    async first() { return null; },
    async all() { return { results: [] }; },
    bind(...args) {
      return {
        async first() {
          sqls.push(sql);
          if (/INSERT INTO visreq/.test(sql)) { const n = (visreq.get(args[0]) || 0) + 1; visreq.set(args[0], n); return { n }; }
          if (/INSERT INTO aibudget/.test(sql)) { const k = args[0] + ':' + args[1]; const n = (aibudget.get(k) || 0) + 1; aibudget.set(k, n); return { n }; }
          if (/INSERT INTO ipday/.test(sql)) { const k = args[0] + ':' + args[1] + ':' + args[2]; const n = (ipday.get(k) || 0) + 1; ipday.set(k, n); return { n }; }
          return null;
        },
        async run() { sqls.push(sql); return {}; },
        async all() { sqls.push(sql); return { results: [] }; }
      };
    }
  });
  return { prepare: (sql) => st(sql), _sqls: sqls };
}

const okReply = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
const spent = () => new Response('{"error":{"code":429}}', { status: 429 });

async function drive(modPath, { body, env = {}, db, reply }) {
  const calls = [];
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: opts && opts.body ? String(opts.body) : '' });
    return typeof reply === 'function' ? reply(calls.length, opts) : reply;
  };
  const e = { GEMINI_API_KEY: 'chat-key-1', GEMINI_API_KEY_2: 'vision-key-2', LUCID_DB: db, ...env };
  try {
    const mod = await import(modPath + '?v=' + Math.random());
    const req = new Request('https://x/api/vision-read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const res = await mod.default.fetch(req, e, { waitUntil() {} });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (err) {}
    return { status: res.status, json, text, calls };
  } finally { globalThis.fetch = saved; }
}

const IMG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ASK = { prompt: 'Read every price on this sheet. Return JSON.', image: IMG, mime: 'image/png' };
let failed = 0;
const bad = (m) => { console.log('FAIL ' + m); failed++; };
const ok = (m) => console.log('ok   ' + m);

async function run(label, modPath) {
  /* 1: an image and a prompt come back as raw text */
  const r1 = await drive(modPath, { db: fakeDb(), body: ASK, reply: okReply('{"prices":[1,2]}') });
  if (!(r1.status === 200 && r1.json && r1.json.text === '{"prices":[1,2]}' && r1.json.model === 'gemini-3.5-flash-lite')) bad(`[${label}] an image must come back as the model's text; got ${r1.status} ${r1.text.slice(0, 160)}`);
  else if (!(r1.json.requests_used === 1 && r1.json.calls_used === 1)) bad(`[${label}] the first read must count one request and one call; got ${JSON.stringify({ r: r1.json.requests_used, c: r1.json.calls_used })}`);
  else ok(`[${label}] an image and a prompt come back as the model's raw text (${r1.json.model})`);

  /* 2: a spent model is named and the next one answers */
  const r2 = await drive(modPath, { db: fakeDb(), body: ASK, reply: (n) => n === 1 ? spent() : okReply('{"prices":[3]}') });
  if (!(r2.status === 200 && r2.json && r2.json.model === 'gemini-3.5-flash')) bad(`[${label}] a spent first model must fall through to the next; got ${r2.status} ${r2.text.slice(0, 200)}`);
  else if (!(Array.isArray(r2.json.spent) && r2.json.spent[0] === 'gemini-3.5-flash-lite')) bad(`[${label}] the answer must name the spent model; got ${JSON.stringify(r2.json.spent)}`);
  else ok(`[${label}] a spent model is named and the next model answers (${r2.json.spent.join(',')} spent)`);

  /* 3: every model spent is model_spent, not a broken scan and not a pass */
  const r3 = await drive(modPath, { db: fakeDb(), body: ASK, reply: spent() });
  if (!(r3.status === 429 && r3.json && r3.json.error === 'model_spent')) bad(`[${label}] every model spent must be model_spent 429; got ${r3.status} ${r3.text.slice(0, 200)}`);
  else if (r3.json.text) bad(`[${label}] a spent route returned text: ${r3.text.slice(0, 120)}`);
  else ok(`[${label}] every model spent is model_spent, with the models named (${(r3.json.models || []).length})`);

  /* 4: the route's own day stops it before any model call */
  const r4 = await drive(modPath, { db: fakeDb({ visreq: { [day]: 40 } }), body: ASK, reply: okReply('x') });
  if (!(r4.status === 429 && r4.json && r4.json.error === 'vision_cap' && r4.json.detail === 'requests')) bad(`[${label}] a spent day must be vision_cap/requests; got ${r4.status} ${r4.text.slice(0, 160)}`);
  else if (r4.calls.length) bad(`[${label}] the day cap refused after ${r4.calls.length} model call(s)`);
  else ok(`[${label}] the day's ${r4.json.limit} requests stop the route before any model call`);

  /* 5: the shared model-call allowance stops it, and says which cap it was */
  const r5 = await drive(modPath, { db: fakeDb({ aibudget: { [day + ':vision']: 40 } }), body: ASK, reply: okReply('x') });
  if (!(r5.status === 429 && r5.json && r5.json.error === 'vision_cap' && r5.json.detail === 'model_calls')) bad(`[${label}] a spent call allowance must be vision_cap/model_calls; got ${r5.status} ${r5.text.slice(0, 160)}`);
  else if (r5.calls.length) bad(`[${label}] the call allowance refused after ${r5.calls.length} model call(s)`);
  else ok(`[${label}] the shared model-call allowance stops it and names the cap (${r5.json.limit} calls)`);

  /* 6: no second key means no request, and never the chat key */
  const r6 = await drive(modPath, { db: fakeDb(), env: { GEMINI_API_KEY_2: '' }, body: ASK, reply: okReply('x') });
  if (!(r6.status === 503 && r6.json && r6.json.error === 'no_vision_key')) bad(`[${label}] without the second key the route must refuse: ${r6.status} ${r6.text.slice(0, 120)}`);
  else if (r6.calls.length) bad(`[${label}] without the second key it still called ${r6.calls.length} model(s)`);
  else ok(`[${label}] no second key is no request, not a borrow of the chat key`);

  /* 7: it never touches the chat limit's table */
  const db7 = fakeDb();
  await drive(modPath, { db: db7, body: ASK, reply: okReply('x') });
  const touchedLim = db7._sqls.some(q => /\blim\b/.test(q) && /INSERT|UPDATE|DELETE/.test(q));
  if (touchedLim) bad(`[${label}] the vision route wrote to the chat limit's table: ${db7._sqls.filter(q => /lim/.test(q)).join(' | ').slice(0, 200)}`);
  else ok(`[${label}] the vision route never writes the chat limit's table`);

  /* 8: a bad request is a bad request */
  const r8a = await drive(modPath, { db: fakeDb(), body: { prompt: 'read' }, reply: okReply('x') });
  const r8b = await drive(modPath, { db: fakeDb(), body: { ...ASK, model: 'gpt-4o' }, reply: okReply('x') });
  if (!(r8a.status === 400 && r8a.json && r8a.json.error === 'bad_request')) bad(`[${label}] a missing image must be 400 bad_request; got ${r8a.status}`);
  else if (!(r8b.status === 400 && r8b.json && r8b.json.error === 'unknown_model' && Array.isArray(r8b.json.models))) bad(`[${label}] an unknown model must be 400 unknown_model with the list; got ${r8b.status} ${r8b.text.slice(0, 140)}`);
  else if (r8a.calls.length || r8b.calls.length) bad(`[${label}] a bad request still reached the model`);
  else ok(`[${label}] a missing image and an unknown model are 400s, not model failures`);
}

async function main() {
  await run('worker', variant('plain', null));
  if ((IS_PROGRAM && SELFTEST_FLAG)) {
    let red = 0;
    const borrow = variant('borrow', (s) => s.replace("const key = (env && env.GEMINI_API_KEY_2) || '';\n  if (!key) return out({ error: 'no_vision_key'", "const key = (env && (env.GEMINI_API_KEY_2 || env.GEMINI_API_KEY)) || '';\n  if (!key) return out({ error: 'no_vision_key'"));
    const rb = await drive(borrow, { db: fakeDb(), env: { GEMINI_API_KEY_2: '' }, body: ASK, reply: okReply('x') });
    if (rb.calls.length || rb.status === 200) { red++; console.log('   planted fault caught: the vision route borrowed the chat key'); }
    else bad('selftest: the chat-key borrow was not caught');

    const empty = variant('empty', (s) => s.replace("if (!text) return out({ error: 'model_failed', detail: 'empty_answer', model, spent }, 502);", "if (!text) return out({ model, text: '[]', ms: 1, spent, requests_used: used }, 200);"));
    const re = await drive(empty, { db: fakeDb(), body: ASK, reply: okReply('') });
    if (re.status === 200 && re.json && re.json.text) { red++; console.log('   planted fault caught: an empty answer came back as a success'); }
    else bad('selftest: the empty-answer-as-success fault was not caught');

    if (red < 2) { console.log(`SELFTEST FAIL: ${red}/2 planted faults were caught`); failed++; }
    else console.log(`SELFTEST PASS: ${red}/2 planted faults were caught`);
  }
  console.log(failed ? `\n${failed} check(s) failed` : '\nall vision-route checks passed');
  process.exit(failed ? 1 : 0);
}
main();
