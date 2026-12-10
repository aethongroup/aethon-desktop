'use strict';
// LUCID's own file scanner and deleter, run on a folder the PowerShell row
// prepares. The row used to do the scan itself with Get-ChildItem and delete with
// Remove-Item, which measured PowerShell: it would have stayed green with
// src/files.js broken. These are the functions src/agent.js calls for a
// "delete files older than N days" step - scanOldFiles to build the confirm
// card's numbers, then deleteFiles to do it.
const fs = require('fs');
const files = require('../src/files');

const dir = process.argv[2];
const days = Number(process.argv[3] || 30);
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');

(async () => {
  if (!dir) { out({ ok: false, reason: 'no_folder' }); return; }
  try {
    const found = await files.scanOldFiles(dir, days);
    const bytes = found.reduce((a, f) => a + (Number(f.size) || 0), 0);
    const res = await files.deleteFiles(found);
    const left = fs.readdirSync(dir).length;
    out({
      ok: true,
      entry_point: 'src/files.js scanOldFiles then deleteFiles',
      count: found.length,
      bytes,
      deleted: res.deleted,
      freed: res.freed,
      left
    });
  } catch (e) {
    out({ ok: false, reason: 'files_check_failed', error: String((e && e.message) || e) });
  }
})();
