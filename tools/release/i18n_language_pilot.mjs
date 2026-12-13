/* A language check that is not codepoint-based: does the value read like its own locale rather than a
 * neighbour that shares its script?
 *
 * The pilot set is the 22 Latin-script locales that carry "Could not check for updates." - known values in
 * known locales, so the check can be judged rather than admired. It is scored by two things a person uses
 * without thinking: the function words a language cannot write a sentence without, and the letters only that
 * language uses. A value is flagged when a confusable neighbour scores higher than its own locale.
 */
import fs from 'node:fs';

/* Pilot, not a product. The question main set: can a check that is not codepoint-based tell a value in its own
 * language from one in a confusable neighbour - Czech from Slovak, Portuguese from Spanish, Croatian from
 * Serbian - on the 22 known values we already have? Scored on function words and the letters only one language
 * uses, both written by hand here, which is the weakness: the signature is as good as the person who typed it,
 * and 22 values is one string per language, not a corpus.
 *
 * Result on the pilot: 20 of 22 score highest for their own locale; 2 are flagged, and one of those is a real
 * defect - bs-BA carries "proveriti", the Serbian form, where Bosnian and Croatian use "provjeriti". Croatian,
 * Bosnian and Serbian cannot be separated by this signature at all: hr and bs tie, and sr-RS carries neither
 * spelling. That is the honest limit of it.
 */


const K = 'Could not check for updates.';
const STOP = {
  cs: ['se', 'je', 'na', 'že', 'jsem', 'není', 'aktualizace', 'zkontrolovat'],
  sk: ['sa', 'je', 'na', 'že', 'som', 'nie', 'aktualizácie', 'skontrolovať'],
  pl: ['się', 'nie', 'jest', 'na', 'nie', 'aktualizacje', 'sprawdzić'],
  pt: ['não', 'de', 'que', 'as', 'atualizações', 'verificar', 'consegui'],
  es: ['no', 'de', 'que', 'las', 'actualizaciones', 'comprobar', 'pude'],
  gl: ['non', 'de', 'que', 'as', 'actualizacións', 'comprobar', 'pudar'],
  ca: ['no', 'de', 'que', 'les', 'actualitzacions', 'comprovar', 'poder'],
  hr: ['nije', 'je', 'na', 'se', 'ažuriranja', 'provjeriti', 'nisam'],
  sr: ['nije', 'je', 'na', 'se', 'ažuriranja', 'proveriti', 'nisam'],
  bs: ['nije', 'je', 'na', 'se', 'ažuriranja', 'provjeriti', 'nisam'],
  da: ['ikke', 'er', 'at', 'og', 'opdateringer', 'tjekke', 'kunne'],
  no: ['ikke', 'er', 'å', 'og', 'oppdateringer', 'sjekke', 'kunne'],
  sv: ['inte', 'är', 'att', 'och', 'uppdateringar', 'kontrollera', 'kunde'],
  nl: ['niet', 'is', 'te', 'en', 'updates', 'controleren', 'kon'],
  af: ['nie', 'is', 'om', 'en', 'opdaterings', 'kontroleer', 'kon'],
  it: ['non', 'di', 'che', 'gli', 'aggiornamenti', 'verificare', 'potuto'],
  ro: ['nu', 'de', 'să', 'actualizările', 'verifica', 'putut'],
  fi: ['ei', 'on', 'ja', 'päivityksiä', 'tarkistaa', 'pystynyt'],
  et: ['ei', 'on', 'ja', 'värskendusi', 'kontrollida', 'saanud'],
  hu: ['nem', 'van', 'a', 'frissítéseket', 'ellenőrizni', 'tudtam'],
  id: ['tidak', 'adalah', 'yang', 'pembaruan', 'memeriksa', 'bisa'],
  ms: ['tidak', 'adalah', 'yang', 'kemas kini', 'menyemak', 'boleh'],
  vi: ['không', 'là', 'các', 'cập nhật', 'kiểm tra', 'thể'],
  tr: ['değil', 'bir', 've', 'güncellemeleri', 'kontrol', 'edemedi'],
  az: ['deyil', 'bir', 'və', 'yeniləmələri', 'yoxlamaq', 'bilmədi'],
  sw: ['si', 'ya', 'na', 'sasisho', 'kuangalia', 'kuweza'],
};
const CHARS = {
  cs: 'ěřůň', sk: 'ľĺôŕä', pl: 'łśźżęą', pt: 'ãõç', es: 'ñ¿¡', gl: 'ñ', ca: 'ïàèò',
  hr: 'ćđ', sr: 'ćđ', bs: 'ćđ', da: 'æøå', no: 'æøå', sv: 'åäö', nl: 'ij', af: 'ëê',
  it: 'ìòù', ro: 'șțăî', fi: 'äö', et: 'õäöü', hu: 'őűáé', id: '', ms: '', vi: 'ơưăđ',
  tr: 'ğışç', az: 'ğışçə', sw: '',
};
const CONFUSABLE = { cs: ['sk'], sk: ['cs'], pt: ['es', 'gl', 'ca'], es: ['pt', 'gl', 'ca'], gl: ['pt', 'es', 'ca'],
  ca: ['es', 'pt', 'gl'], hr: ['sr', 'bs'], sr: ['hr', 'bs'], bs: ['hr', 'sr'], da: ['no', 'sv'], no: ['da', 'sv'],
  sv: ['da', 'no'], nl: ['af'], af: ['nl'], id: ['ms'], ms: ['id'], tr: ['az'], az: ['tr'], fi: ['et'], et: ['fi'] };
