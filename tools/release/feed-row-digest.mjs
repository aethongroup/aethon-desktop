#!/usr/bin/env node
/* Does every row in the document name a file that exists, with the digest that file has?

 * Why this exists. 2026-12-31: PRISM 1.0.159 published at 18:44Z, its installers re-uploaded at 20:31Z
 * after a cancelled run left checksums for files that were not there, and the document generated at 19:15Z
 * sat between the two. All three desktop rows carried a sha256 that matched no downloadable file, and the
 * freshness check said NOT DUE with a sentence that was internally consistent and completely wrong.
 * feed-due decides due-ness from the newest release's TIMESTAMP, which is true of releases and false of
 * assets: a release can be old and its bytes can be new.
 *
 * So the question here is not "is the document old", it is "is the row true". For every row that names a
 * tag and a file, this reads the release, finds the file, and compares the row's stated digest with the
 * digest the file itself carries. GitHub reports the digest of a release asset, so this needs no download.
 *
 * Three states, kept apart:
 *   agree    the row's digest is the asset's digest
 *   disagree the row names a digest the file does not have, or names a file the release does not carry - exit 1
 *   unread   the release or the asset's digest could not be read - named, exit 3 when nothing could be measured
 *
 * Usage:
 *   GITHUB_TOKEN=... node tools/release/feed-row-digest.mjs                     # the live document
 *   node tools/release/feed-row-digest.mjs --feed /tmp/versions.json            # a document that once served
 *   node tools/release/feed-row-digest.mjs --product prism --feed /tmp/v.json   # one product
 *   node tools/release/feed-row-digest.mjs --selftest                           # planted rows, both directions
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const API = 'https://api.github.com';
const arg = (name, dflt) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt;
};
const has = (name) => process.argv.includes('--' + name);

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try { return fs.readFileSync('/workspace/lane-state/.gh-workflows-token', 'utf8').trim(); } catch { return ''; }
}

async function apiJson(path, tok) {
  const res = await fetch(API + path, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } });
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) throw new Error(path + ' answered ' + res.status);
  return { status: res.status, body: await res.json() };
}

/* The rows of a document that claim a file. A row without a tag or a file is not this question's subject:
 * a withheld cell has no bytes to disagree with, and a row with no digest cannot be compared - it is
 * reported as unread rather than counted as agreeing. */
export function rowsFromDocument(doc) {
  const out = [];
  const products = (doc && doc.products) || {};
  for (const product of Object.keys(products)) {
    const row = products[product] || {};
    const platforms = row.platforms || {};
    for (const os of Object.keys(platforms)) {
      const cell = platforms[os] || {};
      if (!cell.tag || !cell.file) continue;
      out.push({ product, os, tag: cell.tag, file: cell.file, sha256: typeof cell.sha256 === 'string' ? cell.sha256.toLowerCase() : null, repo: typeof cell.repo === 'string' ? cell.repo : null });
    }
  }
  return out;
}

/* What the release says about one file. Absent file and absent digest are different answers: the first is
 * the row naming something that is not there, the second is a release GitHub cannot be asked about. */
export function compareRow(row, release) {
  if (!release || !Array.isArray(release.assets)) return { state: 'unread', why: 'the release ' + row.tag + ' could not be read' };
  const asset = release.assets.find((a) => a && a.name === row.file);
  if (!asset) return { state: 'disagree', why: 'the row names ' + row.file + ' and the release ' + row.tag + ' does not carry it (it carries ' + (release.assets.map((a) => a.name).join(', ') || 'nothing') + ')' };
  const digest = typeof asset.digest === 'string' && /^sha256:/i.test(asset.digest) ? asset.digest.slice(7).toLowerCase() : null;
  if (!digest) return { state: 'unread', why: 'the release carries ' + row.file + ' and GitHub reports no digest for it, so the row\'s digest cannot be compared' };
  if (!row.sha256) return { state: 'unread', why: 'the row names ' + row.file + ' and states no sha256, so there is nothing to compare with ' + digest };
  if (digest === row.sha256) return { state: 'agree', why: row.file + ' carries ' + digest, digest };
  return { state: 'disagree', why: 'the row states ' + row.sha256 + ' for ' + row.file + ' and the file carries ' + digest, digest, stated: row.sha256 };
}

