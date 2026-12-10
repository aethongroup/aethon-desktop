'use strict';
const ps = require('./ps');
const fs = require('fs');
const os = require('os');
const path = require('path');

async function get() {
  const r = await ps.run('clipboard.ps1', { Mode: 'get' }, { timeoutMs: 8000 });
  return r.ok ? { ok: true, text: r.text || '' } : { ok: false, reason: r.reason || 'clipboard_failed' };
}

async function set(text) {
  const tmp = path.join(os.tmpdir(), 'lucid-clip-' + process.pid + '-' + Date.now() + '.txt');
  fs.writeFileSync(tmp, String(text == null ? '' : text), 'utf8');
  try {
    const r = await ps.run('clipboard.ps1', { Mode: 'set', TextFile: tmp }, { timeoutMs: 8000 });
    return r.ok ? { ok: true } : { ok: false, reason: r.reason || 'clipboard_failed' };
  } finally { try { fs.unlinkSync(tmp); } catch {} }
}

module.exports = { get, set };
