#!/usr/bin/env node
// Does the notebook answer only from the person's files, and does every answer carry the passage it came
// from? That is the whole feature, so it is what is tested - against two real documents, not fixtures
// written to pass.
//
// The documents are article text from Wikipedia (CC BY-SA 4.0, attributed in each file): one English, one
// Arabic with diacritics, because Arabic is the language this has to work in first.
//
//   node tools/release/notebook-grounding-test.mjs
//
// Exit 0 every case held, 1 one did not, 3 the modules or the documents could not be read.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const FIX = join(root, 'tests', 'fixtures', 'notebook');

let corpus, retrieve, verify;
try {
  corpus = await import(join(root, 'lucid-web', 'notebook', 'corpus.mjs'));
  retrieve = await import(join(root, 'lucid-web', 'notebook', 'retrieve.mjs'));
  verify = await import(join(root, 'lucid-web', 'notebook', 'verify.mjs'));
} catch (e) {
  console.log(`COULD-NOT-MEASURE the notebook modules did not load: ${e.message}`);
  process.exit(3);
}

let docs;
try {
  docs = [
    { id: 'photosynthesis', name: 'Photosynthesis (Wikipedia)', text: readFileSync(join(FIX, 'photosynthesis-en.txt'), 'utf8') },
    { id: 'cell', name: 'الخلية (ويكيبيديا)', text: readFileSync(join(FIX, 'cell-ar.txt'), 'utf8') },
  ];
} catch (e) {
  console.log(`COULD-NOT-MEASURE a real document is missing: ${e.message}`);
  process.exit(3);
}

let ok = 0, bad = 0;
const check = (cond, name, detail) => {
  if (cond) { ok++; console.log(`ok    ${name}`); }
  else { bad++; console.log(`FAIL  ${name}${detail ? '\n      ' + detail : ''}`); }
};

let C = corpus.emptyCorpus();
for (const d of docs) C = corpus.addDocument(C, d);

// 1. The corpus does not lose the document. Every passage's offsets are real, and together they cover
//    almost all of the source's non-space characters.
check(C.passages.length >= 8, 'the two documents cut into passages', `got ${C.passages.length}`);
let offsetsReal = true, covered = 0, total = 0;
for (const p of C.passages) {
  if (docs.find((d) => d.id === p.docId).text.slice(p.start, p.end) !== p.text) offsetsReal = false;
  covered += p.text.replace(/\s/g, '').length;
}
for (const d of docs) total += d.text.replace(/\s/g, '').length;
check(offsetsReal, 'every passage points at the exact characters it came from');
check(covered / total > 0.9, 'the passages cover the documents rather than sampling them', `covered ${(100 * covered / total).toFixed(1)}%`);

// 2. Arabic with diacritics retrieves the passage written without them.
const arQ = 'ما هي الخَلِيَّة وما معنى أنها وحدة بنيوية؟';
const arHits = retrieve.search(C, arQ);
check(arHits.length > 0 && arHits[0].passage.docId === 'cell',
  'a question in Arabic with diacritics finds the Arabic passage',
  arHits.length ? `top hit ${arHits[0].passage.id} in ${arHits[0].passage.docId}` : 'no hits at all');

// 3. An English question finds the passage that answers it, and the passage mentions the term.
const enQ = 'what pigment absorbs light in photosynthesis?';
const enHits = retrieve.search(C, enQ);
const enTop = enHits[0] && enHits[0].passage;
check(!!enTop && /chlorophyll/i.test(enTop.text), 'an English question retrieves the passage that answers it',
  enTop ? `top hit ${enTop.id}: ${enTop.text.slice(0, 90)}` : 'no hits');

// 4. A question the files cannot answer is refused rather than answered from the least-bad passage.
const off = retrieve.search(C, 'what is the capital of Peru and who founded it?');
const sup = retrieve.supported(off);
check(sup.ok === false, 'a question the files do not cover is refused', `supported() said ok=${sup.ok} on ${off.length} hits`);

// 5. The citation check, four ways.
const real = enTop || C.passages[0];
const other = C.passages.find((p) => p.docId !== real.docId) || C.passages[1];
const quoteFromReal = real.text.split(/(?<=[.!?])\s/)[0].slice(0, 120);

const good = verify.verifySentence({ text: 'The passage says ' + quoteFromReal, passage_ids: [real.id], quote: quoteFromReal }, C);
check(good.ok, 'a sentence quoting the passage it cites is kept');

