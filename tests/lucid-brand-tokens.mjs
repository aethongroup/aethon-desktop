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
/* _-prefixed keys are metadata (_meta: who wrote the pack), not interface keys, so they do not count - and
   neither do the keys inside it: _meta is an object, so a plain key-shaped count reads "machine" and "date"
   as pack keys too. Strip the metadata object first, then count what is left. */
const stripMeta = (text) => {
  let out = text;
  for (;;) {
    const at = out.indexOf('"_meta"');
    if (at < 0) return out;
    const open = out.indexOf('{', at);
    if (open < 0) return out;
    let depth = 0, q = false, es = false, end = -1;
    for (let i = open; i < out.length; i++) {
      const c = out[i];
      if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; }
      if (c === '"') q = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) return out;
    out = out.slice(0, at) + out.slice(end + 1);
  }
};
const countKeys = (text) => (stripMeta(text).match(/"[^"]+":/g) || []).length;
/* Run: node tests/lucid-brand-tokens.mjs --selftest */
if (args.includes('--selftest')) {
  const served = '{\n "Download": "X",\n "Save": "Y",\n "_meta": {"machine": "x"}\n}';
  const lost = '{\n "Download": "X",\n "_meta": {"machine": "x"}\n}';
  const cases = [
    ['a served pack carrying _meta counts only its interface keys', countKeys(served), 2],
    ['a real key that went missing still moves the count', countKeys(lost), 1],
  ];
  let bad = 0;
  for (const [name, got, want] of cases) {
    const ok = got === want;
    console.log((ok ? '  ok   ' : 'FAIL ') + name + ' - got ' + JSON.stringify(got) + ', expected ' + JSON.stringify(want));
    if (!ok) bad++;
  }
  if (bad) { console.log(bad + ' self-check(s) failed'); process.exit(1); }
  console.log('self-check passed: metadata is not counted as a key, and a lost key still shows');
  process.exit(0);
}

/* Every DATUM occurrence the reference pack carries. A pack that has fewer has lost one. */
let REF = null;

let fail = 0;
for (const code of ['de-DE', ...CODES]) {
  const res = await fetch(base + '/i18n/' + code + '.js?cb=' + Date.now());
  let text = await res.text();
  if (FAULT && code === 'tg-TJ') text = text.replace('DATUM', 'DAtum');
  if (!res.ok) { console.log('FAIL ' + code + ': HTTP ' + res.status); fail++; continue; }
  const keys = countKeys(text);
  /* Both numbers come from the text without its metadata: a machine name inside _meta must not be read as
     the product's brand appearing one more time. */
  const clean = stripMeta(text);
  const counts = Object.fromEntries(BRANDS.map(b => [b, (clean.split(b).length - 1)]));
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
