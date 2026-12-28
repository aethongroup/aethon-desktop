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

test('a reader that could not answer does not report the screen as empty', async () => {
  // Run 48693385110: the OCR script's output never parsed, the step said "no text was read off the
  // screen", and the string the engine printed was dropped between the script and the log. Two claims
  // are separated here - the screen had nothing on it, versus the reader failed - and the raw travels.
  const win = fakeWin({
    screen: {
      capture: async () => ({ ok: true, path: '/tmp/shot.png' }),
      understand: async () => ({ ok: false, reason: 'no_vision' }),
      ocr: async () => ({ ok: false, reason: 'bad_json', available: ['ar-SA'], raw: 'At line:1 char:1 + <garbage>' })
    }
  });
  const r = await executors.run(makeStep('screenshot', {}), { win }, {});
  assert.strictEqual(r.ok, true);
  assert.match(r.summary_ar, /قارئ العربية ما رجّعش رد مفهوم \(bad_json\)/);
  assert.doesNotMatch(r.summary_ar, /مفيش كلام اتقرأ منها/);
  assert.strictEqual(r.data.ocr_reason, 'bad_json');
  assert.strictEqual(r.data.ocr_raw, 'At line:1 char:1 + <garbage>');
  assert.deepStrictEqual(r.data.ocr_available, ['ar-SA']);
  assert.strictEqual(r.data.read_text, '');

  // The same step on a screen that really was empty keeps the other sentence, so the two are not one.
  const empty = fakeWin({
    screen: {
      capture: async () => ({ ok: true, path: '/tmp/shot.png' }),
      understand: async () => ({ ok: false, reason: 'no_vision' }),
      ocr: async () => ({ ok: true, lines: [] })
    }
  });
  const r2 = await executors.run(makeStep('screenshot', {}), { win: empty }, {});
  assert.match(r2.summary_ar, /مفيش كلام اتقرأ منها \(no_text_found\)/);
  assert.strictEqual(r2.data.ocr_raw, '');
});

