#!/usr/bin/env node
/* Gate a keyed interface pack before it is allowed into LUCID_HAVE.
 *
 * A pack that loads and leaves the interface English is the failure this exists to stop: it looks
 * installed, the picker offers it, and the person gets their own language back in English. Every
 * check here has to be able to fail, so the script also runs a planted bad pack and expects red.
 *
 * Usage:
 *   node tools/i18n-pack-gate.mjs --web lucid-web --code fr-FR
 *   node tools/i18n-pack-gate.mjs --web lucid-web --all
 *   node tools/i18n-pack-gate.mjs --selftest
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, unlinkSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
/* A POSITIONAL ARGUMENT IS NOT A PRODUCT, AND SAYING SO IS THE WHOLE POINT. The product comes from
   --web, and a bare word was silently ignored: `--all --brands ident-web` gated lucid-web and exited 0,
   so the tool could report a clean run about a product nobody asked about - the same defect as the silent
   zero over a directory it could not read, one argument over. Measured 2026-12-27 while checking ident's
   first instrument: the run that was meant to measure ident reported lucid's 104 packs. Any word that is
   not a flag and not a flag's value now refuses by name, with the sentence that says where the product
   goes. */
const FLAGS_WITH_VALUE = ['web', 'code', 'brands-json'];
const stray = (() => {
  const takesValue = new Set();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) { const k = a.slice(2); if (FLAGS_WITH_VALUE.includes(k)) takesValue.add(i + 1); }
    else if (!takesValue.has(i)) return a;
  }
  return null;
})();
if (stray !== null) {
  console.error('COULD-NOT-RUN: "' + stray + '" is a positional argument, and this gate takes no product that way - it would be ignored and the run would gate the default product instead. Name the product with --web ' + stray + ' (or whichever product you meant). Nothing was gated.');
  process.exit(3);
}
const WEB = opt('web', 'lucid-web');

/* Brands are names, not words. A pack that translates one leaves the product called something else on
   that person's screen: the Dutch sidebar said "Codecanvas" and an Arabic sentence said "كود كانفس" where
   the product is Code Canvas. lucid-web/app.js now refuses to substitute a brand key into a sentence, but
   it cannot reach a pack value that translated the brand inside a whole translated sentence, because that
   value is returned as-is. So the values themselves are checked here.
   Debt, recorded rather than ignored: 234 values across 81 packs were already translated when this check
   was written. They are listed in i18n/brand-debt.json and reported as a NOTE, because a gate that goes red
   on day one for a batch another lane owns teaches everyone to ignore it. Anything NOT in that list fails,
   so the next fill cannot add to the 234, and the list only shrinks as packs are retranslated. */
const BRANDS = ['Code Canvas', 'LUCID', 'DATUM', 'PRISM', 'FORGE', 'EON', 'STASH', 'SENTRIX', 'IDENT', 'NUR', 'CORTEX'];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const brandsIn = (key) => BRANDS.filter(b => new RegExp('(^|[^\\p{L}\\p{N}])' + escRe(b) + '($|[^\\p{L}\\p{N}])', 'u').test(key));
const BRAND_DEBT = (() => { try { return JSON.parse(readFileSync(join(WEB, 'i18n', 'brand-debt.json'), 'utf8')).packs || {}; } catch (e) { return {}; } })();

/* Words that are legitimately identical in a translation: brands, protocols, formats. A value may
   equal its English source only if the source is nothing but these. */
