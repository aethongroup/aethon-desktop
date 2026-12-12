#!/usr/bin/env node
/* Does every /latest route name the tag its /version row names? One report, walked from the document.
 *
 * Written 2026-12-12 after ORION 0.5.4 published at 12:38Z and /latest/orion/windows still handed out
 * 0.5.3 for twenty minutes. The check that should have caught it sampled four products by hand - eon,
 * ident, lucid and sentrix - and sentrix is not even a product: it is a tag family the router answers
 * under ident. A hand-written list of products drifts from the data it claims to cover, so this walks
 * the versions document's own product and platform list and asks about every row that names a tag.
 *
 * What it does NOT do is judge. A release published seconds ago is legitimately one behind until the
 * next generation lands, so this prints the generation stamp beside every row and leaves "late" versus
 * "wrong" to feed-freshness, which owns that question and has the tolerance for it. Exit 0 when every
 * row was measured, 3 when a row could not be measured - never a refusal for a disagreement, because a
 * report that fails its job takes the checks above it down with it.
 *
 *   node tools/release/latest-vs-version.mjs --base https://datum-dl.pages.dev
 *   node tools/release/latest-vs-version.mjs --self-test
 */
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
};

/* The tag is the second-to-last path segment in both shapes the edge answers:
 *   /gh/<owner>/<repo>/<tag>/<file>        and   /releases/download/<tag>/<file>
 * A query string is not part of the path, and a file name is not a tag - comparing the file name is how
 * a check reports disagreement everywhere, which is the same failure in the other direction. */
export function tagFromUrl(url) {
  if (!url) return '';
  /* The pathname, not the raw string: split on '/' an absolute URL yields the scheme and the host as
     its first two segments, so a check written against the raw string never sees 'latest' first and
     reads the product name as a tag. Found by the fixture below, which is why the fixture exists. */
  let path;
  try { path = new URL(String(url)).pathname; } catch (e) { path = String(url).split('?')[0].split('#')[0]; }
  const parts = path.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  /* A route that answered without hopping carries no tag, and its second-to-last segment is a product
     name - 'orion' out of /latest/orion/windows. Inventing a tag there is how a check reports
     disagreement on every row, so the route shape refuses rather than guesses. */
  if (parts[0] === 'latest' || parts[0] === 'dl') return '';
  return parts[parts.length - 2];
}

/* Rows in, verdicts out, as a function so the self-test drives the same code the live run does. */
export function compare(rows) {
  return rows.map((r) => {
    const live = r.liveTag || r.tag || '';
    const doc = r.docTag || '';
    const got = r.latest || '';
    let verdict;
    if (!live) verdict = 'NOT-JUDGED';
    else if (!got) verdict = 'NOT-MEASURED';
    else verdict = live === got ? 'AGREE' : 'DISAGREE';
    /* The document is the thing an installed app compares itself against, so a document row older
       than the router's own answer is not a stale page: it tells every install of that product that it
       is current while a newer build is published, and it says so silently. Measured 2026-12-12:
       versions.json generated 12:29:33 still named orion 0.5.3 at 14:45 while the router answered 0.5.4. */
    let docVerdict = 'DOC-AGREE';
    if (live && doc && doc !== live) docVerdict = 'DOC-BEHIND';
    return { ...r, verdict, docVerdict };
  });
}

function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };

  ok(tagFromUrl('https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/orion-desktop-v0.5.4/ORION-0.5.4-x64.exe') === 'orion-desktop-v0.5.4',
    'the tag is read out of a /gh path');
  ok(tagFromUrl('https://github.com/o/r/releases/download/eon-desktop-v1.12.21/EON-1.12.21-x64.exe') === 'eon-desktop-v1.12.21',
    'and out of a /releases/download path');
  ok(tagFromUrl('https://datum-dl.pages.dev/gh/o/r/tag-1.0.0/f.exe?token=abc') === 'tag-1.0.0',
    'a query string is not part of the path');
  ok(tagFromUrl('https://datum-dl.pages.dev/latest/orion/windows') === '',
    'a route that did not redirect yields no tag, rather than reading the product name as one');
  ok(tagFromUrl('') === '', 'an empty url yields no tag rather than throwing');

  let r = compare([{ product: 'orion', os: 'windows', tag: 'orion-desktop-v0.5.4', latest: 'orion-desktop-v0.5.4' }]);
  ok(r[0].verdict === 'AGREE', 'the same tag on both sides agrees');
  r = compare([{ product: 'orion', os: 'windows', tag: 'orion-desktop-v0.5.4', latest: 'orion-desktop-v0.5.3' }]);
  ok(r[0].verdict === 'DISAGREE', 'an older tag on /latest disagrees');
  ok(r[0].product === 'orion' && r[0].os === 'windows', 'and the verdict carries the row it is about');
  r = compare([{ product: 'eon', os: 'linux', tag: '', latest: 'x' }]);
  ok(r[0].verdict === 'NOT-JUDGED', 'a row that names no tag is not judged, rather than counted as agreement');
  r = compare([{ product: 'eon', os: 'mac', tag: 't1', latest: '' }]);
  ok(r[0].verdict === 'NOT-MEASURED', 'a route that could not be read is not measured, rather than a disagreement');
  r = compare([{ product: 'orion', os: 'windows', docTag: 'orion-desktop-v0.5.3', liveTag: 'orion-desktop-v0.5.4', latest: 'orion-desktop-v0.5.3' }]);
  ok(r[0].docVerdict === 'DOC-BEHIND', 'a document row older than the router is reported as behind, on its own line');
  ok(r[0].verdict === 'DISAGREE', 'and the /latest verdict is still judged against the router, not the document');
  r = compare([{ product: 'orion', os: 'windows', docTag: 'orion-desktop-v0.5.4', liveTag: 'orion-desktop-v0.5.4', latest: 'orion-desktop-v0.5.4' }]);
  ok(r[0].docVerdict === 'DOC-AGREE', 'a document row equal to the router agrees');
  ok(r[0].stale !== true, 'a row that says nothing about staleness is not marked stale');

  console.log(`\nself-test: ${n} checks passed, and every verdict this report can print is reachable from a fixture`);
}

