#!/usr/bin/env node
/* ONE BUILD, ONE NAME - the page's stamp against the worker's cache name, read from the served host.
 *
 * Two products had two names for one build on 2026-12-20. The room's page said 1.5.56 while its feed said
 * 1.5.52, and FORGE's page said v89ba4b0 while its service worker's cache said forge-vbbeb887. The second is
 * the one that hurts a person: a phone holding an old cache name serves the old shell no matter what the page
 * says, so a fix that is live for a browser is not live for the phone - which is what he hit when the update
 * button did nothing.
 *
 * What this reads, and what it cannot: the page's <meta name="build"> and the worker's `const C="..."`, both
 * from the host, with a cache-buster because a cached document is not the running page. It answers one
 * question - do those two names describe one build - and nothing about whether a browser actually updated.
 *
 * States, kept apart on purpose:
 *   same       the two names agree (the product prefix is stripped before comparing)
 *   DISAGREE   they do not, and both were readable
 *   n/a        the product ships no service worker (no sw.js, or an sw.js with no cache name)
 *   UNPROVEN   the page or the worker could not be read - never counted as a pass
 *
 * Usage: check-worker-stamp.mjs [--json] [--self-test] [--only <product>]
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const bare = (id, product) => String(id || '').trim().replace(new RegExp('^' + product + '-'), '');

/* WHAT A PRODUCT STAMPS DIFFERS, SO THE COMPARISON READS THE NAME EACH ONE USES. Some stamp a build id
 * (forge: v05e7b7a in the page, forge-v05e7b7a in the worker). Some stamp a version in the cache name and the
 * version in the page (the room: alhayat-1.5.56 and alhayat-room-web-1.5.56). So: if both sides carry a build
 * id, those must match; if neither does, the versions must; and a page and a worker that each carry a DIFFERENT
 * kind of name is a disagreement in itself, because nobody can tell from the host which build is live. */
const ID = /v?([0-9a-f]{7,8})/;
const VER = /\d+\.\d+\.\d+/;
export function compare(product, pageMeta, swCache) {
  if (!pageMeta) return { state: 'UNPROVEN', why: 'the page declares no build stamp, so there is nothing to hold the worker to' };
  if (swCache === null) return { state: 'n/a', why: 'the product ships no service worker cache name' };
  if (!swCache) return { state: 'UNPROVEN', why: 'the worker answered but carries no cache name' };
  const page = bare(pageMeta, product), worker = bare(swCache, product);
  const pid = (page.match(ID) || [])[1] || '', wid = (worker.match(ID) || [])[1] || '';
  if (pid && wid) {
    return pid === wid
      ? { state: 'same', why: `page ${pageMeta} and worker ${swCache} are one build` }
      : { state: 'DISAGREE', why: `page ${pageMeta} and worker ${swCache} are two names for one build` };
  }
  if (pid || wid) {
    return { state: 'DISAGREE', why: `page ${pageMeta} names a build id and worker ${swCache} does not, so the host cannot say which build is live` };
  }
  const pv = (page.match(VER) || [''])[0], wv = (worker.match(VER) || [''])[0];
  if (!pv || !wv) return { state: 'UNPROVEN', why: `page ${pageMeta} and worker ${swCache} carry neither a build id nor a version to compare` };
  return pv === wv
    ? { state: 'same', why: `page ${pageMeta} and worker ${swCache} name one version` }
    : { state: 'DISAGREE', why: `page ${pageMeta} and worker ${swCache} name two versions` };
}

async function fetchText(url, ms = 20000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'cache-control': 'no-cache', 'user-agent': 'Mozilla/5.0 (worker-stamp-check)' } });
    if (!r.ok) return { ok: false, status: r.status, text: '' };
    return { ok: true, status: r.status, text: await r.text() };
  } catch (e) {
    return { ok: false, status: 0, text: '', error: String(e.message || e) };
  } finally { clearTimeout(t); }
}