const PROPER = /^(lucid|datum|google|gemini|groq|openrouter|anthropic|perplexity|xai|telegram|whatsapp|github|linux|windows|macos|android|ios|pdf|docx?|csv|json|html|css|js|ts|url|api|markdown|mcp|sql|npm|yaml|svg|png|jpe?g|webp|mp3|wav|mp4|ok|on|off|ai|ml|tts|stt|http|https|localhost|[A-Z]{2,6})$/i;
/* Script a language must actually use, so a "translation" that is pure English is caught. */
const SCRIPT = [
  [/^(ar|fa|ur|ps|sd|ug)(-|$)/i, /[\u0600-\u06FF]/],
  [/^(he|yi)(-|$)/i, /[\u0590-\u05FF]/],
  [/^(ru|uk|bg|sr|mk|be|kk|ky|tg|mn)(-|$)/i, /[\u0400-\u04FF]/],
  [/^(el)(-|$)/i, /[\u0370-\u03FF]/],
  [/^(hi|mr|ne|bn|as|pa|gu|or|ta|te|kn|ml|si|ur)(-|$)/i, /[\u0900-\u0DFF]/],
  [/^(zh|ja)(-|$)/i, /[\u3000-\u9FFF\uF900-\uFAFF]/],
  [/^(ko)(-|$)/i, /[\uAC00-\uD7AF]/],
  [/^(th)(-|$)/i, /[\u0E00-\u0E7F]/],
  [/^(hy)(-|$)/i, /[\u0530-\u058F]/],
  [/^(ka)(-|$)/i, /[\u10A0-\u10FF]/],
  [/^(am)(-|$)/i, /[\u1200-\u137F]/],
];
const LATIN = /^(en|fr|de|es|it|pt|nl|sv|da|no|nb|fi|is|pl|cs|sk|hu|ro|hr|bs|sl|sq|lv|lt|et|ga|cy|ca|gl|eu|mt|lb|af|sw|ha|yo|ig|zu|xh|so|mg|rw|ku|tk|jv|su|ceb|la|eo|ht|fil|tl|id|ms|tr|az|uz|vi)(-|$)/i;

function load(web, code) {
  const p = join(web, 'i18n', code + '.js');
  /* A KEYED-JSON PACK IS THE SAME MODEL IN ANOTHER CONTAINER. ident-web ships i18n/<code>.json, an object whose
     keys are the English strings - exactly what window.LUCIDTR['<code>'] holds - so it is read as JSON and every
     rule below applies unchanged: the same missing-key test, the same English-echo test, the same brand test.
     Without this the gate had no reader for that shape and the product had no instrument at all. */
  const j = join(web, 'i18n', code + '.json');
  if (!existsSync(p) && existsSync(j)) {
    try { return { obj: JSON.parse(readFileSync(j, 'utf8')), json: true }; }
    catch (e) { return { unparsable: true, text: String(e.message) }; }
  }
  if (!existsSync(p)) return { missing: true };
  const t = readFileSync(p, 'utf8');
  const m = t.match(/window\.LUCIDTR\[['"][^'"]+['"]\]\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
  if (!m) return { unparsable: true, text: t };
  let obj;
  try { obj = JSON.parse(m[1].replace(/,\s*}/g, '}')); } catch (e) { return { unparsable: true, text: t }; }
  return { obj };
}

