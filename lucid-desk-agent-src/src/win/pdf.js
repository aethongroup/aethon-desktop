'use strict';
// Text out of a PDF. The script picks Word or the Windows OCR engine and says
// which one it used, because OCR text is a guess about pixels and has to be
// labelled as one.
const ps = require('./ps');

async function text(p, opts) {
  const o = opts || {};
  const r = await ps.run('pdf.ps1', {
    Mode: 'text',
    Path: p,
    OutDir: o.outDir,
    Pages: o.pages || 10,
    Lang: o.lang || 'ar'
  }, { timeoutMs: o.timeoutMs || 120000, signal: o.signal });
  if (!r.ok) {
    return {
      ok: false,
      reason: r.reason || 'pdf_text_failed',
      detail: r,
      available: r.available || '',
      word_error: r.word_error || ''
    };
  }
  return {
    ok: true,
    via: r.via,
    text_path: r.text_path,
    chars: r.chars,
    pages: r.pages,
    ocr_pages: r.ocr_pages,
    word_error: r.word_error || ''
  };
}

module.exports = { text };