async function checkProduct(product, site) {
  const cb = `?cb=${Date.now()}`;
  const page = await fetchText(site.replace(/\/?$/, '/') + cb);
  const meta = page.ok ? ((page.text.match(/<meta name="build" content="([^"]*)"/) || [])[1] || '') : '';
  const sw = await fetchText(site.replace(/\/?$/, '/') + 'sw.js' + cb);
  let cache = null;
  if (sw.ok) {
    // the cache name is a string in the worker: const C="x", const CACHE="x", const VERSION="x", or cacheName
    const m = sw.text.match(/(?:const\s+(?:C|CACHE|CACHENAME|VERSION|BUILD)\s*=\s*"([^"]*)"|cacheName\s*[:=]\s*"([^"]*)")/i);
    cache = m ? (m[1] || m[2] || '') : (sw.text.match(/([A-Za-z0-9._-]*v[0-9a-f]{7})/) || [])[1] || '';
  }
  const v = compare(product, meta, cache);
  return { product, site, page: meta, worker: cache, ...v, pageRead: page.ok, workerRead: sw.ok };
}

function selfTest() {
  let fail = 0;
  const ok = (n, c, g) => { if (c) console.log('PASS ' + n); else { console.log(`FAIL ${n} - got ${g}`); fail++; } };
  ok('agree, with the product prefix on the worker only', compare('forge', 'v05e7b7a', 'forge-v05e7b7a').state === 'same');
  ok('two names for one build is a disagreement', compare('forge', 'v89ba4b0', 'forge-vbbeb887').state === 'DISAGREE');
  ok('no worker is n/a, not a pass', compare('forge', 'v05e7b7a', null).state === 'n/a');
  ok('a worker with no cache name is unproven', compare('forge', 'v05e7b7a', '').state === 'UNPROVEN');
  ok('a page with no stamp is unproven', compare('forge', '', 'forge-v05e7b7a').state === 'UNPROVEN');
  ok('a version-stamping product compares versions', compare('room', 'alhayat-room-web-1.5.56', 'alhayat-1.5.56').state === 'same');
  ok('a version-stamping product that moved its page and not its worker disagrees', compare('room', 'alhayat-room-web-1.5.56', 'alhayat-1.5.52').state === 'DISAGREE');
  ok('an eight-character id is not truncated to seven', compare('eon', '7e256f30', 'eon-v7e256f30').state === 'same');
  console.log(fail ? `SELFTEST FAIL (${fail})` : 'SELFTEST PASS');
  process.exit(fail ? 1 : 0);
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) selfTest();
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : '';
const products = JSON.parse(readFileSync(join(HERE, 'products.json'), 'utf8'));
const rows = [];
for (const [name, spec] of Object.entries(products)) {
  if (only && name !== only) continue;
  const site = spec.site || (spec.web && spec.web.site) || '';
  if (!site || !/^https?:/.test(site)) continue;
  rows.push(await checkProduct(name, site));
}
if (argv.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); }
else {
  for (const r of rows) console.log(`${r.state.padEnd(9)} ${r.product.padEnd(12)} ${r.why}`);
  const disagree = rows.filter((r) => r.state === 'DISAGREE');
  const unproven = rows.filter((r) => r.state === 'UNPROVEN');
  const na = rows.filter((r) => r.state === 'n/a');
  console.log(`\n${rows.length - disagree.length - unproven.length - na.length}/${rows.length} serve one name for one build`
    + (disagree.length ? `; TWO NAMES: ${disagree.map((r) => r.product).join(', ')}` : '')
    + (unproven.length ? `; UNPROVEN, counted as neither: ${unproven.map((r) => r.product).join(', ')}` : '')
    + (na.length ? `; no worker: ${na.map((r) => r.product).join(', ')}` : ''));
}
process.exit(rows.some((r) => r.state === 'DISAGREE' || r.state === 'UNPROVEN') ? 1 : 0);
