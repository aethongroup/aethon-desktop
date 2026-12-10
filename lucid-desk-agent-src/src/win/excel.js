'use strict';
// Excel through COM, when Excel is installed. The payload goes through a file
// instead of the command line so Arabic text and long tables arrive intact.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const ps = require('./ps');

async function probe(opts) {
  const o = opts || {};
  const r = await ps.run('excel.ps1', { Mode: 'probe' }, { timeoutMs: o.timeoutMs || 25000, signal: o.signal });
  if (r.reason === 'powershell_missing' || r.reason === 'spawn_failed') {
    return { ok: false, available: false, reason: r.reason, detail: r };
  }
  if (!r.ok) return { ok: false, available: false, reason: r.reason || 'probe_failed', detail: r };
  return { ok: true, available: r.available === true, version: r.version || '', reason: r.reason || '' };
}

async function write(payload, opts) {
  const o = opts || {};
  const file = path.join(os.tmpdir(), 'lucid-excel-' + crypto.randomBytes(6).toString('hex') + '.json');
  // A byte order mark keeps PowerShell 5.1 from guessing the encoding and
  // mangling Arabic labels.
  fs.writeFileSync(file, '\uFEFF' + JSON.stringify(payload), 'utf8');
  try {
    const r = await ps.run('excel.ps1', { Mode: 'write', PayloadPath: file }, { timeoutMs: o.timeoutMs || 60000, signal: o.signal });
    if (!r.ok) return { ok: false, reason: r.reason || 'excel_write_failed', detail: r };
    return { ok: true, via: 'excel-com', path: r.path || payload.path, sheet: r.sheet || payload.sheetName, rows: r.rows, chart: r.chart === true };
  } finally {
    try { fs.unlinkSync(file); } catch (e) { /* the temp payload is best effort */ }
  }
}

module.exports = { probe, write };