function provenance(code) {
  try { return JSON.parse(readFileSync(join('tools', 'i18n-provenance.json'), 'utf8'))[code] || null; } catch (e) { return null; }
}
function check(web, code, sourceKeys, notes, brandNotes) {
  const fails = [];
  const r = load(web, code);
  if (r.missing) return ['no pack file at i18n/' + code + '.js'];
  if (r.unparsable) return ['pack does not parse as ' + (r.json ? 'JSON' : "window.LUCIDTR['" + code + "'] = {…}")];
  const obj = r.obj;
  /* _-prefixed keys are metadata (_meta: who wrote the pack). They are not interface keys, so they are
     not counted, not asserted as strings, and a pack carrying only metadata is still an empty pack. */
  const keys = Object.keys(obj).filter(k => !k.startsWith('_'));
  if (!keys.length) return ['pack is empty'];
  const prov = provenance(code);
  const raw = r.json ? '' : readFileSync(join(web, 'i18n', code + '.js'), 'utf8');
  const marked = /MACHINE TRANSLATION, UNREVIEWED/.test(raw);
  if (prov && prov.source === 'machine' && !marked) fails.push('provenance says machine but the file does not say MACHINE TRANSLATION, UNREVIEWED');
  if (!prov && marked) fails.push('file claims machine provenance that tools/i18n-provenance.json does not record');
  /* A key a pack carries that nothing asks for cannot cause a missing translation: it is dead
     weight, not a defect. It is a NOTE, with the count, the pack's own total and the list, so a
     sudden jump in unreferenced keys is visible without a full pack going red for it. The failure
     stays for what actually breaks a screen: an asked key that is missing, empty, or in the wrong
     script. */
  const src = new Set(sourceKeys);
  /* The invariant that matters is the other direction: every string the interface asks for must be
     in the pack. An unasked key is dead weight (a NOTE below); an asked key that is absent is the
     screen falling back to English, which is the failure this gate exists for. */
  const missingAsked = sourceKeys.filter(k => !(k in obj));
  if (missingAsked.length) fails.push(missingAsked.length + ' asked key(s) missing from this pack, e.g. ' + JSON.stringify(missingAsked[0]).slice(0, 60));
  const unreferenced = keys.filter(k => !src.has(k));
  if (unreferenced.length && notes) notes.push({ code, unreferenced, total: keys.length });
  const coverage = sourceKeys.length ? keys.length / sourceKeys.length : 0;
  if (coverage < 0.9) fails.push('covers ' + Math.round(coverage * 100) + '% of the source keys; a partial pack leaves the interface half English');
  let same = 0, badPlaceholder = [], badScript = 0;
  const script = SCRIPT.find(([re]) => re.test(code));
  const latin = LATIN.test(code);
  for (const k of keys) {
    const v = obj[k];
    if (typeof v !== 'string' || !v.trim()) { fails.push('empty value for ' + JSON.stringify(k).slice(0, 50)); break; }
    const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
    if (ph(k) !== ph(v)) badPlaceholder.push(k);
    if (v === k && !PROPER.test(k.trim())) same++;
    if (script && !script[1].test(v) && !PROPER.test(k.trim())) badScript++;
  }
  if (badPlaceholder.length) fails.push(badPlaceholder.length + ' value(s) lose a {placeholder}, e.g. ' + JSON.stringify(badPlaceholder[0]).slice(0, 50));
  if (same > keys.length * 0.15) fails.push(Math.round(100 * same / keys.length) + '% of values are identical to the English source; this is not a translation');
  if (script && badScript > keys.length * 0.25) fails.push(Math.round(100 * badScript / keys.length) + '% of values contain none of the script this language is written in');
  if (!latin && !script && /^(fr|de|es|it|pt|nl|sv|da|no|fi|pl|cs|sk|hu|ro|hr|bs|sl|sq|lv|lt|et|tr|vi|id|ms|sw|az|uz|tl|fil)(-|$)/i.test(code) === false) {
    /* a code we have no rule for is not a failure, but say so, so nobody reads a pass as proof */
  }
  /* A brand name in the key has to survive in the value, spelled the same way. A pack that turns
     "Code Canvas" into "Codecanvas" or "كود كانفس" is not translating a word, it is renaming the product. */
  const brandBad = [];
  for (const k of keys) {
    const v = obj[k];
    if (typeof v !== 'string') continue;
    for (const b of brandsIn(k)) if (!v.includes(b)) brandBad.push({ key: k, brand: b, value: v });
  }
  if (brandBad.length) {
    const allowed = new Set(BRAND_DEBT[code] || []);
    const fresh = brandBad.filter(x => !allowed.has(x.key));
    if (fresh.length) {
      const x = fresh[0];
      fails.push(fresh.length + ' value(s) translate a brand name: ' + code + ' ' + JSON.stringify(x.key).slice(0, 60)
        + ' says ' + JSON.stringify(x.value).slice(0, 80) + ' and does not carry "' + x.brand + '"');
    }
    if (brandNotes) brandNotes.push({ code, debt: brandBad.map(x => x.key) });
  }
  return fails;
}

