/* LUCID's Arabic register gate: the app's Arabic is Modern Standard Arabic, hand-written, and the
 * Egyptian dialect pack is a separate, deliberately labelled option. This fails if dialect leaks into
 * the fusha pack or into the strings baked into app.js, and it proves itself by planting a dialect
 * sentence first - a green run without that proves only that the regex compiles.
 *
 * The marker list is the fleet's (from the EON gate) and is deliberately short: words with an
 * ordinary fusha reading are left out on purpose. "حاجة" means "need", "بقى" means "remained",
 * "فيه" means "in it". Adding a marker needs that question answered first.
 *
 * Usage: node tools/arabic-register-gate.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/* How many files this read, beside how many it found. A checker that reports a pass without saying what
 * it looked at cannot be told apart from one pointed at an empty directory. */
const FILES = ['lucid-web/i18n/ar-SA.js', 'lucid-web/i18n/ar-EG.js', 'lucid-web/i18n-src.json', 'lucid-web/app.js'];
const unreadable = FILES.filter((f) => !fs.existsSync(path.join(root, f)));
if (unreadable.length) { console.error(`COULD-NOT-RUN: ${unreadable.length} of ${FILES.length} file(s) this gate reads are not here: ${unreadable.join(', ')}`); process.exit(3); }
console.log(`read ${FILES.length} file(s) of ${FILES.length}: ${FILES.join(', ')}`);
/* Two dialects, because one list could only see one. On 2026-12-21 the fusha pack carried "الحين" for
 * "now" beside three "الآن" in the same file and this gate passed it: the markers were all Egyptian.
 * The Gulf words follow the same discipline as the Egyptian ones - a word with an ordinary fusha
 * reading is left out on purpose. "أبي" is fusha for my father, "زين" is fusha for good, "عاد" is
 * fusha for returned, "كذا" is fusha for thus, and none of them is a marker. */
const EGYPTIAN = ['دلوقتي','دلوقت','عايز','عاوز','كده','اللي','بتاع','بتاعة','بتاعك','بتاعتك','خليك','لسه','أوي','اوي','ازاي','عشان','علشان','مفيش','برضه','معاك','ليك','هتعمل','هتكون','هيحصل','بتشتغل','امتى','إمتى','جوه','بره','شوية','كتير','خالص','مش','عندك','منين','هيكون'];
const GULF = ['الحين','هسه','هسع','أبغى','تبغى','تبي','وش','شنو','شلون','وشلون','يمدي','ما يمدي','وايد','حيل','مو'];
const MARKERS = EGYPTIAN.concat(GULF);
const B = '[\\s،؛:.!؟()"\'–—\\-]';
const DIALECT = new RegExp('(^|' + B + ')(' + MARKERS.join('|') + ')(?=$|' + B + ')');

/* Every Arabic string in the bundle: quoted and template literals that contain Arabic letters, read by
 * a scanner that knows what a comment is. A regex over quotes does not: it runs from an apostrophe in a
 * comment to the next apostrophe anywhere below it. Measured 2026-12-21 - that turned one comment block
 * into a "dialect literal" and put a count of four in front of three real hits, which is how a red gate
 * teaches the wrong lesson. Template literals are read too, because Arabic in a backtick string is as
 * visible on the screen as Arabic in a quote and the old pattern could not see one at all. */
export function arabicLiterals(src) {
  const AR = /[\u0600-\u06FF]/;
  const out = []; let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) break; i = e + 2; continue; }
    if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i + 2); if (e < 0) break; i = e; continue; }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; let j = i + 1; let buf = '';
      while (j < n) {
        const d = src[j];
        if (d === '\\') { buf += d + (src[j + 1] || ''); j += 2; continue; }
        if (d === q) break;
        /* A newline ends an unterminated quote. A template literal may span lines, so only it may. */
        if (d === '\n' && q !== '`') break;
        buf += d; j += 1;
      }
      if (AR.test(buf)) out.push(buf);
      i = j + 1; continue;
    }
    i += 1;
  }
  return [...new Set(out)];
}
export function dialectHits(strings) {
  return strings.filter(s => DIALECT.test(s));
}

const KEYS = JSON.parse(fs.readFileSync(path.join(root, 'lucid-web/i18n-src.json'), 'utf8')).keys;

function readPack(file, code) {
  const w = {};
  new Function('window', fs.readFileSync(file, 'utf8'))(w);
  const t = (w.LUCIDTR || {})[code];
  if (!t) throw new Error(`${file} does not export LUCIDTR['${code}']`);
  return t;
}

const fails = [];
const fusha = readPack(path.join(root, 'lucid-web/i18n/ar-SA.js'), 'ar-SA');
const fushaValues = Object.values(fusha);
if (fushaValues.length < KEYS.length) fails.push(`the fusha pack carries ${fushaValues.length} values - expected ${KEYS.length}`);
const missing = KEYS.filter(k => !(k in fusha));
if (missing.length) fails.push(`the fusha pack is missing ${missing.length} key(s), first: ${missing[0]}`);

