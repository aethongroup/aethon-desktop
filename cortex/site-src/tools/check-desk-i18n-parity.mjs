/* The packaged app and the site are two trees carrying one set of English keys.
 *
 * Measured 2026-12-11: shade.js shows its empty-state sentence through t(), the ku pack carries a real
 * translation, and cortex/desk-src/app/i18n/en.json did not carry the key at all. English worked by
 * accident - t() returns the key when it is missing, and the key is the English sentence - so the one
 * language nobody checks was the fragile one. The same drift had already happened for 'More'.
 *
 * A key that exists in one tree and not the other is not a translation defect; it is a defect in the
 * copy nobody is looking at. This fails when the sets differ in either direction, and names the keys.
 *
 *   node tools/check-desk-i18n-parity.mjs            (from cortex/site-src)
 *   node tools/check-desk-i18n-parity.mjs --json
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SITE = dirname(dirname(fileURLToPath(import.meta.url)));
const deskPath = join(SITE, '..', 'desk-src', 'app', 'i18n', 'en.json');
const sitePath = join(SITE, 'public', 'i18n', 'en.json');

const load = (p, what) => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { console.error('i18n parity: FAIL - cannot read the ' + what + ' dictionary at ' + p + ': ' + e.message); process.exit(1); }
};
const site = load(sitePath, 'site');
const desk = load(deskPath, 'desktop');
const onlySite = Object.keys(site).filter((k) => !(k in desk));
const onlyDesk = Object.keys(desk).filter((k) => !(k in site));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ site: Object.keys(site).length, desk: Object.keys(desk).length, onlySite, onlyDesk }, null, 1));
} else {
  console.log('i18n parity: site ' + Object.keys(site).length + ' keys, desktop ' + Object.keys(desk).length + ' keys');
}
if (onlySite.length || onlyDesk.length) {
  for (const k of onlySite.slice(0, 20)) console.error('  only in the site dictionary: ' + k);
  for (const k of onlyDesk.slice(0, 20)) console.error('  only in the desktop dictionary: ' + k);
  console.error('i18n parity: FAIL - ' + (onlySite.length + onlyDesk.length) + ' key(s) exist in one tree and not the other, so one of them shows a fallback instead of a translation');
  process.exit(1);
}
console.log('i18n parity: the two dictionaries carry the same keys');
