#!/usr/bin/env node
// Join src/ into the Worker the deploy bundles, and say plainly what that join is.
//
// src/ holds the SOURCES the deploy bundles - not the script Cloudflare serves. The deployed script is
// wrangler's esbuild bundle of this join, and the bundle is not a function of the split: joining the files
// back cannot reproduce it, because esbuild renames, wraps and inlines on the way out. An earlier version of
// this header claimed src/ held "the deployed script itself, split at real top-level boundaries", and that
// sentence is why a comparison against the served bytes looked sound for weeks while it compared a source
// join to a bundle. A false claim in a comment is worse than a missing one: it stops the next person
// checking.
//
// So the join is checked against the record only as a note. The comparison that matters is the BUNDLE
// against what the provider serves, and it lives in the workflow step after this one.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { productIcons } from '../tools/brand/icon-set.mjs';

const prov = JSON.parse(readFileSync(new URL('./provenance.json', import.meta.url), 'utf8'));
const dir = new URL('./src/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort();
if (!files.length) {
  console.error('FAIL: src/ holds no modules');
  process.exit(1);
}
// The Worker has no static asset mount. Bundle the same canonical packs used by ident-web/build.mjs
// and generate the public index from exactly the keys the Worker can serve.
const packsFile = new URL('../sentrix-desk-src/src/ui/i18n-all.json', import.meta.url);
const packs = JSON.parse(readFileSync(packsFile, 'utf8'));
const codes = Object.keys(packs).sort();
if (!codes.length) throw new Error('i18n-all.json names no languages');
const i18n = { '/i18n/index.json': JSON.stringify({ languages: codes }) };
for (const code of codes) {
  const pack = packs[code];
  const strings = pack?.strings ?? pack;
  if (!/^[a-z]{2,3}(?:-[a-z0-9]+)*$/i.test(code) || code === 'index' ||
      !strings || typeof strings !== 'object' || Array.isArray(strings) || !Object.keys(strings).length) {
    throw new Error(`i18n-all.json has an invalid language pack: ${code}`);
  }
  i18n[`/i18n/${code}.json`] = JSON.stringify(pack);
}
const source = files.map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
/* The icons this Worker serves are the brand set, read here from brand/icons/sentrix at build time.
 * They used to be a `var ICONS = {...}` of four base64 PNGs inside src/063-console_default.mjs, and the web
 * tree was written from that same copy - so one file was the master of two surfaces, and on 2026-12-22 it was
 * still the plated mark while the brand set had moved to the bare one. The console served 192/512 at 100%
 * opaque with a mean colour of (22,32,46); brand/icons/sentrix/icon-512.png is 20.6% opaque on transparency.
 * A copy that is not read from the master cannot be current, so the copy is gone and this reads the master.
 * The 180 is derived here because the brand set has no 180 and an Apple touch icon declared at 180 must be
 * 180 pixels: tools/brand/icon-set.mjs box-resamples it from icon-512 on premultiplied alpha. */
const icons = productIcons('sentrix', new URL('../', import.meta.url));
console.log('icons: %s from brand/icons/sentrix (%s derived at 180)', Object.keys(icons).join(', '), 'apple-touch-icon');
/* THE BUNDLE NAMES ITSELF. Until 2026-12-25 this file computed a sha256 of the join and printed it, but
 * nothing put it inside the Worker: the only identity the console answered with was the PAGE's digest
 * (/build.json "version"), so a change to a handler, a route or a pack loader shipped a Worker that named
 * the same version as the one before it - the stale-id defect with a straight face.
 *
 * The id is the sha256 of the join taken WITH a fixed-length placeholder where the id will sit, and the
 * placeholder is then replaced by that digest. That makes the number reproducible from the tree (build
 * twice, same id) while keeping the file's byte length stable; the file's own sha256 is a different
 * number, because it contains the digest, and both are printed below so neither is mistaken for the other.
 * The page's digest keeps meaning exactly what it meant: /build.json reports `version` as the page and
 * `bundle` as this, and only a src-only change moves one without the other. */
const BUNDLE_ID_PLACEHOLDER = '0'.repeat(64);
const body = `var IDENT_BUNDLE_SHA = "${BUNDLE_ID_PLACEHOLDER}";\nconst identLanguageAssets = ${JSON.stringify(i18n)};\nvar ICONS = ${JSON.stringify(icons)};\n${source}`;
const bytes = Buffer.byteLength(body);
const sha = createHash('sha256').update(Buffer.from(body, 'utf8')).digest('hex');
console.log('bundle:  %s (the join with the id placeholder in place; this is what /build.json reports)', sha);

const want = process.argv.includes('--expect') ? process.argv[process.argv.indexOf('--expect') + 1] : prov.worker.sha256;
const wantBytes = process.argv.includes('--expect') ? null : prov.worker.bytes;

console.log('modules: %d', files.length);
console.log('bytes:   %d%s', bytes, wantBytes === null ? '' : ' (record ' + wantBytes + ', a bundle)');
console.log('sha256:  %s', sha);
console.log('record:  %s (the bundle Cloudflare serves, so not comparable with this join)', want);

// The record names the BUNDLE Cloudflare serves (wrangler runs esbuild over this file before uploading), so
// this join is not expected to equal it: on 11 December the join of the same tree was 1,277,822 / befa1d5b
// while the bundle - and production - were 1,284,109 / 2ce891e6. The equality is therefore checked only when
// the caller passes --expect, which the deploy lane does with the bundle's sha, not with the record's.
if (process.argv.includes('--expect') && sha !== want) {
  console.error('FAIL: the rebuild does not match the sha this run expected (%s)', want);
  process.exit(1);
}
if (!process.argv.includes('--expect') && prov.worker && prov.worker.sha256 === sha) {
  console.log('note: this join equals the recorded sha, which is the bundle only when no bundler changed it');
}
/* The payload the SENTRIX APK packages, read from the app's own assets so this host offers the same bytes
 * the phone carries. The fleet gate asks whether the download and the site are the same thing; before this
 * the site offered the console, which is a different surface, so the question had no answer it could get
 * right. Read at build time from ../android/sentrix/assets - never typed, never a second copy kept here.
 * The i18n packs (2.5 MB) and the images stay out: the page boots without them and the gate hashes the page. */
const payDir = new URL('../android/sentrix/assets/', import.meta.url);
const paySkipDirs = new Set(['i18n']);
const paySkipExt = new Set(['.png', '.ico', '.jpg', '.jpeg', '.webp', '.zip', '.apk']);
const payload = {};
const walk = (dir, prefix) => {
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.isDirectory()) {
      if (!paySkipDirs.has(e.name)) walk(new URL(e.name + '/', dir), prefix + e.name + '/');
      continue;
    }
    if (e.name === 'build-identity.json') continue;
    if (paySkipExt.has(e.name.slice(e.name.lastIndexOf('.')))) continue;
    payload[prefix + e.name] = readFileSync(new URL(e.name, dir), 'utf8');
  }
};
walk(payDir, '');
if (!payload['index.html']) {
  console.error('FAIL: the payload has no index.html, so there is nothing to serve or describe');
  process.exit(1);
}
const fullBody = body.replace(BUNDLE_ID_PLACEHOLDER, sha) + '\nvar PAYLOAD_FILES = ' + JSON.stringify(payload) + ';\n';
console.log('payload embedded: %d files, index.html %d bytes; the bundle actually written is %d bytes, sha256 %s',
  Object.keys(payload).length, Buffer.byteLength(payload['index.html'], 'utf8'),
  Buffer.byteLength(fullBody, 'utf8'), createHash('sha256').update(fullBody, 'utf8').digest('hex'));
