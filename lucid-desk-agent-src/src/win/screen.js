'use strict';
// Seeing the screen. Capture is a plain PNG; understanding it is LUCID's own
// vision path (the same one that already reads images in chat), with local
// Windows OCR as the fallback when the model is unavailable.
const ps = require('./ps');
const path = require('path');
const os = require('os');

async function capture(opts) {
  const o = opts || {};
  const out = o.out || path.join(os.tmpdir(), 'lucid-shot-' + Date.now() + '.png');
  const r = await ps.run('capture.ps1', { Out: out }, { timeoutMs: 15000, signal: o.signal });
  if (!r.ok) return { ok: false, reason: r.reason || 'capture_failed', detail: r };
  return { ok: true, path: out, width: r.width, height: r.height, dpi: r.dpi };
}

async function ocr(imagePath, lang) {
  const r = await ps.run('ocr.ps1', { Path: imagePath, Lang: lang || 'ar' }, { timeoutMs: 20000 });
  // raw and error travel with a refusal. Run 48693385110 is why: the row said bad_json, and nothing
  // anywhere kept the text the engine actually printed, so the one string that names the cause was
  // dropped at this line and could not be recovered from any log afterwards.
  if (!r.ok) return { ok: false, reason: r.reason, available: r.available || [], raw: r.raw || '', error: r.error || '', raw_len: r.len || 0, raw_tail: r.tail || '', parse_error: r.parse_error || '' };
  return { ok: true, lines: r.lines || [] };
}

// Ask LUCID's vision model what is on the screen and what can be pressed.
async function understand(imagePath, goal, vision) {
  if (!vision) return { ok: false, reason: 'no_vision' };
  const schema = {
    elements: [{ id: 'number', name_ar: 'string', role: 'button|field|link|text', x: 'number', y: 'number', disabled: 'bool' }],
    text_ar: 'string'
  };
  const r = await vision({ imagePath, goal, schema });
  if (!r || !Array.isArray(r.elements)) return { ok: false, reason: 'bad_vision_result' };
  return { ok: true, elements: r.elements, text_ar: r.text_ar || '' };
}

// Install the Arabic OCR capability, elevated, and answer with the probe that will read with it.
// Windows asks for its own consent in a UAC prompt; that prompt is the person's decision, so nothing here
// pretends to be one. A refusal comes back as ok:false with the reason, never as a silent success.
async function installOcr(lang) {
  const r = await ps.run('ocr-install.ps1', { Lang: lang || 'ar' }, { timeoutMs: 600000 });
  return r;
}

module.exports = { capture, ocr, installOcr, understand };