const invented = verify.verifySentence({ text: 'Something with no source', passage_ids: ['photosynthesis#999'] }, C);
check(!invented.ok && invented.reason === 'citation-not-in-corpus', 'a citation that names no passage is dropped', invented.reason);

// The planted fault that matters: a REAL passage id attached to a sentence it does not support. A check
// that only asked "does this id exist" would pass this one.
const misattributed = verify.verifySentence({
  text: 'The mitochondria produce most of the ATP through oxidative phosphorylation in the inner membrane.',
  passage_ids: [real.id],
}, C);
check(!misattributed.ok && misattributed.reason === 'citation-does-not-support',
  'a real passage cited for a claim it does not support is dropped', `reason=${misattributed.reason} ratio=${misattributed.ratio}`);

const uncited = verify.verifySentence({ text: 'An uncited claim.' }, C);
check(!uncited.ok && uncited.reason === 'no-citation', 'a sentence with no citation is dropped');

// 6. A whole answer where every sentence fails is a refusal, not a shorter answer.
const allBad = verify.verifyAnswer({ sentences: [
  { text: 'The mitochondria produce most of the ATP.', passage_ids: [real.id] },
  { text: 'Invented sentence.', passage_ids: ['nope#1'] },
] }, C);
check(allBad.refused === true && allBad.kept.length === 0, 'an answer with nothing supported is refused', `kept=${allBad.kept.length} dropped=${allBad.dropped.length}`);

// 7. A mixed answer keeps only what is supported, and says why the rest went.
const mixed = verify.verifyAnswer({ sentences: [
  { text: 'The passage says ' + quoteFromReal, passage_ids: [real.id], quote: quoteFromReal },
  { text: 'The mitochondria produce most of the ATP.', passage_ids: [real.id] },
] }, C);
check(mixed.kept.length === 1 && mixed.dropped.length === 1 && !mixed.refused,
  'a mixed answer keeps the supported sentence and drops the other',
  `kept=${mixed.kept.length} dropped=${mixed.dropped.length}`);

// 8. The whole path with a model that is a stub, because the model is the untrusted part.
const answer = await import(join(root, 'lucid-web', 'notebook', 'answer.mjs'));
const stub = (reply) => { const calls = []; const fn = async (m) => { calls.push(m); return typeof reply === 'function' ? reply(m) : reply; }; fn.calls = calls; return fn; };
const json = (o) => JSON.stringify(o);

const goodSentence = { text: 'The passage says ' + quoteFromReal, passage_ids: [real.id], quote: quoteFromReal };
const lieSentence = { text: 'The mitochondria produce most of the ATP through oxidative phosphorylation.', passage_ids: [real.id] };

const m1 = stub(json({ sentences: [goodSentence, lieSentence] }));
const a1 = await answer.ask(C, 'what pigment absorbs light in photosynthesis?', m1);
check(!a1.refused && a1.sentences.length === 1 && a1.dropped.length === 1,
  'a model answer keeps the cited sentence and drops the one its citation does not support',
  `kept=${a1.sentences.length} dropped=${a1.dropped.length} refused=${a1.refused}`);

const m2 = stub('Photosynthesis happens in chloroplasts and that is the answer.');
const a2 = await answer.ask(C, 'what pigment absorbs light in photosynthesis?', m2);
check(a2.refused && a2.reason === 'unparseable' && !String(a2.answer || '').includes('chloroplasts'),
  'a reply that is not the JSON it was asked for is a refusal, never shown as prose', `reason=${a2.reason}`);

const notShown = C.passages.find((p) => p.docId === 'cell').id;
const m3 = stub(json({ sentences: [{ text: 'A claim citing a passage that was not retrieved.', passage_ids: [notShown] }] }));
const a3 = await answer.ask(C, 'what pigment absorbs light in photosynthesis?', m3);
check(a3.refused, 'a citation to a passage the answer was not shown is dropped, and alone it refuses the answer', `reason=${a3.reason}`);

const m4 = stub(json({ sentences: [goodSentence] }));
const a4 = await answer.ask(C, 'what is the capital of Peru and who founded it?', m4);
check(a4.refused && a4.reason === 'not-in-files' && m4.calls.length === 0,
  'a question the files do not cover never reaches the model at all',
  `reason=${a4.reason} model calls=${m4.calls.length}`);