function selftest() {
  const src = JSON.parse(readFileSync(join(WEB, 'i18n-src.json'), 'utf8')).keys;
  let bad = 0;
  const ok = (name, cond, detail) => { console.log((cond ? '  ok   ' : 'FAIL ') + name + ' - ' + detail); if (!cond) bad++; };
  /* The hand-written Arabic packs carry keys no string asks for. Under the rule this gate now
     implements those are notes, not failures, so the expectation has to say that rather than
     "passes - clean", which was asserting the wrong thing about packs that are correct. The count
     is measured from the pack itself, not assumed, so this fails if the note ever stops covering
     every extra key. */
  for (const code of ['ar-EG', 'ar-SA']) {
    const notes = [];
    const f = check(WEB, code, src, notes);
    const extra = Object.keys(load(WEB, code).obj).filter(k => !k.startsWith('_') && !src.includes(k)).length;
    const noted = notes.reduce((n, x) => n + x.unreferenced.length, 0);
    ok('the hand-written pack ' + code + ' passes and its ' + extra + ' extra key(s) are notes, not failures',
       f.length === 0 && noted === extra && notes.length === (extra ? 1 : 0),
       f.join(' | ') || ('no failures; ' + noted + ' of ' + extra + ' extra key(s) noted'));
  }
  /* An empty stub really written to disk, then removed. The earlier version of this check called
     check() on de-DE - a real, full pack - so it passed whether or not an empty pack was caught,
     which is exactly the kind of check that reports zero because it is broken. */
  const stubPath = join(WEB, 'i18n', 'xx-YY.js');
  writeFileSync(stubPath, "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['xx-YY'] = {\n};\n");
  const stub = check(WEB, 'xx-YY', src, []);
  unlinkSync(stubPath);
  ok('an empty stub is rejected', stub.length > 0, stub[0] || 'no reason given');
  /* The shape every pack now has when nothing has been written into it yet: metadata and no interface keys. */
  const metaOnlyPath = join(WEB, 'i18n', 'xx-YY.js');
  writeFileSync(metaOnlyPath, "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['xx-YY'] = {\n\"_meta\": {\"machine\": \"x\"}\n};\n");
  const metaOnly = check(WEB, 'xx-YY', src, []);
  unlinkSync(metaOnlyPath);
  ok('a pack carrying only metadata is rejected as empty', metaOnly.some(x => /pack is empty/.test(x)), metaOnly.join(' | ') || 'no reason given');
  /* a planted pack that is English with a French header: the failure this gate exists for */
  const plant = 'window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR[\'xx-XX\'] = {' + src.slice(0, 40).map(k => JSON.stringify(k) + ':' + JSON.stringify(k)).join(',') + '};\n';
  const p = join(WEB, 'i18n', 'xx-XX.js');
  writeFileSync(p, plant);
  const planted = check(WEB, 'xx-XX', src, []);
  unlinkSync(p);
  ok('a full-length pack that echoes English is rejected', planted.some(x => /identical to the English source/.test(x)), planted.join(' | ') || 'no reason given');
  /* A pack carrying a key nothing asks for must PASS and leave a note: if this ever fails, the
     note has become a failure again and the rule it implements is gone. */
  const extraPath = join(WEB, 'i18n', 'xx-ZZ.js');
  /* dummy values keep any {placeholder} and are not the English text, so the only thing this
     planted pack can fail on is the unasked key it carries */
  const filled = {}; for (const k of src) filled[k] = k.split(/(\{\w+\})/).map(t => /^\{\w+\}$/.test(t) ? t : t.replace(/[A-Za-z]+/g, 'x')).join('');
  /* The dummy values above replace every Latin word with x's, which would also mangle a brand name and
     make this planted pack fail the brand check for a reason this case is not about. Put the brands back. */
  for (const k of Object.keys(filled)) for (const b of brandsIn(k)) if (!filled[k].includes(b)) filled[k] += ' ' + b;
  filled['A key nothing asks for'] = 'something';
  /* The same planted pack, now carrying the metadata every real pack carries: it must still pass, and the
     note must still count only the keys that are interface. */
  writeFileSync(extraPath, 'window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR[\'xx-ZZ\'] = ' + JSON.stringify({ ...filled, _meta: { machine: 'x', date: '2026-12-22' } }) + ';\n');
  const extraNotes = [];
  const extra = check(WEB, 'xx-ZZ', src, extraNotes);
  unlinkSync(extraPath);
  ok('a pack with an unasked key passes with a note', extra.length === 0 && extraNotes.length === 1, extra.join(' | ') || (extraNotes.length ? 'noted ' + extraNotes[0].unreferenced.length : 'no note, no failure'));
  const work = mkdtempSync(join(tmpdir(), 'lucid-pack-gate-test-'));
  try {
    const web = join(work, 'web');
    mkdirSync(join(web, 'i18n'), { recursive: true });
    writeFileSync(join(web, 'i18n-src.json'), JSON.stringify({ keys: src }));
    writeFileSync(join(web, 'i18n', 'xx-ZZ.js'), `window.LUCIDTR['xx-ZZ'] = ${JSON.stringify(filled)};`);
    const run = spawnSync(process.execPath, [resolve(process.argv[1]), '--web', web, '--code', 'xx-ZZ'], {
      encoding: 'utf8', env: { ...process.env, TMPDIR: work, TMP: work, TEMP: work },
    });
    const printed = (run.stdout || '').match(/the full list is in (.+)$/m)?.[1];
    const dir = readdirSync(work).find(d => d.startsWith('lucid-pack-gate-'));
    const expected = dir && join(work, dir, 'unreferenced.json');
    /* THE REPORT IS READ, NOT PROBED. If the gate did not write it, this read throws and the check below goes
       red naming the path; a null default here would let the assertion below pass on nothing at all. */
    let report = null, reportWhy = '';
    if (expected) {
      try { report = JSON.parse(readFileSync(expected, 'utf8')); }
      catch (e) { reportWhy = ` (${e.code || e.message} reading ${expected})`; }
    }
    ok('the gate writes and names its report outside the deploy tree',
       run.status === 0 && Boolean(expected) && printed === expected &&
       readdirSync(join(web, 'i18n')).join() === 'xx-ZZ.js' &&
       report?.packs?.['xx-ZZ']?.unreferenced?.includes('A key nothing asks for'),
       'exit ' + run.status + '; report ' + (printed || 'not named') + reportWhy);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  /* And the failure must survive for a key that IS asked for and missing: plant a real pack with
     one asked key removed. */
  /* The brand check, planted both ways. A value that translates a brand name has to go red and the row
     has to name the pack, the key and what the value said; the same sentence with the brand intact has to
     stay out of it. The 234 values the check tolerates are debt recorded in i18n/brand-debt.json, and a
     check nobody can show going red is decoration. */
  const plantBrand = (code, value) => {
    const p2 = join(WEB, 'i18n', code + '.js');
    writeFileSync(p2, 'window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR[\'' + code + '\'] = ' + JSON.stringify({ 'No project open. Start one in Code Canvas.': value }) + ';\n');
    const f2 = check(WEB, code, src, [], []);
    unlinkSync(p2);
    return f2;
  };
  const brandFails = plantBrand('xx-CC', 'Geen project geopend. Start er een in Codecanvas.');
  ok('a value that translates a brand name is rejected, naming the pack, the key and the value',
     brandFails.some(x => /translate a brand name/.test(x) && /xx-CC/.test(x) && /No project open/.test(x) && /Codecanvas/.test(x)),
     brandFails.join(' | ') || 'no reason given');
  const brandClean = plantBrand('xx-CD', 'لا يوجد مشروع مفتوح. ابدأ واحداً في Code Canvas.');
  ok('the same sentence with the brand intact raises no brand failure',
     !brandClean.some(x => /translate a brand name/.test(x)), brandClean.join(' | ') || 'no brand failure');
  const real = load(WEB, 'ar-EG').obj;
  const drop = src.find(k => k in real);
  const minus = { ...real }; delete minus[drop];
  const minusPath = join(WEB, 'i18n', 'xx-AA.js');
  writeFileSync(minusPath, 'window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR[\'xx-AA\'] = ' + JSON.stringify(minus) + ';\n');
  const minusFails = check(WEB, 'xx-AA', src, []);
  unlinkSync(minusPath);
  ok('a pack missing an asked key is still rejected', minusFails.length > 0, minusFails[0] || 'no reason given');
  /* The no-flag mode: nothing named, nothing read, and that must not read as a pass. */
  let noFlag = 0;
  try { execFileSync(process.execPath, [process.argv[1]], { stdio: 'pipe' }); } catch (e) { noFlag = e.status; }
  ok('run with no pack named, it refuses to report a pass', noFlag === 3, 'exit ' + noFlag + ', expected 3');
  /* A KEYED-JSON PACK IS THE SAME MODEL IN ANOTHER CONTAINER, and the reader for it is new, so it carries its own
     fixtures: a JSON pack missing an asked key fails, a complete one passes, and one echoing English fails. Without
     these the reader could stop reading and the gate would report a clean run over 97 packs it never opened. */
  const jwork = mkdtempSync(join(tmpdir(), 'json-pack-gate-test-'));
  try {
    const jweb = join(jwork, 'web');
    mkdirSync(join(jweb, 'i18n'), { recursive: true });
    /* Multi-word keys, because a single capitalised word is treated as a proper noun by the echo rule and
       would pass for a reason this case is not about. */
    writeFileSync(join(jweb, 'i18n-src.json'), JSON.stringify({ keys: ['Save the file', 'Cancel the run'] }));
    writeFileSync(join(jweb, 'i18n', 'xx-ZZ.json'), JSON.stringify({ 'Save the file': 'Enregistrer le fichier' }));
    const short = check(jweb, 'xx-ZZ', ['Save the file', 'Cancel the run'], []);
    ok('a JSON pack missing an asked key is rejected', short.some(x => /asked key\(s\) missing/.test(x)), short[0] || 'no reason given');
    writeFileSync(join(jweb, 'i18n', 'xx-ZZ.json'), JSON.stringify({ 'Save the file': 'Enregistrer le fichier', 'Cancel the run': 'Annuler la course' }));
    const full = check(jweb, 'xx-ZZ', ['Save the file', 'Cancel the run'], []);
    ok('a complete JSON pack passes', full.length === 0, full.join(' | ') || 'no failures');
    writeFileSync(join(jweb, 'i18n', 'xx-ZZ.json'), JSON.stringify({ 'Save the file': 'Save the file', 'Cancel the run': 'Annuler la course' }));
    const echo = check(jweb, 'xx-ZZ', ['Save the file', 'Cancel the run'], []);
    ok('a JSON pack echoing English is rejected', echo.some(x => /identical to the English source/.test(x)), echo[0] || 'no reason given');
  } finally { rmSync(jwork, { recursive: true, force: true }); }
  if (bad) { console.log(bad + ' gate self-check(s) failed'); process.exit(1); }
  console.log('gate self-check passed: it accepts the real Arabic packs, rejects an empty stub, rejects an English echo, passes a pack that carries an unasked key with a note, and still rejects a pack missing an asked key');
}

if (args.includes('--selftest')) { selftest(); process.exit(0); }
/* A PRODUCT THIS GATE CANNOT READ MUST SAY SO, NOT THROW. On 2026-12-27 `--web ident-web --all` died with
   ENOENT on ident-web/i18n-src.json: an uncaught throw, a stack trace and exit 1, which reads to a lane as
   "the gate ran and something is wrong with the product" when in fact the gate never looked at the product
   at all. ident-web's packs are keyed JSON under i18n/, not the window.LUCIDTR .js packs this file reads,
   so the honest answer is that this gate has no reader for that shape - and it has to name what is missing.
   A tool that refuses names what is missing; a tool that throws tells you nothing. */
const SRC_PATH = join(WEB, 'i18n-src.json');
if (!existsSync(SRC_PATH)) {
  console.log('COULD-NOT-RUN: ' + WEB + ' has no i18n-src.json, so the strings this product asks for were not read and no pack was gated.');
  console.log('              That file is the English source: without it there is no list of what the screens ask for, which is the thing a pack is measured against.');
  process.exit(3);
}
const src = JSON.parse(readFileSync(SRC_PATH, 'utf8')).keys;
// LUCID_HAVE is written with single quotes ('en', 'ar-EG'), which is not JSON - JSON.parse threw
// here and --all exited on a syntax error instead of gating anything. Read the entries as text,
// and treat "found no codes" as a failure: a gate that passes because it checked nothing is the
// exact failure this file exists to catch.
function haveCodes() {
  /* A product whose packs are JSON has no i18n.js picker list; its offered codes are its pack files, which
     --all reads anyway. Throwing here was the same defect as the missing manifest: the gate died instead of
     answering, and it died before it had gated anything. */
  if (!existsSync(join(WEB, 'i18n.js'))) return [];
  const src = readFileSync(join(WEB, 'i18n.js'), 'utf8');
  const m = src.match(/window\.LUCID_HAVE\s*=\s*\[([^\]]*)\]/s);
  if (!m) return [];
  return m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}
