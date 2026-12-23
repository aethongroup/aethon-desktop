#!/usr/bin/env node
/* The updater's third answer: could-not-tell, carried from the route to the card.
 *
 * Two states are not enough. A row that carries a build is either newer than the running app (offer
 * it) or not (say current). A row that carries no build and a reason is neither of those: it is the
 * feed saying it cannot vouch for the bytes it has, and until 2026-12-11 the app read it as "no
 * version in route", which the card rendered as a plain failure - and, on a background check,
 * as nothing at all. A user who is told "you are up to date" when the app could not check has been
 * told something false in the safe direction, which is the direction that stops people updating.
 *
 * So this gate reads the shipped code, not a copy of it: the reader out of lucid-desk-src/main.js
 * and the card's words and shapes out of lucid-web/index.html, and it drives them with the answers
 * a real feed can produce. It proves it can go red by planting the old two-state shape back in.
 *
 *   node tools/release/upd-third-state-gate.mjs [root]
 *
 * Exit: 0 every case held, 1 a case failed, 3 nothing failed but a source could not be read (a gate
 * that cannot look must not print green).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] || '.';
const MAIN = path.join(ROOT, 'lucid-desk-src/main.js');
/* THE READER MOVED, AND THIS GATE FOLLOWS IT. On 2026-12-23 the updater stopped asking a per-platform route
 * and started reading the static versions document, and the three-state reading moved out of main.js into
 * lucid-desk-src/update-doc.cjs. This gate used to lift a slice of main.js and look for updReadRoute, so it
 * reported "no updReadRoute: the app cannot tell a withheld answer from a current one" against a tree that
 * tells all three apart - a red about the file having moved, not about the property. It now lifts the module
 * that ships. The cases below are the answers a per-platform route has produced; each is wrapped as the row
 * the document carries for that platform, so the same reader is driven by the same answers. */
const DOC = path.join(ROOT, 'lucid-desk-src/update-doc.cjs');
const HTML = path.join(ROOT, 'lucid-web/index.html');
const ARABIC = /[\u0600-\u06FF]/;

let failures = 0;
let unmeasured = 0;
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { failures++; console.log('  FAIL ' + m); };
const cant = (m) => { unmeasured++; console.log('  COULD-NOT-MEASURE ' + m); };

function readOrNull(p, what) {
  try { return fs.readFileSync(p, 'utf8'); } catch (e) { cant('cannot read the ' + what + ' at ' + p + ': ' + ((e && e.message) || e)); return null; }
}

/* ---- the reader, lifted from the shipped main.js ------------------------------------------------
   A slice, evaluated as written. If the functions move, this gate says it could not measure rather
   than measuring something else, because a green from a different reader than the one that ships is
   worth nothing. */
function readerFrom(src) {
  if (!src) return null;
  let mod = null;
  try {
    mod = new Function('module', 'exports', 'require', src + '\nreturn module.exports;')({ exports: {} }, {}, () => ({}));
  } catch (e) { return null; }
  if (!mod || typeof mod.decideFromCheck !== 'function') return null;
  return function read(answer, current) {
    const doc = { generated: 'gate', products: [{ product: 'lucid', generated: 'gate', platforms: { windows: answer } }] };
    return mod.decideFromCheck({ kind: 'ok', status: 200, body: JSON.stringify(doc) }, null, current, { product: 'lucid', os: 'windows' });
  };
}

const CASES = [
  /* name, route answer, running version, wanted status, wanted errorKind */
  ['a build newer than the app is offered',
    { state: 'build', version: '1.10.12', url: 'u', sha256: 's' }, '1.10.7', 'available', null],
  ['a build equal to the app is current',
    { state: 'build', version: '1.10.12', url: 'u', sha256: 's' }, '1.10.12', 'current', null],
  ['a build older than the app is never offered as an update',
    { state: 'build', version: '1.9.97', url: 'u', sha256: 's' }, '1.10.12', 'current', null],
  ['a withheld row is could-not-tell, not current',
    { state: 'withheld', available: false, unavailable: { status: 'not_available', code: 'layers_disagree', kind: 'release_defect', reason: 'x' } },
    '1.10.7', 'unknown', 'withheld'],
  ['a withheld row in the shape every feed before the state field used is still could-not-tell',
    { available: false, unavailable: { status: 'not_available', code: 'layers_disagree', reason: 'x' } },
    '1.10.7', 'unknown', 'withheld'],
  ['a product with no build at all says so instead of claiming current',
    { no_builds: { reason: 'nothing has been built for this product yet' } },
    '1.10.7', 'unknown', 'no_build'],
  ['an answer with nothing readable in it is could-not-tell',
    {}, '1.10.7', 'unknown', 'check'],
  ['a row that carries a version and withholds it at the same time withholds',
    { state: 'withheld', version: '1.10.12', available: false, unavailable: { code: 'layers_disagree' } },
    '1.10.7', 'unknown', 'withheld'],
];

