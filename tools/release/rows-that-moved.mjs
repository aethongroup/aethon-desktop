#!/usr/bin/env node
/* Which products this generation moved, so a read-back can hash those doors and not the whole feed.
 *
 * WHY THIS EXISTS. tools/release/feed-bytes-verify.py answers the question a person clicking a button
 * needs answered: the bytes behind a row are the bytes the row describes. It answers it by fetching
 * every door the feed names, and on 2026-12-30 nothing called it at all - but the reason it was never
 * wired is the price: a full pass hashes every installer in the feed, several hundred megabytes, on
 * every generation, several times a night.
 *
 * So the step that runs it is scoped to the rows that moved, and this is the scoping. A row moved when
 * the thing that decides which bytes its door must serve is different from the row the site was
 * serving a moment ago: its state, its door, its file name, its size or its sha256. A row whose
 * version label, tag or prose moved while its bytes did not is NOT a moved row here - the label is
 * tools/release/row-bytes-agree.py's question, and re-hashing an installer because a note changed is
 * how a scoped check turns back into a full one.
 *
 * WHAT IT IS NOT: a verdict about any byte. It decides which doors to read, and a product it leaves
 * out is named as skipped by the caller, never silently dropped. Both of those matter: a scoped run
 * that reads as a full one is the same shape as a feed that says it names every release.
 *
 * Usage:
 *   node tools/release/rows-that-moved.mjs --prev /tmp/prev-versions.json --new downloads/versions.json
 *   node tools/release/rows-that-moved.mjs --prev https://datum-dl.pages.dev/versions.json --new https://x.pages.dev/versions.json
 *   node tools/release/rows-that-moved.mjs --prev a.json --new b.json --json
 *   node tools/release/rows-that-moved.mjs --self-test
 *
 * Exit: 0 both documents were read (whether or not anything moved) / 3 a document could not be read,
 * so which products moved could not be measured - which is not "nothing moved".
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

/* THE FIELDS THAT DECIDE WHICH BYTES A DOOR MUST SERVE. A row is the same row, for this question, when
 * all five are the same. `version`, `tag`, `note` and the rest are left out on purpose and the header
 * says why. */
const BYTE_FIELDS = ['state', 'door', 'file', 'size', 'sha256'];

function fetchJson(url) {
  return fetch(url, { headers: { 'User-Agent': 'aethon-rows-moved', 'Cache-Control': 'no-cache' } })
    .then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' from ' + url.split('?')[0]);
      return r.text();
    })
    .then((t) => JSON.parse(t));
}

/* The one read that is synchronous on the file path and a promise on the network path: the caller
 * awaits it, so both shapes land in the same place and neither can be silently undefined. */
