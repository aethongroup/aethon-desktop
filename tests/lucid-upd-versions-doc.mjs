#!/usr/bin/env node
/* LUCID reads one static document, and this proves what it decides from it.
 *
 * Why this exists (2026-12-23): the desktop updater moved off /version/lucid/<os> - a Worker invocation on
 * every launch, and the account's allowance ran out on 22 Dec - onto the static https://datum-dl.pages.dev/
 * versions.json, read through the shared policy in lucid-desk-src/update-check.cjs. The policy is tested by
 * its own self-test, which this runs. The part this file tests is the reading: which row, and what verdict.
 *
 * Every case below is a planted document or a planted policy answer, because the failure this is guarding
 * against is not "the document is missing" - it is a reader that reports a verdict it did not measure. So
 * the cases that must NOT be reported as "current" are here beside the ones that must be reported as
 * "available": no row, no platform, no digest, a withheld row, a 304 with nothing cached, a 429, a broken
 * document, and a check the cadence skipped.
 *
 * Exit: 0 every case held, 1 one did not, 3 the policy module could not be run.
 */
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const UPD = require(path.join(root, 'lucid-desk-src/update-doc.cjs'));

let ok = 0, fails = 0;
const check = (cond, msg) => { if (cond) { ok++; console.log('  ok   ' + msg); } else { fails++; console.log('  FAIL ' + msg); } };

const row = (over) => Object.assign({
  state: 'build', version: '1.10.127', tag: 'lucid-desktop-v1.10.127', file: 'LUCID.Setup.1.10.127.exe',
  url: 'https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.127/LUCID.Setup.1.10.127.exe',
  size: 88432887, published: '2026-12-22T13:46:56Z',
  sha256: '0a148dfa0d788a620efd2d114fc9bdccc2ecef0af433d4db71b3cbefea851e00',
}, over || {});

const docOf = (platforms, over) => Object.assign({
  generated: '2026-12-22T23:26:43.799Z', staleAfter: '2026-12-23T00:56:43.799Z', generator: 'test',
  products: [{ product: 'lucid', label: 'LUCID', generated: '2026-12-22T23:26:43.799Z', staleAfter: '2026-12-23T00:56:43.799Z', platforms }],
}, over || {});

const decide = (result, cached, current, os) => UPD.decideFromCheck(result, cached || null, current || '1.10.121', { product: 'lucid', os: os || 'windows' });
const okBody = (d) => ({ kind: 'ok', status: 200, body: JSON.stringify(d) });

console.log('the versions document, as LUCID reads it');

/* 1. a row newer than what is running is an offer, with the digest inline so the download can be checked */
{
  const v = decide(okBody(docOf({ windows: row() })), null, '1.10.121');
  check(v.status === 'available', 'a newer row is an offer: ' + v.status);
  check(v.version === '1.10.127', 'the offer names the row version: ' + JSON.stringify(v.version));
  check(v.url === row().url, 'the offer carries the direct asset url');
  check(v.sha256Url === row().sha256, 'the offer carries the row sha256, so no second request is needed to check the download');
  check(v.errorKind === null, 'an offer is not an error');
}
/* 2. the same version is current, and an older row is current too - never a backwards offer */
check(decide(okBody(docOf({ windows: row() })), null, '1.10.127').status === 'current', 'the same version is current');
check(decide(okBody(docOf({ windows: row() })), null, '1.10.131').status === 'current', 'an older row is current, not a backwards offer');
check(decide(okBody(docOf({ windows: row() })), null, '1.10.9').status === 'available', 'version parts are numbers, not strings: 1.10.127 beats 1.10.9');
check(decide(okBody(docOf({ windows: row({ version: '1.10.9' }) })), null, '1.10.127').status === 'current', 'and 1.10.9 does not beat 1.10.127');

