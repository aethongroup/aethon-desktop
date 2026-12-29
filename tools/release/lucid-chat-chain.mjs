#!/usr/bin/env node
/* The chat chain's two structural rules, driven through the worker's own /api/chat path with a fake
 * env and a fake network. No keys, no network, no money.
 *
 * 11 December: two messages a minute apart both came back "The assistant is busy right now", with the
 * header still reading Online. The worker's own rows said why - hop1 and hop2 both timed out at 8000ms
 * and the only hop behind them was out of quota - but the rows could not say that hop2 was not the
 * model it claimed to be, because the label came from the hop list and not from what was requested.
 * These two checks read what was actually requested:
 *
 *   1. a Gemini that answers in 9s is an answer, not a timeout. 8000ms was shorter than a healthy
 *      answer from the model it wrapped (measured 3.9s, 4.7s, 7.6s on production), so the model that
 *      answered in 7.3s was being killed at 8s.
 *   2. the hop labelled flash-lite asks for flash-lite. Every hop used to walk the whole Gemini chain
 *      from flash, so the second hop was a second attempt at the first model and flash-lite was never
 *      reached by either.
 *
 * --selftest puts the old shape back (8s, chain-walking) and requires both checks to go red, so a
 * green here is a green that can be seen to fail.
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

const SRC = (IS_PROGRAM && SELFTEST_FLAG) ? null : 'lucid-web/_worker.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-chain-'));

function variant(name, mutate) {
  let s = fs.readFileSync('lucid-web/_worker.js', 'utf8');
  if (mutate) s = mutate(s);
  const p = path.join(dir, name + '.mjs');
  fs.writeFileSync(p, s);
  return p;
}

async function drive(modPath, geminiDelay, fail) {
  const calls = [];
  const hopMs = [];
  const puts = {};
  const saved = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    /* A hop is labelled by the host it asked, not by the shape of its URL. Workers AI used to be called
       directly, so "no /models/ in the URL" meant "not Gemini, therefore groq". On 18 December 9bb5d1a
       routed every Workers AI call through datum-tr, whose URL carries no /models/ either, and this reader
       then labelled the Workers AI hop "groq" - a harness defect reported as a worker defect, which is what
       stopped the 1.10.73 deploy from shipping the corrected build id. */
    const host = (u.match(/^https?:\/\/([^\/]+)/) || [])[1] || '';
    const model = /generativelanguage/.test(host)
      ? ((u.match(/models\/([^:?]+)/) || [])[1] || 'gemini-unknown')
      : (/groq\.com$/.test(host) ? 'groq' : 'workersai');
    calls.push(model);
    if (u.includes('generativelanguage') && fail) {
      /* A REFUSAL THE PROVIDER EXPLAINS. A 429 is two different facts - the day's quota is spent, or the
         model is not entitled on this key - and the status alone cannot tell them apart. Measured
         2026-12-25: the rows recorded http429 and nothing else, so the reason was unreadable. This case
         drives that refusal with a real Google error body and requires the worker to keep the sentence. */
      return new Response(JSON.stringify(fail), { status: fail.__status || 429, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('generativelanguage')) {
      /* WHEN THE HOP STARTED, BECAUSE THE WHOLE REQUEST IS NOT THE HOP'S COST. ms below is measured around
         the whole fetch: with flash capped at 3s and flash-lite answering at 9s it reads 12.4s, and that was
         read as "flash-lite took 12.4s" when flash-lite took 9s and the other 3s was the hop before it. The
         two numbers are recorded apart so the next reader cannot make that mistake. */
      const hopStart = Date.now();
      await new Promise(r => setTimeout(r, geminiDelay));
      hopMs.push({ model, ms: Date.now() - hopStart });
      return new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    throw new Error('http503');
  };
  const db = { prepare: () => ({ bind: () => ({ first: async () => ({ n: 1 }), run: async () => ({}) }) }) };
  const env = {
    GEMINI_API_KEY: 'fake-key-1',
    LUCID_DB: db,
    AI: { run: async () => { calls.push('workersai'); throw new Error('4006: you have used up your daily free allocation'); } },
    LUCID_KV: fail ? { put: async (k, v) => { puts[k] = v; }, get: async () => null, delete: async () => {} } : null
  };
  try {
    const mod = await import(modPath + '?' + Date.now());
    const req = new Request('https://x/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'say hi' }], mode: 'chat' })
    });
    const t0 = Date.now();
    const res = await mod.default.fetch(req, env, { waitUntil() {} });
    const body = await res.text();
    return { ms: Date.now() - t0, src: res.headers.get('x-lucid-source') || '', body, calls, hopMs, puts };
  } finally { globalThis.fetch = saved; }
}

