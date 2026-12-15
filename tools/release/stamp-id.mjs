#!/usr/bin/env node
/* One reader for the build id, because the shape is no longer something every caller can guess.
 *
 * The id was a counter (v276) and is now a hash of the tree (v92be51a). Four places read it out of a
 * page or a service worker, each with its own pattern, and three of them were digits-only:
 *   - prism-mirror-deploy.sh read a v92be51a page as "v92" and failed a correct deploy with "the page carries
 *     'v92' while /version.json says 'v92be51a'" - after wrangler had already pushed the site;
 *   - prism-web-release.yml read the live page the same way and would have refused the release;
 *   - prism-build-desktop.yml refused any build name that did not end in a digit;
 *   - page-integrity.mjs reported the stamp disagreeing with a cache name that in fact matched.
 * A shape change has to be one edit, so the pattern lives here and everything else asks this file.
 *
 *   node tools/release/stamp-id.mjs --page FILE|URL      the <meta name="build"> content
 *   node tools/release/stamp-id.mjs --sw FILE|URL        the prism-static-<id> cache name, as v<id>
 *   node tools/release/stamp-id.mjs --cache-name STRING  the id inside a cache name, as v<id>
 *   node tools/release/stamp-id.mjs --published-pointer DIR|URL --product NAME
 *     read the published pointer and check the derived markers (exit 1 mismatch, 3 unreadable)
 *
 * Prints the id and exits 0. Prints FAIL: and exits 1 when there is no id, and an empty read never
 * passes: a caller that compares against nothing has checked nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* The one shape. A counter and a content hash are both ids; anything else is not one. */
export const ID = /^v[0-9a-z]+$/;
export const STAMP = /<meta name="build" content="([^"]*)">/;

/* Where a product keeps its id is the product's business, declared in products.json - the same entry
 * stamp-build.mjs writes through and build-id.py blanks before hashing. This file used to carry PRISM's
 * field as "the one shape", which read a LUCID tree (const C = "v...") and a CORTEX tree (cortex-v...) as
 * carrying no id at all: a healthy tree would have read as a defect the first time a caller was pointed
 * at one, and the FAIL text would have said "no prism-static-v<id> cache name" about a tree that is not
 * PRISM's. A product with no entry throws, because a reader that cannot find the field must not answer
 * "no id" - those are different sentences and only one of them is about the product. */
const here = path.dirname(new URL(import.meta.url).pathname);
const products = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));

export function buildSpec(product) {
  const spec = products && products[product] && products[product].web && products[product].web.build;
  if (!spec || !spec.regex) throw new Error(`products.json has no web.build.regex for ${product}, so where its build id lives is unknown`);
  return spec;
}

export function idFromPage(html) {
  const m = STAMP.exec(String(html || ''));
  if (!m) return null;
  return ID.test(m[1]) ? m[1] : null;
}

export function idFromSw(source, product = 'prism') {
  const m = new RegExp(buildSpec(product).regex).exec(String(source || ''));
  if (!m) return null;
  const v = String(m[1]).replace(/^v/, '');
  return ID.test('v' + v) ? 'v' + v : null;
}