function runReader(read, label) {
  console.log(label);
  const before = failures;
  for (const [name, answer, current, wantStatus, wantKind] of CASES) {
    let got;
    try { got = read(answer, current); } catch (e) { bad(name + ': the reader threw ' + ((e && e.message) || e)); continue; }
    const statusOk = got && got.status === wantStatus;
    const kindOk = (wantKind === null) ? (got && !got.errorKind) : (got && got.errorKind === wantKind);
    if (!statusOk || !kindOk) {
      bad(name + ': status=' + JSON.stringify(got && got.status) + ' errorKind=' + JSON.stringify(got && got.errorKind)
        + ', wanted status=' + wantStatus + ' errorKind=' + JSON.stringify(wantKind));
    } else ok(name + ' (status=' + got.status + (got.errorKind ? ' errorKind=' + got.errorKind : '') + ')');
  }
  /* A withheld answer must never be reachable as an offer: the download button would ask for bytes
     nobody vouched for. Asserted separately because it is the harm, not the label. */
  for (const [name, answer, current] of CASES) {
    const got = read(answer, current);
    if (got && got.status === 'available' && answer.available === false) bad(name + ': a withheld row was offered as an update');
  }
  return failures - before;
}

/* ---- the card, lifted from the shipped index.html ---------------------------------------------- */
function cardFrom(src) {
  const a = src.indexOf('  function lang(){');
  const b = src.indexOf('  function snap(){');
  if (a < 0 || b < 0 || b < a) return null;
  const slice = src.slice(a, b);
  return function cardFor(code, desktop) {
    const win = desktop ? { aethonDesktop: { update: true } } : {};
    if (code !== 'en') {
      const p = path.join(ROOT, 'lucid-web/i18n', code + '.js');
      if (!fs.existsSync(p)) return null;
      new Function('window', fs.readFileSync(p, 'utf8'))(win);
    }
    const ls = { getItem: () => JSON.stringify({ lang: code }) };
    const f = new Function('window', 'localStorage', slice + '\nreturn {word:word, cardMode:cardMode, cardSpeaks:cardSpeaks};');
    return f(win, ls);
  };
}

