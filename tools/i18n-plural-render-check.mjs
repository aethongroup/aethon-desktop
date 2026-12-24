#!/usr/bin/env node
/* Render the before and after sentence for the two count defects, out of the real source files rather than
 * a copy of the logic: the plural table and the evaluator are cut out of lucid-union.js and index.html and
 * run with stubs for the page globals. If the extraction stops matching the file, this fails loudly instead
 * of printing a sentence from somewhere else.
 */
import { readFileSync } from 'node:fs';

const LANGS = ['en', 'ru', 'pl', 'ar'];
const NS = [1, 2, 3, 5, 11];

/* ---------- LUCID ---------- */
const lucid = readFileSync('lucid-web/lucid-union.js', 'utf8');
const lStart = lucid.indexOf('var PLURAL = {');
const lEndMark = "return t(ar, en).replace('{n}', n);";
const lEnd = lucid.indexOf(lEndMark, lStart);
if (lStart < 0 || lEnd < 0) throw new Error('lucid: could not find the plural block');
const lCode = lucid.slice(lStart, lucid.indexOf('};', lEnd) + 2);
const makeTp = new Function('ROOT', 'localStorage', 't', `${lCode}\nreturn { tp, pluralOf };`);
const lucidPack = (lang) => {
  const file = { en: 'en', ru: 'ru-RU', pl: 'pl-PL', ar: 'ar-EG' }[lang];
  const raw = readFileSync(`lucid-web/i18n/${file}.js`, 'utf8');
  const m = raw.match(/"\{n\} chats"\s*:\s*"([^"]*)"/);
  return m ? m[1] : null;
};
console.log('LUCID  {n} chats  (lucid-web/lucid-union.js, chats screen)');
for (const lang of LANGS) {
  const { tp } = makeTp({ lang }, { getItem: () => JSON.stringify({ lang }) }, () => '');
  const before = (lucidPack(lang) || '{n} chats').replace('{n}', (n) => n);
  const rows = NS.map((n) => `${n} -> ${tp('{n} محادثة', '{n} chats', n)}`);
  console.log(`  ${lang}: pack string now ${JSON.stringify(lucidPack(lang))}`);
  console.log(`       before: ${NS.map((n) => `${n} -> ${(lucidPack(lang) || '{n} chats').replace('{n}', n)}`).join('   ')}`);
  console.log(`       after : ${rows.join('   ')}`);
}

/* ---------- PRISM ---------- */
const prism = readFileSync('prism/desk-src/app/index.html', 'utf8');
const pStart = prism.indexOf('const PLURAL = {');
const pEnd = prism.indexOf('window.__TP=TP;', pStart);
if (pStart < 0 || pEnd < 0) throw new Error('prism: could not find the plural block');
const pCode = prism.slice(pStart, pEnd);
const makeTP = new Function('LANG', 'subst', 'T', 'bidiNum', `${pCode}\nreturn TP;`);
const ids = { t_deletedN: '{n} clips deleted', t_dupN: '{n} clips duplicated', autoCapDone: '{n} captions added', t_beats: '{n} beat markers added' };
const prismPack = (lang) => {
  const raw = JSON.parse(readFileSync(`prism/desk-src/app/i18n/${lang}.json`, 'utf8'));
  return raw;
};
console.log('\nPRISM  four editor toasts  (prism/desk-src/app/index.html)');
for (const lang of LANGS) {
  const TP = makeTP(lang, (s, k, v) => String(s).replace('{' + k + '}', v), (id) => ids[id], (x) => String(x));
  const pack = prismPack(lang);
  for (const [id, en] of Object.entries(ids)) {
    const now = pack[en] || en;
    const before = NS.map((n) => `${n} -> ${String(now).replace('{n}', n)}`).join('   ');
    const after = NS.map((n) => `${n} -> ${TP(id, n)}`).join('   ');
    console.log(`  ${lang} ${id}`);
    console.log(`       pack string now ${JSON.stringify(now)}`);
    console.log(`       before: ${before}`);
    console.log(`       after : ${after}`);
  }
}
