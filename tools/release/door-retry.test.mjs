// door-retry.test.mjs - the retry rule, and the counters that say whether it worked.
//
// Run: node tools/release/door-retry.test.mjs
// Exit 0 all cases landed, 1 a case landed wrong.

import assert from 'node:assert';
import { doorFetch, stats, resetStats, summary } from './door-retry.mjs';

let n = 0;
async function case_(name, fn) {
  resetStats();
  try {
    await fn();
    n += 1;
    console.log('ok    ' + name);
  } catch (e) {
    console.log('FAIL  ' + name + ' -> ' + (e && e.message));
    process.exitCode = 1;
  }
}

function stub(sequence) {
  let i = 0;
  globalThis.fetch = async () => {
    const step = sequence[Math.min(i, sequence.length - 1)];
    i += 1;
    if (step === 'throw') throw new Error('ECONNRESET');
    return new Response(step === 304 ? null : '{}', { status: step });
  };
}

await case_('a 200 first time is counted as a first-try read, not a retry', async () => {
  stub([200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 200);
  assert.equal(stats.firstTry, 1);
  assert.equal(stats.retriedThenOk, 0);
  assert.equal(stats.attempts, 1);
});

await case_('a 504 then a 200 is a retried-then-answered read', async () => {
  stub([504, 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 200);
  assert.equal(stats.firstTry, 0);
  assert.equal(stats.retriedThenOk, 1);
  assert.equal(stats.attempts, 2);
});

await case_('a 404 is not retried: a refusal is an answer', async () => {
  stub([404, 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 404);
  assert.equal(stats.attempts, 1);
  assert.equal(stats.retriedThenOk, 0);
});

await case_('a 429 is not retried: the allowance is spent, and a retry spends more of it', async () => {
  stub([429, 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 429);
  assert.equal(stats.attempts, 1);
});

await case_('a 500 is not retried: a worker that threw is a defect, and a retry hides the first one', async () => {
  stub([500, 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 500);
  assert.equal(stats.attempts, 1);
});

await case_('a connection reset is retried', async () => {
  stub(['throw', 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 200);
  assert.equal(stats.attempts, 2);
  assert.equal(stats.retriedThenOk, 1);
});

await case_('three 504s end as one failed read, and the caller still sees the 504', async () => {
  stub([504, 504, 504, 200]);
  const r = await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  assert.equal(r.status, 504);
  assert.equal(stats.attempts, 3);
  assert.equal(stats.failed, 1);
  assert.equal(stats.retriedThenOk, 0);
});

await case_('the summary names both numbers so a run can print them', async () => {
  stub([504, 200]);
  await doorFetch('https://door/version/x', {}, { backoffMs: 1 });
  const line = summary();
  assert.match(line, /1 first try|0 first try/);
  assert.match(line, /retried then answered/);
});

console.log(n + ' case(s) landed' + (process.exitCode ? ', at least one wrong' : ''));
