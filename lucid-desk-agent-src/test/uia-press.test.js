'use strict';
// Two things this lane learned the hard way, kept as tests: a press must be the element that was
// chosen and not the one that happens to be at that index now, and a message that was written and
// left for him to send must never be described as sent.
const test = require('node:test');
const assert = require('node:assert');
const executors = require('../src/executors');
const planner = require('../src/planner');

function baseDeps(over) {
  const o = over || {};
  return {
    win: {
      uia: Object.assign({
        dump: async () => ({ ok: true, elements: [] }),
        invoke: async () => ({ ok: true, pressed: 'invoke', element: { name: 'x' } }),
        setValue: async () => ({ ok: true })
      }, o.uia),
      apps: Object.assign({ foreground: async () => ({ ok: true, handle: 7, title: 'Page' }) }, o.apps),
      input: { click: async () => ({ ok: true }), type: async () => ({ ok: true }), key: async () => ({ ok: true }) },
      screen: { capture: async () => ({ ok: true }), ocr: async () => ({ ok: true, lines: [] }) },
      clipboard: { get: async () => ({ ok: true, text: '' }), set: async () => ({ ok: true }) }
    },
    compose: o.compose || (async (d) => ({ ok: true, sent: false, prepared: true, app: 'WhatsApp', manual_attach: false })),
    telegramBotToken: o.telegramBotToken || null,
    telegramSend: o.telegramSend || (async () => ({ ok: true }))
  };
}

const PAGE = [{
  name: 'Send', controlType: 'Button', automationId: 'btn-send',
  x: 120, y: 340, width: 96, height: 32, isPassword: false
}];

test('a press carries the identity of the element that was read out of the tree', async () => {
  const seen = [];
  const deps = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: PAGE }),
      invoke: async (sel) => { seen.push(sel); return { ok: true, pressed: 'invoke', element: { name: 'Send' } }; }
    }
  });
  const r = await executors.run({ kind: 'browser_click', name: 'Send' }, deps, {});
  assert.equal(r.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].name, 'Send');
  assert.equal(seen[0].automationId, 'btn-send');
  assert.equal(seen[0].controlType, 'Button');
  assert.equal(seen[0].x, 120);
  assert.equal(seen[0].width, 96);
  assert.equal(r.data.pressed, 'invoke');
});

test('a tree that changed between the dump and the press is a refusal, not a press', async () => {
  const deps = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: PAGE }),
      invoke: async () => ({ ok: false, reason: 'tree_changed', detail: { found: { name: 'Delete' } } })
    }
  });
  const r = await executors.run({ kind: 'browser_click', name: 'Send' }, deps, {});
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'tree_changed');
  assert.match(r.summary_ar, /مش هضغط/);
  assert.equal(r.detail.found.name, 'Delete');
});

test('typing into a field carries the same identity guard', async () => {
  const seen = [];
  const deps = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: [{ name: 'Search', controlType: 'Edit', automationId: 'q', x: 1, y: 2, width: 3, height: 4 }] }),
      setValue: async (sel) => { seen.push(sel); return { ok: true }; }
    }
  });
  const r = await executors.run({ kind: 'browser_type', name: 'Search', text: 'مرحبا' }, deps, {});
  assert.equal(r.ok, true);
  assert.equal(seen[0].automationId, 'q');
  assert.equal(seen[0].y, 2);
});

test('a prefilling channel plans a message to prepare, not a send', () => {
  const p = planner.planFromRules('ابعت لسارة اطمن عليها', { defaultChannel: 'compose' });
  const step = p.steps.find((s) => s.kind === 'send_message');
  assert.ok(step);
  assert.equal(step.label_ar, 'تجهيز رسالة');
  assert.match(step.detail_ar, /أسيبها لك تبعت/);
  assert.ok(!p.steps.some((s) => String(s.label_ar).indexOf('إرسال') >= 0));
});

test('a channel that really delivers plans a send', () => {
  const p = planner.planFromRules('ابعت لسارة اطمن عليها', { defaultChannel: 'telegram' });
  const step = p.steps.find((s) => s.kind === 'send_message');
  assert.equal(step.label_ar, 'إرسال رسالة');
});

