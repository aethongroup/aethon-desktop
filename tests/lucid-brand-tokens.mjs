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
 * Right now, before the corrected packs land, this fails on tg-TJ and uz-UZ - which is the proof
 * that it can fail at all.
 */
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const base = opt('url', 'https://lucid-aethon.pages.dev');
const KEYS = 303;
const CODES = ['tg-TJ', 'uz-UZ', 'ps-AF', 'ur-PK', 'sd-PK', 'sl-SI'];
const BRANDS = ['DATUM', 'Google', 'Chrome'];
/* Every DATUM occurrence the reference pack carries. A pack that has fewer has lost one. */
let REF = null;

let fail = 0;
for (const code of ['de-DE', ...CODES]) {
  const res = await fetch(base + '/i18n/' + code + '.js?cb=' + Date.now());
  const text = await res.text();
  if (!res.ok) { console.log('FAIL ' + code + ': HTTP ' + res.status); fail++; continue; }
  const keys = (text.match(/"[^"]+":/g) || []).length;
  const counts = Object.fromEntries(BRANDS.map(b => [b, (text.split(b).length - 1)]));
  if (REF === null) { REF = counts; }
  const problems = [];
  if (keys !== KEYS) problems.push('keys=' + keys + ' not ' + KEYS);
  if (/DAUM|DATU\s|DATU"|DATU'/.test(text)) problems.push('a brand is truncated');
  for (const b of BRANDS) if (counts[b] < REF[b]) problems.push(b + ' appears ' + counts[b] + ' times, reference has ' + REF[b]);
  const ok = problems.length === 0;
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + code.padEnd(6) + ' keys=' + keys + ' ' +
    BRANDS.map(b => b + '=' + counts[b]).join(' ') + (ok ? '' : '  <- ' + problems.join('; ')));
}
console.log(fail ? 'FAIL brand-tokens: ' + fail + ' pack(s)' : 'PASS brand-tokens: ' + CODES.length + ' packs');
process.exit(fail ? 1 : 0);