function runCard(cardFor, label) {
  console.log(label);
  const before = failures;
  const modes = [['unknown', 'unknown'], ['error', 'failed'], ['available', 'available']];
  const any = cardFor && cardFor('en', false);
  if (!any) { bad('the card block could not be lifted out of index.html'); return 1; }
  for (const [status, want] of modes) {
    const got = any.cardMode(status);
    if (got !== want) bad('cardMode(' + status + ') returned ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
    else ok('a ' + status + ' check paints the ' + want + ' card');
  }
  /* When the card speaks at all. Silence is only a lie when the person asked: a background check
     that failed for a network reason says nothing about updates, and everything else - a withheld
     answer, an answer that does not hold together, any check the person asked for - speaks. */
  const SPEAKS = [
    ['unknown', 'network', false, false, 'a background check that could not reach the route stays quiet'],
    ['unknown', 'network', true, true, 'the same failure on a check the person asked for speaks'],
    ['unknown', 'withheld', false, true, 'a withheld answer speaks on a background check'],
    ['unknown', 'no_build', false, true, 'a product with no build speaks on a background check'],
    ['unknown', 'check', false, true, 'an answer that does not hold together speaks on a background check'],
    ['available', null, false, true, 'an offer always speaks'],
  ];
  for (const [status, kind, manual, want, why] of SPEAKS) {
    const got = any.cardSpeaks(status, kind, manual);
    if (got !== want) bad('cardSpeaks(' + status + ',' + JSON.stringify(kind) + ',' + manual + ') returned ' + JSON.stringify(got) + ', wanted ' + want + ' - ' + why);
    else ok(why);
  }
  /* The three shapes have to be three shapes: the could-not-tell sentence must not be the install
     failure sentence, or the card says "could not install" about a check that never installed. */
  for (const code of ['en', 'ar-EG', 'ar-SA', 'fr-FR']) {
    const c = cardFor(code, false);
    if (!c) { bad('the ' + code + ' pack is missing from lucid-web/i18n'); continue; }
    const w = c.word();
    if (!w.cant || typeof w.cant !== 'string') { bad(code + ': the card has no word for a check it could not answer'); continue; }
    if (w.cant === w.fail) bad(code + ': the could-not-tell sentence is the install-failure sentence');
    else ok(code + ': "could not check" has its own sentence');
    /* English IS the key, so it is only a finding when a pack hands it back untranslated. */
    if (code !== 'en' && w.cant === 'Could not check for updates.') bad(code + ': the sentence is still the English key, so the pack does not answer it');
    else if (code !== 'en') ok(code + ': the sentence came from the pack');
    if (code.startsWith('ar') && !ARABIC.test(w.cant)) bad(code + ': the sentence is not in Arabic script: ' + w.cant);
    else if (code.startsWith('ar')) ok(code + ': the sentence is in Arabic script');
  }
  /* The desktop card offers an installer and the web card reloads: the two words stay distinct, so a
     could-not-tell card on the desktop still offers an update rather than a page refresh. */
  const desk = cardFor('en', true).word();
  if (desk.go !== 'Update') bad('the desktop card says ' + JSON.stringify(desk.go) + ' instead of Update');
  else ok('the desktop card still says Update');
  return failures - before;
}

const mainSrc = readOrNull(MAIN, 'shipped main.js');
const docSrc = readOrNull(DOC, 'shipped update-doc.cjs');
const htmlSrc = readOrNull(HTML, 'shipped index.html');

let read = null;
if (docSrc) {
  /* The file is readable and the function is not in it: that is the thing under test missing, which
     is a finding, not a measurement that could not be taken. A missing third state is exactly the
     defect this gate exists for. */
  read = readerFrom(docSrc);
  if (!read) bad('no decideFromCheck in ' + DOC + ': the app cannot tell a withheld answer from a current one');
}
if (read) runReader(read, 'lucid-desk-src/main.js as it ships');

let cardFor = null;
if (htmlSrc) {
  cardFor = cardFrom(htmlSrc);
  if (!cardFor) bad('no update card where this gate looks for it in ' + HTML);
}
if (cardFor) runCard(cardFor, 'lucid-web/index.html as it ships');

/* ---- the planted fault: the old two-state reader, and a card with no third shape --------------- */
if (docSrc && read && htmlSrc && cardFor) {
  console.log('\nplanted fault: the reader that could only answer available or current');
  const oldReader = docSrc
    .replace("const withheld = row.state === 'withheld' || row.available === false || !!row.unavailable;", 'const withheld = false;')
    .replace("if (row.no_builds) return { kind: 'no_build', why: 'no build is published for this platform' };", '');
  let plantedRead = null;
  try { plantedRead = readerFrom(oldReader); } catch (e) { /* measured below */ }
  if (!plantedRead) bad('the planted reader did not apply, so this gate has not been proved able to fail');
  else {
    const log = console.log;
    console.log = () => {};
    let plantedFindings = 0;
    try { plantedFindings = runReader(plantedRead, '  (planted)'); } finally { console.log = log; }
    if (plantedFindings > 0) { console.log('  ok   the gate went red on the two-state reader (' + plantedFindings + ' finding(s))'); failures -= plantedFindings; }
    else bad('the gate stayed green on the two-state reader, so it cannot be trusted');
  }

  console.log('\nplanted fault: a card that speaks on every background failure');
  const loudCard = htmlSrc.replace("    if(manual)return true;\n    if(status!=='unknown')return true;\n    return errorKind!=='network';",
    "    return true;");
  if (loudCard === htmlSrc) bad('the planted silence rule did not apply, so this gate has not been proved able to fail');
  else {
    const plantedLoud = cardFrom(loudCard);
    const log2 = console.log;
    console.log = () => {};
    let loudFindings = 0;
    try { loudFindings = runCard(plantedLoud, '  (planted)'); } finally { console.log = log2; }
    if (loudFindings > 0) { console.log('  ok   the gate went red on a card that never stays quiet (' + loudFindings + ' finding(s))'); failures -= loudFindings; }
    else bad('the gate stayed green on a card that never stays quiet, so it cannot be trusted');
  }

  console.log('\nplanted fault: a card that paints every status as an offer');
  const flatCard = htmlSrc.replace("function cardMode(st){return st==='unknown'?'unknown':(st==='error'?'failed':'available')}",
    "function cardMode(st){return 'available'}");
  if (flatCard === htmlSrc) bad('the planted card did not apply, so this gate has not been proved able to fail');
  else {
    const planted = cardFrom(flatCard);
    const log = console.log;
    console.log = () => {};
    let plantedFindings = 0;
    try { plantedFindings = runCard(planted, '  (planted)'); } finally { console.log = log; }
    if (plantedFindings > 0) { console.log('  ok   the gate went red on a card with no third shape (' + plantedFindings + ' finding(s))'); failures -= plantedFindings; }
    else bad('the gate stayed green on a card with no third shape, so it cannot be trusted');
  }
}

console.log('');
if (failures) { console.log('FAIL: ' + failures + ' finding(s)'); process.exit(1); }
if (unmeasured) { console.log('COULD-NOT-MEASURE: ' + unmeasured + ' source(s) could not be read, so the rest is not evidence'); process.exit(3); }
console.log('PASS: the route has three answers and the card can show all three');
process.exit(0);