test('a message written and left for him is never described as sent', async () => {
  const deps = baseDeps({});
  const r = await executors.run({
    kind: 'send_message',
    prepared: { draft: { id: 'd1', channel: 'compose', contact: { name: 'سارة' }, text: 'ازيك', attachments: [] } }
  }, deps, {});
  assert.equal(r.ok, true);
  assert.equal(r.data.delivered, false);
  assert.ok(r.summary_ar.indexOf('اتبعتت') < 0, 'a prefilled message must not say it was sent: ' + r.summary_ar);
  assert.match(r.summary_ar, /مستنية إنك تدوس إرسال/);
});

test('a channel that really sent says so', async () => {
  const deps = baseDeps({
    telegramBotToken: 't',
    telegramSend: async () => ({ ok: true, sent: true })
  });
  const r = await executors.run({
    kind: 'send_message',
    prepared: { draft: { id: 'd2', channel: 'telegram', contact: { name: 'سارة', telegram_chat_id: '42' }, text: 'ازيك', attachments: [] } }
  }, deps, {});
  assert.equal(r.ok, true);
  assert.equal(r.data.delivered, true);
  assert.match(r.summary_ar, /اتبعتت/);
});

// The shape of the identity object, owned here and nowhere else. The other assertions in this file own the
// values; this one owns the set of fields, because the guard in ps/uia.ps1 compares the fields it is handed
// and nothing else. A field added here is a field the guard does not compare, and a field quietly dropped is
// a comparison that stops happening - both look like a passing test if nobody pins the set.
test('the press carries exactly these identity fields, and a new or missing one is a failure', async () => {
  const seen = [];
  const deps = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: PAGE }),
      invoke: async (sel) => { seen.push(sel); return { ok: true, pressed: 'invoke', element: { name: 'Send' } }; }
    }
  });
  const r = await executors.run({ kind: 'browser_click', name: 'Send' }, deps, {});
  assert.equal(r.ok, true);
  const EXPECTED = ['automationId', 'controlType', 'height', 'index', 'name', 'width', 'x', 'y'];
  assert.deepEqual(Object.keys(seen[0]).sort(), EXPECTED,
    'the identity object is what the guard compares: got ' + JSON.stringify(Object.keys(seen[0]).sort()));
  // A field the tree did not carry must not be sent as an identity: an undefined rectangle is not a rectangle,
  // and sending it would make the guard compare against a value nothing recorded.
  const bare = [{ name: 'Send', controlType: 'Button' }];
  const seenBare = [];
  const deps2 = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: bare }),
      invoke: async (sel) => { seenBare.push(sel); return { ok: true, pressed: 'invoke', element: { name: 'Send' } }; }
    }
  });
  const r2 = await executors.run({ kind: 'browser_click', name: 'Send' }, deps2, {});
  assert.equal(r2.ok, true);
  assert.deepEqual(Object.keys(seenBare[0]).sort(), ['controlType', 'index', 'name']);
});

test('a press whose tree carried no rectangle says so, and one that carried it does not', async () => {
  const full = [];
  const depsFull = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: PAGE }),
      invoke: async (sel) => { full.push(sel); return { ok: true, pressed: 'invoke', element: { name: 'Send' } }; }
    }
  });
  const rFull = await executors.run({ kind: 'browser_click', name: 'Send' }, depsFull, {});
  assert.equal(rFull.ok, true);
  assert.equal(rFull.data.identity, 'rect');
  assert.equal(rFull.data.identity_note, '');

  const bare = [];
  const depsBare = baseDeps({
    uia: {
      dump: async () => ({ ok: true, elements: [{ name: 'Send', controlType: 'Button', automationId: 'btn-send' }] }),
      invoke: async (sel) => { bare.push(sel); return { ok: true, pressed: 'invoke', element: { name: 'Send' } }; }
    }
  });
  const rBare = await executors.run({ kind: 'browser_click', name: 'Send' }, depsBare, {});
  assert.equal(rBare.ok, true);
  assert.equal(rBare.data.identity, 'no_rect');
  assert.equal(rBare.data.identity_note, 'identity checked without a rectangle, the tree carried none',
    'a press checked without the rectangle must say so: ' + JSON.stringify(rBare.data));
});
