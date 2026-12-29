#!/usr/bin/env node
/* The translate route's rules, driven through the worker's own /api/translate path with a fake env,
 * a fake D1 and a fake network. No keys, no network, no money.
 *
 * What it must be able to prove, because each of these is a way a bulk fill damages a person:
 *   1. one bad cell never fails the batch, and the cells that came back are the ones that are ok;
 *   2. a cell with no usable answer is never returned as the English source wearing ok:true;
 *   3. not_attempted is its own code, so a fill can resume instead of redoing what succeeded;
 *   4. the cap stops the route before any model call, and says so;
 *   5. a dry second key stops the route and it never touches the chat key;
 *   6. no second key means no request at all, not a quiet borrow of the chat key;
 *   7. a second identical fill reads the cache and calls nothing.
 * --selftest plants faults 2 and 5 back into the worker and requires those checks to go red.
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

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-tr-'));
function variant(name, mutate) {
  let s = fs.readFileSync('lucid-web/_worker.js', 'utf8');
  const out = mutate ? mutate(s) : s;
  if (mutate && out === s) throw new Error('planted fault did not apply: ' + name);
  const p = path.join(dir, name + '.mjs');
  fs.writeFileSync(p, out);
  return p;
}
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function fakeDb(seed) {
  const trday = new Map(Object.entries((seed && seed.trday) || {}));
  /* aibudget is keyed by day + route, shared with the vision route: 'translate' and 'vision' are two
     rows, and a seed names them that way. */
  const aibudget = new Map(Object.entries((seed && seed.aibudget) || {}));
  /* per caller, keyed day:route:ip - the cap that stops one caller spending the route's day */
  const ipday = new Map(Object.entries((seed && seed.ipday) || {}));
  const trcache = new Map(Object.entries((seed && seed.trcache) || {}));
  const log = [];
  const st = (sql) => ({
    /* D1 lets a statement run without bind: CREATE TABLE and the migrations do. A stub that only
       answered bind().run() made every request look like an unavailable database. */
    async run() { return {}; },
    async first() { return null; },
    async all() { return { results: [] }; },
    bind(...args) {
      return {
        async first() {
          if (/INSERT INTO trday/.test(sql)) { const n = (trday.get(args[0]) || 0) + 1; trday.set(args[0], n); return { n }; }
          if (/INSERT INTO aibudget/.test(sql)) { const k = args[0] + ':' + args[1]; const n = (aibudget.get(k) || 0) + 1; aibudget.set(k, n); return { n }; }
          if (/INSERT INTO ipday/.test(sql)) { const k = args[0] + ':' + args[1] + ':' + args[2]; const n = (ipday.get(k) || 0) + 1; ipday.set(k, n); return { n }; }
          return null;
        },
        async run() {
          if (/INSERT INTO trcache/.test(sql)) {
            for (let i = 0; i < args.length; i += 6) if (!trcache.has(args[i])) trcache.set(args[i], { t: args[i + 3] });
          }
          if (/INSERT INTO trlog/.test(sql)) log.push(args);
          return {};
        },
        async all() {
          if (/SELECT h, t FROM trcache/.test(sql)) {
            return { results: args.filter(h => trcache.has(h)).map(h => ({ h, t: trcache.get(h).t })) };
          }
          return { results: [] };
        }
      };
    }
  });
  return { prepare: (sql) => st(sql), _trday: trday, _trcache: trcache, _aibudget: aibudget, _log: log };
}

async function drive(modPath, { cells, locale = 'ar-EG', env = {}, db, reply, delay = 0, method = 'POST' }) {
  const calls = [];
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), body: opts && opts.body ? String(opts.body) : '' });
    if (delay) await new Promise(r => setTimeout(r, delay));
    const r = typeof reply === 'function' ? reply(calls.length, opts) : reply;
    if (r instanceof Error) throw r;
    return r;
  };
  const e = { GEMINI_API_KEY: 'chat-key-1', GEMINI_API_KEY_2: 'translate-key-2', LUCID_DB: db, ...env };
  try {
    const mod = await import(modPath + '?v=' + Math.random());
    const req = new Request('https://x/api/translate', {
      method, headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
      body: method === 'POST' ? JSON.stringify({ locale, cells }) : undefined
    });
    const res = await mod.default.fetch(req, e, { waitUntil() {} });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (err) {}
    return { status: res.status, json, text, calls };
  } finally { globalThis.fetch = saved; }
}

