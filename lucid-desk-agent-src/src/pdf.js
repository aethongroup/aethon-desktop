'use strict';
// A PDF becomes a notes file. Without a model the notes are pulled out of the
// document itself: what it opens with, its strongest lines, the numbers it
// carries. Nothing is invented, and the file says which path produced it.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { countAr } = require('./describe');

const MIN_TEXT = 40;
const MAX_BULLETS = 8;
const MAX_NUMBERS = 8;

function resolvePath(p, workspace) {
  if (!p) return p;
  const isAbs = path.isAbsolute(p) || /^[a-z]:[\\/]/i.test(p);
  if (isAbs) return p;
  return path.join(workspace || process.cwd(), p);
}

function validate(step, workspace) {
  const s = step || {};
  const input = resolvePath(s.path, workspace);
  if (!input) return { ok: false, reason: 'no_path', hint_ar: 'محتاج أعرف ملف الـPDF.' };
  if (path.extname(input).toLowerCase() !== '.pdf') {
    return { ok: false, reason: 'bad_input', hint_ar: 'الملف ده مش PDF: ' + path.basename(input), path: input };
  }
  if (!fs.existsSync(input)) return { ok: false, reason: 'not_found', hint_ar: 'مش لاقي الملف: ' + path.basename(input), path: input };
  const base = path.basename(input, path.extname(input));
  const out = s.out ? resolvePath(s.out, workspace) : path.join(path.dirname(input), base + '-ملاحظات.md');
  const ext = path.extname(out).toLowerCase();
  if (ext !== '.md' && ext !== '.txt') {
    return { ok: false, reason: 'bad_output', hint_ar: 'الملاحظات بتتكتب في ملف md أو txt: ' + path.basename(out), path: input };
  }
  const dir = path.dirname(out);
  if (!fs.existsSync(dir)) return { ok: false, reason: 'folder_not_found', hint_ar: 'المجلد مش موجود: ' + dir, path: input };
  return { ok: true, input, out, exists: fs.existsSync(out) };
}

// Text out of a PDF arrives wrapped at the page width, with RTL control marks
// around every number and the full stop sometimes sitting at the start of the
// next line. Put the sentences back together before quoting any of them.
const CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const TERMINAL = /[.!?؟:;؛]$/;

function normalize(text) {
  const raw = String(text || '')
    .replace(/\f/g, '\n')
    .replace(CONTROLS, '')
    // Dropping the RTL marks around a number glues it to the next word:
    // "2026وتنتهي". Put a space back where a digit meets a letter.
    .replace(/(\d)([\u0621-\u064A])/g, '$1 $2')
    .replace(/([\u0621-\u064A])(\d)/g, '$1 $2');
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const lead = line.match(/^[.,،;؛]+/);
    if (lead && out.length) {
      out[out.length - 1] = out[out.length - 1] + lead[0];
      line = line.slice(lead[0].length).trim();
      if (!line) continue;
    }
    const prev = out.length ? out[out.length - 1] : '';
    // A short line is a heading and stands alone; a long line without a full
    // stop was cut by the page, so the next line belongs to it.
    if (prev && prev.length >= 40 && !TERMINAL.test(prev)) out[out.length - 1] = prev + ' ' + line;
    else out.push(line);
  }
  return out.join('\n');
}