const checks = async (label, modPath) => {
  let failed = 0;
  /* A 9s GEMINI ANSWER IS STILL AN ANSWER - AND IT IS NO LONGER FLASH THAT GIVES IT. Measured 2026-12-25 on
     the live worker: flash answered none of the day's chat questions (refusals at 106ms, 128ms, 98ms, 85ms
     and 75ms, and one attempt with no headers at 8s) while its completed build calls averaged 32,740ms, so
     flash is capped at 3s and the rest of the wall clock belongs to the hop that answers. This case drives
     every Gemini call at 9s, so flash is cut by design and the healthy-but-slow answer lands on flash-lite.
     What is checked has not changed - a healthy but slow model is an answer, not a timeout, and the badge is
     not where it lands - but the model that can give it moved, so the assertion names the hop whose own
     deadline covers 9s and says why. It stays a real check: the old shape below (HOP_DEADLINE 8000) still
     has to go red, because at 8s no hop covers 9s and this becomes a badge. */
  const slow = await drive(modPath, 9000);
  const slowOk = /^gemini/.test(slow.src) && slow.src.includes('gemini-3.5-flash-lite') && slow.body.includes('"hi"');
  if (!slowOk) {
    console.log(`FAIL [${label}] a Gemini that answers in 9s is not an answer: src=${JSON.stringify(slow.src)} ms=${slow.ms} body=${slow.body.slice(0, 100)}`);
    failed++;
  } else {
    const answered = slow.hopMs[slow.hopMs.length - 1] || { model: '?', ms: 0 };
    /* AND THE WHOLE REQUEST STAYS INSIDE THE WALL CLOCK. A hop answering inside its own deadline is not
       enough if the sum of the hops is longer than a person will wait: 20s is the worker's own CHAT_DEADLINE,
       so the answer has to land before it. */
    if (slow.ms >= 20000) {
      console.log(`FAIL [${label}] the answer landed outside the 20s wall clock: ${slow.ms}ms`);
      failed++;
    } else console.log(`ok [${label}] a 9s Gemini answer is an answer (hop ${answered.model} took ${answered.ms}ms, whole request ${slow.ms}ms, src=${slow.src})`);
  }
  /* AND FLASH IS STILL IN FRONT WHEN IT ANSWERS QUICKLY. The 3s cap would otherwise be indistinguishable from
     taking flash out of the chain, which is the change nobody asked for: 2.5s is inside the cap, so this must
     come back from flash itself. */
  const quick = await drive(modPath, 2500);
  if (quick.src !== 'gemini1 gemini-3.5-flash' || !quick.body.includes('"hi"')) {
    console.log(`FAIL [${label}] flash does not answer inside its own 3s cap: src=${JSON.stringify(quick.src)} ms=${quick.ms}`);
    failed++;
  } else console.log(`ok [${label}] flash answers in ${quick.ms}ms when it answers quickly`);
  const hang = await drive(modPath, 30000);
  const want = JSON.stringify(['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'workersai']);
  if (JSON.stringify(hang.calls) !== want) {
    console.log(`FAIL [${label}] the hops did not each ask for their own model: requested ${JSON.stringify(hang.calls)}, wanted ${want}`);
    failed++;
  } else console.log(`ok [${label}] one hop, one model: ${JSON.stringify(hang.calls)}`);
  /* THE REASON A REFUSAL GIVES, KEPT. Without this the row says http429 and a reader has to guess whether
     the day's quota is spent or the model is not entitled - two facts with different fixes. */
  const refused = await drive(modPath, 0, { __status: 429, error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota, please check your plan and billing details.' } });
  await new Promise(r => setTimeout(r, 30));
  const kept = refused.puts['chat:lastwhy'] || '';
  if (!/RESOURCE_EXHAUSTED/.test(kept) || !/current quota/.test(kept)) {
    console.log(`FAIL [${label}] the provider's reason was not kept: ${JSON.stringify(kept).slice(0, 160)}`);
    failed++;
  } else console.log(`ok [${label}] a refusal keeps the provider's own reason: ${JSON.parse(kept).why.slice(0, 70)}`);
  if (!/out of quota|took too long/.test(hang.body)) {
    console.log(`FAIL [${label}] the badge does not say what happened: ${hang.body.slice(0, 120)}`);
    failed++;
  } else console.log(`ok [${label}] the badge says what happened: ${hang.body.slice(0, 90)}`);
  return failed;
};

let bad = 0;
bad += await checks('current', variant('current', null));

if ((IS_PROGRAM && SELFTEST_FLAG)) {
  const oldShape = variant('old', (s) => s
    .replace('const HOP_DEADLINE = 12000;', 'const HOP_DEADLINE = 8000;')
    .replace('for (const step of (only ? [only] : GEMINI_CHAIN)) {', 'for (const step of GEMINI_CHAIN) {'));
  const oldBad = await checks('old shape (must fail)', oldShape);
  if (oldBad === 0) { console.log('FAIL the checks passed against the old shape, so they cannot see the fault'); bad++; }
  else console.log(`ok the old shape goes red (${oldBad} check(s))`);
}

fs.rmSync(dir, { recursive: true, force: true });
if (bad) { console.log(`FAILED: ${bad} check(s)`); process.exit(1); }
console.log('ok: the chat chain answers a slow healthy model, each hop asks for its own model, and the badge says what happened');
