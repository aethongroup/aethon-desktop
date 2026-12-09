'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { Harness } = require('./helpers');
const { contractState, CONTRACT_STATES } = require('../src/agent-card');
const { ORB, orbFor } = require('../src/assets');

const book = [{ name: 'سارة أحمد', channel: 'whatsapp' }, { name: 'محمد علي', channel: 'whatsapp' }];

test('the orb is the four files the strip uses, 128px, and none of them are drawn here', () => {
  for (const [state, rel] of Object.entries(ORB)) {
    const p = path.join(__dirname, '..', rel);
    assert.ok(fs.existsSync(p), 'missing orb: ' + rel);
    const head = fs.readFileSync(p).subarray(0, 24);
    assert.strictEqual(head.toString('ascii', 1, 4), 'PNG', state + ' is not a PNG');
    assert.strictEqual(head.readUInt32BE(16), 128, state + ' width');
    assert.strictEqual(head.readUInt32BE(20), 128, state + ' height');
  }
  assert.strictEqual(orbFor('running').state, 'working');
  assert.strictEqual(orbFor('awaiting_permission').state, 'listening');
  assert.strictEqual(orbFor('awaiting_approval').state, 'listening');
  assert.strictEqual(orbFor('done').state, 'done');
});

test('only the four states the strip knows, once a task is on screen', () => {
  assert.deepStrictEqual(CONTRACT_STATES, ['running', 'done', 'stopped', 'waiting']);
  assert.strictEqual(contractState('running', null), 'running');
  assert.strictEqual(contractState('planning', null), 'waiting');
  assert.strictEqual(contractState('awaiting_approval', null), 'waiting');
  assert.strictEqual(contractState('awaiting_permission', null), 'waiting');
  assert.strictEqual(contractState('idle', { ok: true }), 'done');
  assert.strictEqual(contractState('idle', { ok: false }), 'stopped');
  assert.strictEqual(contractState('idle', null), 'idle');
});

test('every task emits the contract payload the strip reads', async () => {
  const h = new Harness();
  const plan = await h.task('افتح الوورد');
  const waiting = h.events.filter((e) => e.op === 'agent').pop();
  assert.strictEqual(waiting.state, 'waiting');
  assert.strictEqual(waiting.canStop, true);
  assert.strictEqual(waiting.orb.state, 'listening');
  assert.strictEqual(waiting.id, plan.planId);
  assert.strictEqual(waiting.steps.length, 1);
  assert.strictEqual(waiting.steps[0].n, 1);
  assert.deepStrictEqual(Object.keys(waiting.progress).sort(), ['label', 'max', 'value']);
  assert.ok(waiting.footer.length > 100);
  assert.ok(waiting.notice.length > 20);
  assert.strictEqual(waiting.dir, 'rtl');
  assert.strictEqual(waiting.in_contract, true);

  await h.approve(plan.planId);
  const done = h.events.filter((e) => e.op === 'agent').pop();
  assert.strictEqual(done.state, 'done');
  assert.strictEqual(done.canStop, false);
  assert.strictEqual(done.orb.state, 'done');
  assert.strictEqual(done.progress.value, 1);
  assert.strictEqual(done.progress.max, 1);
});

test('the island can stop a task with its own op shape', async () => {
  const h = new Harness();
  await h.task('افتح الوورد');
  const res$ = h.waitFor((e) => e.event === 'result', 3000);
  h.agent.handle({ v: 1, op: 'agent', action: 'stop' });
  const res = await res$;
  assert.strictEqual(res.ok, false);
  const last = h.events.filter((e) => e.op === 'agent').pop();
  assert.strictEqual(last.state, 'stopped');
  assert.strictEqual(last.orb.state, 'idle');
});

test('the confirm block rides on the same op, and decide answers it', async () => {
  const h = new Harness({ contacts: book });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(plan.planId);
  if (evt.event === 'ask') evt = await h.answer(evt.askId, 'سارة');
  assert.strictEqual(evt.event, 'permission');
  const waiting = h.events.filter((e) => e.op === 'agent').pop();
  assert.ok(waiting.confirm, 'the projection carries the confirm block');
  assert.strictEqual(waiting.confirm.answers.length, 3);
  assert.deepStrictEqual(waiting.confirm.answers.map((a) => a.decision), ['deny', 'once', 'always']);
  assert.strictEqual(waiting.confirm.default_decision, 'deny');
  assert.strictEqual(waiting.confirm.focus, 'cancel');

  const res$ = h.waitFor((e) => e.event === 'result', 5000);
  h.agent.handle({ v: 1, op: 'agent', action: 'decide', request_id: evt.requestId, decision: 'once' });
  const res = await res$;
  assert.strictEqual(res.ok, true);
  const after = h.events.filter((e) => e.op === 'agent').pop();
  assert.strictEqual(after.confirm, undefined, 'the confirm block clears once answered');
});
