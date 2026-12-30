#!/usr/bin/env node
// Does the published DATUM TV app carry the site that datum-tv.pages.dev is serving?
//
// DATUM TV is the same shape the Al-Hayat Room was before its check: the package is built from a version.json in
// its own tree, nothing reads the live site while building it, and the only thing that looks at the app afterwards
// is a screen gate - which proves it draws something, not that it draws what the site serves. So a package left
// behind would first be noticed by somebody watching a channel list that is missing yesterday's channels.
//
// What both sides can state, and therefore what this compares:
//   - the version, and the exact builtAt stamp of the payload. Two packages of one version can differ, and builtAt
//     is the identity of the bytes that were served when the package was made.
//   - the counts: live, radio, films, series, episodes. The site's version.json says how much it serves, and the
//     package carries its own copy of that document, so the counts are a content fact rather than a label - a
//     package with 229 films beside a site with 233 is behind, whatever either of them calls itself.
//
// USAGE
//   node tools/release/datum-tv-parity-check.mjs [--apk FILE | --apk-url URL] [--site ORIGIN]
//   node tools/release/datum-tv-parity-check.mjs --self-test
//
// EXIT: 0 in parity, 1 drift, 3 could not run (a side could not be read - not a verdict).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const COUNT_KEYS = ['live', 'radio', 'films', 'series', 'episodes'];

export function compare(app, live) {
  const problems = [];
  const lines = [];
  lines.push(`the installed app : version ${app.version || '(none)'}${app.versionCode ? ' / ' + app.versionCode : ''}, built ${app.builtAt || '(unrecorded)'}, carrying ${countsText(app.counts)}`);
  lines.push(`the live site     : version ${live.version || '(none)'}${live.versionCode ? ' / ' + live.versionCode : ''}, built ${live.builtAt || '(unrecorded)'}, serving ${countsText(live.counts)} (build ${live.build || 'unnamed'}, read at ${live.readAt})`);

  if (!app.version) problems.push('the package carries no version, so it cannot say what it is');
  if (!live.version) problems.push('the served version.json carries no version, so the site cannot say what it serves');
  if (app.version && live.version && app.version !== live.version) {
    problems.push(`the app is version ${app.version} and the site is version ${live.version}`);
  } else if (app.builtAt && live.builtAt && app.builtAt !== live.builtAt) {
    problems.push(`the app and the site both say version ${app.version} but were built at different times: the app carries ${app.builtAt}, the site ${live.builtAt}`);
  }
  for (const k of COUNT_KEYS) {
    const a = app.counts ? app.counts[k] : undefined;
    const l = live.counts ? live.counts[k] : undefined;
    if (a === undefined || l === undefined) {
      // Not agreement: a count neither side states cannot be compared, and silence about it would read as one.
      lines.push(`  ${k}: not compared (app ${a === undefined ? 'states none' : a}, site ${l === undefined ? 'states none' : l})`);
      continue;
    }
    if (a !== l) problems.push(`the app carries ${a} ${k} and the site serves ${l}`);
  }
  return { problems, lines };
}

function countsText(c) {
  if (!c) return '(no counts)';
  return COUNT_KEYS.filter((k) => c[k] !== undefined).map((k) => `${c[k]} ${k}`).join(', ') || '(no counts)';
}

async function getJson(url) {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'aethon-datum-tv-parity/1.0' } });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  const text = await res.text();
  try { return JSON.parse(text); } catch { throw new Error(`${url} answered with something that is not JSON`); }
}

/* THE DOCUMENT IS FOUND, NOT ASSUMED. This read assets/www/version.json until 2026-12-30, when the package it was
 * pointed at carried its document at assets/version.json and the check went red with "the package could not be read"
 * - honest, unreadable, and indistinguishable from an app that had lost its version. A path hardcoded into somebody
 * else's package layout is one directory out again the next time that package is reorganised, so this searches the
 * archive instead: every entry whose name ends in version.json is read, and the one that names a product AND a build
 * is the app's own document. Two of them is a refusal to guess, and none of them is a verdict about the package.
 */
export function pickVersionDoc(candidates) {
  const naming = (candidates || []).filter((c) => c && c.doc && c.doc.product && c.doc.build);
  if (naming.length === 1) return { state: 'one', doc: naming[0].doc, name: naming[0].name };
  if (naming.length === 0) return { state: 'none', looked: (candidates || []).map((c) => c && c.name).filter(Boolean) };
  return { state: 'many', names: naming.map((c) => c.name) };
}

function readApk(apk) {
  let names;
  try {
    names = execFileSync('unzip', ['-Z1', apk], { encoding: 'utf8' }).split('\n').map((x) => x.trim()).filter(Boolean);
  } catch (e) {
    const err = new Error(`the archive could not be listed (${e.message})`);
    err.kind = 'unreadable';
    throw err;
  }
  const candidates = [];
  for (const n of names.filter((x) => /(^|\/)version\.json$/i.test(x))) {
    let doc = null;
    try { doc = JSON.parse(execFileSync('unzip', ['-p', apk, n], { encoding: 'utf8' })); } catch (_) { doc = null; }
    candidates.push({ name: n, doc });
  }
  const picked = pickVersionDoc(candidates);
  if (picked.state === 'none') {
    const err = new Error(`the package carries no version document - ${candidates.length} entry name(s) end in version.json (${candidates.map((c) => c.name).join(', ') || 'none'}) and none of them names a product and a build`);
    err.kind = 'no-doc';
    throw err;
  }
  if (picked.state === 'many') {
    const err = new Error(`the package carries ${picked.names.length} version documents that each name a product and a build (${picked.names.join(', ')}), so which one is the app's own is not something this check will guess`);
    err.kind = 'ambiguous';
    throw err;
  }
  const doc = picked.doc;
  return { version: doc.version || null, versionCode: doc.versionCode || null, builtAt: doc.builtAt || null, counts: doc.counts || null, build: doc.build || null, from: picked.name };
}

