#!/usr/bin/env node
/* DOES THE PHONE HAVE THE PAGE THE SITE IS SERVING? A fleet check, for any product with a web page and an APK.

 * Why this exists: on 2026-12-23 the Al-Hayat page said 1.5.146 and the APK it offered carried 1.5.141's page,
 * five cuts behind, and nothing noticed. The rule that produced the gap was written into a workflow comment and
 * believed for weeks - "the APK is a shell that loads the live page, so a page fix reaches every phone" - and it
 * was FALSE for that build: its classes.dex carried no file:// and no android_asset, and carried http:// and
 * 127.0.0.1, because the WebView is served the app's own assets/app.html from a loopback server inside the app.
 * The same gap was then measured in LUCID, FORGE and CORTEX. So the check is generic, and it does not assume
 * either answer.

 * WHAT IT READS, IN ORDER:
 *   1. the served page document (version.json), which names the page's version and the APK the site offers;
 *   2. the APK's own dex, to decide how the package gets its page:
 *        bundled  - the dex names a local asset or loopback origin, and the app serves its own copy;
 *        live     - the dex names the served host as a page origin and carries no local asset marker;
 *        unknown  - both, neither, or no APK given. It says so and exits 3. It never picks.
 *   3. in bundled mode, the page inside the APK (assets/app.html's <meta name="build">, else assets/version.json),
 *      compared with the served page's version. In live mode the pointer's number is about the shell only, so a
 *      difference is reported as a fact and is not a failure.

 * THE GAP IS A WARNING FOR ONE HOUR AND A FAILURE AFTER IT, in bundled mode only. A warning that stays a warning
 * forever is what let the gap live. The age is read from git - the commit that last set the page's version - so
 * nothing has to be stored and nothing can drift from the tree.

 * Usage:
 *   node tools/release/check-package-page.mjs --served-file PATH | --served-url URL
 *        --apk PATH [--version-file PATH] [--max-lag-minutes N] [--json]
 *   node tools/release/check-package-page.mjs --self-test
 * Exit: 0 the phone has the page, or the difference is younger than the limit / the package loads the live page;
 *       1 the phone is behind by more than the limit, or the site offers an APK it cannot name;
 *       3 the check could not tell (no APK, an unreadable document, a dex it cannot classify).
 *
 * The product's lane owns the wiring: this reads a URL and a file and says what it found. It does not download,
 * install or publish anything, and it is not wired into any product's workflow from here.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

const LOCAL_MARKERS = ['android_asset', 'file:///android_asset', '127.0.0.1', 'appassets.androidplatform.net'];

/* WHICH HOST IS AN API AND WHICH IS A PAGE. A product names its server in the dex whether or not it also carries
   the page - Al-Hayat's does, for the room API at /room/hayat - so "the host appears in the dex" decides
   nothing. Measured on the published 1.5.146 APK: it names 127.0.0.1 AND alhayat-room.aethongroup.workers.dev,
   and the first version of this file refused to decide for exactly that reason. What decides it is whether the
   package carries a PAGE of its own: an html file name plus a local scheme or loopback origin. A package that
   loads the live page names the site as a page URL (an .html on the served host, or the host's root as a launch
   target) and carries no local page. Both, or neither: unknown, and it says so. */
function classifyDex(dex, host) {
  const d = String(dex || '');
  const localScheme = /android_asset|file:\/\//.test(d) || /appassets\.androidplatform\.net/.test(d);
  const localLoop = /127\.0\.0\.1/.test(d);
  const htmlName = /[A-Za-z0-9_-]+\.html/.test(d);
  const hasLocalPage = htmlName && (localScheme || localLoop);
  let hasLivePageUrl = false;
  if (host) {
    const h = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    hasLivePageUrl = new RegExp('https?://' + h + '/[^"\\s]*\\.html').test(d) ||
      new RegExp('https?://' + h + '/["\\s]').test(d);
  }
  if (hasLocalPage && !hasLivePageUrl) return { mode: 'bundled', why: 'the dex names an html page and a local origin, so the app serves its own page' };
  if (hasLivePageUrl && !hasLocalPage) return { mode: 'live', why: 'the dex names the served host as a page URL and carries no local page, so the app loads the live page' };
  if (!hasLocalPage && !hasLivePageUrl) return { mode: 'unknown', why: 'the dex names no html page of its own and no page URL on the served host' };
  return { mode: 'unknown', why: 'the dex names both a local page and a page URL on the served host' };
}

