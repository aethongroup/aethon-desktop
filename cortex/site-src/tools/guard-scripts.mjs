// Whole strings in the wrong language. A dictionary that only carries one script is easy to check;
// what slips through is a sentence in another language entirely, which looks like nothing until you
// notice the alphabet. For each file the primary script is taken from the file itself, then any value
// carrying a different non-Latin script family is a fault. Latin is always allowed, and CJK plus kana
// plus hangul count as one family, as do the Arabic-script languages.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
/* A gate must not mutate the tree it grades. Writing the baseline during the build made the tree
   differ from its commit, so the stamper refused it with "this tree is not its commit" and every
   product's invariant went red (found 2026-12-14). Regenerating the baseline is its own act: run this
   with --write, in its own commit, with the new count in the message. */
const WRITE = process.argv.includes('--write');

const args = process.argv.slice(2);
const acceptNew = args.includes('--accept-new') || process.env.I18N_ACCEPT_NEW === '1';
const argDir = args.find(a => !a.startsWith('--'));
const dir = argDir ? new URL('file://' + resolve(argDir) + '/') : new URL('../public/i18n/', import.meta.url);
// Shared punctuation is not evidence of a language: the danda U+0964/0965 sits in the Devanagari
// block but every Indic script uses it, and quotes, dashes and spaces travel everywhere.
// Punctuation is not evidence of a language: the danda U+0964/0965 sits in the Devanagari block but
// every Indic script uses it. Format characters (ZWNJ U+200C, ZWJ U+200D) are part of how Kannada,
// Malayalam, Bengali and Punjabi write words. Latin extended letters (Azerbaijani schwa, Hawaiian
// okina) sit outside the Latin block and are still Latin.
const PUNCT = /[\p{P}\p{Z}\p{Cf}]/u;
const fam = (cp) => {
  if (cp < 0x0250) return 'Latin';
  if (cp >= 0x0250 && cp <= 0x02FF) return 'Latin';
  if (cp >= 0x1E00 && cp <= 0x1EFF) return 'Latin';
  if (cp >= 0x2C60 && cp <= 0x2C7F) return 'Latin';
  if (cp >= 0xA720 && cp <= 0xA7FF) return 'Latin';
  if (cp >= 0x0590 && cp <= 0x05FF) return 'Hebrew';
  if (cp >= 0x0600 && cp <= 0x06FF) return 'Arabic';
  if (cp >= 0x0750 && cp <= 0x077F) return 'Arabic';
  if (cp >= 0x08A0 && cp <= 0x08FF) return 'Arabic';
  if (cp >= 0x0370 && cp <= 0x03FF) return 'Greek';
  if (cp >= 0x0400 && cp <= 0x04FF) return 'Cyrillic';
  if (cp >= 0x0530 && cp <= 0x058F) return 'Armenian';
  if (cp >= 0x10A0 && cp <= 0x10FF) return 'Georgian';
  if (cp >= 0x1200 && cp <= 0x137F) return 'Ethiopic';
  if (cp >= 0x0900 && cp <= 0x097F) return 'Devanagari';
  if (cp >= 0x0980 && cp <= 0x09FF) return 'Bengali';
  if (cp >= 0x0A00 && cp <= 0x0A7F) return 'Gurmukhi';
  if (cp >= 0x0A80 && cp <= 0x0AFF) return 'Gujarati';
  if (cp >= 0x0B00 && cp <= 0x0B7F) return 'Oriya';
  if (cp >= 0x0B80 && cp <= 0x0BFF) return 'Tamil';
  if (cp >= 0x0C00 && cp <= 0x0C7F) return 'Telugu';
  if (cp >= 0x0C80 && cp <= 0x0CFF) return 'Kannada';
  if (cp >= 0x0D00 && cp <= 0x0D7F) return 'Malayalam';
  if (cp >= 0x0D80 && cp <= 0x0DFF) return 'Sinhala';
  if (cp >= 0x0E00 && cp <= 0x0E7F) return 'Thai';
  if (cp >= 0x0E80 && cp <= 0x0EFF) return 'Lao';
  if (cp >= 0x1000 && cp <= 0x109F) return 'Myanmar';
  if (cp >= 0x1780 && cp <= 0x17FF) return 'Khmer';
  if ((cp >= 0x3040 && cp <= 0x30FF) || (cp >= 0x3400 && cp <= 0x9FFF) || (cp >= 0xAC00 && cp <= 0xD7AF) || (cp >= 0xF900 && cp <= 0xFAFF) || (cp >= 0x20000 && cp <= 0x2FA1F)) return 'CJK';
  return null;
};
const files = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json' && f !== 'notice.json');
const report = {};
for (const f of files) {
  const code = f.replace('.json', '');
  let d; try { d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch { continue; }
  const vals = Object.values(d).filter(v => typeof v === 'string');
  const counts = {};
  for (const v of vals) for (const ch of v) { if (PUNCT.test(ch)) continue; const s = fam(ch.codePointAt(0)); if (s && s !== 'Latin') counts[s] = (counts[s] || 0) + 1; }
  const order = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!order.length) continue;
  // The file's own script is a property of the language, not a vote among the characters it happens
  // to contain: counting the non-Latin minority made a Latin file with four Ethiopic characters
  // "Ethiopic", which then exempted them. A Latin-script language allows Latin only.
  /* ku is here because it is Kurmanji, settled 2026-12-10: a Latin-script language allows Latin only,
     so an Arabic-script cell in the Kurdish pack fails this guard. Latin stays allowed for every other
     file because a brand or a format name inside a translated sentence is correct there; the point of
     ku is that it has no second script at all. */
  const LATIN_LANGS = new Set(['af','az','bs','ca','ceb','co','cs','da','de','en','es','et','eu','fi','fr','fy','ga','gd','gl','ha','haw','hr','ht','hu','id','ig','is','it','jw','ku','la','lb','lt','lv','mg','mi','ms','mt','nl','no','ny','pl','pt','ro','rw','sk','sl','sn','so','sq','su','sv','sw','tl','tr','uz','vi','yo','zu']);
  const primary = LATIN_LANGS.has(code.split('-')[0]) ? 'Latin' : order[0][0];
  const allowed = new Set(['Latin', primary]);
  if (primary === 'CJK') { allowed.add('CJK'); }
  const bad = [];
  for (const [k, v] of Object.entries(d)) {
    if (typeof v !== 'string') continue;
    const seen = new Set();
    for (const ch of v) { if (PUNCT.test(ch)) continue; const s = fam(ch.codePointAt(0)); if (s && !allowed.has(s)) seen.add(s); }
    if (seen.size) bad.push({ k, v, scripts: [...seen].join('+') });
  }
  if (bad.length) report[code] = { primary, bad };
}
const codes = Object.keys(report);
const total = codes.reduce((n, c) => n + report[c].bad.length, 0);
console.log(`files with wrong-language strings: ${codes.length} | strings: ${total}`);
const ranked = codes.map(c => [c, report[c].bad.length, report[c].primary]).sort((a, b) => b[1] - a[1]);
console.log('per file:', ranked.map(([c, n, p]) => `${c}:${n}(${p})`).join(' '));
for (const [c, n, p] of ranked.slice(0, 3)) {
  console.log(`\n== ${c} (${n} strings, primary ${p})`);
  for (const b of report[c].bad.slice(0, 3)) console.log(`  [${b.scripts}] ${b.k.slice(0, 34)} -> ${b.v.slice(0, 60)}`);
}
// Read the record first, then decide. Writing it before reading made `prev` the file just written, so
// `fresh` was always empty and this guard could not fail on anything.
const baselineUrl = new URL('./script-baseline.json', import.meta.url);
const prev = !argDir && existsSync(baselineUrl) ? JSON.parse(readFileSync(baselineUrl, 'utf8')) : {};
const current = Object.fromEntries(codes.map(c => [c, report[c].bad.map(b => b.k)]));
const added = {};
for (const c of codes) {
  const known = prev[c] || [];
  const fresh = current[c].filter(k => !known.includes(k));
  if (fresh.length) added[c] = fresh;
}
const grew = Object.keys(added).length > 0;
const shrank = Object.keys(prev).some(c => (current[c] || []).length !== (prev[c] || []).length);
if (grew) {
  const diff = Object.entries(added).map(([c, ks]) => `  ${c}: ` + ks.map(k => JSON.stringify(k)).join(', ')).join('\n');
  if (!acceptNew) {
    console.error('\ndictionary scripts FAILED: new wrong-language strings not in the baseline\n' + diff);
    console.error('baseline NOT written. Re-run with --accept-new to accept these, which prints this diff and records it.');
    process.exit(1);
  }
  console.log('\ndictionary scripts: accepting new baseline entries\n' + diff);
}
if (grew || shrank) {
  if (WRITE) { writeFileSync(baselineUrl, JSON.stringify(current, null, 1)); } else { console.log('baseline would change: baselineUrl is not written by a build - run this guard with --write and commit it'); }
  console.log('baseline written: tools/script-baseline.json' + (grew ? ' (grown, accepted)' : ' (shrunk)'));
} else {
  console.log('baseline unchanged: tools/script-baseline.json');
}
