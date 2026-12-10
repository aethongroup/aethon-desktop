'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Permissions } = require('../src/permissions');
const { makeStep } = require('../src/steps');

test('the three answers behave differently', async () => {
  const seen = [];
  const p = new Permissions({ onRequest: (r) => seen.push(r) });
  const step = makeStep('run_command', { command: 'npm test' });

  const d1 = p.request(step);
  assert.strictEqual(seen.length, 1);
  assert.deepStrictEqual(seen[0].answers, ['deny', 'once', 'always']);
  p.decide(seen[0].requestId, 'once');
  assert.strictEqual(await d1, 'once');
  assert.strictEqual(p.consume(step), 'once');
  assert.strictEqual(p.consume(step), null, 'a once token is spent after one use');

  const d2 = p.request(step);
  p.decide(seen[1].requestId, 'always');
  assert.strictEqual(await d2, 'always');
  assert.strictEqual(p.consume(step), 'always');

  const d3 = p.request(step);
  assert.strictEqual(await d3, 'always', 'an always grant answers without a prompt');
  assert.strictEqual(seen.length, 2, 'no third prompt');
});

test('deny and timeout both stop the action', async () => {
  const p = new Permissions({ ttlMs: 50 });
  const step = makeStep('send_message', { contact: { name: 'سارة' } });
  const seen = [];
  p.onRequest = (r) => seen.push(r);
  const d = p.request(step);
  p.decide(seen[0].requestId, 'deny');
  assert.strictEqual(await d, 'deny');
  const d2 = p.request(step);
  await new Promise((r) => setTimeout(r, 80));
  assert.strictEqual(await d2, 'deny', 'unanswered requests deny themselves');
});

test('always is scoped to one target and can be revoked', async () => {
  const p = new Permissions({ onRequest: () => {} });
  const seen = [];
  p.onRequest = (r) => seen.push(r);
  const step = makeStep('send_message', { contact: { name: 'سارة' }, channel: 'compose' });
  const d = p.request(step);
  p.decide(seen[0].requestId, 'always');
  await d;
  assert.strictEqual(p.list().length, 1);
  const other = makeStep('send_message', { contact: { name: 'محمد' }, channel: 'compose' });
  const d2 = p.request(other);
  assert.strictEqual(seen.length, 2, 'a different person needs their own answer');
  p.decide(seen[1].requestId, 'deny');
  await d2;
  assert.strictEqual(p.revokeAll(), 1);
  assert.strictEqual(p.list().length, 0);
});