test('the step event carries what the reader said, so a log outside the app can print it', async () => {
  const h = new Harness({
    win: fakeWin({
      screen: {
        capture: async () => ({ ok: true, path: '/tmp/shot.png' }),
        understand: async () => ({ ok: false, reason: 'no_vision' }),
        ocr: async () => ({ ok: false, reason: 'bad_json', raw: '{"ok":false,"rea' })
      }
    })
  });
  const plan = await h.task('شوف الشاشة');
  assert.deepStrictEqual(plan.steps.map((s) => s.kind), ['screenshot']);
  await h.approve(plan.planId);
  const step = h.events.filter((e) => e.event === 'step' && e.status === 'done').pop();
  assert.ok(step, 'the step settled');
  assert.strictEqual(step.ocr_reason, 'bad_json');
  assert.strictEqual(step.ocr_raw, '{"ok":false,"rea');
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

// DONE IS NOT A WORD THE APP GETS TO USE WITHOUT A PROCESS BEHIND IT.
// Run 52018369601: approveSent true, stepStatus done, claim null - the open_app step reported done and the app
// could not say what it opened, because the Start-menu route answered ok without ever naming a process. A person
// reads "done" and believes it. Three cases, one rule: no process, no done.
test('an open that names no process is not done, and one that names it is', async () => {
  const cases = [];
  const mk = (launch) => new Harness({ win: fakeWin({ apps: { launch } }) });

  const none = mk(async () => ({ ok: false, reason: 'no_process' }));
  let plan = await none.task('افتح كروم');
  let res = await none.approve(plan.planId);
  assert.strictEqual(res.ok, false);
  assert.match(res.message_ar, /مش شايفه شغال/);
  assert.strictEqual(none.steps().filter((s) => s.status === 'done').length, 0, 'a launch that found no process must leave no done step');
  cases.push('no process');

  const zero = mk(async () => ({ ok: true, pid: 0 }));
  plan = await zero.task('افتح كروم');
  res = await zero.approve(plan.planId);
  assert.strictEqual(res.ok, false, 'ok with no pid is not an open');
  assert.strictEqual(zero.steps().filter((s) => s.status === 'done').length, 0, 'ok with no pid must leave no done step');
  cases.push('a launch that reported ok with no pid');

  const real = mk(async () => ({ ok: true, pid: 4242, title: 'Chrome' }));
  plan = await real.task('افتح كروم');
  res = await real.approve(plan.planId);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.completed, 1);
  cases.push('a launch that named its process');

  assert.strictEqual(cases.length, 3, 'CASES RUN: ' + cases.length + ' (' + cases.join(', ') + ')');
});

// THE PID HAS TO REACH THE RECORD, NOT ONLY THE EXECUTOR. Run 52023783898 carried claim null on all three approve
// runs after the launch was fixed to answer a pid: the executor's result held it and the trace block dropped it,
// because only path and the OCR fields were copied. The step block is what the probe and the card read, so a pid
// that stops at the executor is a pid nobody can check.
test('an open that named its process carries that pid into the trace', async () => {
  const h = new Harness({ win: fakeWin({ apps: { launch: async () => ({ ok: true, pid: 4242, title: 'Chrome' }) } }) });
  const plan = await h.task('افتح كروم');
  await h.approve(plan.planId);
  const done = h.steps().filter((s) => s.status === 'done' && s.kind === 'open_app');
  assert.strictEqual(done.length, 1, 'the open_app step should be done once');
  assert.strictEqual(done[0].pid, 4242, 'the trace block must carry the pid the launch reported');
  assert.strictEqual(done[0].title, 'Chrome', 'and the title beside it');
});

// THE WIRE FIELD, NOT THE READER'S MOOD. Seven Windows runs (51471574538 .. 51504628237) typed the
// sentence, routed it as a task, started the agent, and got {ok:true, result:{}} back with no plan,
// because the page sent {text:...} while onTask reads msg.instruction. An empty instruction used to
// `return` - no plan, no error, and a success envelope around nothing, which reads exactly like a
// command that ran. It answers a refusal now, naming the field the contract expects.
test('a task carrying no instruction refuses and names the field', async () => {
  const h = new Harness();
  const wrongKey = await h.agent.handle({ v: 1, op: 'task', text: 'صوّر الشاشة' });
  assert.strictEqual(wrongKey && wrongKey.accepted, false, 'the wrong key must not look like success: ' + JSON.stringify(wrongKey));
  assert.strictEqual(wrongKey.error, 'no_instruction');
  assert.strictEqual(wrongKey.field, 'instruction');
  assert.strictEqual(h.events.filter((e) => e.event === 'plan').length, 0, 'and no plan was made');
});

// THE ASK HAS TO LEAVE THE AGENT. createAgent wired Permissions with an empty onRequest, so a gated step
// waited its full 120 seconds, resolved 'deny', and emitted nothing: on Windows run 51521439561 (1.10.153)
// the step went 'running' and then ninety seconds passed with no permission event anywhere. A person could
// not have answered an ask they were never shown. This holds the wiring itself, through createAgent.
test('a gated step emits its ask, and the answer releases it', async () => {
  const emitted = [];
  const { createAgent } = require('../src/index.js');
  const agent = createAgent({ emit: (e) => emitted.push(e), win: fakeWin(), lang: 'ar' });
  const wait = agent.deps.perms.request({ id: 's1', kind: 'screenshot', label_ar: 'قراءة الشاشة' });
  for (let i = 0; i < 40 && !emitted.some((e) => e.event === 'permission'); i++) {
    await new Promise((r) => setTimeout(r, 25));
  }
  const ask = emitted.find((e) => e.event === 'permission');
  assert.ok(ask, 'the ask must be emitted, or nobody can answer it: ' + JSON.stringify(emitted.map((e) => e.event)));
  assert.ok(ask.requestId, 'and it must carry the id the answer needs');
  assert.deepStrictEqual(ask.answers, ['deny', 'once', 'always']);
  agent.deps.perms.decide(ask.requestId, 'once');
  assert.strictEqual(await wait, 'once', 'the answer releases the step');
});

test('scoped Arabic Chrome order uses the planner alias and waits for approval', async () => {
  const launched = [];
  const h = new Harness({ win: fakeWin({ apps: {
    launch: async (app) => { launched.push(app); return { ok: true, pid: 17, title: 'Test Chrome' }; }
  } }) });
  const waiting = h.waitFor((e) => e.event === 'plan', 3000);
  void h.agent.handle({ v: 1, op: 'task', instruction: 'افتح كروم', scope: 'open_app' });
  const plan = await waiting;
  assert.equal(plan.scope, 'open_app');
  assert.deepEqual(plan.steps.map((s) => s.kind), ['open_app']);
  assert.deepEqual(launched, []);
  const result = await h.approve(plan.planId);
  assert.equal(result.ok, true);
  assert.equal(result.planId, plan.planId);
  assert.deepEqual(launched, ['chrome']);
});