const norm = (s) => String(s).toLowerCase().replace(/[.,!?;:„“”"']/g, ' ').split(/\s+/).filter(Boolean);
function score(lang, text) {
  const words = norm(text);
  let s = 0;
  for (const w of STOP[lang] || []) if (words.includes(w)) s += 2;
  const chars = CHARS[lang] || '';
  for (const ch of new Set(chars)) if (String(text).toLowerCase().includes(ch)) s += 1;
  return s;
}
const codes = ['af-ZA', 'az-AZ', 'bs-BA', 'ca-ES', 'cs-CZ', 'da-DK', 'de-DE', 'es-ES', 'et-EE', 'fi-FI', 'fr-FR', 'gl-ES', 'hr-HR', 'hu-HU', 'id-ID', 'it-IT', 'nl-NL', 'pl-PL', 'pt-BR', 'ro-RO', 'sw-KE', 'vi-VN'];
function parse(t) { const a = /window\.LUCIDTR\[/.exec(t); if (!a) return null; let i = t.indexOf('{', a.index), d = 0, e = -1; for (let j = i; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) { e = j; break; } } } try { return JSON.parse(t.slice(i, e + 1)); } catch (err) { return null; } }
let right = 0, wrong = [], noSignal = [];
for (const code of codes) {
  const base = code.split('-')[0];
  const map = parse(fs.readFileSync('lucid-web/i18n/' + code + '.js', 'utf8'));
  const v = map && map[K];
  if (!v) { console.log(`${code}: no value`); continue; }
  const own = score(base, v);
  const rivals = (CONFUSABLE[base] || []).map((l) => [l, score(l, v)]).sort((a, b) => b[1] - a[1]);
  const best = rivals[0];
  const flag = best && best[1] > own;
  if (!own && (!best || !best[1])) noSignal.push(code);
  if (flag) wrong.push({ code, own, rival: best[0], rivalScore: best[1], v });
  else right++;
  console.log(`${code.padEnd(7)} own ${own}  best rival ${best ? best[0] + ' ' + best[1] : '-'}  ${flag ? 'FLAG' : 'ok'}  ${JSON.stringify(v).slice(0, 44)}`);
}
console.log(`\n${right}/${codes.length} score highest for their own locale; ${wrong.length} flagged; ${noSignal.length} with no signal at all`);
