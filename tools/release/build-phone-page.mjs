#!/usr/bin/env node
/* Derive the page the APK carries from the page the console builds.
 *
 * The phone page was a hand-fork of the console page: someone copied index.html, pasted the phone's own
 * layer into it, and from then on the two drifted. On 2026-12-14 that showed up as a language change that
 * had to be hand-applied to five copies, one of which ships inside the APK and had no generator and no
 * drift check at all.
 *
 * So: the phone page is now derived. It is the console page (ident-web/index.html, which ident-web/build.mjs
 * derives from ident-console/src) plus the phone layer in android/sentrix/phone-layer/ plus every language
 * pack embedded, because a phone that cannot reach a host must still be able to speak every language that
 * ships. The build id is the console page's own, so the page inside the APK states which web build it is.
 *
 *   node tools/release/build-phone-page.mjs            write android/sentrix/assets/index.html
 *   node tools/release/build-phone-page.mjs --check    compare, exit 1 when the APK's page has fallen behind
 *   node tools/release/build-phone-page.mjs --self-test
 *
 * Exit: 0 written / matches, 1 the tree's page differs from what this produces, 3 it could not be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = process.cwd();
const PAGE = path.join(root, 'ident-web/index.html');
const HEAD = path.join(root, 'android/sentrix/phone-layer/head.html');
const BODY = path.join(root, 'android/sentrix/phone-layer/body.html');
const AFTER = path.join(root, 'android/sentrix/phone-layer/after-body.html');
const PACKS = path.join(root, 'sentrix-desk-src/src/ui/i18n-all.json');
const OUT = path.join(root, 'android/sentrix/assets/index.html');
const HEAD_AT = '<head>';
const VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">';
const ANCHOR = '<script src="./config.js"></script>';
const BODY_AT = '</head><body>';

export function derive({ page, head, body, after, packs }) {
  if (!page.includes(HEAD_AT)) return { ok: false, why: `the console page has no ${HEAD_AT} to open the head at` };
  const packScript = /<script type="application\/json" id="sx-packs">[\s\S]*?<\/script>/;
  if (!packScript.test(page)) return { ok: false, why: 'the console page has no sx-packs script to fill' };
  if (!page.includes(BODY_AT)) return { ok: false, why: `the console page has no ${BODY_AT} to open the body at` };
  /* The phone layer sits between the console's own API-base script and the console app itself: the phone's
     own scripts read the API base and must not run before it exists. */
  const api = page.indexOf('/* The API base, installed before the app runs.');
  if (api < 0) return { ok: false, why: 'the console page has no API-base script to put the phone layer after' };
  const apiEnd = page.indexOf('</script>', api);
  if (apiEnd < 0) return { ok: false, why: 'the API-base script never closes' };
  const cut = apiEnd + '</script>'.length;
  const withLayer = page.slice(0, cut) + body + page.slice(cut);
  const layered = withLayer.replace(HEAD_AT, HEAD_AT + head).replace(BODY_AT, BODY_AT + after);
  const withPacks = layered.replace(packScript, () => `<script type="application/json" id="sx-packs">${packs}</script>`);
  return { ok: true, page: withPacks };
}

function sha(b) { return crypto.createHash('sha256').update(b).digest('hex'); }

if (process.argv.includes('--self-test')) {
  let bad = 0;
  const say = (ok, label) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
  const base = `<meta name="build" content="v1">${ANCHOR}<script type="application/json" id="sx-packs">{"de":{}}</script>`;
  const base2 = '<head>' + base + '</head><body><script>/* The API base, installed before the app runs. */</script><script>APP</script>';
  const d = derive({ page: base2.replace(ANCHOR, '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' + ANCHOR), head: '<script>H</script>', body: '<script>B</script>', after: '<script>A</script>', packs: '{"x":{}}' });

  say(d.ok && d.page.indexOf('<head><script>H</script>') === 0, 'the store shim opens the head');
  say(d.ok && d.page.indexOf('</script><script>B</script>') >= 0, 'the phone body lands after the API-base script');
  say(d.ok && d.page.includes('id="sx-packs">{"x":{}}</script>'), 'the packs script is replaced, not appended');
  say(d.ok && d.page.includes('content="v1"'), 'the build id stays the console page\'s own');
  say(!derive({ page: '<head>no anchor', head: '', body: '', after: '', packs: '' }).ok, 'a page with no anchor is a refusal, not a page');
  console.log(bad === 0 ? 'SELFTEST PASS (4 cases)' : `SELFTEST FAIL (${bad} of 4)`);
  process.exit(bad === 0 ? 0 : 1);
}

const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { console.log(`COULD-NOT-MEASURE: ${p} could not be read (${e.message})`); process.exit(3); } };
const all = JSON.parse(read(PACKS));
const codes = Object.keys(all).sort();
if (!codes.length) { console.log('COULD-NOT-MEASURE: i18n-all.json names no languages'); process.exit(3); }
const packs = JSON.stringify(Object.fromEntries(codes.map(c => [c, all[c]])));
const d = derive({ page: read(PAGE), head: read(HEAD), body: read(BODY), after: read(AFTER), packs });
if (!d.ok) { console.log('COULD-NOT-MEASURE: ' + d.why); process.exit(3); }
const out = Buffer.from(d.page, 'utf8');

if (process.argv.includes('--check')) {
  let have = null;
  try { have = fs.readFileSync(OUT); } catch (e) {}
  if (!have) { console.log(`FAIL: ${path.relative(root, OUT)} is missing, so the APK carries no page at all`); process.exit(1); }
  if (Buffer.compare(have, out) === 0) { console.log(`PASS: the APK's page is what the console builds, plus the phone layer: ${out.length} bytes, ${codes.length} languages, sha256 ${sha(out).slice(0, 12)}`); process.exit(0); }
  console.log(`FAIL: the APK's page is not what the console builds. tree ${have.length} bytes ${sha(have).slice(0, 12)}; derived ${out.length} bytes ${sha(out).slice(0, 12)}. Run node tools/release/build-phone-page.mjs and commit the result.`);
  process.exit(1);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`wrote ${path.relative(root, OUT)}: ${out.length} bytes, ${codes.length} languages embedded, sha256 ${sha(out).slice(0, 12)}`);
