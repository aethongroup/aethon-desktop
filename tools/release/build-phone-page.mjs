#!/usr/bin/env node
/* Derive the page the APK carries from the page the console builds, and the packs beside it.
 *
 * The phone page was a hand-fork of the console page: someone copied index.html, pasted the phone's own
 * layer into it, and from then on the two drifted. On 2026-12-14 that showed up as a language change that
 * had to be hand-applied to five copies, one of which ships inside the APK and had no generator and no
 * drift check at all - and as an APK whose page named build v5b6bcb4 while the console built v0dc34aa.
 *
 * So the phone page is derived, and it stays small. It is the console page (ident-web/index.html, which
 * ident-web/build.mjs derives from ident-console/src) plus the phone layer in android/sentrix/phone-layer/.
 * The language packs are NOT inlined: 96 packs is 2.2 MB of JSON parsed before first paint on the device
 * least able to afford it, for a language the person is not reading. They go in the APK as their own files
 * under assets/i18n/, which the app already serves to the page at /i18n/ (MainActivity's interceptor maps
 * appassets.androidplatform.net paths onto assets/), so the page's existing loader fetches the one it needs
 * from the local file. Offline still holds - the files are inside the APK - and the page stays the size of
 * the console page.
 *
 *   node tools/release/build-phone-page.mjs            write the page and the packs
 *   node tools/release/build-phone-page.mjs --check    compare, exit 1 when the APK has fallen behind
 *   node tools/release/build-phone-page.mjs --self-test
 *
 * Exit: 0 written / matches, 1 the APK's copy differs from what this produces, 3 it could not be measured.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const root = process.cwd();
const PAGE = path.join(root, 'ident-web/index.html');
const HEAD = path.join(root, 'android/sentrix/phone-layer/head.html');
const BODY = path.join(root, 'android/sentrix/phone-layer/body.html');
const AFTER = path.join(root, 'android/sentrix/phone-layer/after-body.html');
const PACKS = path.join(root, 'sentrix-desk-src/src/ui/i18n-all.json');
const ASSETS = path.join(root, 'android/sentrix/assets');
const OUT = path.join(ASSETS, 'index.html');
const PACKDIR = path.join(ASSETS, 'i18n');
const HEAD_AT = '<head>';
const ANCHOR = '<script src="./config.js"></script>';
const BODY_AT = '</head><body>';
const API_MARK = '/* The API base, installed before the app runs.';
const PACK_SCRIPT = /<script type="application\/json" id="sx-packs">[\s\S]*?<\/script>/;

export function derive({ page, head, body, after }) {
  if (!page.includes(HEAD_AT)) return { ok: false, why: `the console page has no ${HEAD_AT} to open the head at` };
  if (!page.includes(ANCHOR)) return { ok: false, why: `the console page has no ${ANCHOR} to insert the phone layer at` };
  if (!page.includes(BODY_AT)) return { ok: false, why: `the console page has no ${BODY_AT} to open the body at` };
  if (!PACK_SCRIPT.test(page)) return { ok: false, why: 'the console page has no sx-packs script' };
  const api = page.indexOf(API_MARK);
  if (api < 0) return { ok: false, why: 'the console page has no API-base script to put the phone layer after' };
  const apiEnd = page.indexOf('</script>', api);
  if (apiEnd < 0) return { ok: false, why: 'the API-base script never closes' };
  const cut = apiEnd + '</script>'.length;
  const withBody = page.slice(0, cut) + body + page.slice(cut);
  const withLayer = withBody.replace(HEAD_AT, HEAD_AT + head).replace(BODY_AT, BODY_AT + after);
  /* The packs are files beside the page, so the page carries none: an empty map is what the loader reads as
     "ask the host", and the host here is the APK's own assets directory. */
  return { ok: true, page: withLayer.replace(PACK_SCRIPT, () => '<script type="application/json" id="sx-packs">{}</script>') };
}

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  let bad = 0;
  const say = (ok, label) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); };
  const base = `<head><meta name="build" content="v1">${ANCHOR}`
    + `<script>${API_MARK} */</script><script>APP</script>`
    + `<script type="application/json" id="sx-packs">{"de":{"x":1}}</script></head><body></body>`;
  const d = derive({ page: base, head: '<script>H</script>', body: '<script>B</script>', after: '<script>A</script>' });
  say(d.ok && d.page.indexOf('<head><script>H</script>') === 0, 'the store shim opens the head');
  say(d.ok && d.page.indexOf('</script><script>B</script><script>APP</script>') >= 0, 'the phone body lands after the API-base script, before the app');
  say(d.ok && d.page.indexOf('</head><body><script>A</script>') >= 0, 'the after-body half lands after </head><body>');
  say(d.ok && d.page.includes('id="sx-packs">{}</script>'), 'the page carries no packs: they are files beside it');
  say(d.ok && d.page.includes('content="v1"'), 'the build id stays the console page\'s own');
  say(!derive({ page: '<head>no anchors', head: '', body: '', after: '' }).ok, 'a page with no anchors is a refusal, not a page');
  console.log(bad === 0 ? 'SELFTEST PASS (6 cases)' : `SELFTEST FAIL (${bad} of 6)`);
  process.exit(bad === 0 ? 0 : 1);
}

