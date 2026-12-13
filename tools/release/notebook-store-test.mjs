/* The notebook's store: the cases that decide whether a reload gives a student back their files.
 *
 * What this file can prove and what it cannot: it proves the string that goes into localStorage parses
 * back into the same documents with the same passage ids, that a full store keeps the newest and names
 * the rest instead of silently losing them, and that junk is an empty notebook rather than a crash. It
 * cannot prove a browser gives the value back - that is the panel's job, and it is photographed in the
 * proof rather than claimed here.
 *
 * Run: node tools/release/notebook-store-test.mjs
 *
 * A note on the CI control beside this suite, because it taught something worth keeping. The control makes
 * one mutation - the cap to 0 - and requires this file to print its FAIL verdict. Its first version patched
 * the fixed BUDGET line, and when the budget became computed at write time that line stopped existing: the
 * sed matched nothing, the suite passed, and the step went red with "the budget was not changed, so this
 * control measured nothing". A control that silently measures nothing is the third state in its purest
 * form - not green, not red, just absent - and the only reason it was noticed is that the step treats
 * "nothing changed" as a failure. Any mutation a control makes has to be checked for having happened, and
 * the thing it requires afterwards has to be the suite's own verdict rather than an exit code, because a
 * crash also exits non-zero without any case having seen anything.
 */
import { KEY, BUDGET, HARD_CAP, RESERVE, QUOTA_CHARS, parse, serialize, toDoc, budgetFor, save } from '../../lucid-web/notebook/store.mjs';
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

/* 7. The share the notebook may take is what is left in the origin, not a number that assumes it is alone. */
check(budgetFor(0) === HARD_CAP, 'with nothing else stored the notebook gets its hard cap', String(budgetFor(0)));
check(budgetFor(0) < QUOTA_CHARS / 2, 'the hard cap is under half the origin, so the app keeps room to write', String(budgetFor(0)));
check(budgetFor(QUOTA_CHARS - RESERVE - 400000) === 400000, 'other keys take the notebook\'s share down by what they hold', String(budgetFor(QUOTA_CHARS - RESERVE - 400000)));
check(budgetFor(QUOTA_CHARS) === 0, 'an origin already full leaves the notebook nothing rather than a negative budget', String(budgetFor(QUOTA_CHARS)));
check(budgetFor(0, 1000, 200) === 800, 'the arithmetic is quota minus other minus reserve, stated out loud', String(budgetFor(0, 1000, 200)));

/* 8. A writer that refuses (QuotaExceededError) must not end in a store that deleted the person's files. */
const many2 = [big(1, 3000), big(2, 3000), big(3, 3000)];
let writes = [];
/* One refusal, then it accepts. The first attempt at a budget of 10000 holds all three files and is
 * refused; halving to 5000 holds one, which lands. (Two refusals would halve again to 2500, where nothing
 * fits and the store is correctly left alone - that is the next case, not this one.) */
const stubborn = (json) => { writes.push(json.length); if (writes.length < 2) throw new Error('QuotaExceededError'); };
const retried = save(many2, stubborn, { otherChars: 0, quotaChars: 10000, reserve: 0, cap: 10000 });
check(retried.written && retried.attempts === 2, 'a writer that refuses once still lands, on a smaller budget', `attempts=${retried.attempts}`);
check(retried.kept.length >= 1 && retried.dropped.length >= 1, 'and it keeps what fits, naming the rest', JSON.stringify(retried));
const dead = (json) => { throw new Error('QuotaExceededError'); };
const failed = save(many2, dead, { otherChars: 0, quotaChars: 10000, reserve: 0, cap: 10000 });
check(failed.written === false, 'a writer that always refuses is reported as not written');
check(failed.dropped.length === 3, 'and every file is named as not kept, rather than the store being emptied', JSON.stringify(failed.dropped));
const zero = save(many2, dead, { otherChars: QUOTA_CHARS });
check(zero.written === false && zero.budget === 0, 'a full origin writes nothing at all, so what was there survives', JSON.stringify({ written: zero.written, budget: zero.budget }));
let emptyWrites = 0;
const emptyOverFull = save(many2, () => { emptyWrites++; }, { otherChars: QUOTA_CHARS });
check(emptyOverFull.written === false && emptyWrites === 0, 'and it does not write an empty store over the full one', `writes=${emptyWrites}`);

/* 9. The key and the budget are stated in one place, so the panel and this test cannot disagree. */
check(KEY === 'lucid.notebook.v1', 'the store key is the app-local key the panel reads', KEY);
check(BUDGET > 0 && BUDGET <= 2500000, 'the budget is inside what a browser will actually give one origin', String(BUDGET));

console.log(bad.length === 0
  ? `notebook-store-test: PASS (${ok} cases)`
  : `notebook-store-test: FAIL (${bad.length} of ${ok + bad.length} cases)`);
process.exit(bad.length === 0 ? 0 : 1);