// 9. Study material: every surviving point carries its passage; an uncited point is dropped, not shown.
const m5 = stub(json({ sections: [
  { heading: 'Light reactions', points: [goodSentence, { text: 'An uncited point.', passage_ids: [] }] },
  { heading: 'Invented', points: [{ text: 'The mitochondria produce most of the ATP.', passage_ids: [real.id] }] },
] }));
const s5 = await answer.study(C, 'notes', m5);
const allPoints = s5.items.flatMap((sec) => sec.points || []);
check(!s5.refused && allPoints.length === 1 && allPoints.every((p) => p.citations.length > 0),
  'notes keep only the points that carry a passage, and every surviving point has one',
  `sections=${s5.items.length} points=${allPoints.length} dropped=${s5.dropped.length}`);

const m6 = stub(json({ items: [goodSentence, lieSentence] }));
const s6 = await answer.study(C, 'review', m6);
check(!s6.refused && s6.items.length === 1 && s6.dropped.length === 1,
  'a review sheet drops the item whose citation does not support it',
  `items=${s6.items.length} dropped=${s6.dropped.length}`);

const m7 = stub(json({ sentences: [goodSentence] }));
const s7 = await answer.study(C, 'questions', m7);
check(!s7.refused && s7.items.length === 1 && s7.items[0].citations[0].doc.includes('Photosynthesis'),
  'a question item names the document it came from', JSON.stringify(s7.items[0] && s7.items[0].citations));

// 10. A PDF is read, and read as the words on the page.
//
// The two files are real: lecture-ar.pdf is a print-to-PDF of the Arabic Wikipedia article on
// photosynthesis, which draws its text right to left in visual order, and lecture-en.pdf is the same
// article's English text exported to PDF by LibreOffice, which draws it in reading order. The .truth.txt
// beside each one is poppler's pdftotext output for the same file, committed so the test needs no tool:
// the measure is how much of that ground truth the reader recovers.
const pdf = await import(join(root, 'lucid-web', 'notebook', 'pdf.mjs'));
const recallOf = (mine, truth) => {
  const norm = (s) => String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
  const have = new Set(norm(mine));
  const want = [...new Set(norm(truth))];
  const hit = want.filter((w) => have.has(w)).length;
  return { recall: want.length ? hit / want.length : 0, want: want.length };
};

for (const [file, floor] of [['lecture-en.pdf', 0.95], ['lecture-ar.pdf', 0.90]]) {
  let r;
  try {
    r = await pdf.pdfToText(readFileSync(join(FIX, file)));
  } catch (e) {
    check(false, `${file} is read without throwing`, e.message);
    continue;
  }
  check(r.verdict === 'ok', `${file} reads as text`, `verdict=${r.verdict} pages=${r.pages}`);
  const truth = readFileSync(join(FIX, file.replace(/\.pdf$/, '.truth.txt')), 'utf8');
  const { recall, want } = recallOf(r.text, truth);
  check(recall >= floor, `${file} recovers the words pdftotext finds`,
    `recall ${(100 * recall).toFixed(1)}% of ${want} words, floor ${(100 * floor)}%`);
}

// 11. The Arabic PDF is in reading order, not visual order, and its passages answer an Arabic question.
const arPdf = await pdf.pdfToText(readFileSync(join(FIX, 'lecture-ar.pdf')));
let CP = corpus.emptyCorpus();
CP = corpus.addDocument(CP, { id: 'ar-pdf', name: 'التمثيل الضوئي (PDF)', text: arPdf.text, pages: arPdf.pageRanges });
const arPdfQ = 'ما هي الورقة التي تعتبر الموقع الأولي لعملية التمثيل الضوئي؟';
const arPdfHits = retrieve.search(CP, arPdfQ);
check(arPdfHits.length > 0 && /التمثيل/.test(arPdfHits[0].passage.text),
  'a question in Arabic finds its passage inside the Arabic PDF',
  arPdfHits.length ? `top hit ${arPdfHits[0].passage.id}: ${arPdfHits[0].passage.text.slice(0, 80)}` : 'no hits');
check(/التمثيل الضوئي/.test(arPdf.text) && !/يئوضلا/.test(arPdf.text),
  'the Arabic PDF is turned back into reading order (a reversed word would be يئوضلا, not الضوئي)',
  arPdf.text.slice(0, 120));

