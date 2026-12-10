'use strict';
// The one Windows call behind compose-only sending. The request goes through a
// UTF-8 JSON file rather than the command line, so Arabic and quotes survive
// whatever the shell would have done with them.
const fs = require('fs');
const os = require('os');
const path = require('path');
const ps = require('./ps');

async function open(req, opts) {
  const o = opts || {};
  const file = path.join(os.tmpdir(), 'lucid-compose-' + process.pid + '-' + Date.now() + '.json');
  await fs.promises.writeFile(file, JSON.stringify(req), 'utf8');
  try {
    return await ps.run('compose.ps1', { Mode: 'open', RequestFile: file }, { timeoutMs: o.timeoutMs || 25000 });
  } finally {
    try { await fs.promises.unlink(file); } catch (e) { /* a temp file that will not delete is not a task failure */ }
  }
}

async function probe() {
  return ps.run('compose.ps1', { Mode: 'probe' }, { timeoutMs: 10000 });
}

module.exports = { open, probe };
