'use strict';
// UI Automation: press a control by name instead of by pixel, and know whether
// the field in front of us is a password field before anything is typed.
const fs = require('fs');
const os = require('os');
const path = require('path');
const ps = require('./ps');

async function dump(opts) {
  const o = opts || {};
  const r = await ps.run('uia.ps1', { Mode: 'dump', Handle: o.handle || 0, Max: o.max || 250 }, { timeoutMs: 15000, signal: o.signal });
  if (!r.ok) return { ok: false, reason: r.reason || 'uia_failed', detail: r };
  return { ok: true, window: r.window, elements: r.elements || [] };
}

// The identity of the element the caller read out of the tree. The press happens at a different
// moment than the dump, so ps/uia.ps1 checks these against the element it finds and refuses to
// press when they differ: an index that now points at a different control is a wrong press, not
// a press.
function identity(selector) {
  const s = selector || {};
  const out = {};
  if (s.automationId) out.ExpectAutomationId = s.automationId;
  if (s.controlType) out.ExpectControlType = s.controlType;
  if ([s.x, s.y, s.width, s.height].every((v) => Number.isFinite(Number(v)))) {
    out.ExpectRect = [s.x, s.y, s.width, s.height].map((v) => Number(v)).join(',');
  }
  return out;
}

async function invoke(selector, opts) {
  const o = opts || {};
  const r = await ps.run('uia.ps1', Object.assign({
    Mode: 'invoke', Handle: o.handle || 0,
    Name: selector.name, AutomationId: selector.automationId, Index: selector.index
  }, identity(selector)), { timeoutMs: 15000, signal: o.signal });
  return r.ok ? { ok: true, element: r.element, pressed: r.pressed || '' } : { ok: false, reason: r.reason || 'invoke_failed', detail: r };
}

async function focused() {
  const r = await ps.run('uia.ps1', { Mode: 'focused' }, { timeoutMs: 8000 });
  if (!r.ok) return { ok: false, reason: r.reason || 'focused_failed' };
  return { ok: true, name: r.name || '', automationId: r.automationId || '', controlType: r.controlType || '', isPassword: Boolean(r.isPassword), value: r.value || '' };
}

// The text goes through a UTF-8 file, not the command line, so Arabic and quotes
// arrive exactly as written. ps/uia.ps1 refuses a password field itself.
async function setValue(selector, text, opts) {
  const o = opts || {};
  const file = path.join(os.tmpdir(), 'lucid-uia-' + process.pid + '-' + Date.now() + '.txt');
  await fs.promises.writeFile(file, String(text == null ? '' : text), 'utf8');
  try {
    const r = await ps.run('uia.ps1', Object.assign({
      Mode: 'setvalue', Handle: o.handle || 0,
      Name: selector.name, AutomationId: selector.automationId, Index: selector.index, TextFile: file
    }, identity(selector)), { timeoutMs: 15000, signal: o.signal });
    return r.ok ? { ok: true, element: r } : { ok: false, reason: r.reason || 'setvalue_failed', detail: r };
  } finally {
    try { await fs.promises.unlink(file); } catch (e) { /* temp file */ }
  }
}

module.exports = { dump, invoke, focused, setValue };