/* --bundle-out <path>: join the sources into ONE FILE AND STOP.
 *
 * A gate that compares the committed pages against "what the console builds" has to build it somewhere, and
 * building in place regenerates the dependants - which REPAIRS the very finding the gate is there to report.
 * Measured 2026-12-24: the desk-page check read a dist/worker.mjs left behind by a local build in a working
 * clone and called the committed page wrong, while a fresh clone of the same commit answered
 * COULD-NOT-MEASURE because the file was not there at all. Same commit, two verdicts, both about the machine.
 * So the bundle can be produced at a path of the caller's choosing, with no dependant touched. */
const bundleOutIx = process.argv.indexOf('--bundle-out');
const BUNDLE_OUT = bundleOutIx > -1 ? process.argv[bundleOutIx + 1] : null;
if (BUNDLE_OUT) {
  writeFileSync(BUNDLE_OUT, fullBody);
  try {
    execFileSync(process.execPath, [new URL('../tools/release/guard-page-escapes.mjs', import.meta.url).pathname, BUNDLE_OUT], { stdio: 'inherit' });
    execFileSync(process.execPath, [new URL('../tools/release/guard-no-native-dialogs.mjs', import.meta.url).pathname, BUNDLE_OUT], { stdio: 'inherit' });
  } catch {
    console.error('build stopped: the page the bundle builds does not survive its own escapes');
    process.exit(1);
  }
  console.log('bundle written to %s (%d bytes) and nothing else was touched', BUNDLE_OUT, Buffer.byteLength(fullBody, 'utf8'));
  process.exit(0);
}

mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/worker.mjs', import.meta.url), fullBody);
console.log('src/ joined to dist/worker.mjs: %d bytes, sha256 %s - this is the input to the bundler, not the served script', bytes, sha);

/* The page is a template literal, so every escape in it is resolved twice: by the Worker's JavaScript when it
 * answers, and by resolve() in tools/release/console-page-digest.mjs when the desk copy and the digest are
 * taken. Those two disagreed on one line for as long as the line has existed (16 Dec: \b became a backspace
 * in the served page and a bare b in the desk copy), so the build now refuses a page whose two readings differ,
 * or one that carries a control character other than a newline or a tab. */
try {
  execFileSync(process.execPath, [new URL('../tools/release/guard-page-escapes.mjs', import.meta.url).pathname, new URL('./dist/worker.mjs', import.meta.url).pathname], { stdio: 'inherit' });
  /* A WebView has no alert(), confirm() or prompt(): the call is silence, not a dialog. This reads the page the
     bundle builds and refuses one, so the next handler that reaches for a native dialog cannot ship. */
  execFileSync(process.execPath, [new URL('../tools/release/guard-no-native-dialogs.mjs', import.meta.url).pathname, new URL('./dist/worker.mjs', import.meta.url).pathname], { stdio: 'inherit' });
} catch {
  console.error('build stopped: the page the bundle builds does not survive its own escapes');
  process.exit(1);
}

/* The console's dependants are regenerated by the build that makes them stale, not by whoever remembers.
 * The chain is console -> ident-web -> the page inside the APK, and on 2026-12-22 the console changed twice
 * in an hour while the APK's page lagged twice; the derived-copies gate then reported a copy that was
 * identical in length and different in bytes, which reads as current and is not. Repairing it here rather
 * than refusing here is deliberate: a refusal blocks a lane for a file it never touched, and this repository
 * has already learned what happens to a rule that cries wolf. The gate still runs --check afterwards, so a
 * commit made without a build is still caught; what cannot happen any more is a build that leaves the
 * disagreement behind. */
const repoRoot = new URL('..', import.meta.url).pathname;
for (const gen of ['ident-web/build.mjs', 'tools/release/build-phone-page.mjs']) {
  try {
    execFileSync(process.execPath, [repoRoot + gen], { stdio: 'inherit', cwd: repoRoot });
  } catch {
    console.error('build stopped: %s did not regenerate the copy it owns', gen);
    process.exit(1);
  }
}

