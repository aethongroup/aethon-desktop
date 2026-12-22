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

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const SRC = (IS_PROGRAM && process.argv.includes('--selftest')) ? null : 'lucid-web/_worker.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-chain-'));

function variant(name, mutate) {
  let s = fs.readFileSync('lucid-web/_worker.js', 'utf8');
  if (mutate) s = mutate(s);
  const p = path.join(dir, name + '.mjs');
  fs.writeFileSync(p, s);
  return p;
}

async function drive(modPath, geminiDelay) {
  const calls = [];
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
    if (u.includes('generativelanguage')) {
      await new Promise(r => setTimeout(r, geminiDelay));
      return new Response('data: {"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    throw new Error('http503');
  };
  const db = { prepare: () => ({ bind: () => ({ first: async () => ({ n: 1 }), run: async () => ({}) }) }) };
  const env = {
    GEMINI_API_KEY: 'fake-key-1',
    LUCID_DB: db,
    AI: { run: async () => { calls.push('workersai'); throw new Error('4006: you have used up your daily free allocation'); } },
    LUCID_KV: null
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
    return { ms: Date.now() - t0, src: res.headers.get('x-lucid-source') || '', body, calls };
  } finally { globalThis.fetch = saved; }
}

const checks = async (label, modPath) => {
  let failed = 0;
  const slow = await drive(modPath, 9000);
  if (slow.src !== 'gemini1 gemini-3.5-flash' || !slow.body.includes('"hi"')) {
    console.log(`FAIL [${label}] a Gemini that answers in 9s is not an answer: src=${JSON.stringify(slow.src)} ms=${slow.ms} body=${slow.body.slice(0, 100)}`);
    failed++;
  } else console.log(`ok [${label}] a 9s Gemini answer is an answer (ms=${slow.ms}, src=${slow.src})`);
  const hang = await drive(modPath, 30000);
  const want = JSON.stringify(['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'workersai']);
  if (JSON.stringify(hang.calls) !== want) {
    console.log(`FAIL [${label}] the hops did not each ask for their own model: requested ${JSON.stringify(hang.calls)}, wanted ${want}`);
    failed++;
  } else console.log(`ok [${label}] one hop, one model: ${JSON.stringify(hang.calls)}`);
  if (!/out of quota|took too long/.test(hang.body)) {
    console.log(`FAIL [${label}] the badge does not say what happened: ${hang.body.slice(0, 120)}`);
    failed++;
  } else console.log(`ok [${label}] the badge says what happened: ${hang.body.slice(0, 90)}`);
  return failed;
};

let bad = 0;
bad += await checks('current', variant('current', null));

if ((IS_PROGRAM && process.argv.includes('--selftest'))) {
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
