#!/usr/bin/env node
/* One reader for the build id, because the shape is no longer something every caller can guess.
 *
 * The id was a counter (v276) and is now a hash of the tree (v92be51a). Four places read it out of a
 * page or a service worker, each with its own pattern, and three of them were digits-only:
 *   - deploy-prism.sh read a v92be51a page as "v92" and failed a correct deploy with "the page carries
 *     'v92' while /version.json says 'v92be51a'" - after wrangler had already pushed the site;
 *   - prism-web-release.yml read the live page the same way and would have refused the release;
 *   - prism-build-desktop.yml refused any build name that did not end in a digit;
 *   - page-integrity.mjs reported the stamp disagreeing with a cache name that in fact matched.
 * A shape change has to be one edit, so the pattern lives here and everything else asks this file.
 *
 *   node tools/release/stamp-id.mjs --page FILE|URL      the <meta name="build"> content
 *   node tools/release/stamp-id.mjs --sw FILE|URL        the prism-static-<id> cache name, as v<id>
 *   node tools/release/stamp-id.mjs --cache-name STRING  the id inside a cache name, as v<id>
 *
 * Prints the id and exits 0. Prints FAIL: and exits 1 when there is no id, and an empty read never
 * passes: a caller that compares against nothing has checked nothing.
 */
import fs from 'node:fs';

/* The one shape. A counter and a content hash are both ids; anything else is not one. */
export const ID = /^v[0-9a-z]+$/;
export const CACHE = /prism-static-v([0-9a-z]+)/;
export const STAMP = /<meta name="build" content="([^"]*)">/;

export function idFromPage(html) {
  const m = STAMP.exec(String(html || ''));
  if (!m) return null;
  return ID.test(m[1]) ? m[1] : null;
}

export function idFromSw(source) {
  const m = CACHE.exec(String(source || ''));
  return m ? 'v' + m[1] : null;
}

export function idFromCacheName(value) {
  const s = String(value || '');
  const m = CACHE.exec(s);
  if (m) return 'v' + m[1];
  return ID.test(s.trim()) ? s.trim() : null;
}

async function read(target) {
  if (/^https?:\/\//.test(target)) {
    const res = await fetch(target, { headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) throw new Error(`${target} answered ${res.status}`);
    return res.text();
  }
  return fs.readFileSync(target, 'utf8');
}

async function main() {
  const argv = process.argv.slice(2);
  const pick = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; };
  const page = pick('--page');
  const sw = pick('--sw');
  const cacheName = pick('--cache-name');
  if (!page && !sw && !cacheName) {
    console.error('usage: stamp-id.mjs --page FILE|URL | --sw FILE|URL | --cache-name STRING');
    process.exit(2);
  }
  let id = null;
  let what = '';
  try {
    if (page) { what = page; id = idFromPage(await read(page)); }
    else if (sw) { what = sw; id = idFromSw(await read(sw)); }
    else { what = cacheName; id = idFromCacheName(cacheName); }
  } catch (e) {
    console.error(`FAIL: could not read ${what}: ${e.message}`);
    process.exit(1);
  }
  if (!id) {
    const shape = page ? 'carries no <meta name="build"> with an id in it' : sw ? 'carries no prism-static-v<id> cache name' : 'carries no build id';
    console.error(`FAIL: ${what} ${shape}`);
    process.exit(1);
  }
  console.log(id);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