export function idFromCacheName(value, product = 'prism') {
  const s = String(value || '');
  const m = new RegExp(buildSpec(product).regex).exec(s);
  if (m) { const v = String(m[1]).replace(/^v/, ''); return ID.test('v' + v) ? 'v' + v : null; }
  /* A cache name handed over as itself rather than as the whole CACHE="..." line. The documented
   * argument is "the id inside a cache name", and prism-build-desktop.yml passes exactly that -
   * prism-static-vc3c9c83 - so the reader has to take the id off the end of it. Until 10 Dec 2026 the
   * fallback only accepted a bare id, so the desktop build refused a correct payload with "carries no
   * build id" (run 48594645835), and the payload had done nothing wrong. */
  const tail = /(?:^|[-_])v([0-9a-z]+)$/.exec(s.trim());
  if (tail && tail[1] !== 'unstamped' && ID.test('v' + tail[1])) return 'v' + tail[1];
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

// A deployed pointer can be a tag even when built artifacts also have a content id.
// Read only the authoritative field, then compare each marker in that field's namespace.
export async function readPublishedPointer(product, root) {
  const spec = products[product]?.web?.published_pointer;
  if (!spec?.file || (!spec.json_field && !spec.regex)) {
    return { code: 3, message: `no published pointer is declared for ${product}` };
  }
  const source = (f) => /^https?:\/\//.test(root)
    ? new URL(f, `${root.replace(/\/+$/, '')}/`).href
    : path.join(root, f);
  const authoritative = spec.json_field ? `${spec.file}.${spec.json_field}` : spec.file;
  const reads = new Map();
  const readOnce = (f) => {
    if (!reads.has(f)) reads.set(f, read(source(f)));
    return reads.get(f);
  };
  const valuesFrom = (file, src) => {
    const hits = file.json_field
      ? [JSON.parse(src)?.[file.json_field]]
      : [...src.matchAll(new RegExp(file.regex, 'g'))].map(m => m[1]);
    return new Set(hits.filter(v => typeof v === 'string' && v.trim()));
  };
  let id;
  try {
    const ids = valuesFrom(spec, await readOnce(spec.file));
    if (ids.size > 1) return { code: 1, message: `${authoritative} contains conflicting values: ${[...ids].map(v => JSON.stringify(v)).join(', ')}` };
    [id] = ids;
  } catch (err) {
    return { code: 3, message: `${authoritative} could not be read: ${err.message}` };
  }
  if (typeof id !== 'string' || !id.trim() || id !== id.trim()) {
    return { code: 3, message: `${authoritative} is absent or is not a nonempty string` };
  }
  if (spec.pattern && !new RegExp(spec.pattern).test(id)) {
    return { code: 3, message: `${authoritative} has an invalid value: ${JSON.stringify(id)}` };
  }
  const mismatches = [], unreadable = [];
  for (const marker of spec.derived ?? []) {
    if (marker.live_only && !/^https?:\/\//.test(root)) continue;
    try {
      const src = await readOnce(marker.file);
      const label = marker.json_field ? `${marker.file}.${marker.json_field}` : marker.file;
      const values = valuesFrom(marker, src);
      if (marker.strip_pointer_prefix && !id.startsWith(marker.strip_pointer_prefix)) {
        unreadable.push(`${label} has an inapplicable pointer-prefix rule`); continue;
      }
      const expected = (marker.prefix ?? '') + id.slice(marker.strip_pointer_prefix?.length ?? 0);
      if (!values.size) unreadable.push(`${label} carries no readable derived marker`);
      else for (const observed of values) {
        if (observed !== expected) mismatches.push(`${label} says ${JSON.stringify(observed)}, expected ${JSON.stringify(expected)} from ${authoritative}=${JSON.stringify(id)}`);
      }
    } catch (err) {
      unreadable.push(`${marker.file} could not be read: ${err.message}`);
    }
  }
  if (mismatches.length) return { code: 1, message: [...mismatches, ...unreadable].join('; ') };
  if (unreadable.length) return { code: 3, message: unreadable.join('; ') };
  return { code: 0, id };
}

async function main() {
  const argv = process.argv.slice(2);
  const pick = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; };
  const page = pick('--page');
  const sw = pick('--sw');
  const cacheName = pick('--cache-name');
  const product = pick('--product') || 'prism';
  const pointerRoot = pick('--published-pointer');
  if (pointerRoot) {
    const result = await readPublishedPointer(product, pointerRoot);
    if (result.code) console.error(`${result.code === 1 ? 'MISMATCH' : 'COULD-NOT-RUN'}: ${result.message}`);
    else console.log(result.id);
    process.exitCode = result.code;
    return;
  }
  if (!page && !sw && !cacheName) {
    console.error('usage: stamp-id.mjs --page FILE|URL | --sw FILE|URL | --cache-name STRING | --published-pointer DIR|URL [--product NAME]');
    process.exit(2);
  }
  let id = null;
  let what = '';
  try {
    if (page) { what = page; id = idFromPage(await read(page)); }
    else if (sw) { what = sw; id = idFromSw(await read(sw), product); }
    else { what = cacheName; id = idFromCacheName(cacheName, product); }
  } catch (e) {
    console.error(`FAIL: could not read ${what}: ${e.message}`);
    process.exit(1);
  }
  if (!id) {
    const field = (() => { try { const b = buildSpec(product); return `${b.file} carries no line matching ${b.regex}`; } catch (e) { return e.message; } })();
    const shape = page ? 'carries no <meta name="build"> with an id in it' : sw ? field : 'carries no build id';
    console.error(`FAIL: ${what} ${shape}`);
    process.exit(1);
  }
  console.log(id);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
