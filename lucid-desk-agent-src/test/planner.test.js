'use strict';
const test = require('node:test');
const assert = require('node:assert');
const planner = require('../src/planner');

const kinds = (r) => (r.steps || []).map((s) => s.kind);

test('the ad\'s own sentence becomes a plan: send a file to a person', async () => {
  const r = await planner.plan('ابعت لسارة التقرير.pdf', {});
  assert.deepStrictEqual(kinds(r), ['ask', 'send_message']);
  assert.strictEqual(r.steps[1].contact.name, 'سارة');
  assert.strictEqual(r.steps[1].file, 'التقرير.pdf');
});

test('opening an app, converting, cleaning up, looking at the screen', async () => {
  assert.deepStrictEqual(kinds(await planner.plan('افتح الوورد', {})), ['open_app']);
  // The same order in English: the verb test used to be Arabic-only, so this planned nothing.
  assert.deepStrictEqual(kinds(await planner.plan('open chrome', {})), ['open_app']);
  assert.deepStrictEqual(kinds(await planner.plan('launch notepad', {})), ['open_app']);
  assert.deepStrictEqual(kinds(await planner.plan('open the settings', {})), ['open_app']);
  assert.deepStrictEqual(kinds(await planner.plan('حوّل التقرير.docx لـ PDF', {})), ['convert']);
  assert.deepStrictEqual(kinds(await planner.plan('امسح الملفات القديمة من التنزيلات', {})), ['delete_files']);
  assert.deepStrictEqual(kinds(await planner.plan('شوف الشاشة', {})), ['screenshot']);
});

test('a cleanup sentence carries the age it asked for', async () => {
  const r = await planner.plan('امسح الملفات الأقدم من 7 يوم', {});
  assert.strictEqual(r.steps[0].olderThanDays, 7);
});

test('money and passwords are refused before a plan exists', async () => {
  const money = await planner.plan('ادفع الفاتورة', {});
  assert.strictEqual(money.refused.code, 'spend_blocked');
  assert.strictEqual(money.steps.length, 0);
  const pass = await planner.plan('اكتب الباسورد في الخانة', {});
  assert.strictEqual(pass.refused.code, 'secret_blocked');
});

test('a model-proposed plan cannot smuggle in a payment step', () => {
  const bad = planner.sanitizePlan([{ kind: 'click', element: { name: 'Buy now' } }], {});
  assert.strictEqual(bad.refused.code, 'spend_blocked');
  assert.strictEqual(bad.steps.length, 0);
  assert.strictEqual(planner.sanitizePlan([{ kind: 'open_app', app: 'notepad' }], {}).steps.length, 1);
});

test('Arabic spelling variants still find the app', () => {
  assert.strictEqual(planner.findApp('افتح الوورد'), 'winword');
  assert.strictEqual(planner.findApp('شغل الاكسل'), 'excel');
  assert.strictEqual(planner.findApp('افتح حاجة غريبة'), null);
});