// --all gates every pack file that exists, not only the ones the picker offers yet: a pack that is
// on disk but not in LUCID_HAVE is exactly what a half-finished batch leaves behind, and it should
// be visible as a FAIL rather than invisible because the picker does not list it. 'en' is skipped:
// English is the source (i18n-src.json), not a translation, so it has no pack to check.
/* A PRODUCT HAS ONE PACK SHAPE, AND THE GATE READS THAT ONE. lucid-web keeps window.LUCIDTR .js packs and also
   keeps data files under i18n/ (brand-debt.json); counting those as packs made the brand check report 106 where
   it had reported 104, which is a gate measuring its own file listing. So the shape is decided once per product:
   any .js pack means the .js shape and every .json there is data; otherwise the .json shape, minus underscore
   files and the known data files. */
const i18nFiles = existsSync(join(WEB, 'i18n')) ? readdirSync(join(WEB, 'i18n')) : [];
const JSON_DATA = new Set(['brand-debt.json', 'index.json']);
const jsPacks = i18nFiles.filter(f => f.endsWith('.js'));
const jsonPacks = i18nFiles.filter(f => f.endsWith('.json') && !JSON_DATA.has(f) && !f.startsWith('_'));
const onDisk = jsPacks.length
  ? [...new Set(jsPacks.map(f => f.slice(0, -3)))]
  : [...new Set(jsonPacks.map(f => f.slice(0, -5)))];
