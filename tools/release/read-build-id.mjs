#!/usr/bin/env node
/* Read a product's build id. The other half of tools/release/stamp-id.mjs, in its own file.
 *
 * stamp-id.mjs WRITES the id: bump the label, derive, stamp the carriers, derive again, and refuse unless
 * the two derivations agree. This file READS one back, out of a page, a service worker, a cache name or a
 * published pointer, so the shape of an id lives in one place instead of a regex per caller. The id was a
 * counter (v276) and is now a hash of the tree (v92be51a); three callers used to read a v92be51a page as
 * "v92" and fail a correct deploy with it.
 *
 * Why it is not inside stamp-id.mjs. It was, and on 2026-12-22 the five-step order was written into that
 * file and the reader's four modes went with it in the same rewrite (07d7556eb). Seven callers still asked
 * for them: this repo's published-pointer fixture, build-id.py's --published-pointer, PRISM's desktop build
 * and web release workflows, deploy-prism.sh, page-integrity.mjs and prism-payload-page.sh. The invariant
 * job went red on every push from 11:42 that day and stayed red for six hours. A tool that writes the id
 * and a tool that reads it are two jobs, and one file cannot be rewritten for one of them without breaking
 * the other. They are two files now, and a rewrite of either one leaves the other's callers alone.
 *
 *   node tools/release/read-build-id.mjs --page FILE|URL        the <meta name="build"> content
 *   node tools/release/read-build-id.mjs --sw FILE|URL          the product's cache name, as v<id>
 *   node tools/release/read-build-id.mjs --cache-name STRING    the id inside a cache name, as v<id>
 *   node tools/release/read-build-id.mjs --published-pointer DIR|URL --product NAME
 *     the pointer a deploy publishes, checked against every marker derived from it
 *
 * Exit 0 and print the id. Exit 1 FAIL: or MISMATCH: when there is no id, or when two markers disagree:
 * an empty read never passes, because a caller that compares against nothing has checked nothing. Exit 3
 * COULD-NOT-RUN: when the thing to read is absent or unreadable, which is a different sentence from a
 * mismatch and must not read as one. Exit 2 is a call this file does not understand.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/* The one shape. A counter and a content hash are both ids; anything else is not one. */
export const ID = /^v[0-9a-z]+$/;
export const STAMP = /<meta name="build" content="([^"]*)">/;

/* Where a product keeps its id is the product's business, declared in products.json, the same entry
 * stamp-build.mjs writes through and build-id.py blanks before hashing. This file used to carry PRISM's
 * field as "the one shape", which read a LUCID tree (const C = "v...") and a CORTEX tree (cortex-v...) as
 * carrying no id at all. A product with no entry throws, because a reader that cannot find the field must
 * not answer "no id": those are different sentences and only one of them is about the product. */
const here = path.dirname(fileURLToPath(import.meta.url));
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
  /* A cache name handed over as itself rather than as the whole CACHE="..." line. The documented argument
   * is "the id inside a cache name", and prism-build-desktop.yml passes exactly that (prism-static-vc3c9c83),
   * so the reader takes the id off the end of it. Until 10 Dec 2026 the fallback only accepted a bare id, so
   * the desktop build refused a correct payload with "carries no build id" (run 48594645835), and the
   * payload had done nothing wrong. */
  const tail = /(?:^|[-_])v([0-9a-z]+)$/.exec(s.trim());
  if (tail && tail[1] !== 'unstamped' && ID.test('v' + tail[1])) return 'v' + tail[1];
  return ID.test(s.trim()) ? s.trim() : null;
}

/* Every read has a deadline. A fetch with no signal does not fail slowly, it hangs, and a hung step holds
 * the concurrency group everything behind it needs (tools/ci/lint-unbounded-reads.py). */
export const READ_TIMEOUT_MS = Number(process.env.BUILD_ID_READ_TIMEOUT_MS || 15000);

