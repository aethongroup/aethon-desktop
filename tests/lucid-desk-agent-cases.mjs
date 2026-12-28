#!/usr/bin/env node
/* The reader that decides whether a typed sentence is an order for the computer, and which of the
 * three answers it gets. Every case here is a sentence a person would actually type, in both registers,
 * and each one is planted because the branch it covers has a way of going wrong that is invisible from
 * outside: an order read as a question does nothing, and a question read as an order moves the machine.
 *
 *   node tests/lucid-desk-agent-cases.mjs
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { classify } = require('../lucid-web/lucid-desk-agent.js');

const cases = [
  // A screen order, in the words a person uses, both registers.
  ['read my screen', 'task', 'en order, plain'],
  ['what is on my screen', 'chat', 'the same words as a question: a question is not an order'],
  ['what is on my screen?', 'chat', 'and with a question mark'],
  ['صوّر الشاشة', 'task', 'Arabic order'],
  ['صورلي الشاشة', 'task', 'Egyptian phrasing of the same order'],
  ['اقرأ الشاشة', 'task', 'Arabic, read the screen'],
  ['ايه اللي على الشاشة؟', 'chat', 'Arabic question about the screen is a question'],
  ['شوف الشاشة', 'task', 'Egyptian "look at the screen"'],
  // AN OPEN ORDER IS THE SECOND THING THE AGENT CAN DO, so it is routed, not refused. Measured 2026-12-26:
  // the agent's planner already plans open_app, and the reader refused it before the agent was asked.
  ['open settings', 'task', 'an open order: the agent plans it and shows the card'],
  ['open chrome', 'task', 'a program by name'],
  ['افتح الإعدادات', 'task', 'Arabic open order'],
  ['افتح كروم', 'task', 'Arabic, a program by name'],
  ['launch notepad', 'task', 'the other verb for the same action'],
  ['شغل السبوتيفاي', 'task', 'Egyptian Arabic for opening a program'],
  // The app's own objects are not the machine's: opening a chat is this page's business, not the agent's.
  ['open a new chat', 'refuse', "the app's own noun, not a program"],
  ['افتح محادثة جديدة', 'refuse', "Arabic, the app's own noun"],
  ['open a conversation about the sea and everything else in the world', 'refuse', 'an app-owned noun'],
  // Negated or asked, an open order is neither.
  ['do not open chrome', 'chat', 'negated open order is not an order'],
  ['مش عايز تفتح كروم', 'chat', 'Arabic negation of the same'],
  ['should I open chrome?', 'chat', 'a question about opening is a question'],
  // Orders the agent has no step for: refused, never sent to the model as if they happened.
  ['close chrome', 'refuse', 'a machine order with no step behind it yet'],
  // "اكتب رسالة لوالدتي" is a request to compose a message, not an order for the machine, and the
  // reader must not refuse to write. It was planted as a refusal first and that was the reader being
  // wrong about the person's meaning, not the app protecting him.
  ['اكتب رسالة لوالدتي', 'chat', 'Arabic: write a message is composing, not machine control'],
  ['اضغط على الزر', 'refuse', 'Arabic: click - no click step yet'],
  // Not about the machine at all.
  ['write me a poem about the sea', 'chat', 'ordinary chat'],
  ['ما هو الذكاء الاصطناعي؟', 'chat', 'ordinary Arabic question'],
  ['', 'chat', 'empty'],
  // A negation is not an order.
  ['do not read my screen', 'chat', 'negated order is not an order'],
  ['مش عايز تصور الشاشة', 'chat', 'Arabic negation of the same'],
  // The refuse sentence itself must not read as a claim that something happened.
  ['click the start button', 'refuse', 'en click order'],
];

let fail = 0;
for (const [text, want, label] of cases) {
  const got = classify(text).kind;
  if (got !== want) { console.log(`FAIL: ${label} - ${JSON.stringify(text)} wanted ${want}, got ${got}`); fail++; }
  else console.log(`ok   ${label} - ${JSON.stringify(text)} -> ${got}`);
}
/* The one shape that must never appear: a task for a sentence nobody ordered. If the reader ever says
 * "task" for a question, the machine moves because someone asked. */
