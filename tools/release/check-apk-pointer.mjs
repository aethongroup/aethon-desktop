#!/usr/bin/env node
/* THE PAGE AND THE APK MUST NAME THE SAME VERSION, because the APK carries the page.

 * Why this exists: on 2026-12-23 the served version.json said 1.5.146 and offered an APK whose own bundled page
 * was 1.5.141 - five cuts behind - and nothing noticed. The rule that produced the gap ("the APK is a shell that
 * loads the live page, so a page fix reaches every phone") was false: the published APK's classes.dex carries no
 * file:// and no android_asset, and carries http:// and 127.0.0.1 - the WebView is served the app's own
 * assets/app.html from a loopback server inside the app. So the phone renders the bundled page, and a page
 * deploy that does not move the pointer leaves every installed copy on the older page while the site offers the
 * newer one.

 * What it compares, and why these two fields: `version` is the number the APK can prove (it is what the pointer
 * serves), `versionName` is the pointer's own number. They are the same fact written twice, so a difference is
 * not a preference, it is one half of the product being older than the other.

 * Usage:
 *   node tools/release/check-apk-pointer.mjs [--served-file PATH | --url URL] [--json]
 *   node tools/release/check-apk-pointer.mjs --self-test
 * Exit: 0 the two agree, 1 they disagree (both named), 3 the served document could not be read.
 */
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const URL_DEFAULT = 'https://alhayat-room.aethongroup.workers.dev/version.json';

function verdict(doc) {
  if (!doc || typeof doc !== 'object') return { code: 3, line: 'COULD-NOT-RUN: the served document is not an object, so what the page names was not read' };
  const page = doc.version == null ? '' : String(doc.version);
  const apk = doc.versionName == null ? '' : String(doc.versionName);
  if (!page) return { code: 3, line: 'COULD-NOT-RUN: the served document carries no version, so there is nothing to compare the APK pointer with' };
  if (!apk) return { code: 1, line: 'FAIL: the page names ' + page + ' and the served document carries no APK pointer (versionName), so no installed copy can be offered this page' };
  if (page !== apk) {
    return { code: 1, line: 'FAIL: the page names ' + page + ' and the APK pointer names ' + apk + ' - the APK carries its own bundled page, so every installed copy is showing ' + apk + ' content while the site offers ' + page + '. Cut the APK from this tree, or the page is offering a phone something it does not have.' };
  }
  return { code: 0, line: 'ok: the page and the APK both name ' + page };
}

async function served() {
  const file = arg('served-file', '');
  if (file) {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const url = arg('url', URL_DEFAULT);
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('the served document answered ' + r.status);
  return r.json();
}

if (has('self-test')) {
  const cases = [
    ['the page and the APK agree', { version: '1.5.146', versionName: '1.5.146' }, 0],
    ['the APK is five cuts behind the page', { version: '1.5.146', versionName: '1.5.141' }, 1],
    ['the APK is ahead of the page', { version: '1.5.141', versionName: '1.5.146' }, 1],
    ['the document carries no pointer at all', { version: '1.5.146' }, 1],
    ['the document carries no page number', { versionName: '1.5.146' }, 3],
    ['the document is not an object', null, 3]
  ];
  let bad = 0;
  for (const [name, doc, want] of cases) {
    const got = verdict(doc);
    const ok = got.code === want;
    if (!ok) bad++;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' (expected exit ' + want + ', got ' + got.code + ')');
  }
  process.exit(bad ? 1 : 0);
}

try {
  const doc = await served();
  const got = verdict(doc);
  if (has('json')) console.log(JSON.stringify({ code: got.code, line: got.line, version: doc && doc.version, versionName: doc && doc.versionName }));
  else console.log(got.line);
  process.exit(got.code);
} catch (e) {
  console.log('COULD-NOT-RUN: the served document could not be read (' + String(e.message || e).slice(0, 160) + ')');
  process.exit(3);
}
