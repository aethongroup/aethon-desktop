'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pdf = require('../src/pdf');
const executors = require('../src/executors');
const policy = require('../src/policy');
const describe = require('../src/describe');
const planner = require('../src/planner');
const { makeStep } = require('../src/steps');

const SAMPLE = [
  'عقد إيجار شقة',
  'المدة سنة كاملة تبدأ من أول يناير 2026 وتنتهي في آخر ديسمبر 2026.',
  'الإيجار الشهري 4500 جنيه يدفع في أول كل شهر.',
  'التأمين 9000 جنيه يسترد عند نهاية العقد بعد مراجعة الشقة.',
  'الصيانة الكبيرة على المالك والصيانة البسيطة على المستأجر.',
  'لا يجوز التأجير من الباطن بدون موافقة كتابية من المالك.'
].join('\n');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-pdf-')); }

function makePdf(dir, name) {
  const p = path.join(dir, name || 'الفاتورة.pdf');
  fs.writeFileSync(p, '%PDF-1.4\n% fake for the test\n');
  return p;
}

// A bridge that behaves like the Windows side: it hands back a text file.
function bridge(dir, text, over) {
  const o = over || {};
  return {
    text: async () => {
      if (o.fail) return { ok: false, reason: o.fail, detail: { word_error: 'no word' } };
      const t = path.join(dir, 'extracted.txt');
      fs.writeFileSync(t, text, 'utf8');
      return { ok: true, via: o.via || 'word', text_path: t, chars: text.length, pages: o.pages || 3, ocr_pages: o.ocr_pages };
    }
  };
}

test('a notes step needs a real PDF and names the file it will write', () => {
  const dir = tmp();
  const p = makePdf(dir);
  const v = pdf.validate({ path: p }, dir);
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.out, path.join(dir, 'الفاتورة-ملاحظات.md'));

  const wrong = path.join(dir, 'a.docx');
  fs.writeFileSync(wrong, 'x');
  assert.strictEqual(pdf.validate({ path: wrong }, dir).reason, 'bad_input');
  assert.strictEqual(pdf.validate({ path: path.join(dir, 'nope.pdf') }, dir).reason, 'not_found');
  assert.strictEqual(pdf.validate({ path: p, out: path.join(dir, 'x.docx') }, dir).reason, 'bad_output');
  assert.strictEqual(pdf.validate({ path: null }, dir).reason, 'no_path');
});

test('the notes are pulled out of the document, never invented', () => {
  const n = pdf.buildNotes(SAMPLE, { file: 'الفاتورة.pdf' });
  assert.strictEqual(n.title, 'عقد إيجار شقة');
  assert.ok(n.words > 20);
  assert.ok(n.bullets.length > 0);
  for (const b of n.bullets) {
    assert.ok(SAMPLE.indexOf(b) !== -1, 'a bullet must be text that is in the file: ' + b);
  }
  assert.ok(n.numbers.length > 0);
  assert.ok(n.numbers.some((x) => /4500/.test(x)));
  assert.ok(n.numbers.some((x) => /جنيه/.test(x)), 'a number keeps the words around it');
});

test('lines a PDF cut at the page width are put back together before anything is quoted', () => {
  const wrapped = 'الإيجار الشهري 4500 جنيه يدفع في اول كل شهر، والتاخير\nعن السداد اكتر من خمسة عشر يوما يعطي المالك\nحق انهاء العقد.';
  assert.strictEqual(
    pdf.normalize(wrapped),
    'الإيجار الشهري 4500 جنيه يدفع في اول كل شهر، والتاخير عن السداد اكتر من خمسة عشر يوما يعطي المالك حق انهاء العقد.'
  );
  // a number glued to the next word by a dropped RTL mark gets its space back
  assert.strictEqual(pdf.normalize('سعر 2026وتنتهي'), 'سعر 2026 وتنتهي');
  // a full stop that landed at the start of the next line belongs to the line above
  assert.strictEqual(
    pdf.normalize('سطر طويل جدا اكتر من اربعين حرف بكتير اوي هنا\n. وتكملة'),
    'سطر طويل جدا اكتر من اربعين حرف بكتير اوي هنا.\nوتكملة'
  );
  const n = pdf.buildNotes('عنوان قصير\n' + wrapped, {});
  assert.ok(n.bullets.some((b) => /حق انهاء العقد/.test(b)), 'the bullet is the whole sentence, not the tail of one');
});

