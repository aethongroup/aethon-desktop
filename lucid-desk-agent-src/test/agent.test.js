'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Harness, fakeWin } = require('./helpers');
const { makeStep } = require('../src/steps');
const executors = require('../src/executors');

const book = [{ name: 'سارة أحمد', channel: 'whatsapp' }, { name: 'محمد علي', channel: 'whatsapp' }];

test('a plain task runs end to end and reports what it did', async () => {
  const h = new Harness();
  const plan = await h.task('افتح الوورد');
  assert.strictEqual(plan.event, 'plan');
  assert.strictEqual(plan.steps.length, 1);
  assert.strictEqual(plan.steps[0].kind, 'open_app');
  assert.strictEqual(plan.steps[0].gated, false);
  const res = await h.approve(plan.planId);
  assert.strictEqual(res.event, 'result');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.completed, 1);
  assert.strictEqual(h.steps().filter((s) => s.status === 'done').length, 1);
});

test('a screen read with no Arabic OCR pack says so and names the capability', async () => {
  const win = fakeWin({
    screen: {
      capture: async () => ({ ok: true, path: '/tmp/shot.png' }),
      understand: async () => ({ ok: false, reason: 'no_vision' }),
      ocr: async () => ({ ok: false, reason: 'lang_unavailable', available: ['en-US'] })
    }
  });
  const r = await executors.run(makeStep('screenshot', {}), { win }, {});
  assert.strictEqual(r.ok, true);
  assert.match(r.summary_ar, /حزمة OCR العربي مش متسطبة/);
  assert.doesNotMatch(r.summary_ar, /^قرأت الشاشة/);
  assert.strictEqual(r.data.ocr_reason, 'lang_unavailable');
  assert.strictEqual(r.data.capability, 'Language.OCR~~~ar-SA~0.0.1.0');
  assert.deepStrictEqual(r.data.available_languages, ['en-US']);
  assert.match(r.data.ocr_hint_ar, /Add-WindowsCapability/);
});

test('sending stops at the card, and a deny sends nothing', async () => {
  const h = new Harness({ contacts: book });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  assert.deepStrictEqual(plan.steps.map((s) => s.kind), ['ask', 'send_message']);
  assert.strictEqual(plan.steps[1].gated, true);

  let evt = await h.approve(plan.planId);
  assert.strictEqual(evt.event, 'ask');
  evt = await h.answer(evt.askId, 'سارة');
  assert.strictEqual(evt.event, 'permission');
  assert.match(evt.title_ar, /سارة/);
  assert.ok(evt.lines_ar.join(' ').includes('التقرير.pdf'));
  // Compose-only: the words are prepared, nothing leaves the machine, so the
  // card must not claim it is irreversible.
  assert.strictEqual(evt.irreversible, false);
  assert.match(evt.title_ar, /أجهّز/);
  assert.ok(evt.lines_ar.join(' ').includes('دوس إرسال'));
  assert.deepStrictEqual(evt.answers, ['deny', 'once', 'always']);
  assert.strictEqual(evt.default_answer, 'deny');
  assert.strictEqual(evt.focus, 'cancel');

  const res = await h.permission(evt.requestId, 'deny');
  assert.strictEqual(res.event, 'result');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(h.composed.length, 0, 'nothing was composed, let alone sent');
});

test('allow once prepares exactly the approved words and file, and sends nothing', async () => {
  const h = new Harness({ contacts: book });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(plan.planId);
  evt = await h.answer(evt.askId, 'سارة');
  const res = await h.permission(evt.requestId, 'once');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(h.composed.length, 1);
  assert.strictEqual(h.composed[0].contact.name, 'سارة أحمد');
  assert.strictEqual(h.composed[0].attachments.length, 1);
  assert.ok(h.composed[0].attachments[0].endsWith('التقرير.pdf'));
  // Compose-only: the agent prepared it and sent nothing, and the step line the
  // card shows says exactly that.
  const sendStep = h.steps().filter((e) => e.kind === 'send_message' && e.status === 'done').pop();
  assert.ok(sendStep, 'the send step finished');
  assert.match(sendStep.summary_ar, /دوس إرسال/);
  assert.ok(!sendStep.summary_ar.includes('اتبعتت'), 'nothing was sent, so nothing may say it was');
});

test('always asks once for that person and not again', async () => {
  const h = new Harness({ contacts: book });
  const first = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(first.planId);
  evt = await h.answer(evt.askId, 'سارة');
  await h.permission(evt.requestId, 'always');
  assert.strictEqual(h.perms.list().length, 1);

  const before = h.events.filter((e) => e.event === 'permission').length;
  const second = await h.task('ابعت لسارة التقرير.pdf');
  evt = await h.approve(second.planId);
  if (evt.event === 'ask') evt = await h.answer(evt.askId, 'سارة');
  const after = h.events.filter((e) => e.event === 'permission').length;
  assert.strictEqual(after, before, 'the second identical send did not prompt again');
  assert.strictEqual(h.composed.length, 2);
});

test('a cleanup card carries the real count, size and irreversibility', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-dl-'));
  const old = Date.now() - 60 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < 3; i++) {
    const p = path.join(dir, 'f' + i + '.bin');
    fs.writeFileSync(p, Buffer.alloc(2048));
    fs.utimesSync(p, new Date(old / 1000), new Date(old / 1000));
  }
  const h = new Harness({ downloadsFolder: dir });
  const plan = await h.task('امسح الملفات القديمة من التنزيلات');
  assert.strictEqual(plan.steps[0].kind, 'delete_files');
  assert.strictEqual(plan.steps[0].gated, true);
  const evt = await h.approve(plan.planId);
  assert.strictEqual(evt.event, 'permission');
  assert.match(evt.title_ar, /3/);
  assert.ok(evt.lines_ar.some((l) => l.includes('6 كيلوبايت')));
  assert.strictEqual(evt.irreversible, true);
  const res = await h.permission(evt.requestId, 'once');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(fs.readdirSync(dir).length, 0);
});

test('a payment request never becomes a plan', async () => {
  const h = new Harness();
  const r = await h.task('ادفع الفاتورة');
  assert.strictEqual(r.event, 'result');
  assert.strictEqual(r.code, 'spend_blocked');
  assert.strictEqual(h.events.filter((e) => e.event === 'plan').length, 0);
});

test('stop lands while waiting for approval', async () => {
  const h = new Harness();
  const plan = await h.task('افتح الوورد');
  const res$ = h.waitFor((e) => e.event === 'result', 2000);
  h.agent.handle({ v: 1, op: 'stop' });
  const res = await res$;
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.code, 'cancelled');
  assert.strictEqual(h.agent.state, 'idle');
});

test('a live password field stops typing even when the plan said type', async () => {
  const deps = {
    win: fakeWin({ uia: { focused: async () => ({ ok: true, isPassword: true }) } }),
    workspace: '/tmp'
  };
  const r = await executors.run(makeStep('type', { text: 'hunter2' }), deps, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'password_field');
});

test('a failed step names itself and stops the plan instead of improvising', async () => {
  const h = new Harness({ win: fakeWin({ apps: { launch: async () => ({ ok: false, reason: 'not_found' }) } }) });
  const plan = await h.task('افتح الوورد');
  const res = await h.approve(plan.planId);
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.failed_step.kind, 'open_app');
  assert.match(res.message_ar, /مش لاقي البرنامج/);
});