const page = read(PAGE), head = read(HEAD), body = read(BODY), after = read(AFTER), packsRaw = read(PACKS);
for (const [n, v] of [['ident-web/index.html', page], ['phone-layer/head.html', head], ['phone-layer/body.html', body], ['phone-layer/after-body.html', after], ['ui/i18n-all.json', packsRaw]]) {
  if (v == null) { console.log(`COULD-NOT-MEASURE: ${n} could not be read`); process.exit(3); }
}
const all = JSON.parse(packsRaw);
const codes = Object.keys(all).sort();
if (!codes.length) { console.log('COULD-NOT-MEASURE: i18n-all.json names no languages'); process.exit(3); }
const d = derive({ page, head, body, after });
if (!d.ok) { console.log('COULD-NOT-MEASURE: ' + d.why); process.exit(3); }
const out = Buffer.from(d.page, 'utf8');
const index = JSON.stringify({ languages: codes });

if (process.argv.includes('--check')) {
  let problems = 0;
  const fail = m => { problems++; console.log('FAIL: ' + m); };
  let have = null;
  try { have = fs.readFileSync(OUT); } catch (e) {}
  if (!have) fail(`${path.relative(root, OUT)} is missing, so the APK carries no page at all`);
  else if (Buffer.compare(have, out) !== 0) {
    fail(`the APK's page is not what the console builds: tree ${have.length} bytes ${sha(have).slice(0, 12)}, derived ${out.length} bytes ${sha(out).slice(0, 12)}. Run node tools/release/build-phone-page.mjs`);
  }
  let idx = null;
  try { idx = JSON.parse(fs.readFileSync(path.join(PACKDIR, 'index.json'), 'utf8')); } catch (e) {}
  if (!idx || JSON.stringify(idx.languages) !== JSON.stringify(codes)) fail(`${codes.length} languages in i18n-all.json, but assets/i18n/index.json does not name them`);
  let present = 0;
  for (const c of codes) {
    let j = null;
    try { j = JSON.parse(fs.readFileSync(path.join(PACKDIR, c + '.json'), 'utf8')); } catch (e) {}
    if (!j || !Object.keys(j).length) fail(`assets/i18n/${c}.json is missing or empty, so the phone would offer ${c} and have nothing to apply`);
    else present++;
  }
  if (problems) { console.log(`FAIL: ${problems} problem(s): the APK's page and its ${codes.length} packs are not what the console builds`); process.exit(1); }
  console.log(`PASS: the APK's page is the console page plus the phone layer (${out.length} bytes, ${sha(out).slice(0, 12)}), and all ${codes.length} packs are beside it as files`);
  process.exit(0);
}

fs.mkdirSync(PACKDIR, { recursive: true });
fs.writeFileSync(OUT, out);
for (const c of codes) fs.writeFileSync(path.join(PACKDIR, c + '.json'), JSON.stringify(all[c]));
fs.writeFileSync(path.join(PACKDIR, 'index.json'), index);
let bytes = 0;
for (const c of codes) bytes += fs.statSync(path.join(PACKDIR, c + '.json')).size;
console.log(`wrote ${path.relative(root, OUT)}: ${out.length} bytes, ${sha(out).slice(0, 12)}`);
console.log(`wrote ${path.relative(root, PACKDIR)}/: ${codes.length} packs + index.json, ${(bytes / 1024).toFixed(0)} KB total, largest ${codes.map(c => [c, fs.statSync(path.join(PACKDIR, c + '.json')).size]).sort((a, b) => b[1] - a[1])[0].join(' ')} bytes`);
