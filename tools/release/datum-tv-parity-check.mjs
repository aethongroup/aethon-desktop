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

function readApk(apk) {
  const dir = mkdtempSync(join(tmpdir(), 'dtv-apk-'));
  execFileSync('unzip', ['-o', '-q', apk, 'assets/www/version.json', '-d', dir]);
  const p = join(dir, 'assets', 'www', 'version.json');
  if (!existsSync(p)) throw new Error('the package carries no assets/www/version.json, so it cannot say which payload it holds');
  let doc;
  try { doc = JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(`assets/www/version.json is not readable JSON: ${e.message}`); }
  return { version: doc.version || null, versionCode: doc.versionCode || null, builtAt: doc.builtAt || null, counts: doc.counts || null, build: doc.build || null };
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
  catch (e) { console.error(`COULD-NOT-RUN: the package could not be read (${e.message}). Nothing was decided about the app.`); return 3; }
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
