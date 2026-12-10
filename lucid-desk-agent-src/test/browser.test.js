'use strict';
const test = require('node:test');
const assert = require('node:assert');
const browser = require('../src/browser');
const executors = require('../src/executors');
const policy = require('../src/policy');
const planner = require('../src/planner');
const { makeStep } = require('../src/steps');

function fakeWin(over) {
  const o = over || {};
  const calls = { openUrl: [], dump: [], invoke: [], setValue: [] };
  return {
    calls,
    apps: {
      openUrl: async (u) => { calls.openUrl.push(u); return o.openUrl ? o.openUrl(u) : { ok: true, handle: 55, title: 'Google - Edge', process: 'msedge' }; },
      foreground: async () => o.foreground || { ok: true, handle: 55, title: 'Google - Edge' }
    },
    uia: {
      dump: async (a) => { calls.dump.push(a); return o.dump || { ok: true, elements: [{ name: 'بحث', controlType: 'Button' }] }; },
      invoke: async (sel) => { calls.invoke.push(sel); return o.invoke || { ok: true, element: { name: sel.name } }; },
      setValue: async (sel, text) => { calls.setValue.push({ sel, text }); return o.setValue || { ok: true }; }
    }
  };
}

test('a url a person would type becomes a real one, and a hostile scheme is refused', () => {
  const a = browser.validateUrl('google.com');
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.host, 'google.com');
  assert.strictEqual(a.protocol, 'https:');
  assert.strictEqual(browser.validateUrl('https://example.com/x?a=1').ok, true);
  assert.strictEqual(browser.validateUrl('javascript:alert(1)').reason, 'scheme_not_allowed');
  assert.strictEqual(browser.validateUrl('file:///C:/x.html').reason, 'scheme_not_allowed');
  assert.strictEqual(browser.validateUrl('file:///C:/x.html', { allowFile: true }).ok, true);
  assert.strictEqual(browser.validateUrl('   ').reason, 'empty_url');
});

test('a control is found by its accessible name, Arabic folded, ambiguity stopped', () => {
  const els = [
    { name: 'أحمد علي', controlType: 'Text' },
    { name: 'بحث', controlType: 'Button' },
    { name: 'بحث متقدم', controlType: 'Link' },
    { name: 'حسابي', controlType: 'Button' }
  ];
  assert.strictEqual(browser.findElement(els, 'احمد علي').status, 'ok', 'hamza and alef are the same name to a person');
  assert.strictEqual(browser.findElement(els, 'بحث').how, 'exact');
  assert.strictEqual(browser.findElement(els, 'حسابي').element.controlType, 'Button');
  assert.strictEqual(browser.findElement(els, 'مفيش').status, 'none');
  assert.strictEqual(browser.findElement(els, '').reason, 'empty_query');

  const dupes = [{ name: 'بحث', controlType: 'Button' }, { name: 'بحث', controlType: 'Edit' }];
  const amb = browser.findElement(dupes, 'بحث');
  assert.strictEqual(amb.status, 'ambiguous');
  assert.strictEqual(amb.count, 2);
});

test('the index among identical names is what gets pressed', () => {
  const els = [{ name: 'حفظ', controlType: 'Button' }, { name: 'حفظ', controlType: 'Button' }];
  const hit = browser.findElement(els, 'حفظ');
  assert.strictEqual(hit.status, 'ambiguous');
  const single = browser.findElement([{ name: 'حفظ', controlType: 'Button' }], 'حفظ');
  assert.strictEqual(single.index, 0);
});

test('page text is what a person would read, not every control in the tree', () => {
  const text = browser.readText([
    { name: 'الرئيسية', controlType: 'Text' },
    { name: 'الرئيسية', controlType: 'Text' },
    { name: 'شريط', controlType: 'ToolBar' },
    { name: 'خبر اليوم', controlType: 'Text' },
    { name: '', controlType: 'Text' }
  ]);
  assert.strictEqual(text, 'الرئيسية\nخبر اليوم');
});