// 11b. A citation out of a PDF can name the page a person would turn to.
const pdfPages = CP.passages.map((p) => corpus.pageOf(CP, p));
check(pdfPages.every((n) => n >= 1 && n <= arPdf.pages),
  'every passage from the PDF carries a page inside the document',
  `pages seen: ${[...new Set(pdfPages)].join(',')} of ${arPdf.pages}`);
check(pdfPages.every((n, i) => i === 0 || n >= pdfPages[i - 1]),
  'the pages of the passages do not go backwards through the document', pdfPages.join(','));
check(corpus.pageOf(CP, CP.passages[0]) === 1, 'the first passage is on the first page', `got ${corpus.pageOf(CP, CP.passages[0])}`);
check(corpus.pageOf(C, C.passages[0]) === null, 'a text file has no pages, and none is invented for it');

// 11c. A real word-processor export whose Arabic font carries no text map is refused, not half-read.
//
// This is the case that matters most, because it is what a real file looks like when it goes wrong: the
// same Arabic article exported by LibreOffice instead of printed by a browser. LibreOffice embedded the
// Arabic font with no ToUnicode map and no glyph names, so the bytes in the stream are glyph ids that
// nothing can map back. Poppler's own pdftotext on this file returns the title and then fragments and
// detached marks - it does not recover the words either. A reader that showed those fragments as passages
// would be handing a person citations of nothing.
const noMap = await pdf.pdfToText(readFileSync(join(FIX, 'ar-no-text-map.pdf')));
check(noMap.verdict === 'unreadable' && noMap.text === '',
  'a real Arabic export with no text map in its font is refused, not half-read',
  `verdict=${noMap.verdict} unknown=${noMap.unknownCodes}/${noMap.codes} codes`);

// 11d. The shape a typesetter's page takes: every word is a TJ array of pieces, and the word spaces are
//      kerning numbers rather than space characters. This is the case that a LaTeX paper exposed - the
//      arrays were dropped entirely, and once they were read the words came out glued together. The text
//      this file draws is known exactly, so it is compared character for character.
const TJDRAWN = 'The quick brown fox jumps over the lazy dog, and then it runs away into the wide open field beyond the old stone wall.';
const tjPdf = await pdf.pdfToText(readFileSync(join(FIX, 'tj-arrays.pdf')));
check(tjPdf.verdict === 'ok' && tjPdf.text === TJDRAWN,
  'a TJ array reads as words with the word spaces its kerning numbers stand for',
  `got ${JSON.stringify(String(tjPdf.text).slice(0, 90))}`);

// 11e. A short note is still a document. The bar for "no text" is a handful of letters, not a paragraph,
//      because a two-line note is exactly the kind of file this feature exists for.
const shortNote = await pdf.pdfToText(readFileSync(join(FIX, 'short-note.pdf')));
check(shortNote.verdict === 'ok' && /Cell wall/.test(shortNote.text),
  'a two-line note is read, not refused as having no text',
  `verdict=${shortNote.verdict} text=${JSON.stringify(String(shortNote.text).slice(0, 60))}`);

// 12. A page with no text is said to have no text, and a file that is not a PDF is said not to be one.
const scan = await pdf.pdfToText(readFileSync(join(FIX, 'scan-only.pdf')));
check(scan.verdict === 'no-text', 'a page that draws only a shape is no-text, not an empty corpus', `verdict=${scan.verdict}`);
const notPdf = await pdf.pdfToText(new TextEncoder().encode('just some words, not a pdf'));
check(notPdf.verdict === 'not-pdf', 'a file that is not a PDF is refused as not a PDF', `verdict=${notPdf.verdict}`);

// 13. The planted fault: text drawn as glyph codes through a font with no ToUnicode map. A reader that
//     indexed the bytes would return glyph ids as words; the verdict has to be unreadable.
const glyphs = await pdf.pdfToText(readFileSync(join(FIX, 'glyphs-no-map.pdf')));
check(glyphs.verdict === 'unreadable' && glyphs.text === '',
  'a PDF whose text cannot be decoded is unreadable and yields no text to cite',
  `verdict=${glyphs.verdict} chars=${(glyphs.rawText || '').length}`);

console.log(bad === 0
  ? `notebook-grounding-test: PASS (${ok} cases, ${C.passages.length} passages from ${C.docs.length} real documents, and ${CP.passages.length} passages from a PDF)`
  : `notebook-grounding-test: FAIL (${bad} of ${ok + bad} cases)`);
process.exit(bad === 0 ? 0 : 1);
