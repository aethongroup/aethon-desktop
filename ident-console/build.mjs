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
const body = `const identLanguageAssets = ${JSON.stringify(i18n)};\n${source}`;
const bytes = Buffer.byteLength(body);
const sha = createHash('sha256').update(Buffer.from(body, 'utf8')).digest('hex');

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
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/worker.mjs', import.meta.url), body);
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