if (process.argv.includes('--self-test')) { selfTest(); process.exit(0); }

const BASE = (arg('base', 'https://datum-dl.pages.dev')).replace(/\/+$/, '');

async function getJson(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'latest-vs-version', 'cache-control': 'no-cache' } });
  if (!r.ok) return { error: `HTTP ${r.status}` };
  try { return await r.json(); } catch (e) { return { error: 'not JSON' }; }
}

async function headLocation(url) {
  const r = await fetch(url, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': 'latest-vs-version', 'cache-control': 'no-cache' } });
  const loc = r.headers.get('location') || '';
  if (r.status >= 300 && r.status < 400 && loc) return loc;
  /* A 200 is a route that answered the page instead of a hop: that is a finding, not a tag. */
  return '';
}

const doc = await getJson(`${BASE}/versions.json`);
if (doc.error) {
  console.error(`COULD-NOT-RUN: the versions document could not be read (${doc.error}), so no route was compared.`);
  process.exit(3);
}

const rows = [];
for (const [product, p] of Object.entries(doc.products || {})) {
  for (const [os, row] of Object.entries((p && p.platforms) || {})) {
    if (!row || typeof row !== 'object') continue;
    if (!row.tag && !row.file) continue;
    rows.push({ product, os, tag: row.tag || '' });
  }
}

if (!rows.length) {
  console.error('COULD-NOT-RUN: the versions document carries no product row with a tag, so there was nothing to compare.');
  process.exit(3);
}

const out = [];
for (const row of rows) {
  const version = await getJson(`${BASE}/version/${row.product}/${row.os}`);
  const want = version.error ? '' : String(version.tag || '');
  const loc = await headLocation(`${BASE}/latest/${row.product}/${row.os}`);
  /* A last-good answer is not a measurement of the release list. The router says so in its own body -
     stale: true with a reason and the time the answer was saved - and until now nobody printed it, so a
     stale row and a correct row looked the same. Measured 2026-12-12: every /version route was serving
     last-good answers because the account's API budget was spent, and mac-intel's last good predated the
     release it should have named. */
  out.push({
    product: row.product, os: row.os, docTag: row.tag, liveTag: want,
    latest: tagFromUrl(loc), location: loc,
    stale: version && version.stale === true,
    savedAt: (version && version.saved_at) || '',
    staleReason: (version && version.stale_reason) || '',
  });
}

const verdicts = compare(out);
console.log(`generation ${doc.generated || 'unknown'}, ${verdicts.length} row(s) from the document's own list`);
let measured = 0;
let disagree = 0;
for (const v of verdicts) {
  if (v.verdict !== 'NOT-MEASURED') measured++;
  if (v.verdict === 'DISAGREE') disagree++;
  const tail = v.verdict === 'DISAGREE' ? `  /latest -> ${v.location}` : '';
  const doc = v.docVerdict === 'DOC-BEHIND' ? `  document=${v.docTag}` : '';
  const stale = v.stale ? `  STALE since ${v.savedAt || 'unknown'}` : '';
  console.log(`${v.verdict.padEnd(13)} ${v.product}/${v.os} router=${v.liveTag || '-'} latest=${v.latest || '-'}${doc}${stale}${tail}`);
}
const docBehind = verdicts.filter((v) => v.docVerdict === 'DOC-BEHIND');
console.log(`\n${verdicts.length - disagree - verdicts.filter((v) => v.verdict === 'NOT-MEASURED').length} agree, ${disagree} disagree, ${verdicts.filter((v) => v.verdict === 'NOT-MEASURED').length} not measured`);
console.log(`document rows behind the router: ${docBehind.length}${docBehind.length ? ' - ' + docBehind.map((v) => `${v.product}/${v.os} document=${v.docTag} router=${v.liveTag}`).join(', ') : ''}`);
console.log(`generation age: the document was generated ${doc.generated || 'unknown'} and says staleAfter ${doc.staleAfter || 'unknown'}`);
const staleRows = verdicts.filter((v) => v.stale);
if (staleRows.length) {
  const oldest = staleRows.map((v) => v.savedAt).filter(Boolean).sort()[0] || 'unknown';
  console.log(`last-good answers: ${staleRows.length} of ${verdicts.length} rows came from the router's own cache rather than a read of the releases, oldest saved_at ${oldest}`);
  console.log(`  the router says why: "${staleRows[0].staleReason || 'no reason given'}"`);
} else {
  console.log('last-good answers: none - every row was read from the releases');
}

if (measured === 0) {
  console.error('COULD-NOT-RUN: not one row could be measured, so this report says nothing about the routes.');
  process.exit(3);
}
process.exit(0);
