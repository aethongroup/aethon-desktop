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

console.log(bad === 0
  ? `notebook-grounding-test: PASS (${ok} cases, ${C.passages.length} passages from ${C.docs.length} real documents)`
  : `notebook-grounding-test: FAIL (${bad} of ${ok + bad} cases)`);
process.exit(bad === 0 ? 0 : 1);
