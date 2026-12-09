// Build-time guard on every dictionary: the faults that shipped elsewhere today.
//  1. Placeholder characters where a word or a brand should be (a run of replacement or box glyphs).
//  2. Cyrillic inside a language that does not use Cyrillic script.
// Both are invisible to a "is the key present" check and both look like corruption to a reader.
import { readFileSync } from 'node:fs';
import { LANGS } from '../scripts/langs.mjs';

const CYRILLIC_LANGS = new Set(['ru', 'uk', 'be', 'bg', 'sr', 'mk', 'kk', 'ky', 'tg', 'mn', 'ba', 'ce', 'tt', 'cv', 'sah', 'ab', 'av', 'os', 'udm', 'izh', 'kv', 'mhr', 'myv', 'sjd', 'vep']);
const PLACEHOLDER = /[\uFFFD\u25A1\u25AF\u2610\u2B1C\u2B1B]{2,}|(?:\uFFFD){1,}/;
const CYRILLIC = /[\u0400-\u04FF]/;
// Placeholder and scaffolding text left in a translation. The words are matched case-sensitively on
// purpose: a case-insensitive match flags Spanish and Galician "todo", which means "everything".
const JUNK_WORDS = /\b(TODO|TBD|XXX|undefined|lorem ipsum)\b/;
const JUNK_BRACES = /\{\s*\}|\{\d+\}|\{\{|\}\}/;
const FORMAT_SPEC = /%(?:s|d|\.\d+f)/;
// A code mask (XXXX-XXXX-XXXX-XXXX) is content, not wording: it has to survive verbatim.
const XRUN = /X{3,}/;
const XMASK = /X{2,}(?:-X{2,})+/g;

// A third-party product name on our own feature reads as either a copy or a mistake, and a developer
// who sees it stops trusting the rest. The English sentence is the key, so this catches keys too.
const FOREIGN = /\bVisual Studio\b/i;
// The rename map: a renamed English key must still resolve, and the translation must have come with
// it. Both are checked below against the dictionaries themselves.
const ALIASES = JSON.parse(readFileSync(new URL('../src/key-aliases.json', import.meta.url), 'utf8'));

const bad = [];
for (const code of LANGS) {
  if (code === 'en') continue;
  const dict = JSON.parse(readFileSync(new URL(`../public/i18n/${code}.json`, import.meta.url), 'utf8'));
  for (const [key, value] of Object.entries(dict)) {
    if (typeof value !== 'string' || !value) continue;
    if (PLACEHOLDER.test(value)) bad.push(`${code}: placeholder glyphs in "${key.slice(0, 40)}"`);
    if (!CYRILLIC_LANGS.has(code) && CYRILLIC.test(value)) bad.push(`${code}: Cyrillic inside a non-Cyrillic language in "${key.slice(0, 40)}"`);
    // The company is DATUM. The old name is not a historical label, it is a wrong one, and it lives
    // longest in the translations because nobody re-reads those.
    if (/AETHON/i.test(value)) bad.push(`${code}: the old company name in "${key.slice(0, 40)}"`);
    // XXXX-XXXX in the English key is a real code mask; a placeholder word the English does not
    // have is scaffolding left behind.
    if (JUNK_WORDS.test(value) && !JUNK_WORDS.test(key) && !XRUN.test(key)) bad.push(`${code}: placeholder word in "${key.slice(0, 40)}" -> ${value.slice(0, 30)}`);
    // {0} in the English key is a real placeholder; one the English does not have is scaffolding.
    if (JUNK_BRACES.test(value) && !JUNK_BRACES.test(key)) bad.push(`${code}: bare braces in "${key.slice(0, 40)}"`);
    for (const mask of key.match(XMASK) || []) if (!value.includes(mask)) bad.push(`${code}: code mask altered in "${key.slice(0, 40)}" -> ${value.slice(0, 30)}`);
    if (FORMAT_SPEC.test(value) && !FORMAT_SPEC.test(key)) bad.push(`${code}: format token the English does not have in "${key.slice(0, 40)}"`);
    if (FOREIGN.test(key)) bad.push(`${code}: a third-party product name as a key: "${key.slice(0, 40)}"`);
    if (FOREIGN.test(value)) bad.push(`${code}: a third-party product name in "${key.slice(0, 40)}" -> ${value.slice(0, 30)}`);
  }
}
// The redirect table. Every alias must point somewhere real and every renamed key must still carry
// its translations, or the rename silently dropped 97 languages back to English.
const aliased = new Set(Object.keys(ALIASES));
for (const [oldKey, newKey] of Object.entries(ALIASES)) {
  if (!oldKey || !newKey || oldKey === newKey) bad.push(`alias: "${oldKey.slice(0, 40)}" does not rename anything`);
  if (FOREIGN.test(newKey)) bad.push(`alias: "${newKey.slice(0, 40)}" still carries the foreign name`);
}
let aliasChecked = 0;
for (const code of LANGS) {
  if (code === 'en') continue;
  const dict = JSON.parse(readFileSync(new URL(`../public/i18n/${code}.json`, import.meta.url), 'utf8'));
  for (const [oldKey, newKey] of Object.entries(ALIASES)) {
    aliasChecked++;
    if (oldKey in dict && !(newKey in dict)) bad.push(`${code}: renamed key left behind: "${oldKey.slice(0, 40)}"`);
    if (!(newKey in dict)) bad.push(`${code}: renamed key missing after the rename: "${newKey.slice(0, 40)}"`);
  }
}
// The table only helps if the lookup actually follows it. Both entry points must canonicalise the key
// before touching the dictionary, or a stale key silently falls back to English.
const i18nSrc = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
for (const fn of ['t', 'tf']) {
  const body = i18nSrc.slice(i18nSrc.indexOf(`export function ${fn}(`));
  const head = body.slice(0, body.indexOf('}'));
  if (!/canonical\(/.test(head)) bad.push(`i18n: ${fn}() does not follow the key redirect`);
}
if (aliased.size) console.log(`key redirects: ${aliased.size} alias(es) proven across ${aliasChecked / aliased.size} dictionaries, followed by t() and tf()`);

if (bad.length) {
  console.error('dictionary guard FAILED: ' + bad.slice(0, 10).join('; ') + (bad.length > 10 ? ` (+${bad.length - 10} more)` : ''));
  process.exit(1);
}
console.log(`dictionary guard: no placeholder glyphs and no stray Cyrillic in ${LANGS.length - 1} dictionaries`);
