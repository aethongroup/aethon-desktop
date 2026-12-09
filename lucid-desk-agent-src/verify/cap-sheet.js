'use strict';
// Runner-side capability probe: build a spreadsheet through the real executor
// with no Excel, and print what happened. The PowerShell check asserts on the
// file this writes, not on this JSON.
const fs = require('fs');
const path = require('path');
const spreadsheet = require('../src/spreadsheet');

const outDir = process.argv[2] || path.join(__dirname, '..', 'artifacts');
fs.mkdirSync(outDir, { recursive: true });
const target = path.join(outDir, 'cap-sheet.xlsx');

(async () => {
  const step = {
    id: 's1',
    kind: 'sheet_write',
    path: target,
    sheetName: 'المصاريف',
    header: ['الشهر', 'المصاريف'],
    rows: [['يناير', 1200], ['فبراير', 980], ['مارس', 1500], ['أبريل', 700]],
    chart: { title: 'المصاريف بالشهر', categoryCol: 0, valueCol: 1 },
    rtl: true
  };
  // No excel bridge at all: this is the generated-file path by construction, so
  // the row is about the file, not about whether the machine has Office.
  const deps = {
    workspace: outDir,
    win: { apps: { open: async () => ({ ok: true, skipped: 'capability check does not open the sheet' }) } }
  };
  const r = await spreadsheet.run(step, deps, {});
  process.stdout.write(JSON.stringify({
    ok: r.ok,
    path: target,
    via: r.via || null,
    rows: r.rows || 0,
    chart: r.chart === true,
    bytes: r.bytes || 0,
    reason: r.reason || null,
    summary_ar: r.summary_ar || null
  }) + '\n');
  process.exit(r.ok ? 0 : 1);
})().catch((e) => {
  process.stdout.write(JSON.stringify({ ok: false, reason: 'threw', error: String(e && e.message) }) + '\n');
  process.exit(1);
});