const questions = ['what is on my screen?', 'ايه اللي على الشاشة؟', 'هل يمكنك قراءة الشاشة؟', 'why did you read my screen?'];
for (const q of questions) {
  const k = classify(q).kind;
  if (k === 'task') { console.log(`FAIL: a question became a task - ${JSON.stringify(q)}`); fail++; }
}
/* WHAT GOES ON THE WIRE, because a correct route with the wrong field name is a plan that never comes.
 * Seven Windows runs ended that way: the page sent {text:...} and the agent reads msg.instruction, so
 * the agent returned early and the client's success envelope carried nothing. This stub is the bridge
 * the page sees, and it records the op and payload it is handed. */
{
  const seen = [];
  global.window = {
    aethonDesktop: {
      agent: {
        state: () => ({ connected: true, started: true }),
        start: () => ({ ok: true }),
        request: (op, payload) => {
          seen.push({ op, payload });
          if (op === 'task') return { ok: true, id: 'c1', event: 'plan', planId: 'pl1', steps: [{ kind: 'screenshot' }] };
          return { ok: true, id: 'c2', result: {} };
        }
      }
    }
  };
  const api = require('../lucid-web/lucid-desk-agent.js');
  const t = api.run('صوّر الشاشة');
  if (!t || t.kind !== 'task') { console.log('FAIL: the wire stub was not reached - the sentence did not route'); fail++; }
  else {
    const r = await t.ask();
    const task = seen.find((x) => x.op === 'task');
    if (!task) { console.log('FAIL: no task op reached the bridge'); fail++; }
    else if (task.payload.instruction !== 'صوّر الشاشة') {
      console.log(`FAIL: the task carries no instruction - payload was ${JSON.stringify(task.payload)}`); fail++;
    } else if (task.payload.text !== undefined) {
      console.log(`FAIL: the task still carries the alias text: ${JSON.stringify(task.payload)}`); fail++;
    } else if (!r.ok || r.planId !== 'pl1') {
      console.log(`FAIL: a plan that came back was not reported: ${JSON.stringify(r)}`); fail++;
    } else console.log('ok   the task on the wire carries instruction, and a plan is reported');
    /* A PERMISSION ASK IS ANSWERED ON THE WIRE THE WAY THE AGENT READS IT: op 'permission', the requestId
       it sent, and one of deny/once/always. The agent answers nothing else, and a page that sent
       {id:...} or {answer:...} would stall the plan exactly as the wrong task key did. */
    const ans = await t.answerPermission('rq1', 'once');
    const perm = seen.find((x) => x.op === 'permission');
    if (!perm) { console.log('FAIL: no permission op reached the bridge'); fail++; }
    else if (perm.payload.requestId !== 'rq1' || perm.payload.decision !== 'once') {
      console.log(`FAIL: the permission answer is not the shape the agent reads - payload was ${JSON.stringify(perm.payload)}`); fail++;
    } else if (!ans.ok) { console.log('FAIL: an accepted permission answer was reported as a refusal: ' + JSON.stringify(ans)); fail++; }
    else console.log('ok   the permission answer carries requestId and decision');
  }
  delete global.window;
}

{
  const assert = require('node:assert/strict');
  const api = require('../lucid-web/lucid-desk-agent.js');
  const planner = require('../lucid-desk-agent-src/src/planner.js');
  const listeners = new Set(), requests = [];
  const publish = (ev) => { for (const f of [...listeners]) f(ev); };
  global.window = { aethonDesktop: { agent: {
    state: () => ({ connected: true }),
    onEvent: (f) => { listeners.add(f); return () => listeners.delete(f); },
    async request(op, body) {
      requests.push({ op, body });
      if (op === 'approve') return { ok: true };
      const plan = await planner.plan(body.instruction, { scope: body.scope, llm: () => { throw Error('scope used model'); } });
      if (plan.refused) return { ok: false, event: 'result', ...plan.refused };
      return { ok: true, planId: 'pl' + requests.length, steps: plan.steps };
    }
  } } };
  try {
    const one = api.run('افتح كروم'); const original = await one.ask();
    assert.deepEqual(requests[0], { op: 'task', body: { instruction: 'افتح كروم', scope: 'open_app' } });
    assert.deepEqual(original.steps.map((s) => [s.kind, s.app]), [['open_app', 'chrome']]);
    const oneTrace = [], twoTrace = [];
    api.watchApproval(one.onEvent, original.planId, (e) => oneTrace.push(e.event), () => assert.fail('unexpected expiry'));
    assert.equal((await one.approvePlan(original.planId)).ok, true);
    publish({ event: 'step', planId: original.planId }); // first plan never emits a terminal event
    const two = api.run('افتح مايكروسوفت وورد من فضلك'); const next = await two.ask();
    assert.deepEqual(next.steps.map((s) => s.app), ['winword']);
    api.watchApproval(two.onEvent, next.planId, (e) => twoTrace.push(e.event), () => assert.fail('unexpected expiry'));
    assert.equal((await two.approvePlan(next.planId)).ok, true);
    assert.equal(listeners.size, 1);
    publish({ event: 'result', planId: original.planId }); // a late event from the replaced plan
    publish({ event: 'step', planId: next.planId });
    publish({ event: 'result', planId: next.planId });
    publish({ event: 'result', planId: next.planId });
    assert.deepEqual(oneTrace, ['step']);
    assert.deepEqual(twoTrace, ['step', 'result']);
    assert.equal(listeners.size, 0);
    for (const text of ['افتح كروم وبعدين اكتب رسالة', 'open chrome and delete downloads', 'open unknown app']) {
      const d = api.run(text);
      if (d.kind === 'task') assert.equal((await d.ask()).ok, false);
      else assert.equal(d.kind, 'refuse');
    }
    const d = api.run('افتح كروم');
    await new Promise((resolve) => api.watchApproval(d.onEvent, 'hung', () => {}, resolve, 1));
    assert.equal(listeners.size, 0);
    console.log('ok composer + real planner: Arabic Chrome alias, long alias, unknown/mixed no-fire, two approvals with a missing terminal and timeout cleanup');
  } finally { delete global.window; }
}

if (fail) { console.log(`FAIL: ${fail} case(s)`); process.exit(1); }
console.log(`passed: ${cases.length} sentences, none of them starting anything`);