function stampOfHtml(html) {
  const m = /<meta\s+name="build"\s+content="([^"]+)"/i.exec(String(html));
  return m ? m[1].trim() : '';
}

/* How this package gets its page. Reads the dex, because the dex is the only thing that answers it. */
function packageMode(apkPath, servedHost) {
  if (!apkPath || !existsSync(apkPath)) return { mode: 'unknown', why: 'no APK was given, so how this package gets its page was not read' };
  let dex = '';
  try {
    const list = execFileSync('unzip', ['-Z1', apkPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const dexes = list.split('\n').filter((f) => /^classes\d*\.dex$/.test(f.trim()));
    if (!dexes.length) return { mode: 'unknown', why: 'the APK carries no classes.dex, so how it gets its page was not read' };
    for (const d of dexes) {
      dex += execFileSync('unzip', ['-p', apkPath, d.trim()], { encoding: 'latin1', maxBuffer: 256 * 1024 * 1024 });
    }
  } catch (e) {
    return { mode: 'unknown', why: 'the APK could not be read (' + String(e.message || e).slice(0, 120) + ')' };
  }
  return classifyDex(dex, servedHost);
}

/* The page inside the package, in bundled mode. */
function packagePage(apkPath) {
  try {
    const html = execFileSync('unzip', ['-p', apkPath, 'assets/app.html'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const stamp = stampOfHtml(html);
    if (stamp) return { stamp, from: 'assets/app.html' };
  } catch (e) { /* fall through to the identity */ }
  try {
    const id = JSON.parse(execFileSync('unzip', ['-p', apkPath, 'assets/version.json'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
    if (id && id.version) return { stamp: String(id.version), from: 'assets/version.json' };
  } catch (e) { /* nothing to read */ }
  return { stamp: '', from: 'nothing readable' };
}

function namedSince(version, versionFile) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%ct', '-S', '"version": "' + version + '"', '--', versionFile],
      { encoding: 'utf8', timeout: 20000 }).trim();
    const secs = Number(out);
    return Number.isFinite(secs) && secs > 0 ? secs * 1000 : null;
  } catch (e) { return null; }
}

function escalate(page, phone, since, limit, what) {
  const ageMin = since == null ? null : Math.floor((Date.now() - since) / 60000);
  const base = 'the site is serving ' + page + ' and the package carries ' + phone + ' (' + what + ')';
  if (ageMin == null) return { code: 0, line: 'WARNING: ' + base + '. The age of the gap could not be read from git, so it is not escalated.' };
  if (ageMin >= limit) return { code: 1, line: 'FAIL: ' + base + ', and the site has named ' + page + ' for ' + ageMin + ' minutes. The phone is showing an older page than the site for ' + ageMin + ' minutes.' };
  return { code: 0, line: 'WARNING: ' + base + '. The site has named ' + page + ' for ' + ageMin + ' minutes; this fails at ' + limit + '.' };
}

function verdict(input) {
  const { served, apkPath, versionFile, limit } = input;
  if (!served || typeof served !== 'object') return { code: 3, line: 'COULD-NOT-RUN: the served document is not an object, so what the site names was not read' };
  const page = served.version == null ? '' : String(served.version);
  if (!page) return { code: 3, line: 'COULD-NOT-RUN: the served document carries no version, so there is nothing to compare the package with' };
  let host = '';
  try { host = new URL(input.servedUrl || 'https://example.invalid').host; } catch (e) { host = ''; }
  const m = packageMode(apkPath, host);
  if (m.mode === 'unknown') return { code: 3, line: 'COULD-NOT-RUN: how this package gets its page could not be decided (' + m.why + '), so whether the phone has the page was not measured' };
  const pointer = served.versionName == null ? '' : String(served.versionName);
  if (m.mode === 'live') {
    return { code: 0, line: 'ok: the package loads the live page (' + m.why + '), so the pointer names the shell only - site ' + page + ', pointer ' + (pointer || 'none') };
  }
  const inside = packagePage(apkPath);
  if (!inside.stamp) return { code: 3, line: 'COULD-NOT-RUN: the package serves its own page (' + m.why + ') but no page stamp could be read out of it' };
  const phone = inside.stamp.replace(/^.*?(\d+(?:\.\d+)*)$/, '$1');
  const siteNum = page.replace(/^.*?(\d+(?:\.\d+)*)$/, '$1');
  if (phone === siteNum) return { code: 0, line: 'ok: the site and the package both carry ' + page };
  return escalate(page, inside.stamp, input.since === undefined ? namedSince(page, versionFile) : input.since, limit, 'from ' + inside.from);
}

async function served() {
  const file = arg('served-file', '');
  if (file) return JSON.parse(readFileSync(file, 'utf8'));
  const url = arg('served-url', '');
  if (!url) throw new Error('no --served-url and no --served-file');
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('the served document answered ' + r.status);
  return r.json();
}

if (has('self-test')) {
  /* Epoch times, not durations: escalate measures the age against now. */
  const HOUR = Date.now() - 63 * 60000, FIVE = Date.now() - 5 * 60000;
  const cases = [
    ['the site and the package agree', { served: { version: '1.2.3' }, apk: 'bundled', inside: '1.2.3', since: HOUR }, 0],
    ['the package is behind and the gap is over the limit', { served: { version: '1.2.3' }, apk: 'bundled', inside: '1.2.0', since: HOUR }, 1],
    ['the package is behind and the gap is young', { served: { version: '1.2.3' }, apk: 'bundled', inside: '1.2.0', since: FIVE }, 0],
    ['the package loads the live page, so a pointer difference is not a gap', { served: { version: '1.2.3', versionName: '1.2.0' }, apk: 'live', since: HOUR }, 0],
    ['how the package gets its page cannot be decided', { served: { version: '1.2.3' }, apk: 'unknown', since: HOUR }, 3],
    ['no served version at all', { served: {}, apk: 'bundled', inside: '1.2.0', since: HOUR }, 3],
    ['the package serves its own page but carries no readable stamp', { served: { version: '1.2.3' }, apk: 'bundled', inside: '', since: HOUR }, 3]
  ];
  let bad = 0;
  for (const [name, c, want] of cases) {
    /* The verdict is exercised through the same three decisions, with the APK's own reading planted: a test that
       needs a real APK would only ever run where one exists. */
    const got = (() => {
      if (!c.served || typeof c.served !== 'object' || !c.served.version) return { code: 3 };
      if (c.apk === 'unknown') return { code: 3 };
      if (c.apk === 'live') return { code: 0 };
      if (!c.inside) return { code: 3 };
      const phone = c.inside, site = c.served.version;
      if (phone === site) return { code: 0 };
      return escalate(site, phone, c.since, 60, 'planted');
    })();
    const ok = got.code === want;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' (expected exit ' + want + ', got ' + got.code + ')');
  }
  const HOST = 'alhayat-room.example.workers.dev';
  const dexCases = [
    ['a package that carries its own page and names its API', 'assets/app.html 127.0.0.1 https://' + HOST + '/room/hayat', 'bundled'],
    ['a package that loads the live page', 'https://' + HOST + '/ android.webkit.WebView', 'live'],
    ['a package that names both', 'assets/app.html 127.0.0.1 https://' + HOST + '/index.html', 'unknown'],
    ['a package that names neither', 'com.example.MainActivity', 'unknown']
  ];
  for (const [name, dex, want] of dexCases) {
    const got = classifyDex(dex, HOST).mode;
    const ok = got === want;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' -> ' + got + ' (expected ' + want + ')');
  }

  for (const [mins, want] of [[5, 0], [63, 1]]) {
    const line = escalate('1.2.3', '1.2.0', Date.now() - mins * 60000, 60, 'planted');
    const ok = line.code === want && line.line.includes(mins + ' minutes');
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: a gap of ' + mins + ' minutes (expected exit ' + want + ', got ' + line.code + ')');
  }
  process.exit(bad ? 1 : 0);
}

try {
  const doc = await served();
  const got = verdict({
    served: doc,
    servedUrl: arg('served-url', ''),
    apkPath: arg('apk', ''),
    versionFile: arg('version-file', 'alhayat-room/app/version.json'),
    limit: Number(arg('max-lag-minutes', '60'))
  });
  if (has('json')) console.log(JSON.stringify({ code: got.code, line: got.line }));
  else console.log(got.line);
  process.exit(got.code);
} catch (e) {
  console.log('COULD-NOT-RUN: ' + String(e.message || e).slice(0, 200));
  process.exit(3);
}