function selfTest() {
  let fails = 0;
  const ok = (c, m) => { if (!c) { console.error('FAIL ' + m); fails++; } else console.log('ok   ' + m); };
  const counts = { live: 71, radio: 17, films: 233, series: 10, episodes: 45 };
  const app = (o = {}) => ({ version: '1.0.4', versionCode: 10004, builtAt: '2026-12-16T21:16:16.965Z', counts: { ...counts }, ...o });
  const live = (o = {}) => ({ version: '1.0.4', versionCode: 10004, builtAt: '2026-12-16T21:16:16.965Z', counts: { ...counts }, build: 'v9d5d24b', readAt: 'now', ...o });

  let r = compare(app(), live());
  ok(r.problems.length === 0, 'the same version, stamp and counts read as in parity');

  r = compare(app({ version: '1.0.2', versionCode: 10002, builtAt: '2026-12-15T19:22:31Z', counts: { ...counts, films: 229 } }), live());
  ok(r.problems.some((p) => /the app is version 1\.0\.2 and the site is version 1\.0\.4/.test(p)), 'an older version is drift, named');

  r = compare(app({ builtAt: '2026-12-16T20:00:00.000Z' }), live());
  ok(r.problems.some((p) => /built at different times/.test(p)), 'the same version built at different times is drift');

  r = compare(app({ counts: { ...counts, films: 229 } }), live());
  ok(r.problems.some((p) => /the app carries 229 films and the site serves 233/.test(p)), 'a catalogue behind the site is drift, with both numbers');

  r = compare(app({ version: null }), live());
  ok(r.problems.some((p) => /carries no version/.test(p)), 'a package that cannot name its version is drift');

  r = compare(app({ counts: null }), live());
  ok(r.problems.length === 0 && r.lines.some((l) => /not compared/.test(l)), 'a count neither side states is reported as not compared, not as agreement');

  const doc = (o = {}) => ({ name: 'assets/version.json', doc: { product: 'datum-tv', build: 'v29fc16a3ff4f', version: '1.0.9', ...o } });
  let pk = pickVersionDoc([doc()]);
  ok(pk.state === 'one' && pk.doc.version === '1.0.9', 'one document naming a product and a build is the app\'s own, wherever it sits in the archive');
  pk = pickVersionDoc([{ name: 'assets/www/version.json', doc: { version: '1.0.9' } }]);
  ok(pk.state === 'none', 'a version.json that names no product and no build is not the app\'s document');
  pk = pickVersionDoc([doc(), doc({ name2: 'x' })]);
  ok(pk.state === 'many', 'two documents that both name a product and a build are a refusal to guess, not a choice');
  pk = pickVersionDoc([]);
  ok(pk.state === 'none' && Array.isArray(pk.looked), 'an archive with no version.json at all says so, and says what it looked at');

  if (fails) { console.error(`SELF-TEST FAILED: ${fails} case(s)`); process.exit(1); }
  console.log('SELF-TEST OK: same version, stamp and counts in parity; an older version drift; the same version built at different times drift; a catalogue behind the site drift with both numbers; a package with no version drift; an unstated count reported as not compared.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) { selfTest(); return 0; }
  const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const site = flag('site', 'https://datum-tv.pages.dev').replace(/\/$/, '');
  let apk = flag('apk', null);
  if (!apk) {
    apk = join(mkdtempSync(join(tmpdir(), 'dtv-dl-')), 'app.apk');
    execFileSync('curl', ['-sSL', '--max-time', '180', flag('apk-url', 'https://datum-dl.pages.dev/latest/datum-tv/android'), '-o', apk], { stdio: 'inherit' });
  }
  let appModel;
  try { appModel = readApk(apk); }
  catch (e) {
    /* THREE ANSWERS, NOT ONE. A package that cannot say what it holds is a verdict about the package; a package whose
     * own documents disagree about which is its is a refusal to guess; a package that could not be downloaded or
     * listed is the instrument failing. They used to share one sentence and one exit code. */
    if (e && e.kind === 'no-doc') { console.error(`DRIFT: ${e.message}. The app cannot say what it carries, so nothing about its parity was measured.`); return 1; }
    if (e && e.kind === 'ambiguous') { console.error(`COULD-NOT-RUN: ${e.message}. Nothing was decided about the app.`); return 3; }
    console.error(`COULD-NOT-RUN: the package could not be read (${e && e.message ? e.message : e}). Nothing was decided about the app.`);
    return 3;
  }
  let liveModel;
  try {
    const j = await getJson(`${site}/version.json?parity=${Date.now()}`);
    liveModel = { ...j, readAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') };
  } catch (e) { console.error(`COULD-NOT-RUN: the live site could not be read (${e.message}). That is not evidence about the app.`); return 3; }

  const { problems, lines } = compare(appModel, liveModel);
  for (const l of lines) console.log(l);
  if (problems.length) {
    console.log('');
    for (const p of problems) console.log('DRIFT: ' + p);
    console.log('\nDRIFT: the installed app does not carry what the site serves. The next cut from the current tree is what fixes it; this check re-cuts nothing.');
    return 1;
  }
  console.log('\nIN PARITY: the package and the site state the same version, the same build stamp and the same counts.');
  return 0;
}

main().then((c) => process.exit(c)).catch((e) => { console.error('COULD-NOT-RUN: ' + (e && e.message ? e.message : e)); process.exit(3); });
