#!/usr/bin/env node
/* Record the deployed ORION shell into site.html, so the snapshot the web-parity gates read is a page that
 * was actually live at a known time.
 *
 * Why this exists. site.html at the repo root is a recorded copy of the ORION shell, and until now nothing
 * wrote it: it was recorded by hand once, so every deploy of the shell left it further behind the thing it
 * claims to be a copy of, and a parity gate reading it compared the live page against a page from an
 * unknown day. Deleting it instead would make the gate read the deployed page directly, which is fine
 * until the deployed page is the thing that is broken - then the gate agrees with the bug.
 *
 * The rules this follows, each of them a defect that has bitten this repository before:
 *   - It refuses a page that is not the shell. A Pages project answers a missing path with the app's own
 *     index.html and a 200, so "it returned 200" proves nothing; the page must carry the shell's title and
 *     the shell's own language resolver, and be of a plausible size.
 *   - It refuses a page that is an error or a maintenance screen wearing the shell's title: the markers
 *     below are the shell's own code, not its branding.
 *   - It writes the bytes verbatim, with no header and no timestamp inside the file. A recorded snapshot
 *     that this tool edits is not a snapshot; the provenance lives beside it in site-html-record.json,
 *     which carries the URL, the fetch time, the build marker and the sha256 of what was written.
 *   - It does not write when the deployed bytes have not moved. A commit that changes nothing is noise,
 *     and noise in a snapshot's history is what makes people stop reading it.
 *
 * Usage:
 *   node tools/release/record-site-html.mjs                 # record; writes only if the page moved
 *   node tools/release/record-site-html.mjs --check         # report only, exit 1 if it is behind
 *   node tools/release/record-site-html.mjs --url <url>     # record a different host (a look variant)
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SNAPSHOT = join(ROOT, 'site.html');
const RECORD = join(HERE, 'site-html-record.json');

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

const URL_ = arg('url', 'https://orion-2t5.pages.dev/');
const CHECK_ONLY = has('check');
/* Markers the shell itself carries. Branding is not one of them: an error page can say ORION. */
const MARKERS = ['function devLang', 'LANGCODES'];
/* The product was renamed ORION to ORBIT and the deployed title followed, so the title check accepts both
   rather than pinning the recorder to a name that has already changed once. */
const TITLE = /<title>(ORBIT|ORION) by DATUM/;
const MIN_BYTES = 200000;

function die(msg) { console.error('record-site-html: ' + msg); process.exit(2); }
const sha = (s) => createHash('sha256').update(s).digest('hex');

const bust = URL_ + (URL_.includes('?') ? '&' : '?') + 'cb=' + Date.now();
let res, body;
try {
  res = await fetch(bust, { headers: { 'cache-control': 'no-cache', 'user-agent': 'datum-site-record/1' } });
  body = await res.text();
} catch (e) {
  die('the host did not answer: ' + e.message);
}
if (res.status !== 200) die('HTTP ' + res.status + ' from ' + URL_);
const type = res.headers.get('content-type') || '';
if (!/text\/html/i.test(type)) die('not an HTML document: content-type ' + type);
if (Buffer.byteLength(body) < MIN_BYTES) die('the page is ' + Buffer.byteLength(body) + ' bytes, below the ' + MIN_BYTES + ' a shell is - this is a stub or an error page');
for (const m of MARKERS) if (!body.includes(m)) die('the page does not carry the shell marker ' + JSON.stringify(m) + ' - refusing to record it as the shell');
if (!TITLE.test(body)) die('the page is not titled as the shell (expected ORBIT or ORION by DATUM) - refusing to record it');
if (/^\s*<!doctype html>/i.test(body) === false) die('the page does not begin with a doctype');

const build = (body.match(/<meta name="build" content="([^"]+)"/) || [])[1] || null;
const now = body.replace(/\?cb=\d+/, '');
const got = sha(now);

const before = existsSync(SNAPSHOT) ? readFileSync(SNAPSHOT, 'utf8') : '';
const was = before ? sha(before) : null;
const prev = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf8')) : null;

if (was === got) {
  console.log('record-site-html: unchanged - the deployed shell is byte-for-byte what site.html holds' + (build ? ' (build ' + build + ')' : ''));
  process.exit(0);
}
console.log('record-site-html: site.html is behind - deployed sha ' + got.slice(0, 12) + (build ? ' build ' + build : '') + ', snapshot sha ' + (was ? was.slice(0, 12) : 'none'));
if (CHECK_ONLY) process.exit(1);

writeFileSync(SNAPSHOT, now);
writeFileSync(RECORD, JSON.stringify({
  url: URL_,
  fetched_at: new Date().toISOString(),
  build,
  bytes: Buffer.byteLength(now),
  sha256: got,
  superseded: was,
  previous_fetched_at: prev ? prev.fetched_at : null,
}, null, 2) + '\n');
console.log('record-site-html: wrote site.html (' + Buffer.byteLength(now) + ' bytes, sha ' + got.slice(0, 12) + ') and ' + RECORD.replace(ROOT + '/', ''));
