/* The notebook's store: the cases that decide whether a reload gives a student back their files.
 *
 * What this file can prove and what it cannot: it proves the string that goes into localStorage parses
 * back into the same documents with the same passage ids, that a full store keeps the newest and names
 * the rest instead of silently losing them, and that junk is an empty notebook rather than a crash. It
 * cannot prove a browser gives the value back - that is the panel's job, and it is photographed in the
 * proof rather than claimed here.
 *
 * Run: node tools/release/notebook-store-test.mjs
 */
import { KEY, BUDGET, parse, serialize, toDoc } from '../../lucid-web/notebook/store.mjs';
import { addDocument, emptyCorpus } from '../../lucid-web/notebook/corpus.mjs';

let ok = 0;
const bad = [];
function check(cond, label, detail) {
  if (cond) { ok++; console.log('ok    ' + label); }
  else { bad.push(label); console.log('FAIL  ' + label + (detail ? ' - ' + detail : '')); }
}

const A = { name: 'photosynthesis-lecture.txt', text: 'Photosynthesis is the process by which plants make food from light. '.repeat(20) };
const B = { name: 'cell-structure.pdf', text: 'The cell wall is outside the membrane. '.repeat(20), pages: [[0, 120], [120, 260]] };

/* 1. Round trip: what is stored is what comes back. */
const round = parse(serialize([A, B]).json);
check(round.length === 2 && round[0].name === A.name && round[1].name === B.name, 'two documents round trip by name', JSON.stringify(round.map((d) => d.name)));
/* Guarded access, not round[0].text: a case that throws on an empty store stops the file before it can
 * print its verdict, and a fixture that crashes is a fixture whose later cases never ran. The control in
 * CI turns the budget to 0, which is exactly the input that made this throw the first time. */
check((round[0] || {}).text === A.text && (round[1] || {}).text === B.text, 'the text round trips byte for byte');
check(JSON.stringify((round[1] || {}).pages) === JSON.stringify(B.pages), 'a PDF keeps its page map, so a restored citation can still name a page');

/* 2. Junk is an empty notebook, not a crash. */
check(parse('').length === 0, 'an empty value is an empty notebook');
check(parse('not json at all').length === 0, 'a value that is not JSON is an empty notebook');
check(parse('{"v":1}').length === 0, 'a document with no docs list is an empty notebook');
check(parse('[{"name":"x"}]').length === 0, 'an entry with no text is dropped, not restored as an empty file');

/* 3. A page map that is not the document's own is not kept: a page number that is wrong is worse than none. */
const bogus = parse(JSON.stringify({ v: 1, docs: [{ name: 'x.txt', text: 'words', pages: 'p1-p2' }] }));
check(bogus.length === 1 && !bogus[0].pages, 'a page map that is not a list of number pairs is not kept');

/* 4. A full store keeps the newest and names the rest. */
const big = (n, size) => ({ name: 'lecture-' + n + '.txt', text: 'x'.repeat(size) });
const many = [big(1, 400), big(2, 400), big(3, 400)];
/* Each entry costs its text, its name and about 40 characters of JSON around them, so 400 + 12 + 40 = 452
 * and 950 holds two of the three. The numbers are written out here rather than felt, because the first
 * version of this case asked for two out of three at a budget of 900 and was simply wrong about the cost. */
const trimmed = serialize(many, 950);
check(trimmed.kept.length === 2 && trimmed.kept.join(',') === 'lecture-2.txt,lecture-3.txt', 'the newest documents are the ones kept', trimmed.kept.join(','));
check(trimmed.dropped.join(',') === 'lecture-1.txt', 'the ones that did not fit are named rather than lost silently', trimmed.dropped.join(','));

/* 5. A single file bigger than the whole budget is refused and named - never truncated into a half document. */
const huge = serialize([{ name: 'whole-term.pdf', text: 'x'.repeat(2000) }], 500);
check(huge.kept.length === 0 && huge.dropped.join(',') === 'whole-term.pdf', 'a file larger than the budget is named, not cut in half', JSON.stringify(huge.dropped));
check(parse(huge.json).length === 0, 'and what is written for it is an empty notebook, not a partial file');

/* 6. The id a restored document gets is the id it had when it was added, so a citation written before the
 *    reload still resolves to the same passage after it. This is the property the whole feature rests on. */
const fresh = addDocument(emptyCorpus(), { id: A.name + ':' + A.text.length, name: A.name, text: A.text });
const restored = addDocument(emptyCorpus(), toDoc(parse(serialize([A]).json)[0]));
const freshIds = fresh.passages.map((p) => p.id).join(',');
const restoredIds = restored.passages.map((p) => p.id).join(',');
check(freshIds === restoredIds, 'a restored document has the same passage ids it had when it was added',
  'fresh=' + freshIds.slice(0, 60) + ' restored=' + restoredIds.slice(0, 60));

/* 7. The key and the budget are stated in one place, so the panel and this test cannot disagree. */
check(KEY === 'lucid.notebook.v1', 'the store key is the app-local key the panel reads', KEY);
check(BUDGET > 0 && BUDGET <= 2500000, 'the budget is inside what a browser will actually give one origin', String(BUDGET));

console.log(bad.length === 0
  ? `notebook-store-test: PASS (${ok} cases)`
  : `notebook-store-test: FAIL (${bad.length} of ${ok + bad.length} cases)`);
process.exit(bad.length === 0 ? 0 : 1);