async function run() {
  const feed = arg('feed', '');
  const only = arg('product', '');
  let doc;
  if (feed) {
    const text = /^https?:/.test(feed) ? await (await fetch(feed)).text() : fs.readFileSync(feed, 'utf8');
    doc = JSON.parse(text);
  } else {
    const res = await fetch('https://datum-dl.pages.dev/versions.json', { headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) { console.log('COULD-NOT-RUN: the live document answered ' + res.status); process.exit(3); }
    doc = await res.json();
  }
  const tok = token();
  if (!tok) { console.log('COULD-NOT-RUN: no GITHUB_TOKEN, so no release can be read and nothing is claimed'); process.exit(3); }

  let rows = rowsFromDocument(doc);
  if (only) rows = rows.filter((r) => r.product === only);
  if (!rows.length) { console.log('COULD-NOT-RUN: the document names no row with a tag and a file, so nothing was measured'); process.exit(3); }

  const byTag = new Map();
  let agree = 0, disagree = 0, unread = 0;
  for (const row of rows) {
    const key = (row.repo || 'aethongroup/aethon-desktop') + ' ' + row.tag;
    if (!byTag.has(key)) {
      const [repo, tag] = key.split(' ');
      let got = null;
      try { got = await apiJson('/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag), tok); } catch (e) { got = { status: 0, body: null }; }
      byTag.set(key, got.status === 200 ? got.body : null);
    }
    const verdict = compareRow(row, byTag.get(key));
    const line = row.product + '/' + row.os + ' ' + row.tag + ' ' + row.file + ': ' + verdict.state.toUpperCase() + ' - ' + verdict.why;
    console.log(line);
    if (verdict.state === 'agree') agree += 1; else if (verdict.state === 'disagree') disagree += 1; else unread += 1;
  }
  console.log(`\n${rows.length} row(s): ${agree} agree, ${disagree} disagree, ${unread} could not be measured`);
  if (disagree) { console.log('FEED-ROW-DIGEST: FAIL - a row names bytes the release does not have, so a person downloading it gets something the page swears is something else'); process.exit(1); }
  if (!agree) { console.log('FEED-ROW-DIGEST: COULD-NOT-MEASURE - no row could be compared, so nothing is claimed'); process.exit(3); }
  console.log('FEED-ROW-DIGEST: PASS - every row that names a file names the digest that file carries');
}

function selftest() {
  let failed = 0;
  const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };
  const rel = (assets) => ({ assets });
  const row = { product: 'prism', os: 'windows', tag: 'prism-desktop-v1.0.159', file: 'PRISM-Setup-1.0.159.exe', sha256: 'a'.repeat(64) };
  check('a row whose digest is the file\'s digest agrees',
    compareRow(row, rel([{ name: row.file, digest: 'sha256:' + 'a'.repeat(64) }])).state === 'agree', 'not agree');
  check('a row whose digest the file does not have is a disagreement, and both digests are named',
    (() => { const v = compareRow(row, rel([{ name: row.file, digest: 'sha256:' + 'b'.repeat(64) }]));
      return v.state === 'disagree' && v.why.includes('a'.repeat(64)) && v.why.includes('b'.repeat(64)); })(), 'not a named disagreement');
  check('a row naming a file the release does not carry is a disagreement, not a pass',
    compareRow(row, rel([{ name: 'something-else.exe', digest: 'sha256:' + 'a'.repeat(64) }])).state === 'disagree', 'passed an absent file');
  check('a release that cannot be read is unread, never agreement',
    compareRow(row, null).state === 'unread', 'called an unreadable release agreement');
  check('a file with no digest is unread, never agreement',
    compareRow(row, rel([{ name: row.file }])).state === 'unread', 'called a missing digest agreement');
  check('a row stating no digest is unread, never agreement',
    compareRow({ ...row, sha256: null }, rel([{ name: row.file, digest: 'sha256:' + 'a'.repeat(64) }])).state === 'unread', 'called a missing row digest agreement');
  const doc = { products: { prism: { platforms: { windows: { tag: 't', file: 'f', sha256: 'c'.repeat(64) }, mac: { state: 'withheld' } } } } };
  check('a withheld cell is not a row this question is about',
    rowsFromDocument(doc).length === 1 && rowsFromDocument(doc)[0].os === 'windows', 'withheld cell was treated as a row');
  if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
  console.log('SELFTEST: every planted case behaved, in both directions');
}

if (IS_PROGRAM) {
  if (has('selftest')) selftest();
  else await run();
}