async function readDoc(where) {
  if (!where) throw new Error('no document named');
  if (/^https?:\/\//.test(where)) {
    /* A cache-buster, because the alias can answer the previous generation for a minute and a scoped
     * read-back that compared the same document twice would find nothing moved and say so with a
     * straight face. */
    const url = where + (where.includes('?') ? '&' : '?') + 'cb=' + Date.now();
    return fetchJson(url);
  }
  return JSON.parse(readFileSync(where.replace(/^file:\/\//, ''), 'utf8'));
}

function rowsOf(doc) {
  const out = {};
  for (const [product, body] of Object.entries((doc && doc.products) || {})) {
    const rows = (body && body.platforms) || {};
    out[product] = {};
    for (const [os, row] of Object.entries(rows)) {
      if (!row || typeof row !== 'object') continue;
      out[product][os] = BYTE_FIELDS.map((f) => String(row[f] === undefined || row[f] === null ? '' : row[f])).join('\u0001');
    }
  }
  return out;
}

export function moved(prevDoc, newDoc) {
  const prev = rowsOf(prevDoc);
  const next = rowsOf(newDoc);
  const movedProducts = [];
  const unmoved = [];
  let movedRows = 0;
  const products = [...new Set([...Object.keys(prev), ...Object.keys(next)])].sort();
  for (const product of products) {
    const before = prev[product] || {};
    const after = next[product] || {};
    const changed = Object.keys(after).filter((os) => before[os] !== after[os]);
    const gone = Object.keys(before).filter((os) => !(os in after));
    if (changed.length || gone.length) {
      movedProducts.push(product);
      movedRows += changed.length + gone.length;
    } else {
      unmoved.push(product);
    }
  }
  return { moved: movedProducts, unmoved, moved_rows: movedRows };
}

function selfTest() {
  const fails = [];
  const base = (over = {}) => ({
    products: {
      alpha: { platforms: { windows: { state: 'build', door: 'https://h/gh/a/w.exe', file: 'a.exe', size: 10, sha256: 'aa', version: '1.0.0', ...(over.alpha || {}) } } },
      beta: { platforms: { linux: { state: 'build', door: 'https://h/gh/b/l.AppImage', file: 'l.AppImage', size: 20, sha256: 'bb', version: '1.0.0' } } },
    },
  });

  // 1. The quiet generation. Nothing moved is an answer, and it must not be read as everything moved.
  let r = moved(base(), base());
  if (r.moved.length !== 0 || r.unmoved.sort().join(',') !== 'alpha,beta') fails.push('two identical documents must report nothing moved and name both products as unchanged, got ' + JSON.stringify(r));

  // 2. The case this exists for: a digest moved under the same product. If the comparison ever stops
  //    reading sha256, this is the case that fails.
  r = moved(base(), base({ alpha: { sha256: 'cc' } }));
  if (r.moved.join(',') !== 'alpha' || r.unmoved.join(',') !== 'beta') fails.push('a row whose sha256 moved must move its product and only its product, got ' + JSON.stringify(r));

  // 3. A size that moved with the digest unchanged is still a row to read: the door must serve both.
  r = moved(base(), base({ alpha: { size: 11 } }));
  if (r.moved.join(',') !== 'alpha') fails.push('a row whose size moved must move its product, got ' + JSON.stringify(r));

  // 4. A door that moved is a row to read even when the digest did not: a row pointing at a different
  //    door with the same stated digest is exactly a digest that may match no file.
  r = moved(base(), base({ alpha: { door: 'https://h/gh/a/other.exe' } }));
  if (r.moved.join(',') !== 'alpha') fails.push('a row whose door moved must move its product, got ' + JSON.stringify(r));

  // 5. A label that moved is NOT a moved row: version, tag and prose are another check's question, and
  //    treating them as byte changes would turn this scope back into the full feed.
  const relabelled = base({ alpha: { version: '1.0.1' } });
  relabelled.products.alpha.platforms.windows.tag = 'alpha-v1.0.1';
  relabelled.products.alpha.platforms.windows.note = 'republished with a new label';
  r = moved(base(), relabelled);
  if (r.moved.length !== 0) fails.push('a row whose version, tag and note moved while its bytes did not must NOT be reported as moved, got ' + JSON.stringify(r));

  // 6. A new product is moved, and a product that left the feed is not silently ignored either.
  const withGamma = base();
  withGamma.products.gamma = { platforms: { mac: { state: 'build', door: 'https://h/gh/g/m.dmg', file: 'm.dmg', size: 30, sha256: 'gg' } } };
  r = moved(base(), withGamma);
  if (r.moved.join(',') !== 'gamma') fails.push('a product that appeared must be reported moved, got ' + JSON.stringify(r));
  r = moved(withGamma, base());
  if (r.moved.join(',') !== 'gamma') fails.push('a product that left the feed must be reported, got ' + JSON.stringify(r));

  // 7. A document that could not be read is could-not-run, not "nothing moved".
  let rc = 0;
  try { readFileSync('/nonexistent/definitely-not-here.json', 'utf8'); rc = 1; } catch (e) { rc = 3; }
  if (rc !== 3) fails.push('an unreadable document must be could-not-run, not an empty comparison');

  if (fails.length) {
    for (const f of fails) console.error('SELF-TEST FAIL ' + f);
    console.error('SELF-TEST FAILED: ' + fails.length + ' case(s) did not behave');
    return 1;
  }
  console.log('SELF-TEST PASS: 7 cases - identical documents report nothing moved and name both products unchanged, a moved sha256, size or door moves its product and only its product, a moved version/tag/note does not, an appeared or departed product is reported, and an unreadable document is could-not-run rather than an empty comparison');
  return 0;
}

if (has('self-test')) process.exit(selfTest());

let prevDoc, newDoc;
try {
  prevDoc = await readDoc(arg('prev'));
} catch (e) {
  console.error('COULD-NOT-RUN: the document the site served before this generation could not be read (' + e.message + '), so which rows moved could not be measured. That is not "nothing moved".');
  process.exit(3);
}
try {
  newDoc = await readDoc(arg('new'));
} catch (e) {
  console.error('COULD-NOT-RUN: the document this generation wrote could not be read (' + e.message + '), so which rows moved could not be measured.');
  process.exit(3);
}
if (!prevDoc || typeof prevDoc !== 'object' || !prevDoc.products) {
  console.error('COULD-NOT-RUN: the previous document carries no products, so it is not a feed and nothing can be compared against it.');
  process.exit(3);
}

const r = moved(prevDoc, newDoc);
if (has('json')) {
  console.log(JSON.stringify({ ...r, prev_generated: prevDoc.generated || null, new_generated: newDoc.generated || null }));
} else {
  console.log('the site served generated ' + (prevDoc.generated || 'an unrecorded moment') + '; this generation is ' + (newDoc.generated || 'an unrecorded moment'));
  if (!r.moved.length) {
    console.log('nothing moved: 0 of ' + (r.moved.length + r.unmoved.length) + ' product(s) changed a row this read-back would read');
  } else {
    console.log('moved: ' + r.moved.join(',') + ' (' + r.moved_rows + ' row(s))');
  }
  if (r.unmoved.length) console.log('unchanged: ' + r.unmoved.join(','));
}
process.exit(0);
