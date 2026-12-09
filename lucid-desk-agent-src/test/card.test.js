'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { cardStrings, AR, EN } = require('../src/strings');
const { planCard, confirmCard } = require('../src/card');

test('every key exists in both languages and nothing is empty', () => {
  assert.deepStrictEqual(Object.keys(AR).sort(), Object.keys(EN).sort());
  for (const k of Object.keys(AR)) {
    assert.ok(AR[k] && AR[k].trim().length > 0, 'arabic empty: ' + k);
    assert.ok(EN[k] && EN[k].trim().length > 0, 'english empty: ' + k);
  }
});

test('the shared keys say what the phone says, word for word', () => {
  const ar = cardStrings('ar');
  assert.strictEqual(ar['card.action.start'], 'ابدأ المهمة');
  assert.strictEqual(ar['card.action.running'], 'جارٍ التنفيذ');
  assert.strictEqual(ar['card.status.on'], 'التحكم بالكمبيوتر مُفعَّل.');
  assert.strictEqual(ar['card.action.stop'], 'إيقاف');
});

test('Stop is one word in both languages and is never a menu', () => {
  assert.strictEqual(AR['card.action.stop'].trim().split(/\s+/).length, 1);
  assert.strictEqual(EN['card.action.stop'].trim().split(/\s+/).length, 1);
  const card = planCard({ instruction: 'افتح الوورد', steps: [{ id: 's1', label_ar: 'فتح برنامج' }] });
  assert.strictEqual(card.actions.stop.single_word, true);
  assert.strictEqual(card.actions.stop.label, 'إيقاف');
});

test('the desktop card does not inherit the phone setup or the phone footer', () => {
  const ar = cardStrings('ar');
  const setup = ar['card.setup.step1'] + ' ' + ar['card.setup.step2'];
  assert.ok(!/إمكانية الوصول|Accessibility|السماح بالإعدادات المقيّدة/.test(setup), 'Android setup leaked into the desktop card');
  assert.match(setup, /More info/);
  const foot = ar['card.foot'];
  assert.ok(!foot.includes('مفتاح الواي فاي'), 'the phone footer was inherited');
  for (const touched of ['الشاشة', 'الحافظة', 'الملفات', 'البرامج']) {
    assert.ok(foot.includes(touched), 'footer must name: ' + touched);
  }
  assert.match(foot, /كلمة مرور/);
  assert.match(foot, /لا ترسل إلى أحد/);
});

test('the plan card is numbered and shows every step before anything runs', () => {
  const card = planCard({
    instruction: 'امسح الملفات القديمة',
    steps: [
      { id: 's1', label_ar: 'قراءة مجلد', detail_ar: 'التنزيلات', gated: false },
      { id: 's2', label_ar: 'مسح ملفات', detail_ar: '3 ملف', gated: true }
    ]
  });
  assert.strictEqual(card.numbered, true);
  assert.strictEqual(card.dir, 'rtl');
  assert.deepStrictEqual(card.steps.map((s) => s.n), [1, 2]);
  assert.strictEqual(card.steps[1].gated, true);
  assert.match(card.title, /امسح الملفات القديمة/);
});

test('the confirm card carries the three answers, deny by default, focus on cancel', () => {
  const card = confirmCard({
    step: { kind: 'delete_files', prepared: { folder: 'C:\\Users\\x\\Downloads', count: 38, size: 2252341248, olderThanDays: 30 } }
  });
  assert.match(card.title, /38/);
  assert.strictEqual(card.irreversible, true);
  assert.deepStrictEqual(card.answers.map((a) => a.decision), ['deny', 'once', 'always']);
  assert.strictEqual(card.default_decision, 'deny');
  assert.strictEqual(card.focus, 'cancel');
  assert.strictEqual(card.answers[0].label, 'إلغاء');
  assert.strictEqual(card.answers[2].label, 'دايماً');
  assert.strictEqual(card.answers.filter((a) => a.label === 'إلغاء').length, 1);
  assert.ok(!('cancel_label' in card) && !('confirm_label' in card));
});