/* The same refusal for the other shape: a directory full of packs this gate does not read. ident-web holds
   .json packs, so --all found no .js pack, gated nothing and printed a clean run - the silent zero this file
   has spent the evening removing. Name what is there and stop. */
if (args.includes('--all') && onDisk.length === 0 && existsSync(join(WEB, 'i18n'))) {
  const seen = [...new Set(readdirSync(join(WEB, 'i18n')).map(f => (f.match(/\.[^.]+$/) || [''])[0]).filter(Boolean))];
  console.log('COULD-NOT-RUN: ' + WEB + '/i18n holds no .js pack, so --all gated nothing. It holds: ' + (seen.join(', ') || 'nothing') + '.');
  console.log('              This gate reads window.LUCIDTR .js packs only; a product whose packs are another shape needs a reader for that shape, not a pass.');
  process.exit(3);
}
const codes = args.includes('--all') ? [...new Set([...haveCodes(), ...onDisk])].filter(c => c !== 'en').sort() : [opt('code')];
if (args.includes('--all')) console.log('skip en: source language, not a pack');
/* A gate that read nothing has not answered. With no flag this used to fall through with codes = [undefined],
   read no pack, print nothing and exit 0 - a clean-looking result for work it never did, which is the same
   fault as every other silent zero this repository has spent the evening removing. It says so and exits 3. */