test('the file itself says how the text was read and that nothing was added', () => {
  const n = pdf.buildNotes(SAMPLE, { file: 'الفاتورة.pdf' });
  const md = pdf.renderNotes(n, { file: 'الفاتورة.pdf', pages: 3, text_via: 'word', via: 'extractive' });
  assert.match(md, /^# عقد إيجار شقة/);
  assert.match(md, /النص اتقرا بـ: Word/);
  assert.match(md, /من غير أي كلام من عندي/);
  assert.doesNotMatch(md, /OCR/);
  assert.match(md, /## أهم النقط/);

  const ocr = pdf.renderNotes(n, { file: 'x.pdf', text_via: 'ocr', via: 'model' });
  assert.match(ocr, /OCR من صور الصفحات/);
  assert.match(ocr, /ممكن يكون فيه غلط/);
  assert.doesNotMatch(ocr, /من غير أي كلام من عندي/);
});

test('a real run writes the notes file and says what it did', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await pdf.run(makeStep('pdf_notes', { path: p }), { workspace: dir, win: { pdf: bridge(dir, SAMPLE, { pages: 3 }) } }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.via, 'extractive');
  assert.strictEqual(r.text_via, 'word');
  assert.ok(fs.existsSync(r.out));
  const md = fs.readFileSync(r.out, 'utf8');
  assert.match(md, /عقد إيجار شقة/);
  assert.match(md, /4500/);
  assert.match(r.summary_ar, /الفاتورة\.pdf/);
  assert.match(r.summary_ar, /3 صفحة/);
});

test('when a model is wired in the notes say so, and its bullets replace the picked ones', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await pdf.run(
    makeStep('pdf_notes', { path: p }),
    { workspace: dir, win: { pdf: bridge(dir, SAMPLE) }, summarize: async () => ({ title: 'ملخص العقد', bullets: ['المدة سنة', 'الإيجار 4500'] }) },
    {}
  );
  assert.strictEqual(r.via, 'model');
  const md = fs.readFileSync(r.out, 'utf8');
  assert.match(md, /ملخص العقد/);
  assert.match(md, /الإيجار 4500/);
  assert.doesNotMatch(md, /من غير أي كلام من عندي/);
});

test('a broken summarizer falls back to the extracted notes instead of failing the step', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await pdf.run(
    makeStep('pdf_notes', { path: p }),
    { workspace: dir, win: { pdf: bridge(dir, SAMPLE) }, summarize: async () => { throw new Error('model down'); } },
    {}
  );
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.via, 'extractive');
});

test('no Word and no Arabic OCR is a sentence, not empty notes', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await pdf.run(makeStep('pdf_notes', { path: p }), { workspace: dir, win: { pdf: bridge(dir, '', { fail: 'ocr_lang_unavailable' }) } }, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'ocr_lang_unavailable');
  assert.match(r.hint_ar, /OCR/);
  assert.strictEqual(fs.existsSync(path.join(dir, 'الفاتورة-ملاحظات.md')), false);
});

test('a PDF with no text in it fails with the reason, and writes nothing', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await pdf.run(makeStep('pdf_notes', { path: p }), { workspace: dir, win: { pdf: bridge(dir, '   ') } }, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'no_text_in_pdf');
  assert.strictEqual(fs.existsSync(path.join(dir, 'الفاتورة-ملاحظات.md')), false);
});

test('reading a PDF is small; writing over older notes needs a yes', () => {
  const dir = tmp();
  const p = makePdf(dir);
  assert.strictEqual(policy.classify(makeStep('pdf_notes', { path: p }), { workspace: dir }), 'low');
  assert.strictEqual(policy.classify(makeStep('pdf_notes', { path: p, prepared: { exists: true } }), { workspace: dir }), 'durable');
  assert.strictEqual(policy.scopeOf(makeStep('pdf_notes', { path: p })).kind, 'pdf_notes');
});

test('the card names the notes file before he approves', () => {
  const dir = tmp();
  const p = makePdf(dir);
  const c = describe.consequence(makeStep('pdf_notes', { path: p, prepared: { exists: false, out: path.join(dir, 'الفاتورة-ملاحظات.md') } }));
  assert.match(c.title_ar, /أعمل ملاحظات من الفاتورة\.pdf/);
  assert.match(c.lines_ar.join(' '), /الفاتورة-ملاحظات\.md/);
  assert.strictEqual(c.irreversible, false);

  const over = describe.consequence(makeStep('pdf_notes', { path: p, prepared: { exists: true, out: '/x/y.md' } }));
  assert.strictEqual(over.irreversible, true);
  assert.match(over.title_ar, /أكتب فوق/);
});

test('one Arabic line asks for notes on a PDF', () => {
  const plan = planner.planFromRules('هات ملاحظات من الفاتورة.pdf', {});
  assert.strictEqual(plan.steps[0].kind, 'pdf_notes');
  assert.strictEqual(plan.steps[0].path, 'الفاتورة.pdf');
  assert.deepStrictEqual(plan.needs, []);

  const noName = planner.planFromRules('لخص الـPDF ده', {});
  assert.deepStrictEqual(noName.needs, ['file']);
});

test('the executor hands back where the notes landed', async () => {
  const dir = tmp();
  const p = makePdf(dir);
  const r = await executors.run(makeStep('pdf_notes', { path: p }), { workspace: dir, win: { pdf: bridge(dir, SAMPLE) } }, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.data.text_via, 'word');
  assert.strictEqual(r.data.via, 'extractive');
  assert.ok(fs.existsSync(r.data.out));
});
