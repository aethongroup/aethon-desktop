'use strict';
// Runner-side capability probe: notes out of a real PDF, through the real
// Windows bridge (Word, else render + OCR). Prints what happened; the
// PowerShell check reads the .md file this writes and asserts on its contents.
const fs = require('fs');
const path = require('path');
const pdf = require('../src/pdf');

const outDir = process.argv[2] || path.join(__dirname, '..', 'artifacts');
const fixture = process.argv[3] || path.join(__dirname, 'fixtures', 'contract-ar.pdf');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const target = path.join(outDir, 'cap-notes.pdf');
  fs.copyFileSync(fixture, target);
  const step = { id: 's1', kind: 'pdf_notes', path: target };
  const deps = { workspace: outDir, win: { pdf: require('../src/win/pdf') } };
  const r = await pdf.run(step, deps, {});
  const out = {
    ok: r.ok,
    pdf: target,
    out: r.out || null,
    via: r.via || null,
    text_via: r.text_via || null,
    pages: r.pages || 0,
    words: r.words || 0,
    bullets: r.bullets || 0,
    reason: r.reason || null,
    hint_ar: r.hint_ar || null,
    detail: r.detail || null,
    summary_ar: r.summary_ar || null
  };
  process.stdout.write(JSON.stringify(out) + '\n');
  // A reason like no_pdf_text_path is the machine's answer, not a defect in the
  // code: the caller decides how to report it, so exit 0 and let it read reason.
  process.exit(0);
})().catch((e) => {
  process.stdout.write(JSON.stringify({ ok: false, reason: 'threw', error: String(e && e.message) }) + '\n');
  process.exit(0);
});
