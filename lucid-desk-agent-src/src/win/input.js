'use strict';
// Typing and clicking. Text goes through SendInput with KEYEVENTF_UNICODE so
// Arabic reaches the field exactly as typed, not as scan-code guesses.
const ps = require('./ps');
const fs = require('fs');
const os = require('os');
const path = require('path');

function textFile(text) {
  const p = path.join(os.tmpdir(), 'lucid-text-' + process.pid + '-' + Date.now() + '.txt');
  fs.writeFileSync(p, String(text == null ? '' : text), 'utf8');
  return p;
}

async function click(x, y, opts) {
  const o = opts || {};
  const r = await ps.run('input.ps1', { Mode: 'click', X: x, Y: y, Button: o.button || 'left', Count: o.count || 1 }, { timeoutMs: 10000, signal: o.signal });
  return r.ok ? { ok: true } : { ok: false, reason: r.reason || 'click_failed', detail: r };
}

async function type(text, opts) {
  const o = opts || {};
  const tmp = textFile(text);
  try {
    const r = await ps.run('input.ps1', { Mode: 'type', TextFile: tmp }, { timeoutMs: 30000, signal: o.signal });
    return r.ok ? { ok: true, chars: r.chars } : { ok: false, reason: r.reason || 'type_failed', detail: r };
  } finally { try { fs.unlinkSync(tmp); } catch {} }
}

async function key(combo, opts) {
  const o = opts || {};
  const r = await ps.run('input.ps1', { Mode: 'key', Key: combo }, { timeoutMs: 10000, signal: o.signal });
  return r.ok ? { ok: true } : { ok: false, reason: r.reason || 'key_failed', detail: r };
}

module.exports = { click, type, key };