const jreply = (entries) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ t: entries }) }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
const byK = (json) => Object.fromEntries((json.results || []).map(r => [r.k, r]));

let failed = 0;
const bad = (m) => { console.log('FAIL ' + m); failed++; };
const ok = (m) => console.log('ok   ' + m);

async function run(label, modPath, { planted }) {
  /* 1 + 3: a good batch keeps order, and a cell the model skipped is its own code, not a failure of the batch */
  const db1 = fakeDb();
  const r1 = await drive(modPath, {
    db: db1,
    cells: [{ k: 'a', s: 'Save changes' }, { k: 'b', s: 'Delete chat' }, { k: 'c', s: 'Open settings' }],
    reply: jreply([{ i: 1, t: 'حفظ التغييرات' }, { i: 3, t: 'فتح الإعدادات' }])
  });
  const g1 = byK(r1.json);
  const order = (r1.json.results || []).map(r => r.k).join(',') === 'a,b,c';
  if (r1.status !== 200 || !order) bad(`[${label}] the batch must answer 200 in the order asked; got ${r1.status} ${r1.text.slice(0, 120)}`);
  else if (!(g1.a && g1.a.ok && g1.c && g1.c.ok)) bad(`[${label}] the two cells the model answered must be ok: ${r1.text.slice(0, 200)}`);
  else if (!(g1.b && g1.b.ok === false && g1.b.error === 'unparseable')) bad(`[${label}] the skipped cell must be ok:false error:unparseable; got ${JSON.stringify(g1.b)}`);
  else ok(`[${label}] a skipped cell is its own code and the batch still answers the rest (${g1.b.error})`);

  /* 2: a failed cell must never come back as English with ok:true */
  const englishAsSuccess = (r1.json.results || []).some(r => r.ok && /^(Save changes|Delete chat|Open settings)$/.test(String(r.t || '')));
  if (englishAsSuccess) bad(`[${label}] a cell came back as its English source with ok:true: ${r1.text.slice(0, 200)}`);
  else ok(`[${label}] no cell comes back as English wearing ok:true`);

  /* placeholders and brands */
  const r2 = await drive(modPath, {
    db: fakeDb(),
    cells: [{ k: 'p', s: 'Hello {name}, you have {n} files' }, { k: 'q', s: 'Open LUCID and sign in' }],
    reply: jreply([{ i: 1, t: 'أهلا، عندك ملفات' }, { i: 2, t: 'افتح لوسيد وسجّل الدخول' }])
  });
  const g2 = byK(r2.json);
  if (!(g2.p && g2.p.error === 'placeholder_mismatch')) bad(`[${label}] a translation that dropped {name} and {n} must be placeholder_mismatch; got ${JSON.stringify(g2.p)}`);
  else if (!(g2.q && g2.q.error === 'brand_translated')) bad(`[${label}] a translated brand name must be brand_translated; got ${JSON.stringify(g2.q)}`);
  else ok(`[${label}] placeholder parity and brand terms are checked per cell`);

  /* 4: the cap stops before any model call */
  const db3 = fakeDb({ trday: { [day]: 250 } });
  const r3 = await drive(modPath, { db: db3, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
  if (!(r3.status === 429 && r3.json && r3.json.error === 'translate_cap')) bad(`[${label}] a full day must refuse with translate_cap; got ${r3.status} ${r3.text.slice(0, 120)}`);
  else if (r3.calls.length) bad(`[${label}] the cap refused after calling the model ${r3.calls.length} time(s); it must refuse before`);
  else ok(`[${label}] the cap refuses before any model call (${r3.json.limit}/day, resets midnight Cairo)`);

  /* 5: a dry second key stops the route and never touches the chat key */
  const db4 = fakeDb();
  const r4 = await drive(modPath, { db: db4, cells: [{ k: 'a', s: 'Save' }, { k: 'b', s: 'Close' }], reply: new Response('{"error":"quota"}', { status: 429 }) });
  const usedChatKey = r4.calls.some(c => /chat-key-1/.test(c.url));
  const usedTrKey = r4.calls.every(c => /translate-key-2/.test(c.url));
  const skipped = (r4.json && r4.json.results || []).every(r => r.ok === false && r.error === 'not_attempted');
  if (usedChatKey) bad(`[${label}] the route called the chat key: ${r4.calls.map(c => c.url.replace(/key=[^&]+/, 'key=***')).join(' ')}`);
  else if (!usedTrKey) bad(`[${label}] a request did not carry the second key`);
  else if (!(r4.json && r4.json.key_dry)) bad(`[${label}] a dry second key must say key_dry; got ${r4.text.slice(0, 160)}`);
  else if (!skipped) bad(`[${label}] cells it did not ask must be not_attempted; got ${r4.text.slice(0, 200)}`);
  else ok(`[${label}] a dry second key stops the route: key_dry, cells not_attempted, chat key never called`);

  /* 6: no second key at all means no request */
  const db5 = fakeDb();
  const r5 = await drive(modPath, { db: db5, env: { GEMINI_API_KEY_2: '' }, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
  if (!(r5.status === 503 && r5.json && r5.json.error === 'no_translate_key')) bad(`[${label}] without the second key the route must refuse: ${r5.status} ${r5.text.slice(0, 120)}`);
  else if (r5.calls.length) bad(`[${label}] without the second key it still called ${r5.calls.length} model(s)`);
  else ok(`[${label}] no second key is no request, not a borrow of the chat key`);

  /* 14: one caller cannot spend the route's whole day */
  const { createHash } = await import('node:crypto');
  const callerKey = 'ip:' + createHash('sha256').update('lucid-limit|203.0.113.9').digest('hex').slice(0, 24);
  const dbIp = fakeDb({ ipday: { [day + ':translate:' + callerKey]: 60 } });
  const rIp = await drive(modPath, { db: dbIp, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
  if (!(rIp.status === 429 && rIp.json && rIp.json.error === 'caller_cap')) bad(`[${label}] a caller that spent its own day must be caller_cap, not a route refusal; got ${rIp.status} ${rIp.text.slice(0, 160)}`);
  else if (rIp.calls.length) bad(`[${label}] the caller cap refused after ${rIp.calls.length} model call(s)`);
  else ok(`[${label}] a caller that spent its own ${rIp.json.limit} requests is refused without a model call`);

  /* 11: an answer that is a top-level array is an answer, not an unreadable one */
  const arrReply = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ i: 1, t: 'حفظ التغييرات' }]) }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  const rArr = await drive(modPath, { db: fakeDb(), cells: [{ k: 'a', s: 'Save changes' }], reply: arrReply });
  if (!(rArr.json && rArr.json.results && rArr.json.results[0].ok && rArr.json.results[0].t === 'حفظ التغييرات')) bad(`[${label}] a top-level JSON array answer must be read, not called unparseable: ${rArr.text.slice(0, 200)}`);
  else ok(`[${label}] a top-level array answer is read as an answer`);

  /* 12: a provider that is briefly unavailable is provider_error, and one retry is allowed */
  let n12 = 0;
  const r503 = await drive(modPath, { db: fakeDb(), cells: [{ k: 'a', s: 'Save' }], reply: () => { n12++; return new Response('{"error":"unavailable"}', { status: 503 }); } });
  const e503 = (r503.json && r503.json.results || []).map(r => r.error).join(',');
  if (e503 !== 'provider_error') bad(`[${label}] a 503 must be provider_error, not ${JSON.stringify(e503)} (the caller would retry a provider outage as if the model misread the text)`);
  else if (n12 !== 2) bad(`[${label}] a 503 must be retried once before it is reported; the model was called ${n12} time(s)`);
  else ok(`[${label}] a 503 is provider_error after one retry, never unparseable`);

  /* 13: a retry that succeeds is a success */
  let n13 = 0;
  const rRetry = await drive(modPath, { db: fakeDb(), cells: [{ k: 'a', s: 'Save' }], reply: () => { n13++; return n13 === 1 ? new Response('{}', { status: 503 }) : jreply([{ i: 1, t: 'حفظ' }]); } });
  if (!(rRetry.json && rRetry.json.results && rRetry.json.results[0].ok)) bad(`[${label}] a 503 followed by an answer must be a success: ${rRetry.text.slice(0, 200)}`);
  else ok(`[${label}] a transient 503 that clears on the retry is an answer, not a failure`);

  /* 8: the model-call allowance is shared with the vision route and stops the fill before the call */
  const dbB = fakeDb({ aibudget: { [day + ':translate']: 450 } });
  const rB = await drive(modPath, { db: dbB, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
  const skippedB = (rB.json && rB.json.results || []).every(r => r.ok === false && r.error === 'not_attempted');
  if (rB.calls.length) bad(`[${label}] a spent model-call allowance still called the model ${rB.calls.length} time(s)`);
  else if (!skippedB) bad(`[${label}] a spent allowance must mark the cells not_attempted; got ${rB.text.slice(0, 200)}`);
  else if (!(rB.json && rB.json.stopped === 'budget')) bad(`[${label}] a spent allowance must say stopped:budget; got ${JSON.stringify(rB.json && rB.json.stopped)}`);
  else ok(`[${label}] a spent model-call allowance stops before the call and marks the cells not_attempted`);

  /* 9: the vision route's row is its own - a vision fill cannot be refused by translate's usage */
  const dbC = fakeDb({ aibudget: { [day + ':vision']: 40, [day + ':translate']: 0 } });
  const rC = await drive(modPath, { db: dbC, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
  if (!(rC.json && rC.json.results && rC.json.results[0].ok)) bad(`[${label}] a full vision row must not stop translate: ${rC.text.slice(0, 200)}`);
  else ok(`[${label}] translate and vision hold separate rows in one shared allowance`);

  /* 10: the caps must sum under the allowance the free tier actually gives */
  const src = fs.readFileSync('lucid-web/_worker.js', 'utf8');
  const caps = /const AI_CALLS_PER_DAY = \{([^}]*)\}/.exec(src);
  const allow = /const AI_ALLOWANCE_PER_DAY = (\d+)/.exec(src);
  const nums = caps ? [...caps[1].matchAll(/(\w+):\s*(\d+)/g)].map(m => [m[1], Number(m[2])]) : [];
  const sum = nums.reduce((a, x) => a + x[1], 0);
  const hasVision = nums.some(x => x[0] === 'vision');
  if (!caps || !allow) bad(`[${label}] the caps and the allowance must both be declared where a check can read them`);
  else if (!hasVision) bad(`[${label}] the shared allowance must carry a vision cap, not only translate`);
  else if (sum > Number(allow[1])) bad(`[${label}] the caps sum to ${sum}, over the ${allow[1]} the allowance gives: ${JSON.stringify(nums)}`);
  else ok(`[${label}] the caps sum to ${sum} under the ${allow[1]} allowance (${nums.map(x => x.join('=')).join(', ')})`);

  /* 7: the second identical fill reads the cache */
  const db6 = fakeDb();
  const cells6 = [{ k: 'a', s: 'Save changes' }];
  const first = await drive(modPath, { db: db6, cells: cells6, reply: jreply([{ i: 1, t: 'حفظ التغييرات' }]) });
  const second = await drive(modPath, { db: db6, cells: cells6, reply: jreply([{ i: 1, t: 'حفظ التغييرات' }]) });
  const hit = second.json && second.json.results && second.json.results[0] && second.json.results[0].cached === true;
  if (!(first.json && first.json.results && first.json.results[0] && first.json.results[0].ok)) bad(`[${label}] the first fill did not answer: ${first.text.slice(0, 140)}`);
  else if (!hit || second.calls.length) bad(`[${label}] the second identical fill must read the cache and call nothing; cached=${hit} calls=${second.calls.length}`);
  else ok(`[${label}] a repeated fill reads its own cache and spends no request`);
}

async function main() {
  const modPath = variant('plain', null);
  await run('worker', modPath, { planted: false });

  /* deadline: a slow model with 150 cells must leave the tail not_attempted, not unparseable */
  const cut = variant('deadline', (s) => s.replace('const TRANSLATE_DEADLINE = 25000;', 'const TRANSLATE_DEADLINE = 7000;'));
  const many = Array.from({ length: 150 }, (_, i) => ({ k: 'c' + i, s: 'String number ' + i }));
  /* The model answers every line it is asked, so the only cells without an answer are the ones the
     deadline never sent. A check that let the model skip lines would confuse "never asked" with
     "asked and unreadable", which are different answers for the fill. */
  const answerAll = (n, opts) => {
    let lines = 0;
    try { const b = JSON.parse(opts.body); lines = String(b.contents[0].parts[0].text).split('\n').length; } catch (e) {}
    return jreply(Array.from({ length: lines }, (_, i) => ({ i: i + 1, t: 'نص ' + (i + 1) })));
  };
  const r7 = await drive(cut, { db: fakeDb(), cells: many, delay: 2500, reply: answerAll });
  const res7 = (r7.json && r7.json.results) || [];
  const skipped7 = res7.filter(r => r.error === 'not_attempted').length;
  const other7 = res7.filter(r => r.error && r.error !== 'not_attempted').length;
  const ok7 = res7.filter(r => r.ok).length;
  if (!skipped7) bad(`[deadline] a run that ran out of time must mark the tail not_attempted; got ok=${ok7} other=${other7} skipped=${skipped7}`);
  else if (other7) bad(`[deadline] ${other7} cell(s) that were asked came back with a failure code; only the unsent tail may be not_attempted`);
  else if (ok7 + skipped7 !== 150) bad(`[deadline] the results do not account for every cell: ok=${ok7} skipped=${skipped7} of 150`);
  else ok(`[deadline] a run out of time marks exactly the unsent tail not_attempted (ok=${ok7}, not_attempted=${skipped7} of 150)`);

  if ((IS_PROGRAM && SELFTEST_FLAG)) {
    let red = 0;
    const fallback = variant('fallback', (s) => s.replace("const key = (env && env.GEMINI_API_KEY_2) || '';", "const key = (env && (env.GEMINI_API_KEY_2 || env.GEMINI_API_KEY)) || '';"));
    const before = failed;
    const db = fakeDb();
    const r = await drive(fallback, { db, env: { GEMINI_API_KEY_2: '' }, cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
    if (r.calls.length || r.status === 200) { red++; console.log('   planted fault caught: the route borrowed the chat key'); }
    else bad('selftest: the chat-key borrow was not caught');

    const noBudget = variant('nobudget', (s) => s.replace('    const bud = await aiBudgetTake(env, day, \'translate\');', '    const bud = { ok: true, used: 1, cap: 450, error: null };'));
    const rB2 = await drive(noBudget, { db: fakeDb({ aibudget: { [day + ':translate']: 450 } }), cells: [{ k: 'a', s: 'Save' }], reply: jreply([{ i: 1, t: 'حفظ' }]) });
    if (rB2.calls.length) { red++; console.log('   planted fault caught: the route spent the allowance it had already used'); }
    else bad('selftest: a route ignoring the shared allowance was not caught');

    const english = variant('english', (s) => s.replace("return { k: cell.k, ok: false, error: it.error || 'unparseable' };", "return { k: cell.k, ok: true, t: cell.s };"));
    const r8 = await drive(english, { db: fakeDb(), cells: [{ k: 'a', s: 'Save changes' }], reply: jreply([]) });
    const leaked = (r8.json && r8.json.results || []).some(x => x.ok && x.t === 'Save changes');
    if (leaked) { red++; console.log('   planted fault caught: an unanswered cell came back as English with ok:true'); }
    else bad('selftest: the English-as-success fault was not caught');
    if (red < 3) { console.log(`SELFTEST FAIL: ${red}/3 planted faults were caught`); failed++; }
    else console.log(`SELFTEST PASS: ${red}/3 planted faults were caught`);
    void before;
  }
  console.log(failed ? `\n${failed} check(s) failed` : '\nall translate-route checks passed');
  process.exit(failed ? 1 : 0);
}
main();