function sentences(text) {
  return String(text || '')
    .split(/\r?\n|(?<=[.!?؟])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

// The numbers a document leans on, with the words around them, because a number
// with no context is the easiest thing to quote wrong.
function keyNumbers(text) {
  // The whole line a number sits in, trimmed, because "4500" alone is the
  // easiest thing in the document to quote wrong.
  const out = [];
  const seen = new Set();
  const lines = normalize(text).split(/\n/);
  for (const line of lines) {
    if (!/\d/.test(line)) continue;
    const t = line.replace(/\s+/g, ' ').trim();
    if (t.length < 2) continue;
    const clipped = t.length > 120 ? t.slice(0, 120) + '…' : t;
    const key = clipped.replace(/\s+/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clipped);
    if (out.length >= MAX_NUMBERS) break;
  }
  return out;
}

function strongestLines(text) {
  // Whole sentences only: a fragment quoted as a note reads like a claim the
  // document never made. A sentence with a number in it wins.
  const all = sentences(normalize(text)).filter((s) => s.length >= 45 && s.length <= 240 && TERMINAL.test(s));
  const scored = all.map((s, i) => ({ s, i, score: (/\d/.test(s) ? 1000 : 0) + Math.min(s.length, 180) }));
  return scored
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, MAX_BULLETS)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

function buildNotes(text, meta) {
  const m = meta || {};
  const body = normalize(text);
  const sents = sentences(body);
  const words = body.split(/\s+/).filter(Boolean).length;
  const title = (sents[0] && sents[0].length <= 90 ? sents[0] : path.basename(m.file || '', path.extname(m.file || ''))) || 'ملاحظات';
  const opening = sents.filter((x) => x !== title).slice(0, 2);
  const bullets = strongestLines(body);
  const numbers = keyNumbers(body);
  return { title, opening, bullets, numbers, words, chars: body.length, sentences: sents.length };
}

function renderNotes(n, meta) {
  const m = meta || {};
  const lines = [];
  lines.push('# ' + n.title);
  lines.push('');
  lines.push('- الملف: ' + path.basename(m.file || ''));
  if (m.pages) lines.push('- الصفحات: ' + m.pages + (m.ocr_pages ? ' (قريت ' + m.ocr_pages + ' منهم)' : ''));
  lines.push('- الكلام: ' + n.words + ' كلمة');
  lines.push('- النص اتقرا بـ: ' + (m.text_via === 'ocr' ? 'OCR من صور الصفحات' : 'Word'));
  lines.push('');
  if (m.text_via === 'ocr') {
    lines.push('> النص اتقرا من صور الصفحات، فممكن يكون فيه غلط في الحروف.');
    lines.push('');
  }
  if (m.via === 'extractive') {
    lines.push('> دي ملاحظات مطلعة من الملف نفسه، من غير أي كلام من عندي.');
    lines.push('');
  }
  if (n.opening.length) {
    lines.push('## بيبدأ بإيه');
    lines.push('');
    for (const s of n.opening) lines.push('- ' + s);
    lines.push('');
  }
  if (n.bullets.length) {
    lines.push('## أهم النقط');
    lines.push('');
    for (const s of n.bullets) lines.push('- ' + s);
    lines.push('');
  }
  if (n.numbers.length) {
    lines.push('## أرقام وردت فيه');
    lines.push('');
    for (const s of n.numbers) lines.push('- ' + s);
    lines.push('');
  }
  return lines.join('\n');
}

async function run(step, deps, ctx) {
  const d = deps || {};
  const c = ctx || {};
  const v = validate(step, d.workspace);
  if (!v.ok) return v;
  if (step.overwrite === false && v.exists) {
    return { ok: false, reason: 'exists', hint_ar: 'في ملف ملاحظات بنفس الاسم. قولي أكتب فوقه.', path: v.out };
  }

  const bridge = d.win && d.win.pdf;
  if (!bridge || typeof bridge.text !== 'function') {
    return { ok: false, reason: 'no_pdf_bridge', hint_ar: 'مفيش طريقة أقرا بيها الـPDF على الجهاز ده.', path: v.input };
  }
  const extracted = await bridge.text(v.input, {
    outDir: path.dirname(v.out),
    pages: step.pages || 10,
    lang: step.lang || 'ar',
    signal: c.signal
  });
  if (!extracted.ok) {
    return {
      ok: false,
      reason: extracted.reason || 'pdf_text_failed',
      hint_ar: hintFor(extracted),
      path: v.input,
      detail: extracted.detail || null
    };
  }

  let raw = '';
  try { raw = await fsp.readFile(extracted.text_path, 'utf8'); }
  catch (e) { return { ok: false, reason: 'text_unreadable', hint_ar: 'قريت الملف بس مش عارف أفتح النص اللي طلع منه.', path: v.input, detail: String(e && e.message) }; }

  if (String(raw).trim().length < MIN_TEXT) {
    return { ok: false, reason: 'no_text_in_pdf', hint_ar: 'الـPDF ده مفيهوش نص أقراه. ممكن يكون صور بس.', path: v.input };
  }

  const notes = buildNotes(raw, { file: v.input });
  let via = 'extractive';
  let summarized = null;
  if (typeof d.summarize === 'function') {
    try {
      const s = await d.summarize(raw.slice(0, 20000), { file: v.input, pages: extracted.pages });
      if (s && Array.isArray(s.bullets) && s.bullets.length) { summarized = s; via = 'model'; }
    } catch (e) { summarized = null; via = 'extractive'; }
  }
  if (summarized) {
    notes.bullets = summarized.bullets.slice(0, 12).map((b) => String(b));
    if (summarized.title) notes.title = String(summarized.title);
  }

  const body = renderNotes(notes, {
    file: v.input,
    pages: extracted.pages,
    ocr_pages: extracted.ocr_pages,
    text_via: extracted.via,
    via
  });
  try {
    await fsp.writeFile(v.out, body, 'utf8');
  } catch (e) {
    return { ok: false, reason: 'write_failed', hint_ar: 'مش عارف أكتب الملاحظات: ' + path.basename(v.out), path: v.out, detail: String(e && e.message) };
  }

  const ocrNote = extracted.via === 'ocr' ? ' - النص اتقرا من صور الصفحات فممكن يكون فيه غلط.' : '';
  const how = via === 'model' ? 'ولخصتها' : 'ولخصت أهم اللي فيها';
  return {
    ok: true,
    via,
    text_via: extracted.via,
    out: v.out,
    pages: extracted.pages,
    words: notes.words,
    bullets: notes.bullets.length,
    overwritten: v.exists,
    summary_ar: 'قريت ' + path.basename(v.input) + (extracted.pages ? ' (' + extracted.pages + ' صفحة)' : '') + ' و' + how +
      ' في ' + path.basename(v.out) + ' (' + countAr(notes.bullets.length, 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة') + ')' + ocrNote
  };
}

function hintFor(r) {
  const reason = (r && r.reason) || '';
  if (reason === 'ocr_lang_unavailable') return 'مفيش Word على الجهاز، وحزمة OCR العربي مش متسطبة، فمش عارف أقرا الـPDF ده.';
  if (reason === 'no_pdf_text_path') return 'مفيش Word ولا OCR شغالين على الجهاز ده، فمش عارف أطلع نص من الـPDF.';
  if (reason === 'path_not_found') return 'مش لاقي الملف.';
  return 'مش عرفت أطلع نص من الـPDF (' + (reason || '؟') + ').';
}

module.exports = { run, validate, buildNotes, renderNotes, keyNumbers, strongestLines, sentences, normalize, resolvePath, hintFor, MIN_TEXT };
