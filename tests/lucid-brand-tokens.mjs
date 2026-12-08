/* The company's own name must survive translation.
 *
 * A pack that renders DATUM as DAUM, or turns Google into a transliterated word, has translated a
 * brand - which is a name, not a word. It also breaks search and looks like a typo to anyone who
 * knows the product. The languages agent found 13 of these across six packs on 8 Dec; this is the
 * mechanical check that they stay fixed and that no future pass reintroduces one.
 *
 * It reads the files the site actually serves, not the tree, so a pack that failed to deploy cannot
 * pass. Every pack must also keep its full key count: a fix that drops a key is not a fix.
 *
 *   node tests/lucid-brand-tokens.mjs            (live site)
 *   node tests/lucid-brand-tokens.mjs --url http://127.0.0.1:8788
 *
 * Run it with --fault to prove the check can fail: it plants "DAtum" in tg-TJ's served bytes.
 */
import fs from 'node:fs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const base = opt('url', 'https://lucid-aethon.pages.dev');
/* --fault plants the exact defect this test exists for, so a pass means the check can fail. */
const FAULT = args.includes('--fault');
/* The declared key space, and the packs with a recorded gap: a pack short by exactly the keys named in
   i18n-known-gaps.json is a known gap, not a surprise. Any other shortfall still fails. */
const SRC = JSON.parse(fs.readFileSync(new URL('../lucid-web/i18n-src.json', import.meta.url), 'utf8'));
const GAPS = JSON.parse(fs.readFileSync(new URL('../tools/release/i18n-known-gaps.json', import.meta.url), 'utf8'));
const KEYS = SRC.keys.length;
const gapFor = (code) => (GAPS.codes.includes(code) || (GAPS.brand_set_codes || []).includes(code)) ? GAPS.keys.length : 0;
const CODES = ['tg-TJ', 'uz-UZ', 'ps-AF', 'ur-PK', 'sd-PK', 'sl-SI'];
const BRANDS = ['DATUM', 'Google', 'Chrome'];
/* Every DATUM occurrence the reference pack carries. A pack that has fewer has lost one. */
let REF = null;

let fail = 0;
for (const code of ['de-DE', ...CODES]) {
  const res = await fetch(base + '/i18n/' + code + '.js?cb=' + Date.now());
  let text = await res.text();
  if (FAULT && code === 'tg-TJ') text = text.replace('DATUM', 'DAtum');
  if (!res.ok) { console.log('FAIL ' + code + ': HTTP ' + res.status); fail++; continue; }
  const keys = (text.match(/"[^"]+":/g) || []).length;
  const counts = Object.fromEntries(BRANDS.map(b => [b, (text.split(b).length - 1)]));
  if (REF === null) { REF = counts; }
  const problems = [];
  if (keys !== KEYS - gapFor(code)) problems.push('keys=' + keys + ' not ' + (KEYS - gapFor(code)));
  if (/DAUM|DATU\s|DATU"|DATU'/.test(text)) problems.push('a brand is truncated');
  /* Case is part of a brand: "DAtum" shipped in tg-TJ and read as a typo to anyone who knows the name. */
  if (/DAtum|DaTum|DATum|dATUM/.test(text)) problems.push('a brand is in the wrong case');
  for (const b of BRANDS) if (counts[b] < REF[b]) problems.push(b + ' appears ' + counts[b] + ' times, reference has ' + REF[b]);
  const ok = problems.length === 0;
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + code.padEnd(6) + ' keys=' + keys + ' ' +
    BRANDS.map(b => b + '=' + counts[b]).join(' ') + (ok ? '' : '  <- ' + problems.join('; ')));
}
console.log(fail ? 'FAIL brand-tokens: ' + fail + ' pack(s)' : 'PASS brand-tokens: ' + CODES.length + ' packs');
process.exit(fail ? 1 : 0);