test('open_url reports the host it actually opened, and refuses a bad scheme before touching the browser', async () => {
  const win = fakeWin();
  const r = await executors.run(makeStep('open_url', { url: 'google.com' }), { win }, {});
  assert.strictEqual(r.ok, true);
  assert.match(r.summary_ar, /google\.com/);
  assert.deepStrictEqual(win.calls.openUrl, ['https://google.com/']);
  assert.strictEqual(r.data.handle, 55);

  const win2 = fakeWin();
  const bad = await executors.run(makeStep('open_url', { url: 'javascript:alert(1)' }), { win: win2 }, {});
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(bad.reason, 'scheme_not_allowed');
  assert.strictEqual(win2.calls.openUrl.length, 0, 'nothing was opened');
});

test('a click that could be two different controls presses neither', async () => {
  const win = fakeWin({ dump: { ok: true, elements: [{ name: 'اشتري', controlType: 'Button' }, { name: 'اشتري', controlType: 'Link' }] } });
  const r = await executors.run(makeStep('browser_click', { name: 'اشتري' }), { win }, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'ambiguous');
  assert.strictEqual(win.calls.invoke.length, 0, 'an ambiguous press is not a press');
});

test('a click presses the control by its exact accessible name', async () => {
  const win = fakeWin();
  const r = await executors.run(makeStep('browser_click', { name: 'بحث' }), { win }, {});
  assert.strictEqual(r.ok, true);
  // The press carries the identity the dump recorded, so the element that is pressed is the element
  // that was chosen. The identity fields themselves are asserted in uia-press.test.js.
  assert.strictEqual(win.calls.invoke[0].name, 'بحث');
  assert.strictEqual(win.calls.invoke[0].index, 0);
  assert.match(r.summary_ar, /بحث/);
});

test('typing into a password box is refused before anything is typed', async () => {
  const win = fakeWin({ dump: { ok: true, elements: [{ name: 'كلمة المرور', controlType: 'Edit', isPassword: true }] } });
  const r = await executors.run(makeStep('browser_type', { name: 'كلمة المرور', text: 'hunter2' }), { win }, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'secret_blocked');
  assert.strictEqual(win.calls.setValue.length, 0);
});

test('typing goes in as the exact approved text', async () => {
  const win = fakeWin({ dump: { ok: true, elements: [{ name: 'بحث', controlType: 'Edit' }] } });
  const r = await executors.run(makeStep('browser_type', { name: 'بحث', text: 'أسعار اللابتوبات' }), { win }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(win.calls.setValue[0].text, 'أسعار اللابتوبات');
  assert.strictEqual(win.calls.setValue[0].sel.name, 'بحث');
});

test('the money and secret limits reach the browser too', () => {
  assert.strictEqual(policy.classify(makeStep('browser_click', { name: 'اشتري دلوقتي' }), {}), 'spend');
  // hardDeny returns the error; the caller refuses on it.
  assert.strictEqual(policy.hardDeny(makeStep('browser_click', { name: 'ادفع' }), {}).code, 'spend_blocked');
  assert.strictEqual(policy.classify(makeStep('browser_type', { name: 'Password', text: 'x' }), {}), 'secret');
  assert.strictEqual(policy.hardDeny(makeStep('browser_type', { name: 'بحث', text: '4111 1111 1111 1111' }), {}).code, 'card_blocked');
  assert.strictEqual(policy.hardDeny(makeStep('browser_type', { name: 'بحث', text: '123456' }), {}).code, 'otp_blocked');
  assert.strictEqual(policy.hardDeny(makeStep('browser_click', { name: 'بحث' }), {}), null);
  assert.strictEqual(policy.classify(makeStep('browser_type', { name: 'بحث', text: 'لابتوب' }), {}), 'low');
});

test('an Arabic instruction with a site in it plans a browser step', async () => {
  const p = await planner.plan('افتح google.com', {});
  assert.deepStrictEqual(p.steps.map((s) => s.kind), ['open_url']);
  assert.strictEqual(p.steps[0].url, 'google.com');
  const send = await planner.plan('ابعت لسارة التقرير.pdf', {});
  assert.deepStrictEqual(send.steps.map((s) => s.kind), ['ask', 'send_message'], 'a filename is not a url');
  const local = await planner.plan('افتح التقرير.pdf', {});
  assert.ok(!local.steps.some((s) => s.kind === 'open_url'), 'a pdf is not a site');
});