/* 3. every way of not having a usable row is unknown with its own reason, never "current" */
{
  const noProduct = decide(okBody({ generated: 'x', products: [{ product: 'forge', platforms: {} }] }), null, '1.10.121');
  check(noProduct.status === 'unknown' && noProduct.errorKind === 'check', 'a document with no lucid row is unknown, not current: ' + noProduct.error);
  check(/forge/.test(noProduct.error || ''), 'and it names the products the document does carry: ' + noProduct.error);
}
{
  const noPlat = decide(okBody(docOf({ linux: row() })), null, '1.10.121');
  check(noPlat.status === 'unknown' && noPlat.errorKind === 'check', 'a document with no windows row is unknown: ' + noPlat.error);
  check(/linux/.test(noPlat.error || ''), 'and it names the platforms it does carry: ' + noPlat.error);
}
{
  const noSha = decide(okBody(docOf({ windows: row({ sha256: undefined }) })), null, '1.10.121');
  check(noSha.status === 'unknown' && noSha.errorKind === 'row', 'a row with no sha256 is unknown: ' + noSha.error);
  check(/sha256/.test(noSha.error || ''), 'and the reason names the digest');
}
{
  const noUrl = decide(okBody(docOf({ windows: row({ url: undefined }) })), null, '1.10.121');
  check(noUrl.status === 'unknown' && /url/.test(noUrl.error || ''), 'a row with no url is unknown and says so: ' + noUrl.error);
}
{
  const withheld = decide(okBody(docOf({ windows: row({ state: 'withheld', notes: 'the release list disagrees with the site' }) })), null, '1.10.121');
  check(withheld.status === 'unknown' && withheld.errorKind === 'withheld', 'a withheld row is its own state, not an offer and not current: ' + withheld.error);
}
/* 3b. BOTH SHAPES, because the document changed shape under this reader on 2026-12-23: an array of products
 * at 23:26Z, an object keyed by product name at 00:23Z, the same rows inside both. A reader that understood
 * one would have answered "no row for lucid" on every launch from then on. */
{
  const asObject = { generated: 'x', products: { forge: { product: 'forge', platforms: {} }, lucid: { product: 'lucid', generated: 'x', platforms: { windows: row() } } } };
  const v = decide(okBody(asObject), null, '1.10.121');
  check(v.status === 'available' && v.shape === 'object', 'a document whose products is an object is read too: ' + v.status + ' shape=' + v.shape);
  const missing = decide(okBody({ products: { forge: { platforms: {} } } }), null, '1.10.121');
  check(missing.status === 'unknown' && /forge/.test(missing.error || ''), 'and a missing product names the keys it does carry: ' + missing.error);
  const asArray = decide(okBody(docOf({ windows: row() })), null, '1.10.121');
  check(asArray.shape === 'array', 'an array document still reports its shape: ' + asArray.shape);
}
check(decide(okBody({ products: 'not an array' }), null, '1.10.121').status === 'unknown', 'a document with no products is unknown');
check(decide({ kind: 'ok', status: 200, body: '{not json' }, null, '1.10.121').errorKind === 'check', 'a document that is not JSON is unknown, not current');

/* 4. a 304 is an answer, and what it means depends on whether this install has the row */
{
  const cached = row({ version: '1.10.127' });
  const v = decide({ kind: 'not-modified', status: 304 }, cached, '1.10.121');
  check(v.status === 'available' && v.notModified === true, 'a 304 with a cached row decides from the cache: ' + v.status);
  check(v.version === '1.10.127', 'and the cached row still names its version');
  const none = decide({ kind: 'not-modified', status: 304 }, null, '1.10.121');
  check(none.status === 'unknown' && none.errorKind === 'not_modified', 'a 304 with nothing cached is unknown, not current: ' + none.error);
}

/* 5. a check the cadence skipped measured nothing, so it claims nothing */
{
  const v = decide({ kind: 'skipped', why: 'checked-recently' });
  check(v.status === 'skipped', 'a skipped check has no verdict: ' + v.status);
  check(v.version === null || v.version === undefined, 'and it names no version');
}

/* 6. refusals and transport failures are unknown, and a 429 says what it is */
{
  const q = decide({ kind: 'refused', status: 429, body: 'error code: 1027' });
  check(q.status === 'unknown' && q.errorKind === 'network', 'a 429 is unknown, so a background check stays quiet: ' + q.error);
  check(/429/.test(q.error || ''), 'and the sentence names the 429');
  const r = decide({ kind: 'refused', status: 503 });
  check(r.status === 'unknown' && /503/.test(r.error || ''), 'a 503 is unknown and names the code');
  const e = decide({ kind: 'error', message: 'ENOTFOUND' });
  check(e.status === 'unknown' && e.errorKind === 'network' && /ENOTFOUND/.test(e.error || ''), 'a transport error is unknown and keeps its message');
}

/* 7. the real document, when asked for: the shape above is the shape it serves */
if (process.env.LUCID_LIVE_DOC === '1') {
  const res = await fetch('https://datum-dl.pages.dev/versions.json', { headers: { 'user-agent': 'lucid-test' } });
  const body = await res.text();
  const v = decide({ kind: 'ok', status: res.status, body }, null, '0.0.1', 'windows');
  check(v.status === 'available', 'the live document gives a windows row that is newer than 0.0.1: ' + v.status + ' ' + (v.error || ''));
  check(!!v.sha256Url && /^[0-9a-f]{64}$/i.test(v.sha256Url || ''), 'and that row carries a 64-hex sha256');
} else {
  console.log('  NOT RUN: the live document was not asked for (set LUCID_LIVE_DOC=1 to read it once)');
}

/* 8. the policy this reads through is tested by its own self-test, which has the 304 and the 429 in it */
{
  const r = spawnSync(process.execPath, [path.join(root, 'lucid-desk-src/update-check.cjs')], { encoding: 'utf8' });
  if (r.status === 0) {
    check(/self-test: \d+\/\d+ - 0 failed/.test(r.stdout || ''), 'the shared policy self-test passes: ' + ((r.stdout || '').trim().split('\n').pop() || ''));
  } else {
    check(false, 'the shared policy self-test did not pass (exit ' + r.status + '): ' + ((r.stdout || '') + (r.stderr || '')).trim().slice(0, 300));
  }
}

console.log('');
if (fails) { console.log('FAIL: ' + fails + ' check(s) failed'); process.exit(1); }
console.log('versions document: ' + ok + ' checks pass - the offer, the current row, and every way of not knowing');
process.exit(0);