const bundle = fs.readFileSync(path.join(root, 'lucid-web/app.js'), 'utf8');
const inline = arabicLiterals(bundle);
/* A count floor was the wrong control: it was set when app.js held ~160 literals and it fires on
   success, not on failure. A sentinel is a real control - a string that must be in this file, so a
   scanner pointed at the wrong file cannot pass by finding nothing wrong with nothing. */
const SENTINEL = 'العربية'; /* deliberately kept: a language name stays in its own script */
if (!inline.includes(SENTINEL)) fails.push(`the scanner did not find the sentinel ${SENTINEL} in app.js - it is looking at the wrong file`);
if (!inline.length) fails.push('no Arabic literals found in app.js at all - the scanner is looking at the wrong file');

/* the planted control: the dialect pack is real Egyptian Arabic, so the same scanner must reject it */
const dialect = Object.values(readPack(path.join(root, 'lucid-web/i18n/ar-EG.js'), 'ar-EG'));
const planted = path.join(os.tmpdir(), 'lucid-register-planted.json');
fs.writeFileSync(planted, JSON.stringify(['معلش، رسم الصور مشغول دلوقتي. جرّب تاني بعد شوية.']));
const control = dialectHits(JSON.parse(fs.readFileSync(planted, 'utf8')));
fs.unlinkSync(planted);
if (!control.length) fails.push('the planted dialect sentence was NOT flagged - the scanner is broken, not the pack clean');

/* The scanner's own control, on a source built to have exactly the three things that broke it: a comment
 * that talks about dialect, an Egyptian sentence, and a Gulf sentence in a template literal. A scanner
 * that reads the comment gives three literals; one that skips template literals gives one. */
const PLANT = [
  '/* a note that says دلوقتي and الحين and must not be read as a string */',
  "const a = 'معلش، جرّب تاني بعد شوية.';",
  'const b = `الحين نكمل`;',
].join('\n');
const plantLits = arabicLiterals(PLANT);
if (plantLits.length !== 2) fails.push(`the scanner read ${plantLits.length} literal(s) from a planted source with exactly 2 - it read a comment as code, or skipped a template literal`);
const plantHits = dialectHits(plantLits);
if (plantHits.length !== 2) fails.push(`the planted Egyptian and Gulf sentences produced ${plantHits.length} hit(s), expected 2 - one of the dialects is invisible to the marker list`);

const dialectInPack = dialectHits(dialect);
console.log(`control: planted dialect sentence flagged ${control.length ? 'yes' : 'NO'}; scanner read ${plantLits.length}/2 literals and ${plantHits.length}/2 dialects from a source that also carries a comment`);
console.log(`dialect pack ar-EG: ${dialectInPack.length} of ${dialect.length} values carry a dialect marker (expected: many)`);
const fushaHits = dialectHits(fushaValues);
console.log(`fusha pack ar-SA: ${fushaHits.length} dialect value(s)` + (fushaHits.length ? ', first: ' + fushaHits[0] : ''));
/* ONE LITERAL IS DIALECT ON PURPOSE, and it is named rather than filtered quietly. VOICE_LINE is Lucid
   speaking: his instruction on 2026-12-10 was that the voice talk to him the way a person talks to him -
   Egyptian, not fusha. A gate that cannot tell "the interface describing itself" from "the app speaking as
   him" would make the app talk in the one register he asked it not to, and a silent exemption would hide
   the next real one. So this prints what it allowed, on every run. */
const SPEAKS_AS_HIM = /^أنا لوسيد\. قولي عايز تعمل ايه وأنا أعمله معاك\.$/;
const inlineDialect = dialectHits(inline);
const allowed = inlineDialect.filter(s => SPEAKS_AS_HIM.test(s));
const inlineHits = inlineDialect.filter(s => !SPEAKS_AS_HIM.test(s));
console.log(`app.js inline Arabic: ${inline.length} literals, ${inlineHits.length} dialect` + (inlineHits.length ? ', first: ' + inlineHits[0] : ''));
if (allowed.length) console.log(`allowed by name: ${allowed.length} literal where Lucid speaks in his dialect (VOICE_LINE - his instruction that the voice talk the way people talk to him)`);
if (fushaHits.length) fails.push(`the fusha pack has ${fushaHits.length} dialect value(s), first: ${fushaHits[0]}`);
if (inlineHits.length) fails.push(`app.js carries ${inlineHits.length} dialect literal(s) that no pack can override, first: ${inlineHits[0]}`);
if (fails.length) { for (const f of fails) console.log('FAIL ' + f); process.exit(1); }
console.log('PASS: fusha pack and app.js are free of dialect markers, and the scanner was proven on a planted sentence');
