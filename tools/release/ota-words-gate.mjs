#!/usr/bin/env node
/* The update card's four words, resolved the way the page resolves them.
 *
 * The card used to translate with tr(english, arabic): for any language starting with "ar" it returned
 * the Arabic literal and never consulted the pack, so ar, ar-EG and ar-SA - all three Arabic packs that
 * ship - were downloaded, served and never read. A one-regex bypass, invisible in every gate that only
 * checked the packs themselves.
 *
 * This gate reads the functions out of lucid-web/index.html - the shipped text, not a copy of it - and
 * asks them for the card's words in English, both Arabic packs and French. It also proves it can go red
 * by feeding itself the old shape, because a check that cannot fail is not evidence.
 *
 *   node tools/release/ota-words-gate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.argv[2] || '.';
const HTML = path.join(ROOT, 'lucid-web/index.html');
const KEYS = ['Update', 'Refresh', 'Close', 'Try again', 'Could not install the update.', 'Could not check for updates.', 'Download'];
const ARABIC = /[\u0600-\u06FF]/;

let failures = 0;
const ok = (m) => console.log('  ok   ' + m);
const bad = (m) => { failures++; console.log('  FAIL ' + m); };

/* The shipped functions: lang(), tr() and word(), lifted verbatim from the page. */
function lift(html) {
  const a = html.indexOf('  function lang(){');
  const b = html.indexOf('  function snap(){');
  if (a < 0 || b < 0 || b < a) throw new Error('the updater block is not where this gate looks for it');
  return html.slice(a, b);
}

/* One window per language, with the pack loaded into it the way the page loads it: the pack file
   writes window.LUCIDTR[code], and the page's tr() reads that same object. An earlier draft gave the
   pack one window and the translator another, so the pack was never seen and the gate called the
   shipped page untranslated - a check measuring a different object than the one under test. */
function windowFor(code, desktop) {
  const win = desktop ? { aethonDesktop: { update: true } } : {};
  if (code !== 'en') {
    const p = path.join(ROOT, 'lucid-web/i18n', code + '.js');
    if (!fs.existsSync(p)) return { win, pack: null };
    new Function('window', fs.readFileSync(p, 'utf8'))(win);
  }
  return { win, pack: code === 'en' ? {} : ((win.LUCIDTR || {})[code] || null) };
}

/* Ask the shipped code, with the stored language the way the page stores it. */
function wordsFor(src, code, desktop) {
  const { win } = windowFor(code, desktop);
  const ls = { getItem: () => JSON.stringify({ lang: code }) };
  const f = new Function('window', 'localStorage', src + '\nreturn {tr:tr, word:word};');
  return f(win, ls).word();
}

function checkBlock(html, label) {
  console.log(label);
  const src = lift(html);
  if (/isArCode/.test(html)) bad('isArCode is still in the page: it matches ar, ar-EG and ar-SA alike');
  else ok('no isArCode in the page');
  const twoArg = [...html.matchAll(/tr\(\s*'[^']*'\s*,\s*'/g)];
  if (twoArg.length) bad(twoArg.length + ' tr() call(s) still take a second argument');
  else ok('no tr() call takes a second argument');
  /* An Arabic literal in the updater block is the shape coming back by hand. */
  const updater = src;
  if (ARABIC.test(updater)) bad('the updater block carries an Arabic literal again: ' + (updater.match(/[\u0600-\u06FF]+/) || [''])[0]);
  else ok('no Arabic literal in the updater block');

  for (const code of ['en', 'ar-EG', 'ar-SA', 'fr-FR']) {
    const { pack } = windowFor(code, false);
    if (code !== 'en' && !pack) { bad('the ' + code + ' pack is missing from lucid-web/i18n'); continue; }
    const w = wordsFor(src, code, false);
    const missing = Object.keys(w).filter((k) => !w[k] || typeof w[k] !== 'string');
    if (missing.length) { bad(code + ': the card has no word for ' + missing.join(', ')); continue; }
    if (code === 'en') {
      /* `get` is the button a package that cannot install itself offers - a .deb - so it says Download
       where the others say Update or Refresh. It is in this map for the same reason they are: the gate
       states the English keys the card must say, so a card that drifts is a red here rather than a
       surprise in a language nobody checked. */
      const wrong = Object.entries(w).filter(([k, v]) => v !== ({ go: 'Refresh', x: 'Close', again: 'Try again', fail: 'Could not install the update.', cant: 'Could not check for updates.', get: 'Download' })[k]);
      if (wrong.length) bad('en: ' + wrong.map(([k, v]) => k + '="' + v + '"').join(', ') + ' is not the English key');
      else ok('en: the card says the English keys');
      continue;
    }
    const notTranslated = Object.entries(w).filter(([, v]) => KEYS.includes(v));
    if (notTranslated.length) bad(code + ': the card is still English for ' + notTranslated.map(([k]) => k).join(', '));
    else ok(code + ': every card word came from the pack');
    if (code.startsWith('ar')) {
      const notArabic = Object.entries(w).filter(([, v]) => !ARABIC.test(v));
      if (notArabic.length) bad(code + ': not Arabic for ' + notArabic.map(([k, v]) => k + '="' + v + '"').join(', '));
      else ok(code + ': every card word is in Arabic script');
    }
  }
  /* The desktop card downloads an installer, so it says Update; the web card reloads, so it says
     Refresh. Both come from the pack, and neither depends on the language - which is why this is asked
     in English, where the two keys are different words: in Arabic both keys read تحديث, and an earlier
     draft of this gate called that a failure when it was the packs being right. */
  const desk = wordsFor(src, 'en', true).go;
  const web = wordsFor(src, 'en', false).go;
  if (desk !== 'Update') bad('the desktop card says "' + desk + '" instead of Update');
  else if (web !== 'Refresh') bad('the web card says "' + web + '" instead of Refresh');
  else ok('desktop says Update and web says Refresh, from the key the platform owns');
  return src;
}

const html = fs.readFileSync(HTML, 'utf8');
checkBlock(html, 'lucid-web/index.html as it ships');

/* The planted fault: put the old shape back and prove this gate notices. */
console.log('\nplanted fault: the old two-argument translator');
const planted = html
  .replace('  function tr(en){', '  function isArCode(v){return /^ar/i.test(String(v||\'\'))}\n  function tr(en,ar){var l=lang();if(isArCode(l))return ar;')
  .replace('var m=window.LUCIDTR&&window.LUCIDTR[lang()];', 'var m=null;');
if (planted === html) bad('the planted fault did not apply, so this gate has not been proved able to fail');
else {
  const before = failures;
  const log = console.log;
  console.log = () => {};
  try { checkBlock(planted, '  (planted)'); } finally { console.log = log; }
  if (failures > before) { console.log('  ok   the gate went red on the old shape (' + (failures - before) + ' finding(s))'); failures = before; }
  else bad('the gate stayed green on the old shape, so it cannot be trusted');
}

console.log(failures === 0 ? '\nPASS: the card speaks the pack in every language' : '\nFAIL: ' + failures + ' finding(s)');
process.exit(failures === 0 ? 0 : 1);