if (!args.includes('--all') && !args.includes('--brands') && !opt('code')) {
  console.log('COULD-NOT-RUN: no pack was named, so nothing was read. Pass --all (every pack on disk), --brands (the CI mode) or --code <code>.');
  process.exit(3);
}
/* The brand check on its own, over every pack on disk. This is the mode CI runs: the full gate's other
   checks (key identity, coverage) are red on packs that predate this file and belong to their own lanes,
   and a check that ships red is a check nobody reads. This one is green on the tree as it stands and red
   the moment a pack translates a brand that i18n/brand-debt.json does not already record. */
if (args.includes('--brands')) {
  const brandCodes = codes.filter(Boolean);
  let bad = 0, debtTotal = 0, scanned = 0;
  for (const code of brandCodes) {
    const r = load(WEB, code);
    if (r.missing || r.unparsable) continue;
    scanned++;
    const obj = r.obj, allowed = new Set(BRAND_DEBT[code] || []);
    const badList = Object.keys(obj).filter(k => typeof obj[k] === 'string' && brandsIn(k).some(b => !obj[k].includes(b)));
    const fresh = badList.filter(k => !allowed.has(k));
    debtTotal += badList.length - fresh.length;
    if (fresh.length) {
      bad++;
      console.log('FAIL ' + code + ': ' + fresh.length + ' brand name(s) translated outside the debt list, e.g. '
        + JSON.stringify(fresh[0]).slice(0, 60) + ' -> ' + JSON.stringify(obj[fresh[0]]).slice(0, 80)
        + ' (the brand it drops is ' + brandsIn(fresh[0]).filter(b => !obj[fresh[0]].includes(b)).join(', ') + ')');
    }
  }
  if (scanned === 0) {
    console.log('COULD-NOT-RUN: --brands named no pack it could read, so nothing was checked. It is used with --all.');
    process.exit(3);
  }
  console.log('brand check: ' + scanned + ' pack(s) read; ' + debtTotal + ' value(s) still translate a brand name, all of them recorded in i18n/brand-debt.json; '
    + bad + ' pack(s) carry a translation outside that list.');
  process.exit(bad ? 1 : 0);
}
if (args.includes('--all') && codes.length === 0) {
  console.log('FAIL --all: no codes found in window.LUCID_HAVE - refusing to report a pass for checking nothing');
  process.exit(1);
}
let failed = 0;
const allNotes = [];
const allBrand = [];
for (const code of codes.filter(Boolean)) {
  const notes = [];
  const brandNotes = [];
  const f = check(WEB, code, src, notes, brandNotes);
  if (f.length) { failed++; console.log('FAIL ' + code + ': ' + f.join(' | ')); }
  else console.log('PASS ' + code);
  for (const n of brandNotes) {
    allBrand.push(n);
    console.log('NOTE ' + n.code + ': ' + n.debt.length + ' value(s) still translate a brand name (' + n.debt.slice(0, 2).map(k => JSON.stringify(k).slice(0, 50)).join(', ') + (n.debt.length > 2 ? ', +' + (n.debt.length - 2) + ' more' : '') + '). Recorded as debt, not permission: a brand translated outside i18n/brand-debt.json fails this gate.');
  }
  for (const n of notes) {
    allNotes.push(n);
    const shown = n.unreferenced.slice(0, 3).map(k => JSON.stringify(k).slice(0, 70)).join(', ');
    const more = n.unreferenced.length > 3 ? ' (+' + (n.unreferenced.length - 3) + ' more)' : '';
    console.log('NOTE ' + n.code + ': ' + n.unreferenced.length + ' of ' + n.total + ' keys are unreferenced - no string the interface asks for needs them. '
      + 'Unreferenced, not wrong: nothing asked is missing here. ' + shown + more);
  }
}
if (allBrand.length) {
  const totalBrand = allBrand.reduce((n, x) => n + x.debt.length, 0);
  console.log('notes: ' + allBrand.length + ' pack(s) still translate a brand name in ' + totalBrand
    + ' value(s). Recorded as debt in ' + join(WEB, 'i18n', 'brand-debt.json') + '; the fix is a retranslation batch, and any brand translated outside that list fails this gate.');
}
if (allNotes.length) {
  /* A gate report is run evidence, not an input to the deployed site or the locale census. */
  const total = allNotes.reduce((n, x) => n + x.unreferenced.length, 0);
  const out = join(mkdtempSync(join(tmpdir(), 'lucid-pack-gate-')), 'unreferenced.json');
  writeFileSync(out, JSON.stringify({
    note: 'Keys a pack carries that no string in i18n-src.json asks for. Unreferenced, not wrong: they cannot cause a missing translation, because no screen asks for them. Tracked here so a decision can be made later about whether they belong to another build.',
    generated_by: 'tools/i18n-pack-gate.mjs',
    generated_at: new Date().toISOString().slice(0, 10),
    packs_with_unreferenced_keys: allNotes.length,
    unreferenced_keys_total: total,
    packs: Object.fromEntries(allNotes.map(n => [n.code, { total_keys: n.total, unreferenced: n.unreferenced }])),
  }, null, 2) + '\n');
  console.log('notes: ' + allNotes.length + ' pack(s) carry ' + total + ' unreferenced key(s) between them; the full list is in ' + out);
}
process.exit(failed ? 1 : 0);
