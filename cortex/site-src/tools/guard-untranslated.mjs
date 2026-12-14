// RULE (2026-12-08, parent): native script is required where the locale HAS a native script. A
// Latin-script locale keeps the transliteration, so Norwegian and Somali correctly read "Asr",
// "Maghrib", "Isha" and the guard not flagging them is right, not a gap. Do not "fix" a Latin-script
// locale into a script it does not use; do fix gu, kn, ta, te and the like, which do have one.
// The mirror of the wrong-script rule. Latin is always allowed, so an English string left sitting in
// a language that does not write in Latin passes every other check in silence. For a non-Latin
// language, a value identical to its English key is almost certainly untranslated: flag it, keep a
// baseline so the count can only shrink, and export the keys for the translation pass rather than
// inventing words here.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
/* A gate must not mutate the tree it grades. Writing the baseline during the build made the tree
   differ from its commit, so the stamper refused it with "this tree is not its commit" and every
   product's invariant went red (found 2026-12-14). Regenerating the baseline is its own act: run this
   with --write, in its own commit, with the new count in the message. */
const WRITE = process.argv.includes('--write');

const dir = new URL('../public/i18n/', import.meta.url);
/* ku is here with the other Latin-script languages, on purpose and not as an excuse: this guard's
   untranslated rule is written for non-Latin packs, and after the Sorani values were converted the only
   identical cells left in ku are proper nouns and one acronym - London, Tokyo, Sydney, Dubai, Sakura,
   Retro, Synthwave, Avatar, Asr. Forcing those into Kurmanji spelling would be a wrong value, not a
   translation. Those cells stay counted by the English-identical metric and by i18n_product_gate. */
const LATIN_LANGS = new Set(['af','az','bs','ca','ceb','co','cs','cy','da','de','en','eo','es','et','eu','fi','fr','fy','ga','gd','gl','ha','haw','hr','ht','hu','id','ig','is','it','jw','ku','la','lb','lt','lv','mg','mi','ms','mt','nl','no','ny','pl','pt','ro','rw','sk','sl','sm','sn','so','sq','su','sv','sw','tl','tr','uz','vi','xh','yo','zu']);
// Brand, protocol and product names stay as they are in every language.
const BRANDY = /^(CORTEX|DATUM|AETHON|OMNIVERSE)\b/i;
const isBrand = (k) => /^(VISUAL STUDIO|Bluetooth|Creator Pro|Freemium\.?)$/i.test(k.trim()) || /^https?:\/\//.test(k) || BRANDY.test(k) || /^[A-Z0-9]{2,6}$/.test(k.trim()) || /^(API|ID|URL|QR|PIN|OS|AI|PDF|JSON|HTML|CSS|JS)$/i.test(k.trim());
const report = {};
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.json') || f === 'index.json' || f === 'notice.json') continue;
  const code = f.replace('.json', '');
  if (LATIN_LANGS.has(code.split('-')[0])) continue;
  let d; try { d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch { continue; }
  const hits = [];
  for (const [k, v] of Object.entries(d)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    if (v === k && !isBrand(k)) hits.push(k);
  }
  if (hits.length) report[code] = hits;
}
const codes = Object.keys(report).sort((a, b) => report[b].length - report[a].length);
const total = codes.reduce((n, c) => n + report[c].length, 0);
console.log(`languages with untranslated strings: ${codes.length} | strings: ${total}`);
console.log('worst:', codes.slice(0, 8).map(c => `${c}:${report[c].length}`).join(' '));
for (const c of codes.slice(0, 3)) console.log(`  ${c}: ` + report[c].slice(0, 4).map(k => JSON.stringify(k.slice(0, 34))).join(', '));
// The baseline is the record of what was already known, so it is read as it was, BEFORE anything is
// written. An earlier version wrote the new report first and then read it back, so `fresh` was always
// empty: a check that measured itself. A later version read it correctly but still wrote before
// failing, which meant the next build passed - a gate that fires once and then forgives everything.
// Now: nothing is written unless the baseline shrinks, or unless someone passes --accept-new, which
// prints every entry it is accepting.
const baselineUrl = new URL('./untranslated-baseline.json', import.meta.url);
const prev = existsSync(baselineUrl) ? JSON.parse(readFileSync(baselineUrl, 'utf8')) : {};
const acceptNew = process.argv.includes('--accept-new') || process.env.I18N_ACCEPT_NEW === '1';
const added = {};
for (const c of codes) {
  const known = prev[c] || [];
  const fresh = report[c].filter(k => !known.includes(k));
  if (fresh.length) added[c] = fresh;
}
const grew = Object.keys(added).length > 0;
const shrank = Object.keys(prev).some(c => (report[c] || []).length !== (prev[c] || []).length);
if (grew) {
  const diff = Object.entries(added).map(([c, ks]) => `  ${c}: ` + ks.map(k => JSON.stringify(k)).join(', ')).join('\n');
  if (!acceptNew) {
    console.error('untranslated FAILED: new English strings not in the baseline\n' + diff);
    console.error('baseline NOT written. Re-run with --accept-new to accept these, which prints this diff and records it.');
    process.exit(1);
  }
  console.log('untranslated: accepting new baseline entries\n' + diff);
}
if (grew || shrank) {
  if (WRITE) { writeFileSync(baselineUrl, JSON.stringify(report, null, 1)); } else { console.log('baseline would change: baselineUrl is not written by a build - run this guard with --write and commit it'); }
  if (WRITE) console.log('baseline written: tools/untranslated-baseline.json' + (grew ? ' (grown, accepted)' : ' (shrunk)'));
} else {
  console.log('baseline unchanged: tools/untranslated-baseline.json');
}
