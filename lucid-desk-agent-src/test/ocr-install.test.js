'use strict';
// The Arabic OCR pack is a Windows optional feature. On a machine without it LUCID can take a screenshot and
// read nothing, which is the one thing this app exists for, so the step installs it once and says so first.
// These tests drive the executors' screenshot branch with a stubbed Windows layer: no PowerShell, no screen.
const test = require('node:test');
const assert = require('node:assert');
const executors = require('../src/executors.js');

function depsWith(screen) {
  const emitted = [];
  return {
    emitted,
    deps: {
      emit: (e) => emitted.push(e),
      vision: null,
      win: { screen }
    }
  };
}

const step = { id: 's1', kind: 'screenshot', label_ar: 'قراءة الشاشة' };

test('a machine without the Arabic OCR pack installs it, then reads Arabic text off the screen', async () => {
  let calls = 0;
  const screen = {
    capture: async () => ({ ok: true, path: 'C:\\Temp\\lucid-shot-1.png' }),
    ocr: async () => {
      calls += 1;
      if (calls === 1) return { ok: false, reason: 'lang_unavailable', available: ['en-US'] };
      return { ok: true, lines: [{ text: 'المهمة: شوف الشاشة' }, { text: 'قراءة الشاشة' }] };
    },
    installOcr: async () => ({ ok: true, engine_lang: 'ar-SA', elevated_exit: 0 })
  };
  const { deps, emitted } = depsWith(screen);
  const r = await executors.run(step, deps, {});
  assert.strictEqual(r.ok, true, 'the step finished ok');
  assert.match(r.summary_ar, /أضفت قارئ العربية/, 'the sentence says it installed the reader');
  assert.match(r.summary_ar, /المهمة: شوف الشاشة/, 'and shows the Arabic it read');
  assert.strictEqual(r.data.installed_ocr, true);
  assert.strictEqual(r.data.path, 'C:\\Temp\\lucid-shot-1.png', 'the file it wrote is still named');
  const notice = emitted.find((e) => e.event === 'notice' && e.code === 'ocr_installing');
  assert.ok(notice, 'a notice is emitted before the install starts');
  assert.match(notice.message_ar, /ويندوز هيفتح نافذة موافقة/, 'the notice says Windows will ask');
});

test('an install that is refused says so and does not claim to have read anything', async () => {
  const screen = {
    capture: async () => ({ ok: true, path: 'C:\\Temp\\lucid-shot-2.png' }),
    ocr: async () => ({ ok: false, reason: 'lang_unavailable', available: ['en-US'] }),
    installOcr: async () => ({ ok: false, reason: 'elevation_refused', elevation_error: 'The operation was canceled by the user.' })
  };
  const { deps } = depsWith(screen);
  const r = await executors.run(step, deps, {});
  assert.strictEqual(r.ok, true, 'the step itself did not fail: it captured the screen');
  assert.match(r.summary_ar, /مقدرتش/, 'it says the install did not happen');
  assert.match(r.summary_ar, /elevation_refused/, 'and names the reason');
  assert.strictEqual(r.data.installed_ocr, false);
});

test('with no installer available the step reports the missing pack instead of inventing a read', async () => {
  const screen = {
    capture: async () => ({ ok: true, path: 'C:\\Temp\\lucid-shot-3.png' }),
    ocr: async () => ({ ok: false, reason: 'lang_unavailable', available: ['en-US'] })
  };
  const { deps } = depsWith(screen);
  const r = await executors.run(step, deps, {});
  assert.match(r.summary_ar, /حزمة OCR العربي مش متسطبة/);
  assert.strictEqual(r.data.installed_ocr, undefined, 'nothing was installed');
  assert.ok(r.data.ocr_hint_ar, 'the hint naming the capability is still carried');
});
