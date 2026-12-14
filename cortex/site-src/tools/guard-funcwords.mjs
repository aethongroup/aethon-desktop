// An English function word sitting inside a translated string means the string was never finished,
// whatever its key count says. "Instrue constructum-in apps onto domum tuam" is Latin with English in
// it: onto and your are not Latin under any reading, so no correct version of that sentence keeps
// them. Loanwords are a different matter - German and Dutch borrow nouns by the dozen - which is why
// this checks only the closed set of words almost no language on the list shares. "also" was removed:
// it is ordinary German for "so/therefore", and a list with it in gives every German pack a permanent
// false positive that someone would eventually silence by widening the baseline. Same discipline as
// the other guards: the baseline is read before anything is written, it can only shrink on its own,
// and growing it needs --accept-new, which prints every entry it accepts.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
/* A gate must not mutate the tree it grades. Writing the baseline during the build made the tree
   differ from its commit, so the stamper refused it with "this tree is not its commit" and every
   product's invariant went red (found 2026-12-14). Regenerating the baseline is its own act: run this
   with --write, in its own commit, with the new count in the message. */
const WRITE = process.argv.includes('--write');

const dir = new URL('../public/i18n/', import.meta.url);
// Unicode letter boundaries, not \b. JavaScript's \b is ASCII-only, so a Latin word inside a non-Latin
// or accented word matches: Lithuanian "Los Andželas" tripped on "and" inside Andželas, Albanian
// "pandërtuara" on the same three letters. A guard that cries wolf on a correct translation gets
// switched off, so the boundary has to be a letter, in any script.
// "into" was removed: it is the Xhosa and Zulu word for "thing" ("yonke into" is everything).
const FUNC = /(?<!\p{L})(the|and|with|your|onto|that|from|this|these|those|their|there|which|while|would|should|because|before|after|about|only)(?!\p{L})/iu;
// Strings that are a bare product or protocol token are not prose and never get translated.
const BRANDY = /^(CORTEX|DATUM|AETHON|OMNIVERSE)\b/i;
const isBrand = (k) => /^(VISUAL STUDIO|Bluetooth|Creator Pro|Freemium\.?)$/i.test(k.trim()) || /^https?:\/\//.test(k) || BRANDY.test(k) || /^[A-Z0-9]{2,6}$/.test(k.trim()) || /^(API|ID|URL|QR|PIN|OS|AI|PDF|JSON|HTML|CSS|JS)$/i.test(k.trim());
const report = {};
for (const f of readdirSync(dir)) {
  if (!f.endsWith('.json') || f === 'index.json' || f === 'notice.json') continue;
  const code = f.replace('.json', '');
  if (code === 'en' || code.startsWith('en-')) continue;
  let d; try { d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); } catch { continue; }
  const hits = [];
  for (const [k, v] of Object.entries(d)) {
    if (typeof v !== 'string' || !v.trim() || isBrand(k)) continue;
    if (FUNC.test(v)) hits.push(k);
  }
  if (hits.length) report[code] = hits;
}
const codes = Object.keys(report).sort((a, b) => report[b].length - report[a].length);
const total = codes.reduce((n, c) => n + report[c].length, 0);
console.log(`packs carrying English function words: ${codes.length} | strings: ${total}`);
console.log('worst:', codes.slice(0, 10).map(c => `${c}:${report[c].length}`).join(' '));
const baselineUrl = new URL('./funcword-baseline.json', import.meta.url);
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
  const diff = Object.entries(added).map(([c, ks]) => `  ${c}: ` + ks.slice(0, 6).map(k => JSON.stringify(k.slice(0, 46))).join(', ') + (ks.length > 6 ? ` (+${ks.length - 6} more)` : '')).join('\n');
  if (!acceptNew) {
    console.error('function words FAILED: English words inside a translated pack, not in the baseline\n' + diff);
    console.error('baseline NOT written. Re-run with --accept-new to accept these, which prints this diff and records it.');
    process.exit(1);
  }
  console.log('function words: accepting new baseline entries\n' + diff);
}
if (grew || shrank) {
  /* Say what happened, not what was asked for. Until 2026-12-14 this printed "baseline written" whether or
     not WRITE was set, so a run with --accept-new alone printed "baseline would change ... run this guard
     with --write" and then "baseline written" - and the file was untouched. The build stayed red, the
     operator believed the baseline had moved, and the only thing that caught it was reading the diff. */
  if (WRITE) {
    writeFileSync(baselineUrl, JSON.stringify(report, null, 1));
    console.log('baseline written: tools/funcword-baseline.json' + (grew ? ' (grown, accepted)' : ' (shrunk)'));
  } else {
    console.log('baseline NOT written: this run had no --write, so tools/funcword-baseline.json is unchanged. A build never writes it; run this guard with --write and commit the result.');
  }
} else {
  console.log('baseline unchanged: tools/funcword-baseline.json');
}
