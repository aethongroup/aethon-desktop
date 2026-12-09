'use strict';
// UI Automation: press a control by name instead of by pixel, and know whether
// the field in front of us is a password field before anything is typed.
const ps = require('./ps');

async function dump(opts) {
  const o = opts || {};
  const r = await ps.run('uia.ps1', { Mode: 'dump', Handle: o.handle || 0, Max: o.max || 250 }, { timeoutMs: 15000, signal: o.signal });
  if (!r.ok) return { ok: false, reason: r.reason || 'uia_failed', detail: r };
  return { ok: true, window: r.window, elements: r.elements || [] };
}

async function invoke(selector, opts) {
  const o = opts || {};
  const r = await ps.run('uia.ps1', {
    Mode: 'invoke', Handle: o.handle || 0,
    Name: selector.name, AutomationId: selector.automationId, Index: selector.index
  }, { timeoutMs: 15000, signal: o.signal });
  return r.ok ? { ok: true, element: r.element } : { ok: false, reason: r.reason || 'invoke_failed', detail: r };
}

async function focused() {
  const r = await ps.run('uia.ps1', { Mode: 'focused' }, { timeoutMs: 8000 });
  if (!r.ok) return { ok: false, reason: r.reason || 'focused_failed' };
  return { ok: true, name: r.name || '', automationId: r.automationId || '', controlType: r.controlType || '', isPassword: Boolean(r.isPassword), value: r.value || '' };
}

module.exports = { dump, invoke, focused };
