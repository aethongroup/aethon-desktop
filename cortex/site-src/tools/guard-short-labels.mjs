// Build-time guard: an app that carries a short label for the home grid must carry it in every
// language, not just English. A missing translation would silently fall back to the English short
// string, so one language would show another language's label on the first screen people see.
// This runs on every build and fails the build rather than shipping that.
import { readFileSync, existsSync } from 'node:fs';
import { LANGS } from '../scripts/langs.mjs';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const shortKeys = [...main.matchAll(/shortKey:\s*'([^']+)'/g)].map((m) => m[1]);
if (!shortKeys.length) process.exit(0);

const missing = [];
const englishOnly = [];
for (const code of LANGS) {
  if (code === 'en') continue;                       // English is the key itself
  const file = new URL(`../public/i18n/${code}.json`, import.meta.url);
  if (!existsSync(file)) { missing.push(`${code}: no dictionary`); continue; }
  const dict = JSON.parse(readFileSync(file, 'utf8'));
  for (const key of shortKeys) {
    const v = dict[key];
    if (typeof v !== 'string' || !v.trim()) { missing.push(`${code}: "${key}"`); continue; }
    if (v.trim() === key) { englishOnly.push(`${code}: "${key}"`); continue; }
    // A product name inside a label stays Latin: a transliterated CORTEX is a different brand.
    for (const brand of key.match(/[A-Z]{3,}/g) || []) {
      if (!v.includes(brand)) missing.push(`${code}: "${key}" lost the name ${brand}`);
    }
  }
}
if (englishOnly.length) {
  console.warn(`short-label guard: ${englishOnly.length} entries came back in English and will fall back to the full translated name at runtime: ${englishOnly.slice(0, 6).join('; ')}${englishOnly.length > 6 ? ' (+more)' : ''}`);
}
if (missing.length) {
  console.error('short-label guard FAILED: ' + missing.slice(0, 12).join('; ') + (missing.length > 12 ? ` (+${missing.length - 12} more)` : ''));
  process.exit(1);
}
console.log(`short-label guard: ${shortKeys.length} short labels present in ${LANGS.length - 1} dictionaries`);
