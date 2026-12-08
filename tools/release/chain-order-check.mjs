#!/usr/bin/env node
/* The chat provider order, asserted instead of remembered.
 *
 * Main's standing order: Gemini, Gemini lite, Pollinations, and Workers AI last. A refactor that
 * quietly moves Workers AI back up the chain spends the shared 10,000-neuron day before the free
 * keyless route is even tried, and nothing on screen would show it.
 *
 *   node tools/release/chain-order-check.mjs [--file lucid-web/_worker.js] [--plant]
 *
 * --plant writes a reversed copy to a temp file and requires this check to fail on it, so a green
 * here means the check can go red.
 */
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const FILE = arg('file', 'lucid-web/_worker.js');

function order(file) {
  const s = readFileSync(file, 'utf8');
  const start = s.indexOf('const hard = isHard(messages, body.mode);');
  if (start < 0) return { error: 'the chat handler is not in this file (no isHard call)' };
  const end = s.indexOf('fallback-text', start);
  const body = s.slice(start, end > 0 ? end : s.length);
  const at = (needle) => body.indexOf(needle);
  return {
    gemini: at('await geminiCall(env, messages'),
    pollinations: at("await pollinations(messages, m)"),
    workersAi: at('await env.AI.run(m, { messages, stream: true'),
  };
}

function check(file) {
  const o = order(file);
  if (o.error) return [o.error];
  const fails = [];
  for (const [k, v] of Object.entries(o)) if (v < 0) fails.push('the chat handler never reaches ' + k);
  if (fails.length) return fails;
  if (!(o.gemini < o.pollinations)) fails.push('Gemini is not tried before Pollinations');
  if (!(o.pollinations < o.workersAi)) fails.push('Pollinations is not tried before Workers AI (the standing order is Workers AI last)');
  return fails;
}

const fails = check(FILE);
if (process.argv.includes('--plant')) {
  /* A synthetic handler in the order main forbade, rather than surgery on the real file: the point
     is to prove this check can go red, and a minimal file cannot be accidentally neutralised by the
     real file's shape. */
  const dir = mkdtempSync(join(tmpdir(), 'chain-'));
  const bad = join(dir, 'reversed.js');
  writeFileSync(bad, [
    'async function chat(env, messages, body) {',
    '  const hard = isHard(messages, body.mode);',
    '  if (geminiKey(env)) { const g = await geminiCall(env, messages, 2048, true, 0); }',
    '  if (env.AI) { const r = await env.AI.run(m, { messages, stream: true, max_tokens: 2048 }); }',
    "  for (const m of ['openai-fast']) { const t = await pollinations(messages, m); }",
    "  return jsonReply('busy', 'fallback-text');",
    '}',
  ].join('\n'));
  const planted = check(bad);
  const red = planted.some(f => /Workers AI/.test(f));
  console.log((red ? 'ok   ' : 'FAIL ') + 'a reversed chain is rejected' + (red ? '' : ' - the check cannot go red, so a green below means nothing'));
  if (!red) process.exit(1);
}
if (fails.length) { console.log('FAIL: ' + fails.join('; ')); process.exit(1); }
console.log('ok   chat order is Gemini, then Pollinations, then Workers AI last');
