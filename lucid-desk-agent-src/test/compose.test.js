'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { buildRequest, makeComposer, phoneOf, emailOf } = require('../src/compose');
const { draft, sends } = require('../src/send');
const executors = require('../src/executors');
const { makeStep } = require('../src/steps');
const describeMod = require('../src/describe');

const sarah = { name: 'سارة أحمد', channel: 'whatsapp', phone: '+20 106 058 2201' };
const sarahNoNumber = { name: 'سارة أحمد', channel: 'whatsapp' };

test('a whatsapp contact with a number gets a link to that chat, words encoded exactly', () => {
  const req = buildRequest({ text: 'التقرير جاهز، شوفيه وقولّي رأيك "بسرعة" 🙂', contact: sarah, attachments: [] });
  assert.strictEqual(req.mode, 'whatsapp');
  assert.strictEqual(req.opens, true);
  assert.ok(req.uri.startsWith('whatsapp://send?phone=201060582201&text='));
  const sent = decodeURIComponent(req.uri.split('&text=')[1]);
  assert.strictEqual(sent, 'التقرير جاهز، شوفيه وقولّي رأيك "بسرعة" 🙂');
  assert.strictEqual(req.presses_send, false);
});

test('a whatsapp contact with no number never gets an invented one', () => {
  const req = buildRequest({ text: 'أهلا', contact: sarahNoNumber, attachments: [] });
  assert.strictEqual(req.mode, 'clipboard');
  assert.strictEqual(req.uri, null);
  assert.strictEqual(req.opens, false);
  assert.match(req.why_ar, /مفيش رقم/);
  assert.strictEqual(phoneOf(sarahNoNumber), null);
  assert.strictEqual(phoneOf({ phone: '123' }), null, 'a three-digit number is not a number');
});

test('an email contact gets a mailto with the exact body, and a bad address gets nothing', () => {
  const req = buildRequest({ text: 'أهلا يا سارة', contact: { name: 'سارة', channel: 'email', email: 'sara@example.com' }, attachments: [] });
  assert.strictEqual(req.mode, 'mailto');
  assert.strictEqual(decodeURIComponent(req.uri.split('?body=')[1]), 'أهلا يا سارة');
  assert.strictEqual(emailOf({ email: 'not-an-address' }), null);
  const bad = buildRequest({ text: 'أهلا', contact: { name: 'سارة', channel: 'email', email: 'not-an-address' }, attachments: [] });
  assert.strictEqual(bad.mode, 'clipboard');
  assert.strictEqual(bad.uri, null);
});

test('a file is never put in a link, and is flagged for him to attach', () => {
  const req = buildRequest({ text: 'التقرير', contact: sarah, attachments: ['C:\\Users\\me\\Downloads\\التقرير.pdf'] });
  assert.strictEqual(req.manual_attach, true);
  assert.ok(!req.uri.includes('pdf'), 'the file path must not ride in the link');
  assert.deepStrictEqual(req.files, ['C:\\Users\\me\\Downloads\\التقرير.pdf']);
});

test('the composer reports prepared, and never claims it sent', async () => {
  const seen = [];
  const compose = makeComposer({ open: async (r) => { seen.push(r); return { ok: true, clipboard: true, opened: true, foreground: { handle: 42, title: 'WhatsApp' } }; } });
  const d = draft({ channel: 'compose', contact: sarah, text: 'أهلا', attachments: ['C:\\a.pdf'] });
  const r = await compose(d);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.prepared, true);
  assert.strictEqual(r.sent, false);
  assert.strictEqual(r.app, 'WhatsApp');
  assert.strictEqual(r.manual_attach, true);
  assert.strictEqual(r.file_to_attach, 'C:\\a.pdf');
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].text, d.text, 'the opener gets the approved words, unchanged');
  assert.strictEqual(seen[0].presses_send, undefined, 'the opener is never told to press anything');
});

test('a composer whose opener fails says so instead of reporting success', async () => {
  const compose = makeComposer({ open: async () => ({ ok: false, reason: 'no_handler', clipboard: true }) });
  const r = await compose(draft({ channel: 'compose', contact: sarah, text: 'أهلا' }));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.sent, false);
  assert.strictEqual(r.prepared, false);
  assert.strictEqual(r.reason, 'no_handler');
});

test('with no opener at all the composer fails rather than pretending', async () => {
  const r = await makeComposer({})(draft({ channel: 'compose', contact: sarah, text: 'أهلا' }));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'no_opener');
});

test('the compose step says ready, not sent', async () => {
  const deps = {
    compose: async (d) => ({ ok: true, sent: false, prepared: true, app: 'WhatsApp', manual_attach: d.attachments.length > 0 }),
    win: {}
  };
  const step = makeStep('send_message', { prepared: { draft: draft({ channel: 'compose', contact: sarah, text: 'أهلا', attachments: ['C:\\a.pdf'] }) } });
  const r = await executors.run(step, deps, {});
  assert.strictEqual(r.ok, true);
  assert.match(r.summary_ar, /دوس إرسال/);
  assert.ok(!r.summary_ar.includes('اتبعتت'), 'nothing was sent, so the summary must not say so');
  assert.match(r.summary_ar, /ارفع/);
  assert.strictEqual(r.data.sent, false);
});

test('a channel that really sends says sent, and only then', async () => {
  assert.strictEqual(sends('compose'), false);
  assert.strictEqual(sends('telegram'), true);
  const deps = { telegramBotToken: 't', telegramSend: async () => ({ ok: true, sent: true, message_id: 'm1' }), win: {} };
  const step = makeStep('send_message', { prepared: { draft: draft({ channel: 'telegram', contact: { name: 'سارة', telegram_chat_id: '123' }, text: 'أهلا' }) } });
  const r = await executors.run(step, deps, {});
  assert.strictEqual(r.ok, true);
  assert.match(r.summary_ar, /اتبعتت/);
  assert.strictEqual(r.data.sent, true);
});

test('a failed composer fails the step instead of reporting a delivery', async () => {
  const deps = { compose: async () => ({ ok: false, reason: 'no_handler' }), win: {} };
  const step = makeStep('send_message', { prepared: { draft: draft({ channel: 'compose', contact: sarah, text: 'أهلا' }) } });
  const r = await executors.run(step, deps, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'compose_failed');
  assert.match(r.summary_ar, /مفيش حاجة اتبعتت/);
});

test('the card for a prepared message is not an irreversible send', () => {
  const step = makeStep('send_message', { prepared: { draft: draft({ channel: 'compose', contact: sarah, text: 'أهلا يا سارة', attachments: ['C:\\a.pdf'] }) } });
  const c = describeMod.consequence(step);
  assert.strictEqual(c.irreversible, false);
  assert.match(c.title_ar, /أجهّز/);
  assert.strictEqual(c.confirm_label_ar, 'أيوه، جهّزها');
  const lines = c.lines_ar.join(' ');
  assert.match(lines, /دوس إرسال بنفسك/);
  assert.match(lines, /هترفعه بنفسك/);
});

test('the card for a channel that sends keeps the irreversible warning', () => {
  const step = makeStep('send_message', { prepared: { draft: draft({ channel: 'telegram', contact: { name: 'سارة', telegram_chat_id: '1' }, text: 'أهلا' }) } });
  const c = describeMod.consequence(step);
  assert.strictEqual(c.irreversible, true);
  assert.match(c.title_ar, /أبعت/);
});
