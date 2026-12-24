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
 *       4 not applicable: this product serves no page at all (state withheld / available false), so there is no
 *         site for the package to be behind. Distinct from 3 on purpose: 3 sends the reader looking for a
 *         broken instrument, and here there is none;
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

/* The page inside the package, in bundled mode.
   TWO PAGE NAMES, NOT ONE. assets/app.html is Al-Hayat's; FORGE and CORTEX ship assets/index.html, and the first
   version of this file tried only the first name - it printed `caution: filename not matched: assets/app.html` and
   then read the identity document, which happened to work for FORGE and gave CORTEX nothing. Both are tried and
   the answer says which one it found.
   THE STAMP IS READ BY WHAT IT IS, NOT BY ONE FIELD NAME. The identity document's version field is `version` in
   FORGE's, `site_version` in CORTEX's, and CORTEX also carries the package's own number in a nested block. When a
   document carries more than one version-like field, the line says which one was taken, because picking silently
   is how a check compares the wrong number and reports it as a fact. */
const PAGE_FILES = ['assets/app.html', 'assets/index.html'];
const STAMP_FIELDS = [
  ['version', (d) => d && d.version],
  ['site_version', (d) => d && d.site_version],
  ['package.version', (d) => d && d.package && d.package.version]
];
function packagePage(apkPath) {
  const tried = [];
  /* THE PRODUCT VERSION COMES FIRST, THE BUILD STAMP SECOND. FORGE's assets/index.html carries
     <meta name="build" content="v82ad551">, which is a build id and not a version: compared with the site's 1.0.57
     it produced "the package carries v82ad551" - true and useless, and it would never match a version document.
     So the identity document is read first, and the page's own meta is the fallback that says it is a build id. */
  let id = null;
  try {
    id = JSON.parse(execFileSync('unzip', ['-p', apkPath, 'assets/version.json'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (e) { tried.push('assets/version.json is not in the package or is not JSON'); }
  if (id) {
    const found = STAMP_FIELDS.map(([name, get]) => [name, get(id)]).filter(([, v]) => v != null && String(v) !== '');
    if (found.length) {
      const [name, value] = found[0];
      const others = found.slice(1).map(([n, v]) => n + '=' + String(v)).join(', ');
      return { stamp: String(value), from: 'assets/version.json ' + name + (others ? ' (also carries ' + others + ')' : '') };
    }
    tried.push('assets/version.json carries none of ' + STAMP_FIELDS.map(([n]) => n).join(', '));
  }
  for (const file of PAGE_FILES) {
    try {
      const html = execFileSync('unzip', ['-p', apkPath, file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
      const stamp = stampOfHtml(html);
      if (stamp) return { stamp, from: file + ' <meta name="build">, a build id and not a version' };
      tried.push(file + ' carries no <meta name="build">');
    } catch (e) { tried.push(file + ' is not in the package'); }
  }
  return { stamp: '', from: 'nothing readable: ' + tried.join('; ') };
}

function namedSince(version, versionFile) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%ct', '-S', '"version": "' + version + '"', '--', versionFile],
      { encoding: 'utf8', timeout: 20000 }).trim();
    const secs = Number(out);
    return Number.isFinite(secs) && secs > 0 ? secs * 1000 : null;
  } catch (e) { return null; }
}

/* THE AGE HAS TWO SOURCES, BECAUSE ONE OF THEM IS OFTEN NOT THERE. git answers "when did this page's version
   last change here", and it is only readable when the caller passes a --version-file from a tree that holds the
   page. A fleet run asks a URL instead - and IDENT's page lives in another tree, so measured 2026-12-23 the
   check said "the age of the gap could not be read from git, so it is not escalated" about a gap of four
   numbers. The served document names its own source_commit and repository, so that commit is asked for its date
   and the line says which source answered. A check that cannot say where its age came from is a check whose
   escalation nobody can audit. */
function commitSince(servedDoc) {
  const sha = servedDoc && (servedDoc.source_commit || servedDoc.sourceCommit || servedDoc.commit);
  const repo = servedDoc && (servedDoc.repository || servedDoc.repo);
  if (!sha || !repo) return { at: null, why: 'the served document names no source_commit and no repository' };
  try {
    const out = execFileSync('gh', ['api', 'repos/' + repo + '/commits/' + sha, '--jq', '.commit.committer.date'],
      { encoding: 'utf8', timeout: 25000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const t = Date.parse(out);
    if (!Number.isFinite(t)) return { at: null, why: 'the served document\'s source_commit ' + String(sha).slice(0, 9) + ' answered a date this check cannot read (' + String(out).slice(0, 40) + ')' };
    return { at: t, why: '' };
  } catch (e) {
    return { at: null, why: 'the served document\'s source_commit ' + String(sha).slice(0, 9) + ' could not be read (' + String((e.message || e)).split('\n')[0].slice(0, 80) + ')' };
  }
}

function ageOf(page, versionFile, servedDoc) {
  const fromGit = versionFile ? namedSince(page, versionFile) : null;
  if (fromGit != null) return { at: fromGit, source: 'git, from the commit that last set the version in ' + versionFile };
  const fromDoc = commitSince(servedDoc);
  if (fromDoc.at != null) return { at: fromDoc.at, source: 'the served document\'s own source_commit (' + String((servedDoc && (servedDoc.source_commit || servedDoc.sourceCommit || servedDoc.commit)) || '').slice(0, 9) + ')' };
  const gitWhy = versionFile ? 'git answered nothing for that version in ' + versionFile : 'no --version-file was given, so git had nothing to read in this tree';
  return { at: null, source: gitWhy + '; and ' + fromDoc.why };
}

function escalate(page, phone, since, limit, what, source) {
  const ageMin = since == null ? null : Math.floor((Date.now() - since) / 60000);
  const base = 'the site is serving ' + page + ' and the package carries ' + phone + ' (' + what + ')';
  const said = source ? ' (age from ' + source + ')' : '';
  if (ageMin == null) return { code: 0, line: 'WARNING: ' + base + '. The age of the gap was not read: ' + (source || 'no source answered') + ', so it is not escalated.' };
  if (ageMin >= limit) return { code: 1, line: 'FAIL: ' + base + ', and the site has named ' + page + ' for ' + ageMin + ' minutes' + said + '. The phone is showing an older page than the site for ' + ageMin + ' minutes.' };
  return { code: 0, line: 'WARNING: ' + base + '. The site has named ' + page + ' for ' + ageMin + ' minutes' + said + '; this fails at ' + limit + '.' };
}

function verdict(input) {
  const { served, apkPath, versionFile, limit } = input;
  if (!served || typeof served !== 'object') return { code: 3, line: 'COULD-NOT-RUN: the served document is not an object, so what the site names was not read' };
  /* THE SIDE IS THE WEB, NOT THE PACKAGE'S OWN ROW. Pointed at /version/<product>/android this compared a package
     against the row the package itself is published under, so a phone one cut behind the site passed: measured on
     FORGE-Android-1.0.56, which agreed with the android row at 1.0.56 while the web was 1.0.57. "The phone is a
     cut behind" is a statement about the web, so a document that is the package's own row is refused by name
     rather than silently answering a different question. */
  const servedUrl = String(input.servedUrl || '');
  if (/\/(android|windows|linux|linux-deb|mac|mac-intel)(\/|$)/.test(servedUrl)) {
    return { code: 3, line: 'COULD-NOT-RUN: --served-url points at ' + servedUrl + ', which is a platform row and not the web the phone is behind. Ask for the product\'s web version document.' };
  }
  const page = served.version == null ? '' : String(served.version);
  /* A PRODUCT THAT SERVES NO PAGE IS NOT A MEASUREMENT THAT FAILED. NUR's web row is state "withheld", and the
     check answered COULD-NOT-RUN about a phone that is not behind anything: there is no site for it to be behind.
     That is its own ending - not applicable - because the next reader of a COULD-NOT-RUN goes looking for a
     broken instrument, and there is none. */
  const servedState = String(served.state || '');
  if (!page && (servedState === 'withheld' || served.available === false)) {
    return { code: 4, line: 'NOT APPLICABLE: this product serves no page (' + (servedState || 'unavailable') + '), so there is no site for the package to be behind. The package is graded on its own bytes, and nothing about it is unproven.' };
  }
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
  const age = input.since === undefined ? ageOf(page, versionFile, served) : { at: input.since, source: 'the caller' };
  return escalate(page, inside.stamp, age.at, limit, 'from ' + inside.from, age.source);
}

/* The request says which check made it: with no user agent this arrives at the Worker as "node", which is
   the bucket every node script here shares. */
const UA = 'aethon-check-package-page/1';

async function served() {
  const file = arg('served-file', '');
  if (file) return JSON.parse(readFileSync(file, 'utf8'));
  const url = arg('served-url', '');
  if (!url) throw new Error('no --served-url and no --served-file');
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': UA } });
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

  /* THE SIDE, THE FIELD AND THE PAGE NAME, each planted as the reading that was wrong on 2026-12-23. */
  const sideCases = [
    /* Both exit 3 here because there is no APK to read; what is being planted is the REASON, which is the whole
       point of the fix - a platform row must be refused by name and a web document must not be. */
    ['a platform row is refused as the side', 'https://x/version/forge/android', true],
    ['a web document is not refused as the side', 'https://x/version/forge/web', false]
  ];
  for (const [name, url, mustSayPlatformRow] of sideCases) {
    const got = verdict({ served: { version: '1.0.57' }, servedUrl: url, apkPath: '/nonexistent.apk', limit: 60, since: Date.now() - 63 * 60000 });
    const says = String(got.line || '').includes('a platform row and not the web');
    const ok = says === mustSayPlatformRow;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' (expected ' + (mustSayPlatformRow ? 'a refusal naming the platform row' : 'no such refusal') + ', got: ' + got.line + ')');
  }
  /* A PRODUCT THAT SERVES NO PAGE HAS ITS OWN ENDING, planted as NUR's document is: state withheld, available
     false. Before this it answered COULD-NOT-RUN, which sends the next reader looking for a broken instrument -
     and there is none, there is simply no site for the package to be behind. */
  const noPageCases = [
    ['a product whose web row is withheld', { state: 'withheld', available: false }, 4],
    ['a product whose web row is a build with no version', { state: 'build' }, 3]
  ];
  for (const [name, doc, want] of noPageCases) {
    const got = verdict({ served: doc, servedUrl: 'https://x/version/nur/web', apkPath: '/nonexistent.apk', limit: 60 });
    const ok = got.code === want;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' (expected exit ' + want + ', got ' + got.code + ')');
  }

  /* The stamp is read by what it is: CORTEX names it site_version, FORGE names it version, and a document with
     both says which one it took. The document shapes are the fleet's own. */
  const stampCases = [
    ['version', { version: '1.0.56' }, '1.0.56'],
    ['site_version', { site_version: '5.162.21', package: { version: '5.162.21' } }, '5.162.21'],
    ['package.version', { package: { version: '9.9.9' } }, '9.9.9'],
    ['none of the fields', { build: 'v3f52d30' }, '']
  ];
  for (const [name, doc, want] of stampCases) {
    const found = STAMP_FIELDS.map(([n, get]) => [n, get(doc)]).filter(([, v]) => v != null && String(v) !== '');
    const got = found.length ? String(found[0][1]) : '';
    const ok = got === want;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: a stamp named ' + name + ' (expected ' + (want || 'nothing') + ', got ' + (got || 'nothing') + ')');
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
    /* NO DEFAULT VERSION FILE. This defaulted to alhayat-room/app/version.json, which is the right file for
       exactly one product: every other caller read the age of its own gap out of AL-HAYAT ROOM's history, or got
       nothing and was told the age could not be read. A default that names one product's file is a check that
       answers about that product whatever it was pointed at. Empty means "the caller did not say", and the age
       line then says so and falls back to the served document's own source_commit. */
    versionFile: arg('version-file', ''),
    limit: Number(arg('max-lag-minutes', '60'))
  });
  if (has('json')) console.log(JSON.stringify({ code: got.code, line: got.line }));
  else console.log(got.line);
  process.exit(got.code);
} catch (e) {
  console.log('COULD-NOT-RUN: ' + String(e.message || e).slice(0, 200));
  process.exit(3);
}