async function read(target) {
  if (/^https?:\/\//.test(target)) {
    const res = await fetch(target, {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`${target} answered ${res.status}`);
    return res.text();
  }
  return fs.readFileSync(target, 'utf8');
}

/* A deployed pointer can be a tag even when built artifacts also have a content id. Read only the
 * authoritative field, then compare each marker in that field's namespace. */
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
    console.error('usage: read-build-id.mjs --page FILE|URL | --sw FILE|URL | --cache-name STRING | --published-pointer DIR|URL [--product NAME]');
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

/* --self-test: each case is a page, a service worker or a pointer with one thing wrong with it, and each
 * asserts the sentence, not only the exit code, so a different rule firing first fails the case instead of
 * standing in for it. It runs the functions the CLI runs, not a copy of them. */
async function selfTest() {
  const os = await import('node:os');
  const { spawnSync } = await import('node:child_process');
  let fails = 0;
  const case_ = (name, ok, detail = '') => {
    if (ok) console.log('PASS ' + name);
    else { console.log(`FAIL ${name}${detail ? ' - ' + detail : ''}`); fails++; }
  };
  case_('a page stamp reads a content id, not its digits', idFromPage('<meta name="build" content="v92be51a">') === 'v92be51a', String(idFromPage('<meta name="build" content="v92be51a">')));
  case_('a page with no stamp reads as no id', idFromPage('<html></html>') === null);
  case_('a service worker cache name reads as v<id>', idFromSw('const CACHE="prism-static-c3c9c83";', 'prism') === 'vc3c9c83', String(idFromSw('const CACHE="prism-static-c3c9c83";', 'prism')));
  case_('a cache name handed over whole reads its id', idFromCacheName('prism-static-vc3c9c83', 'prism') === 'vc3c9c83');
  case_('a bare id reads as itself', idFromCacheName('vc3c9c83', 'prism') === 'vc3c9c83');

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'read-build-id-self-'));
  const id = 't236-quick-entry3';
  const put = (f, v) => fs.writeFileSync(path.join(root, f), v);
  put('version.json', JSON.stringify({ b: id, id: 'v012abcd' }));
  put('sw.js', `const C='mahdy-${id}';`);
  put('index.html', `<script>const BUILD='${id}';</script>`);
  const ok = await readPublishedPointer('almahdy', root);
  case_('a pointer whose markers agree reads its id', ok.code === 0 && ok.id === id, JSON.stringify(ok));
  put('sw.js', `const C='mahdy-t235-older';`);
  const bad = await readPublishedPointer('almahdy', root);
  case_('a service worker one id behind is a mismatch, named with both ids',
    bad.code === 1 && /MISMATCH|sw\.js says "mahdy-t235-older", expected "mahdy-t236-quick-entry3"/.test(bad.message) && bad.message.includes('mahdy-t235-older'),
    JSON.stringify(bad));
  fs.rmSync(path.join(root, 'sw.js'));
  const gone = await readPublishedPointer('almahdy', root);
  case_('a service worker that is not there is could-not-run, not a mismatch', gone.code === 3 && /sw\.js could not be read/.test(gone.message), JSON.stringify(gone));
  const none = await readPublishedPointer('prism', root);
  case_('a product that declares no pointer is could-not-run', none.code === 3 && /no published pointer is declared/.test(none.message), JSON.stringify(none));
  fs.rmSync(root, { recursive: true, force: true });

  /* The CLI wiring, spawned, because the exit code is the contract every caller reads. */
  const self = fileURLToPath(import.meta.url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'read-build-id-cli-'));
  fs.writeFileSync(path.join(tmp, 'p.html'), '<meta name="build" content="vabc123">');
  const good = spawnSync(process.execPath, [self, '--page', path.join(tmp, 'p.html')], { encoding: 'utf8' });
  case_('the CLI prints the id and exits 0', good.status === 0 && good.stdout.trim() === 'vabc123', `${good.status} ${good.stdout}${good.stderr}`);
  const usage = spawnSync(process.execPath, [self], { encoding: 'utf8' });
  case_('a call with no mode is exit 2 and says the modes', usage.status === 2 && /usage: read-build-id\.mjs --page/.test(usage.stderr), `${usage.status} ${usage.stderr}`);
  fs.rmSync(tmp, { recursive: true, force: true });

  console.log(fails ? `FAIL: ${fails} case(s)` : 'VERDICT PASS: 11 cases');
  process.exit(fails ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--self-test')) selfTest();
  else main();
}
