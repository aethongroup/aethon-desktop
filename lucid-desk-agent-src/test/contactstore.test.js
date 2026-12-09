'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Harness } = require('./helpers');
const { ContactStore, validNumber } = require('../src/contactstore');
const { mergeSources, resolve } = require('../src/contacts');

function tmpFile(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-contacts-'));
  return path.join(dir, name || 'contacts.json');
}

test('a number he gives is saved and read back by the next run', async () => {
  const file = tmpFile();
  const store = new ContactStore({ file });
  const saved = await store.learn({ name: 'سارة أحمد', phone: '+20 106 058 2201', channel: 'whatsapp' });
  assert.strictEqual(saved.phone, '201060582201');
  assert.strictEqual(saved.source, 'taught');
  assert.ok(fs.existsSync(file), 'the mapping is on disk, not only in memory');

  const second = new ContactStore({ file });
  const all = await second.all();
  assert.strictEqual(all.length, 1);
  assert.strictEqual(all[0].name, 'سارة أحمد');
  const res = resolve('سارة', all);
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(res.contact.phone, '201060582201');
});

test('teaching the same name again replaces it and leaves the rest alone', async () => {
  const file = tmpFile();
  const store = new ContactStore({ file });
  await store.learn({ name: 'سارة', phone: '01000000001' });
  await store.learn({ name: 'محمد', phone: '01000000002' });
  await store.learn({ name: 'سارة', phone: '01000000003' });
  const all = await store.all();
  assert.strictEqual(all.length, 2);
  const sara = all.filter((c) => c.name === 'سارة');
  assert.strictEqual(sara.length, 1);
  assert.strictEqual(sara[0].phone, '01000000003');
});

test('a number that is not a number is refused, and nothing is written', async () => {
  const file = tmpFile();
  const store = new ContactStore({ file });
  await assert.rejects(() => store.learn({ name: 'سارة', phone: '123' }), /contact_number_invalid/);
  await assert.rejects(() => store.learn({ name: 'سارة', phone: 'abc' }), /contact_number_invalid/);
  await assert.rejects(() => store.learn({ name: '', phone: '01000000001' }), /contact_name_required/);
  assert.ok(!fs.existsSync(file));
  assert.strictEqual(validNumber('0106 058 2201'), '01060582201');
});

test('a taught name wins over an imported one with the same name', () => {
  const taught = [{ name: 'احمد علي', phone: '01000000001', source: 'taught' }];
  const windows = [{ name: 'أحمد علي', phone: '01099999999', source: 'windows_contacts' }, { name: 'منى', phone: '01000000002' }];
  const merged = mergeSources([taught, windows]);
  assert.strictEqual(merged.length, 2);
  assert.strictEqual(merged[0].source, 'taught');
  assert.strictEqual(merged[0].phone, '01000000001');
  assert.strictEqual(merged[1].name, 'منى');
});

test('an unknown name asks once, saves the number, and the card shows where it came from', async () => {
  const h = new Harness({ contacts: [] });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(plan.planId);
  assert.strictEqual(evt.event, 'ask');
  // The plan asks who first; then, with no number on file, LUCID asks for one.
  evt = await h.answer(evt.askId, 'سارة');
  assert.strictEqual(evt.event, 'ask');
  assert.match(evt.question_ar, /مفيش رقم/);
  assert.match(evt.detail_ar, /ما أكدتوش/);

  evt = await h.answer(evt.askId, '01060582201');
  assert.strictEqual(evt.event, 'permission');
  assert.strictEqual(h.learned.length, 1, 'the number he gave is kept, not just used once');
  assert.strictEqual(h.learned[0].name, 'سارة');
  assert.strictEqual(h.learned[0].phone, '01060582201');
  assert.strictEqual(h.learned[0].channel, 'whatsapp');

  const lines = evt.lines_ar.join(' ');
  assert.match(lines, /01060582201/, 'the number he is about to use is on the card');
  assert.match(lines, /علمتني/, 'and it says where the number came from');

  const res = await h.permission(evt.requestId, 'deny');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(h.composed.length, 0);
});

test('an answer that is neither a name nor a number stops the task', async () => {
  const h = new Harness({ contacts: [] });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(plan.planId);
  evt = await h.answer(evt.askId, 'سارة');
  const res = await h.answer(evt.askId, 'مش عارف');
  assert.strictEqual(res.event, 'result');
  assert.strictEqual(res.ok, false);
  assert.strictEqual(h.learned.length, 0, 'nothing was saved');
  assert.strictEqual(h.composed.length, 0, 'and nothing was composed');
});

test('if the number cannot be saved the card says so instead of pretending', async () => {
  const h = new Harness({ contacts: [], learn: false });
  const plan = await h.task('ابعت لسارة التقرير.pdf');
  let evt = await h.approve(plan.planId);
  evt = await h.answer(evt.askId, 'سارة');
  evt = await h.answer(evt.askId, '01060582201');
  assert.strictEqual(evt.event, 'permission');
  assert.match(evt.lines_ar.join(' '), /مش قدرت أحفظه/);
});
