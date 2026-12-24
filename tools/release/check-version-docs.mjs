/* The page and the version documents must cover the feed, checked once per generation.
 *
 * On 2026-12-13 a generation published a page with nine product rows while its own feed carried ten,
 * and the worker answered /version with 503 {"error":"incomplete"} for forge, eon, cortex, alhayat and
 * almahdy while the bytes served fine. The generator now refuses to publish a page that does not carry
 * every product its feed carries (derive-downloads.mjs), which covers the page. This covers the other
 * half, which the generator cannot see: /version is answered by the worker, a separate deploy.
 *
 * Reads the deployed page and the deployed feed, then asks /version for every product the page
 * advertises with a build row. One page, one feed, one request per product.
 *
 * Usage: node tools/release/check-version-docs.mjs [--base URL] [--worker URL]
 *        node tools/release/check-version-docs.mjs --doc URL     (one document, on its own)
 *        node tools/release/check-version-docs.mjs --self-test    (the two rules, both ways, no network)
 * Exit 0 all clear, 1 a product is missing or its version document is not a clean 200, 3 the source
 * could not be read (a broken run is never a green).
 */
import process from 'node:process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const BASE = arg('base', 'https://datum-dl.pages.dev');
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev');

/* --only <label/plat,...> re-reads just the rows a previous attempt named. Added 2026-12-23: the step that
   calls this script retries for up to two minutes when it disagrees, and every retry re-read the whole set -
   109 reads a time, against a host that had already answered 429 for 72 of them. A retry that names its rows
   costs disagreements x attempts instead. The re-read is counted and printed, never cached away: waiting for a
   lagging writer is the whole point of the retry, and a hidden re-read would be a hidden cost. */
const ONLY = (arg('only', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
const onlySet = new Set(ONLY);
let onlySkipped = 0;

/* WHAT THIS RUN SPENT, so a refusal names the spend and not only the symptom. Measured 2026-12-22 23:00Z: 109
   document reads plus their asset reads against one host, and the host answered 429 for 72 of them. Two checks
   in the same run read that host independently (this one and compare-mirror.sh), and neither said how many
   reads it had made. Every request below goes through counted(). */
const spend = new Map();
async function counted(url, opts) {
  let host = '?';
  try { host = new URL(url).host; } catch (e) {}
  spend.set(host, (spend.get(host) || 0) + 1);
  return fetch(url, opts);
}
function spendLine() {
  return [...spend.entries()].map(([h, n]) => `${n} read(s) to ${h}`).join(', ') || 'no reads';
}

/* THE EXPECTED SET IS DERIVED FROM THE FEED, AND ABSENCE FROM THE PAGE IS A DECISION IN A FILE.
 *
 * Until 2026-12-20 this was a constant: ten names, ALHAYAT last among them. The page stopped carrying an
 * Al-Hayat row when the user retired the classroom build that day, the feed kept six build rows for it
 * because its route is deliberately kept, and this gate went red on a product that had been removed on
 * purpose. A constant decides where the data should decide: it goes green by construction when a product
 * is added, and red by surprise when one is retired.
 *
 * So the set is every product the feed carries a build row for, minus the products named in
 * tools/release/unlisted-products.json - the same file the page generator reads, each entry carrying a
 * product, a reason and the date the decision was made. A product that is in the feed, absent from the
 * page and absent from that file still fails, which is the case that keeps the file from being a way to
 * make anything green.
 */
const LABEL = { 'alhayat-room': 'Al-Hayat Room' };   // the page's display name, where it is not the key
const UNLISTED_FILE = new URL('./unlisted-products.json', import.meta.url);

function readUnlisted(text) {
  const doc = JSON.parse(text);
  const list = Array.isArray(doc.products) ? doc.products : null;
  if (!list) throw new Error('unlisted-products.json carries no products array');
  const bad = list.filter((e) => !e || !e.product || !e.reason || !e.since);
  if (bad.length) throw new Error(`${bad.length} unlisted entr(y/ies) carry no product, reason and since: ${JSON.stringify(bad[0])}`);
  return new Map(list.map((e) => [String(e.product), e]));
}

/* Pure, so the self-test can drive it without a network or a file. Returns the page labels this run must
   find and the label -> feed key map the rest of the check uses. */
function deriveExpected(productKeys, unlisted) {
  const labels = [];
  const slug = {};
  for (const key of [...productKeys].sort()) {
    if (unlisted.has(key)) continue;
    const label = LABEL[key] || String(key).toUpperCase();
    labels.push(label);
    slug[label] = key;
  }
  return { labels, slug };
}

let EXPECTED = [];
let SLUG = {};

async function getJson(url, timeoutMs = 25000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await counted(url, { headers: { 'user-agent': 'check-version-docs', 'cache-control': 'no-cache' }, signal: ctl.signal });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = null; }
    return { status: res.status, text, body };
  } finally {
    clearTimeout(t);
  }
}

/* A version document has to agree with itself.
 *
 * Measured live on 2026-12-16: https://alhayat-room.aethongroup.workers.dev/version.json advertised
 * version 1.5.19 / versionCode 10519 while its apk field still pointed at
 * alhayat-room-android-v1.5.18/AlHayat-Room-1.5.18.apk. Every installed phone was offered an update that
 * downloaded, passed the sha256 the document carried, and was then refused by Android with "App not
 * installed" - because the file was the previous release and the phone had already installed it.
 *
 * Two rules, and they are different faults: the file the document names must be the version it advertises,
 * and the size and sha256 it carries must be the bytes at that URL. A document can pass the first and fail
 * the second (a re-cut asset under the same tag), and the live defect passed the second and failed the
 * first, which is why both are here rather than one. */
function versionInName(version, name) {
  const v = String(version || '').trim();
  if (!v) return false;
  const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A whole token: v1.5.18, -1.5.18., /1.5.18/. Not 1.5.1 inside 1.5.18, and not 5.18 inside 1.5.18.
  return new RegExp(`(^|[^0-9.])${esc}([^0-9.]|$)`).test(String(name || ''));
}

function documentProblems(doc, got) {
  const problems = [];
  const url = (doc && (doc.apk || doc.url)) || '';
  if (!url) return problems; // a document that names no file has nothing to agree with
  const advertised = String((doc && (doc.versionName || doc.version)) || '');
  if (!versionInName(advertised, url)) {
    problems.push(`it advertises ${advertised || '<no version>'} and the file it names is ${url.split('/').slice(-2).join('/')} - an installed phone would be offered that file as an update and refuse it as already installed`);
  }
  /* An unreadable file is not a disagreement and is not reported as one: the caller files it as a
     COULD-NOT-RUN with its own words, because a check that could not see must not borrow the words of a
     check that disagreed. Only a file that was read can disagree with what the document says about it. */
  if (got && !got.error) {
    if (doc.size != null && Number(doc.size) !== got.bytes) problems.push(`it says ${doc.size} bytes and the file is ${got.bytes}`);
    if (doc.sha256 && String(doc.sha256).toLowerCase() !== got.sha256) problems.push(`it says sha256 ${doc.sha256} and the file hashes ${got.sha256}`);
  }
  return problems;
}

/* A web row carries two kinds of number and they must not be compared to each other.
   The product's version is a semver the deployed app reports about itself (PRISM 1.0.134); the build is a
   commit-derived id that the tag and the zip's name carry (prism-web-v1a50dd0). Until 2026-12-16 this file
   applied the artifact rule to both, so it demanded that a web document advertise a version parsed out of a
   zip name - which failed five documents and then, when the generator was changed to satisfy it, broke
   PRISM's ship, which compares the document's .version against the build id it just deployed. Both reds
   were one mistake: two numbers treated as one.
   What a web row owes, then, is each number checked against its own kind:
     - the document's version equals the version the feed row carries, and that row's version is the app's
       own when the app declares one (the generator says which through versionSource);
     - the document's tag and file equal the row's, so the document describes the build the feed serves;
     - the build id the row carries appears in the file's name, so the file a person downloads is the build
       the document is about;
     - and the file answers, which readAsset already settles. */
function webDocumentProblems(doc, row, product) {
  const problems = [];
  const url = String((doc && (doc.apk || doc.url)) || '');
  const file = String((doc && doc.file) || url.split('/').pop() || '');
  const version = String((doc && (doc.versionName || doc.version)) || '');
  const tag = String((doc && doc.tag) || '');
  const rowVersion = String(row.version || '');
  const rowTag = String(row.tag || '');
  const rowFile = String(row.file || '');
  const build = String(row.build || '').replace(/^v/, '');
  if (version !== rowVersion) {
    problems.push(`it advertises ${version || '<no version>'} while the feed row carries ${rowVersion || '<none>'} - a client comparing its own version against this document is being told a number the feed does not serve`);
  }
  if (tag && rowTag && tag !== rowTag) problems.push(`it names tag ${tag} while the feed row serves ${rowTag}`);
  if (rowFile && file !== rowFile) problems.push(`it names file ${file} while the feed row serves ${rowFile}`);
  /* The build id is written with the product in front on some rows (forge-vf17b3cd) and bare on others
     (v1a50dd0), so the comparison is on the digest the two share: strip a leading v and a leading
     "<product>-", and ask whether what is left appears in the file name. */
  const slug = String(product || doc.product || row.product || '').replace(/[^a-z0-9-]/gi, '');
  const buildCore = build.replace(/^v/, '').replace(slug ? new RegExp('^' + slug + '-', 'i') : /(?!)/, '');
  if (buildCore && file && !file.includes(buildCore)) {
    problems.push(`the row's build is ${build} and the file it names is ${file} - the file a person downloads is not the build this document describes`);
  }
  return problems;
}

/* The bytes, or the reason they could not be read - and those are different answers.
   A transport error is retried a bounded number of times before it becomes an answer, because an aborted
   read is not a fact about the file. Measured 2026-12-17: the page run reported "4 of 95 check(s) disagree
   with the feed - LUCID/linux-deb, LUCID/linux-deb, ALHAYAT/mac, ALHAYAT/mac", and two of those four were
   one aborted read each, counted twice and filed as disagreements. The retry is for the aborted case only:
   a 404 is an answer and is returned on the first attempt. */
const ASSET_ATTEMPTS = 3;

async function readAsset(url) {
  // The size first, because it is one request and it settles most disagreements; the hash only when the
  // size agrees, so a 5 MB download happens once rather than on every run that could already tell.
  let last = '';
  for (let attempt = 1; attempt <= ASSET_ATTEMPTS; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 60000);
    try {
      /* ONE READ PER ASSET, NOT TWO. This used to send a HEAD and then a GET for every file: the HEAD only ever
         supplied content-length, and the GET's own response carries the same header for the same bytes. On a
         day of 95 files that is 95 requests spent to learn nothing the second request would not say, against a
         free tier the account is at 90% of. Measured 2026-12-20: aethon-dl is 85,549 of the account's 90,051
         requests, and this check is one of the four biggest readers of it.
         What is NOT lost: the declared length is still compared with the bytes actually read, because it comes
         from the same response that delivered them - a truncated download still disagrees with its own header.
         What is lost: nothing this check ever asserted. A HEAD-only failure used to be reported as "HEAD
         answered N"; it is now "GET answered N", the same fact from the one request that can also read bytes. */
      const res = await counted(url, { redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'check-version-docs' } });
      if (!res.ok) return { error: `GET answered ${res.status}`, attempts: attempt };
      const len = Number(res.headers.get('content-length'));
      const buf = Buffer.from(await res.arrayBuffer());
      return { bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), declaredLength: Number.isFinite(len) ? len : null, attempts: attempt };
    } catch (e) {
      last = e.message;
      if (attempt < ASSET_ATTEMPTS) await new Promise((r) => setTimeout(r, 2000 * attempt));
    } finally {
      clearTimeout(t);
    }
  }
  return { error: last, attempts: ASSET_ATTEMPTS };
}

const cb = Date.now();
const fails = [];
const couldNotRun = [];

/* A document the worker did not serve is not a document that disagrees with the feed.
 *
 * Measured 2026-12-17 04:01Z: five ALHAYAT platform reads answered 503 and the gate filed them as
 * "5 of 95 check(s) disagree with the feed". Cloudflare's own numbers for aethon-dl in that hour were
 * exactly five errors against 2,220 requests, and every one of those five routes answered 200 with the
 * feed's version minutes later - so the five lines named a one-minute break in the update path as a
 * disagreement about content. Both are red and they are not the same fault: a disagreement means the
 * document the updater reads says something the feed does not, and an unserved document means the updater
 * got nothing to read at all. A 5xx is retried first, because a worker restarting is not a fact about the
 * feed, and a 404 is left as an answer, because a route that says "this platform is not here" can genuinely
 * disagree with a feed that publishes it. */
const UNSERVED_ATTEMPTS = 3;
const unserved = [];
const throttled = [];

function routeOutcome(r) {
  if (!r) return 'unread';
  const doc = r.body || {};
  // 429 IS A QUOTA REFUSAL OF THIS CHECK, NOT A FACT ABOUT THE UPDATER'S DOCUMENT. Measured 2026-12-22 23:00Z:
  // 72 of 109 checks read "the updater's own path answered 429 while the feed carries <tag> - error unknown",
  // every product at once, and the run filed them as 72 disagreements with the feed. The host was refusing this
  // reader for quota; nothing was wrong with any document. Before this line 429 fell through to 'refused', and
  // 'refused' means "this route says the platform is not here", which is a real disagreement when the feed
  // publishes it.
  if (r.status === 429) return 'throttled';
  if (r.status >= 500 || (r.status === 200 && doc.error)) return 'unserved';
  if (r.status === 200) return 'served';
  return 'refused';
}

/* BLOCKED ON THE ACCOUNT: ONE READ BEFORE EIGHTY-THREE, AND NOT A VERDICT.
   Measured 2026-12-23: the account hit its Cloudflare plan limit at about 19:00Z, and this gate spent 83
   document reads against a Worker that answered 429 to every one of them, then reported a red. The run that
   did it (3667) was the publisher, so the feed froze at 19:00:59.822Z and stayed frozen for two hours - a
   refusal that was never a fault of any document cost the whole download page its next generation.
   The first document read is now a probe: if the host refuses it twice in a row, nothing else is asked, the
   generation is recorded as OWED rather than published or graded, and this exits 5 (blocked), which is
   neither a pass nor a failure of the documents. A host that answers gets the full walk, and the probe's
   answer is reused as that row's answer, so a green pass costs exactly what it always did. */
const BLOCKED_CONFIRMATIONS = 2;

/* Two refusals in a row, not one: a single 429 can be a burst. Both have to be quota answers, so a served
   probe followed by anything at all is not a block. Pure, so the self-test can assert it both ways. */
function accountBlocked(outcomes) {
  return outcomes.length >= BLOCKED_CONFIRMATIONS && outcomes.every((o) => o === 'throttled');
}

/* WHY THIS CHECK CANNOT STAND IN FRONT OF THE DEPLOY, WRITTEN DOWN SO NOBODY MOVES IT THERE.

   The router's /version document IS the deployed feed. tools/release/datum-dl-worker/worker.js:48 sets
   DOC_ORIGIN to https://datum-dl.pages.dev, and documentRows() (:55-58) derives every /version answer from
   DOC_ORIGIN + "/versions.json". There is no env var, no query parameter and no override: the answer is a
   function of the feed that is live.

   So a run of this file placed before the upload would compare THIS generation's rows with the PREVIOUS
   generation's document. Every row the generation changes disagrees by construction, and holding the deploy
   holds the very document the router reads, so those rows could never come to agree: the gate would red every
   run and stop the feed publishing altogether - the 2026-12-23 freeze, permanent and self-inflicted.

   That is why the gate that runs before the upload is --tree (see treeRowProblems below, which asks the tree
   what a tree can answer) and this walk stays after the deploy, where alone it can be asked. Main ruled this
   on 2026-12-24 09:05 after the ordering was measured rather than assumed.

   --tree <dir>: judge the generation in hand, with no network at all.

   Two rules, and both are classes this repo has paid for:
     - every product the feed carries a build row for has a row on the page (2026-12-13: nine rows on the page,
       ten in the feed);
     - every build row carries the fields a document is made from - version, tag, file, url, sha256 - and its
       digest object is in the tree and states the row's own digest and file (2026-12-16: a document that
       advertised 10519 while naming the 1.5.18 file; and a /sha256 path that answers a digest for a file the
       feed no longer hands out).
   What it cannot answer, and says it cannot: whether the router, reading this feed once it is live, agrees with
   it. That is the post-deploy walk, and nothing here pretends to replace it. */
const TREE_ROW_FIELDS = ['version', 'tag', 'file', 'url', 'sha256'];

/* One row, against what the tree must carry for the router to answer it. Pure: the digest objects' text is
   passed in, so the self-test can assert both ways without a tree on disk.

   TWO OBJECTS, AND THEY MUST AGREE. The generator writes the same document at the stable key
   (sha256/<product>/<os>.txt) and at the key that carries the digest (sha256/<product>/<os>/<digest>) while the
   change is in flight (derive-downloads.mjs, stage A). Main's addition, 2026-12-24 09:35: two objects that both
   exist and disagree is the one state that lets a person verify a download against the wrong hash, so agreeing
   is asserted, not assumed from the fact that one writer produced both. */
function treeRowProblems(product, os, row, digestText, addressedText) {
  const out = [];
  const label = `${product}/${os}`;
  for (const field of TREE_ROW_FIELDS) {
    const v = row ? row[field] : undefined;
    if (typeof v !== 'string' || !v.trim()) {
      out.push({ row: label, field, expected: `a non-empty ${field}`, got: v === undefined ? 'absent' : String(v),
        sentence: `the row ${label} carries no ${field}, so the document the router makes from it would name nothing a person can download` });
    }
  }
  const sha = row && typeof row.sha256 === 'string' ? row.sha256 : '';
  if (sha && !/^[0-9a-f]{64}$/i.test(sha)) {
    out.push({ row: label, field: 'sha256', expected: '64 hexadecimal characters', got: sha,
      sentence: `the row ${label} states sha256 ${sha}, which is not a sha256 - a digest nobody can check is a claim, not a check` });
  }
  /* THE DIGEST OBJECT IS PART OF THE ROW, NOT A SEPARATE FILE. The generator writes
     downloads/sha256/<product>/<os>.txt as "<digest>  <file>" (derive-downloads.mjs), and the router serves
     that same shape at /sha256/<product>/<os>. A row whose object is missing is a feed row promising a checksum
     path that answers nothing; a row whose object states a different digest is worse, because the person who
     checks their download gets a disagreement with a file that is fine. */
  const read = (text) => {
    if (text == null) return null;
    const parts = String(text).trim().split(/\s+/).filter(Boolean);
    return { stated: (parts[0] || '').toLowerCase(), named: parts.slice(1).join(' '), first: parts[0] || 'nothing' };
  };
  const file = row && row.file ? String(row.file) : '';
  const checkOne = (objPath, text, what) => {
    if (text == null) {
      out.push({ row: label, field: objPath, expected: `${objPath} in the tree`, got: 'absent',
        sentence: `the tree carries no ${what} at ${objPath} for ${label}, so /${objPath} answers nothing while the feed publishes a row for it` });
      return null;
    }
    const r = read(text);
    if (sha && r.stated !== sha.toLowerCase()) {
      out.push({ row: label, field: objPath, expected: sha, got: r.first,
        sentence: `the ${what} ${objPath} states ${r.first} while the row states ${sha} - a checksum for something other than the file being handed out` });
    }
    if (file && r.named !== file) {
      out.push({ row: label, field: objPath, expected: file, got: r.named || 'nothing',
        sentence: `the ${what} ${objPath} names ${r.named || 'no file'} while the row hands out ${file} - sha256sum -c would refuse the download it is meant to check` });
    }
    return r;
  };
  const stablePath = `sha256/${product}/${os}.txt`;
  const stable = checkOne(stablePath, digestText, 'digest object');
  /* THE KEY THAT CARRIES THE DIGEST. Named from the row's own digest, so the path a client asks for and the
     digest inside the document cannot be two different facts. */
  const addressedPath = `sha256/${product}/${os}/${sha || '<digest>'}`;
  const addressed = checkOne(addressedPath, addressedText, 'content-addressed digest object');
  if (stable && addressed && (stable.stated !== addressed.stated || stable.named !== addressed.named)) {
    out.push({ row: label, field: `${stablePath} vs ${addressedPath}`, expected: `${stable.stated}  ${stable.named}`,
      got: `${addressed.stated}  ${addressed.named}`,
      sentence: `the two digest objects for ${label} disagree: ${stablePath} says '${stable.stated}  ${stable.named}' and ${addressedPath} says '${addressed.stated}  ${addressed.named}' - a person checking their download against one of them would be checking it against a hash the other does not name` });
  }
  return out;
}

/* The page's own headings, compared with the products the feed carries. Kept as one function because the live
   walk and the tree walk must ask the identical question: a second copy of this is how two checks drift into
   disagreeing about the same page. */
function pageCoverageProblems(html, expected, slug, feedRows) {
  const headings = [...String(html || '').matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const norm = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const shown = expected.filter((label) => headings.some((h) => norm(h) === norm(label)));
  const out = [];
  for (const label of expected) {
    if (shown.includes(label)) continue;
    const carried = (feedRows[slug[label]] || {}).count || 0;
    out.push(`FAIL page: no row for ${label}` + (carried ? `, while the feed carries ${carried} build row(s) for ${slug[label]}` : '') + ` (the page's headings: ${headings.join(', ') || 'none'}). This product is in the feed, off the page and not in tools/release/unlisted-products.json - being absent on purpose is a decision with a reason and a date, and it belongs in that file.`);
  }
  return { problems: out, headings, shown };
}

/* --self-test: the two rules, both ways, against the document that was actually served on 2026-12-16 and
   the same document with its URL corrected. No network: the rules are pure and the asset answer is passed in. */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  let n = 0, bad = 0;
  const ok = (cond, name, detail) => { n += 1; if (cond) { console.log('ok   ' + name); } else { bad += 1; console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); } };
  const served = {
    version: '1.5.19', versionName: '1.5.19', versionCode: 10519,
    apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.18/AlHayat-Room-1.5.18.apk',
    size: 5140456, sha256: '5a784ce85d8811d11b427d4e9467be4abbaf1c362a4c40f23b2b8ba28410aafa',
  };
  const fixed = { ...served, apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.19/AlHayat-Room-1.5.19.apk' };
  const bytes = { bytes: 5140456, sha256: '5a784ce85d8811d11b427d4e9467be4abbaf1c362a4c40f23b2b8ba28410aafa' };

  const p1 = documentProblems(served, bytes);
  ok(p1.length === 1 && /advertises 1\.5\.19/.test(p1[0]) && /1\.5\.18\.apk/.test(p1[0]),
    'the document served on 2026-12-16 fails: it advertises 1.5.19 and names the 1.5.18 file', JSON.stringify(p1));
  ok(documentProblems(fixed, bytes).length === 0,
    'the same document with the URL corrected to 1.5.19 passes', JSON.stringify(documentProblems(fixed, bytes)));
  ok(documentProblems({ ...fixed, size: 1 }, bytes).some((x) => /1 bytes and the file is 5140456/.test(x)),
    'a size that is not the file\'s is refused, naming both numbers');
  ok(documentProblems({ ...fixed, sha256: 'f'.repeat(64) }, bytes).some((x) => /sha256/.test(x) && /hashes/.test(x)),
    'a sha256 that is not the file\'s is refused, naming both digests');
  /* The case is unchanged in intent - an asset that cannot be read is never a pass - and changed in shape,
     because the answer now has three states rather than two. It is not a disagreement (nothing was read, so
     nothing can disagree with what the document says) and it is not silence: the caller files it as a
     COULD-NOT-RUN with its own words, and this gate exits 3 on any of those. Both halves are asserted. */
  ok(documentProblems(fixed, null).length === 0 && documentProblems(fixed, { error: 'HEAD answered 404' }).length === 0,
    'an asset that could not be read yields no disagreement - it is filed as COULD-NOT-RUN and still fails the gate');
  ok(ASSET_ATTEMPTS >= 2, 'a transport error is retried before it is called an answer');
  ok(versionInName('1.5.1', served.apk) === false, 'a prefix is not the version: 1.5.1 does not match 1.5.18');
  ok(versionInName('1.5.18', served.apk) === true, 'the version the file really is does match it');
  ok(documentProblems({ version: '1.0.0' }, bytes).length === 0, 'a document that names no file has nothing to agree with');

  ok(routeOutcome({ status: 503, body: null }) === 'unserved',
    'a 503 is a document the worker did not serve, not a disagreement with the feed');
  ok(routeOutcome({ status: 200, body: { error: 'incomplete' } }) === 'unserved',
    'a 200 carrying the worker\'s own error is unserved too');
  ok(routeOutcome({ status: 200, body: { version: '1.5.19' } }) === 'served', 'a 200 with a document is served');
  ok(routeOutcome({ status: 404, body: { error: 'not_available' } }) === 'refused',
    'a 404 is an answer: the route says the platform is not there, and that can disagree with the feed');
  ok(routeOutcome({ status: 429, body: null }) === 'throttled',
    'a quota refusal is throttled, so it is neither served, refused, nor unserved');
  ok(routeOutcome(null) === 'unread', 'a read that never returned is unread, not unserved');
  /* THE BLOCK RULE, BOTH WAYS. It exists so a refusing host costs two reads instead of eighty-three and is
     not graded as a verdict on any document; a rule that blocked on one refusal would let a single burst
     freeze the publisher, and one that blocked on a refusal after a served answer would hide a real walk. */
  ok(accountBlocked(['throttled', 'throttled']) === true,
    'two quota refusals in a row block the walk instead of spending every read on the same refusal');
  ok(accountBlocked(['throttled']) === false, 'one refusal is not enough to call the account blocked');
  ok(accountBlocked(['throttled', 'served']) === false, 'a host that answers after one refusal is not blocked');
  ok(accountBlocked(['served', 'throttled']) === false, 'a served probe is never a block, whatever follows it');
  ok(accountBlocked([]) === false, 'no probe is not a block');
  ok(BLOCKED_CONFIRMATIONS >= 2, 'a block needs more than one answer');
  ok(UNSERVED_ATTEMPTS >= 2, 'an unserved document is retried before the run calls it a break');

  /* THE TWO CASES THE FILE EXISTS FOR, both ways. Without the second one the file becomes a way to make
     anything green, which is exactly what the constant was. */
  const feedKeys = ['forge', 'alhayat', 'alhayat-room'];
  const withFile = readUnlisted(JSON.stringify({ products: [{ product: 'alhayat', reason: 'retired', since: '2026-12-20' }] }));
  const inFile = deriveExpected(feedKeys, withFile);
  const notInFile = deriveExpected(feedKeys, new Map());
  ok(!inFile.labels.includes('ALHAYAT') && inFile.labels.includes('FORGE'),
    'a product the feed carries and the file names is not required to have a page row (alhayat), and the rest still are');
  ok(inFile.labels.includes('Al-Hayat Room'),
    'a product that is on the page is required under its display name, not its feed key');
  ok(notInFile.labels.includes('ALHAYAT'),
    'the same product, absent from the page and absent from the file, IS required - so a row that vanished without a decision fails the run');
  let refused = false;
  try { readUnlisted(JSON.stringify({ products: [{ product: 'x' }] })); } catch { refused = true; }
  ok(refused, 'an entry with no reason or no date is refused, because a decision without a reason is a silence');
  let refusedEmpty = false;
  try { readUnlisted(JSON.stringify({ nope: [] })); } catch { refusedEmpty = true; }
  ok(refusedEmpty, 'a file with no products array is refused rather than read as "nothing is unlisted"');
  const realFile = readUnlisted(readFileSync(UNLISTED_FILE, 'utf8'));
  ok(realFile.has('alhayat') && /2026-12-20/.test(realFile.get('alhayat').since),
    'the file in the tree names alhayat, the product this was written for, with its date');

  /* THE TREE RULES, BOTH WAYS. A guard that only runs the code and not the spec passed a change whose own
     fixtures refused it on 2026-12-23, so these are asserted here before the tree branch can use them. */
  const goodRow = { version: '1.0.59', tag: 'forge-web-v5f7fd95', file: 'forge-web-v5f7fd95.zip',
    url: 'https://github.com/aethongroup/aethon-desktop/releases/download/forge-web-v5f7fd95/forge-web-v5f7fd95.zip',
    sha256: '17aca8faf2906dbcddbaf908216001673515ebf1423e62c38c935c41097eeb4f' };
  const goodObj = `${goodRow.sha256}  ${goodRow.file}\n`;
  ok(treeRowProblems('forge', 'web', goodRow, goodObj, goodObj).length === 0,
    'a row with all five fields and two digest objects that state its own digest and file passes', JSON.stringify(treeRowProblems('forge', 'web', goodRow, goodObj, goodObj)));
  ok(treeRowProblems('forge', 'web', { ...goodRow, file: '' }, goodObj, goodObj).some((p) => p.field === 'file'),
    'a row with no file is refused, naming the field');
  ok(treeRowProblems('forge', 'web', { ...goodRow, sha256: '17aca8f' }, goodObj, goodObj).some((p) => p.field === 'sha256' && /not a sha256/.test(p.sentence)),
    'a truncated digest is refused as not being a sha256 at all');
  ok(treeRowProblems('forge', 'web', goodRow, null, goodObj).some((p) => /no digest object/.test(p.sentence)),
    'a row whose stable-key digest object is missing from the tree is refused, naming the path');
  ok(treeRowProblems('forge', 'web', goodRow, goodObj, null).some((p) => /no content-addressed digest object/.test(p.sentence)),
    'a row whose content-addressed object is missing is refused too - one key is not the other');
  ok(treeRowProblems('forge', 'web', goodRow, `${'f'.repeat(64)}  ${goodRow.file}\n`, goodObj).some((p) => p.expected === goodRow.sha256),
    'a digest object stating a different digest is refused, naming both digests');
  ok(treeRowProblems('forge', 'web', goodRow, goodObj, `${goodRow.sha256}  forge-web-v5f7fd96.zip\n`).some((p) => /names forge-web-v5f7fd96/.test(p.sentence)),
    'a content-addressed object naming a different file is refused, because sha256sum -c would then refuse the real download');
  /* THE TWO OBJECTS MUST AGREE, which is the case main added: both present, both a sha256, and different from
     each other. It can only be built by hand, which is exactly why it is asserted - a tree assembled by two runs
     is the shape that produces it. */
  const otherDigest = 'a'.repeat(64);
  const disagree = treeRowProblems('forge', 'web', { ...goodRow, sha256: otherDigest }, goodObj, `${otherDigest}  ${goodRow.file}\n`);
  ok(disagree.some((p) => /the two digest objects for forge\/web disagree/.test(p.sentence)),
    'two objects that both exist and disagree are refused, naming both documents', JSON.stringify(disagree.map((p) => p.sentence)));
  const treePage = '<h2>FORGE</h2><h2>EON</h2>';
  ok(pageCoverageProblems(treePage, ['FORGE', 'EON'], {}, {}).problems.length === 0, 'a page carrying every expected product passes');
  ok(pageCoverageProblems(treePage, ['FORGE', 'PRISM'], { PRISM: 'prism' }, { prism: { count: 2 } }).problems.some((s) => /no row for PRISM/.test(s)),
    'a product in the feed and off the page is refused, naming the product and the rows the feed carries');

  if (bad) { console.log(`self-test FAILED: ${bad} of ${n}`); process.exit(1); }
  console.log(`self-test: ${n} checks passed`);
  process.exit(0);
}

/* --doc <url>: one document, on its own, with the same two rules. The fleet check below only sees documents
   the Worker answers; a product that hosts its own pointer (ALHAYAT's room serves /version.json next to the
   APK) is not in that list, and this is how its lane asserts it. */
if (process.argv.includes('--doc')) {
  const url = arg('doc', '');
  if (!url) { console.log('COULD-NOT-RUN: --doc needs a URL'); process.exit(3); }
  const r = await getJson(url);
  if (r.status !== 200 || !r.body) { console.log(`COULD-NOT-RUN: ${url} answered ${r.status}, so there is no document to check`); process.exit(3); }
  const assetUrl = r.body.apk || r.body.url;
  const got = assetUrl ? await readAsset(assetUrl) : null;
  const problems = documentProblems(r.body, got);
  if (problems.length) { for (const x of problems) console.log(`FAIL ${url}: ${x}`); process.exit(1); }
  console.log(`OK ${url}: advertises ${r.body.versionName || r.body.version}${got ? ` and the file it names is that version, ${got.bytes} bytes hashing ${got.sha256.slice(0, 12)}...` : ''}`);
  process.exit(0);
}

/* --tree <dir>: the gate that CAN stand in front of the deploy, because it asks only what a tree knows.

   Exit 0 pass, 1 a row or the page cannot be answered from this generation, 3 the tree could not be read. Any
   non-zero exit writes the owed record, naming what held the deploy in the shape the rest of this fleet uses:
   which row, which field, which expected value. A debt object that only says "held" is a note to look it up
   again, which is the work it was meant to save. */
function writeOwed(record) {
  const path = process.env.OWED_FILE || '/tmp/owed-generation.json';
  try {
    writeFileSync(path, JSON.stringify(record, null, 2) + '\n');
    console.log(`OWED: written to ${path}`);
  } catch (e) {
    console.log(`OWED: could not be written to ${path} (${e.message}); the lines above are the record`);
  }
  return path;
}

if (IS_PROGRAM && process.argv.includes('--tree')) {
  const dir = arg('tree', '');
  if (!dir) { console.log('COULD-NOT-RUN: --tree needs the generated tree, for example --tree downloads'); process.exit(3); }
  const fromTree = (rel) => { try { return readFileSync(join(dir, rel), 'utf8'); } catch (e) { return null; } };
  const feedText = fromTree('versions.json');
  const buildText = fromTree('build.json');
  const htmlText = fromTree('index.html');
  const unlistedText = (() => { try { return readFileSync(UNLISTED_FILE, 'utf8'); } catch (e) { return null; } })();
  const missing = [];
  if (feedText == null) missing.push('versions.json');
  if (buildText == null) missing.push('build.json');
  if (htmlText == null) missing.push('index.html');
  if (unlistedText == null) missing.push('tools/release/unlisted-products.json');
  if (missing.length) {
    const sentence = `COULD-NOT-RUN: the tree at ${dir} carries no ${missing.join(', no ')} - a generation whose own files cannot be read has not been judged, and nothing about it was measured`;
    console.log(sentence);
    writeOwed({ kind: 'owed-generation', held_by: 'the tree gate (check-version-docs.mjs --tree)', reason: sentence,
      tree: dir, generation: null, commit: null, held: [], recorded_at: new Date().toISOString(),
      owed_to: 'the next run that produces a readable tree must publish and check this generation' });
    console.log(`OWED-GENERATION: unknown - the tree could not be read, so this run cannot say which generation it held`);
    process.exit(3);
  }
  let treeFeed, treeBuild, unlistedTree;
  try {
    treeFeed = JSON.parse(feedText); treeBuild = JSON.parse(buildText); unlistedTree = readUnlisted(unlistedText);
  } catch (e) {
    const sentence = `COULD-NOT-RUN: a file in the tree at ${dir} could not be parsed (${e.message}), so this generation was not judged`;
    console.log(sentence);
    writeOwed({ kind: 'owed-generation', held_by: 'the tree gate (check-version-docs.mjs --tree)', reason: sentence,
      tree: dir, generation: null, commit: null, held: [], recorded_at: new Date().toISOString(),
      owed_to: 'the next run that produces a readable tree must publish and check this generation' });
    process.exit(3);
  }
  const treeRows = {};
  for (const [prod, body] of Object.entries(treeFeed.products || {})) {
    const rows = Object.entries((body && body.platforms) || {}).filter(([, r]) => r && r.state === 'build');
    if (rows.length) treeRows[prod] = { count: rows.length, rows: Object.fromEntries(rows) };
  }
  const treeExpected = deriveExpected(Object.keys(treeRows), unlistedTree);
  const totalRows = Object.values(treeRows).reduce((a, r) => a + r.count, 0);
  console.log(`SOURCE (written by this generation, read from disk): ${dir}/build.json commit ${String(treeBuild.commit || 'unknown').slice(0, 8)} generated ${treeBuild.generated || 'unknown'}`);
  console.log(`FEED (written by this generation): generated ${treeFeed.generated || 'unknown'} | ${totalRows} build row(s) over ${Object.keys(treeRows).length} product(s) | ${treeExpected.labels.length} must have a page row`);
  console.log('SPEND: no network reads - the tree is on disk, which is the whole reason this gate can run before the upload');

  const problems = [];
  for (const line of pageCoverageProblems(htmlText, treeExpected.labels, treeExpected.slug, treeRows).problems) {
    problems.push({ row: 'page', field: 'row', expected: line.match(/no row for ([^(,]+)/) ? 'a row for ' + line.match(/no row for ([^(,]+)/)[1].trim() : 'a row', got: 'absent', sentence: line.replace(/^FAIL page: /, '') });
  }
  for (const [prod, body] of Object.entries(treeRows)) {
    for (const [os, row] of Object.entries(body.rows)) {
      const digestText = fromTree(`sha256/${prod}/${os}.txt`);
      const addressedText = row && row.sha256 ? fromTree(`sha256/${prod}/${os}/${row.sha256}`) : null;
      problems.push(...treeRowProblems(prod, os, row, digestText, addressedText));
    }
  }
  for (const p of problems) console.log(`FAIL ${p.row}: ${p.sentence}`);
  if (!problems.length) {
    console.log(`OK: every one of the ${totalRows} build row(s) in this generation carries version, tag, file, url and sha256, its digest object states that row's own digest and file at both keys - the stable one and the one that carries the digest - the two agree with each other, and the page carries a row for each of the ${treeExpected.labels.length} product(s) the feed carries - so the router, reading this feed once it is live, has a row it can answer for every product on it`);
    console.log('NOT MEASURED HERE: whether the router, reading this feed once it is live, agrees with it. That is the post-deploy walk, and it is the only place it can be asked.');
    process.exit(0);
  }
  const first = problems[0];
  const summary = `FAIL: ${problems.length} problem(s) in this generation over ${totalRows} build row(s) - first: ${first.row} ${first.field}, expected ${first.expected}, got ${first.got}`;
  console.log(summary);
  writeOwed({ kind: 'owed-generation', held_by: 'the tree gate (check-version-docs.mjs --tree)', reason: summary,
    tree: dir, generation: treeFeed.generated || null, commit: treeBuild.commit || null,
    rows: totalRows, products: Object.keys(treeRows).length, page_rows_expected: treeExpected.labels.length,
    problems: problems.length, held: problems.slice(0, 40),
    recorded_at: new Date().toISOString(),
    owed_to: 'the next run that finds a tree with none of these problems must publish this generation' });
  console.log(`OWED-GENERATION: ${treeFeed.generated || 'unknown'} (commit ${String(treeBuild.commit || 'unknown').slice(0, 8)}) was NOT published by this run, because the tree it built cannot be answered - ${first.row} ${first.field}, expected ${first.expected}, got ${first.got}`);
  process.exit(1);
}

let html = '';
try {
  // The one fetch in this file that had no deadline. On 2026-12-17 the deploy job sat in this step for
  // twelve minutes with no output and the run's updated_at never moved: an edge that holds the request
  // open hangs the whole page run, and every feed rebuild behind it in the concurrency queue - which is
  // how the hub's 1.1.7 release stayed off the update route while the release itself was published.
  // A page that cannot be read in 25 seconds is unmeasured, not current.
  //
  // And a note for whoever finds the queue hung next: this deadline cannot unstick a run that is
  // already inside the read. It stops the next one. The only exit for a step already hung is to
  // cancel the run, because a check that runs inside the run it is blocking can never release it.
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  let res;
  try {
    res = await counted(`${BASE}/?cb=${cb}`, { headers: { 'user-agent': 'check-version-docs', 'cache-control': 'no-cache' }, signal: ctl.signal });
    html = await res.text();
  } finally {
    clearTimeout(t);
  }
} catch (e) {
  console.log(`COULD-NOT-RUN: the page could not be read (${e.message})`);
  process.exit(3);
}

let feed = null;
let build = null;
/* Bounded re-read, because this runs seconds after the deployment that wrote these two files. The
   cache-buster defeats the edge cache; it does not defeat the alias, which can answer the previous
   deployment for a while after an upload - measured 2026-12-16, when this check read a worker's cached
   document and reported it as a disagreement between endpoints. A read that arrives before the write it
   is asking about is not a measurement, so it is re-read, with the reason printed once. */
const readWithRetry = async (url, valid, label) => {
  let lastErr = null;
  for (let i = 0; i < 6; i++) {
    try {
      const r = await getJson(url);
      if (valid(r.body)) return r;
      lastErr = new Error(label + ' carried nothing usable');
    } catch (e) { lastErr = e; }
    if (i === 0) console.log(`  ${label} was not readable on the first read (${String(lastErr.message).slice(0, 120)}); re-reading for up to 30s, because this runs seconds after the deployment that wrote it`);
    await new Promise((res) => setTimeout(res, 5000));
  }
  throw lastErr;
};
try {
  const r = await readWithRetry(`${BASE}/build.json?cb=${cb}`, (b) => b && b.generated, 'build.json');
  build = r.body;
  const f = await readWithRetry(`${BASE}/versions.json?cb=${cb}`, (b) => b && b.products, 'versions.json');
  feed = f.body;
} catch (e) {
  console.log(`COULD-NOT-RUN: the source could not be read (${e.message}), so this run cannot say which generation it judged`);
  process.exit(3);
}

/* WHO WROTE EACH DOCUMENT THIS PRINTS, SAID ON EVERY LINE.
 *
 * The check compares documents that do not come from the same writer: the page and the feed rows are the
 * generation this run produced, each /version document is answered by the Worker (a separate deploy), and the
 * bytes a document names are served by the release host. On 2026-12-18 a red here read as "3 of 95 checks
 * disagree with the feed - IDENT/windows, IDENT/linux, IDENT/linux-deb" and the three agreed minutes later: the
 * Worker was behind the feed, nothing was wrong with the deploy. A reader could not tell that from the output,
 * so they had to know the architecture. Every line says whose it is now, and the summary says which side to look
 * at - which is also what lets a caller decide whether to wait for a writer that is not this deploy. */
const WHO = {
  gen: 'written by this generation',
  worker: 'answered by the Worker, a separate deploy',
  host: 'served by the release host',
};
console.log(`SOURCE (${WHO.gen}): build.json commit ${String(build.commit || 'unknown').slice(0, 8)} generated ${build.generated}`);

const feedRows = {};
const feedUrls = {};
for (const [prod, body] of Object.entries(feed.products || {})) {
  const rows = Object.entries((body && body.platforms) || {}).filter(([, r]) => r && r.state === 'build');
  if (rows.length) feedRows[prod] = { count: rows.length, rows: Object.fromEntries(rows) };
  feedUrls[prod] = Object.fromEntries(rows.map(([plat, r]) => [plat, r && r.url]));
}
console.log(`FEED (${WHO.gen}): generated ${feed.generated || 'unknown'} | ${Object.values(feedRows).reduce((a, b) => a + b.count, 0)} build row(s) over ${Object.keys(feedRows).length} product(s)`);

/* Derived here, after the feed, because the feed is what decides. A file that cannot be read is a
   COULD-NOT-RUN, not an empty exclusion list: an unreadable file would silently turn every unlisted
   product into a failure, and a missing exclusion list is not the same fact as no exclusions. */
let unlisted;
try {
  unlisted = readUnlisted(readFileSync(UNLISTED_FILE, 'utf8'));
} catch (e) {
  console.log(`COULD-NOT-RUN: tools/release/unlisted-products.json could not be read (${e.message}), so which products are deliberately off the page was not measured.`);
  process.exit(3);
}
({ labels: EXPECTED, slug: SLUG } = deriveExpected(Object.keys(feedRows), unlisted));
console.log(`EXPECTED: ${EXPECTED.length} of ${Object.keys(feedRows).length} feed product(s) must have a page row | ${unlisted.size} named in unlisted-products.json as deliberately absent`);

/* The row's heading is the product's display name, and a display name is not the label: the page calls
   ALHAYAT "Al-Hayat", so a regex for the label missed a row that was there and answered "no row for
   ALHAYAT" while the page carried its six links. Measured 2026-12-16: the heading list was FORGE, EON,
   LUCID, IDENT, PRISM, CORTEX, REDLINE, ALMAHDY, NUR, Al-Hayat, Al-Hayat Room, FERRY, ORION, STASH.
   Compared by normalised text (upper case, letters and digits only) so punctuation and casing cannot
   hide a row, and compared exactly rather than by prefix: "Al-Hayat Room" is a different row from
   "Al-Hayat", and a prefix test would let the Room row stand in for the product row that was missing.
   When a heading gains a suffix this goes red and prints the headings it read, which is the right way
   to be wrong. */
const coverage = pageCoverageProblems(html, onlySet.size ? [] : EXPECTED, SLUG, feedRows);
const headings = coverage.headings;
const shown = coverage.shown;
for (const line of coverage.problems) fails.push(line);

/* The path that matters is the one the updaters use: /version/<product>/<os>, with the OS in the path.
   Measured 2026-12-13 13:38 EET: all 27 product/platform pairs answered 200 on both
   aethon-dl.aethongroup.workers.dev and datum-dl.pages.dev, with the version the feed carried. The
   whole-product document /version/<product> answered 503 {"error":"incomplete"} on both hosts, so an
   assertion on that path would have called a working updater broken. */
/* THE PROBE, before the walk. One row, asked twice at most, and only a host that answers gets the rest. */
const probeReads = new Map();
let probeTarget = null;
for (const label of EXPECTED) {
  const slug = SLUG[label];
  if (!feedRows[slug]) continue;
  const plats = Object.keys(feedRows[slug].rows).sort();
  if (plats.length) { probeTarget = { label, slug, plat: plats[0], row: feedRows[slug].rows[plats[0]] }; break; }
}
if (probeTarget && !onlySet.size) {
  const probeOutcomes = [];
  for (let i = 1; i <= BLOCKED_CONFIRMATIONS; i++) {
    const url = `${WORKER}/version/${probeTarget.slug}/${probeTarget.plat}?refresh=1&cb=${cb}${i > 1 ? '-confirm' : ''}`;
    const r = await getJson(url);
    const outcome = routeOutcome(r);
    probeOutcomes.push(outcome);
    if (outcome !== 'throttled') { probeReads.set(`${probeTarget.slug}/${probeTarget.plat}`, r); break; }
    if (i < BLOCKED_CONFIRMATIONS) await new Promise((res) => setTimeout(res, 1500));
  }
  if (accountBlocked(probeOutcomes)) {
    const asked = Object.values(feedRows).reduce((a, r) => a + r.count, 0);
    const owed = {
      kind: 'owed-generation',
      reason: 'BLOCKED-ON-THE-ACCOUNT: the Worker answered a quota refusal to the first document read, twice',
      generation: feed.generated || null,
      commit: build.commit || null,
      document_reads_asked: asked,
      probe_route: `/version/${probeTarget.slug}/${probeTarget.plat}`,
      probe_status: 429,
      spend: spendLine(),
      recorded_at: new Date().toISOString(),
      owed_to: 'the next run that finds the host answering must publish this generation and check its documents',
    };
    const owedPath = process.env.OWED_FILE || '/tmp/owed-generation.json';
    try {
      const fs = await import('node:fs');
      fs.writeFileSync(owedPath, JSON.stringify(owed, null, 2));
      console.log(`OWED: written to ${owedPath}`);
    } catch (e) {
      console.log(`OWED: could not be written to ${owedPath} (${e.message}); the line below is the record`);
    }
    /* "NOT PUBLISHED" WAS A CLAIM THIS FILE CANNOT MAKE. Measured 2026-12-23 23:33 EET: production's
       build.json named commit 8a320b70 generated 21:17:36.435Z from run 3670, whose deploy job was blocked at
       this very gate - so the page publishes and this verifies afterwards, it does not stand in front of the
       publish. What is owed is the check, and whether the generation is live is a fact to read from
       build.json, not one to assert here. */
    console.log(`OWED-GENERATION: ${owed.generation} (commit ${String(owed.commit || 'unknown').slice(0, 8)}) has NOT had its documents checked. Read build.json before treating it as unpublished - this gate verifies the generation, it does not hold it back. The check is owed, not green and not red.`);
    console.log(`BLOCKED-ON-THE-ACCOUNT: /version/${probeTarget.slug}/${probeTarget.plat} answered a quota refusal twice in a row, so the host is refusing this reader and the other ${Math.max(asked - 1, 0)} document(s) were not asked. Nothing here is a verdict on any document, and nothing about the deployment was measured. SPEND: ${spendLine()}`);
    process.exit(5);
  }
}

const perPlatform = {};
for (const label of EXPECTED) {
  const slug = SLUG[label];
  if (!feedRows[slug]) continue;
  for (const [plat, row] of Object.entries(feedRows[slug].rows)) {
    if (onlySet.size && !onlySet.has(`${label}/${plat}`)) { onlySkipped++; continue; }
    let r = probeReads.get(`${slug}/${plat}`) || null, lastErr = '';
    for (let attempt = 1; r === null && attempt <= UNSERVED_ATTEMPTS; attempt++) {
      try {
      /* refresh=1 as well as the cache-buster: the worker caches the generated document, and this check
         runs seconds after that document was deployed. On 2026-12-16 it read IDENT/web as 5f6635293e70
         from the previous document while the feed it had just read carried 2.2.52 - the check was
         measuring the worker's cache and calling it a disagreement between endpoints. deploy-prism.sh
         asks the same route the same way. A cached answer is not a measurement: a check that reads a
         worker route without asking it to look again is comparing the present to the past, and the
         difference reads exactly like a defect in the thing being checked. */
        r = await getJson(`${WORKER}/version/${slug}/${plat}?refresh=1&cb=${cb}`);
        lastErr = '';
        if (r.status < 500) break;
      } catch (e) {
        r = null; lastErr = e.message;
      }
      if (attempt < UNSERVED_ATTEMPTS) await new Promise((res) => setTimeout(res, 2000 * attempt));
    }
    if (!r) {
      couldNotRun.push(`COULD-NOT-RUN: /version/${slug}/${plat} could not be read (${lastErr || 'no answer'}) after ${UNSERVED_ATTEMPTS} attempt(s)`);
      continue;
    }
    const doc = r.body || {};
    const outcome = routeOutcome(r);
    if (outcome === 'throttled') {
      throttled.push(`COULD-NOT-MEASURE version ${label}/${plat}: the host answered 429 (quota) while the feed carries ${row.tag}, so whether the updater's document agrees was not measured - this is not a disagreement with the feed and is not counted as one`);
      continue;
    }
    if (outcome === 'unserved') {
      unserved.push(`UNSERVED version ${label}/${plat}: the updater's own path answered ${r.status}${doc.error ? ` (${doc.error})` : ''} on ${UNSERVED_ATTEMPTS} attempt(s) while the feed carries ${row.tag} - the updater got no document to read, which is a break in the update path and NOT a disagreement with the feed`);
      perPlatform[`${slug}/${plat}`] = { serves: false, doc };
      continue;
    }
    const serves = outcome === 'served';
    perPlatform[`${slug}/${plat}`] = { serves, doc };
    if (!serves) {
      fails.push(`FAIL version ${label}/${plat}: the updater's own path answered ${r.status} while the feed carries ${row.tag} - error ${doc.error || 'unknown'}`);
      continue;
    }
    const served = String(doc.version || doc.tag || '');
    const stated = String(row.version || row.tag || '');
    if (served && stated && served !== stated) {
      fails.push(`FAIL version ${label}/${plat}: the document (${WHO.worker}) is told ${served} while the feed row (${WHO.gen}) carries ${stated} - one of the two writers is behind, and this line says which side each value came from`);
    }
    // The document has to agree with itself as well as with the feed: the file it names is the version it
    // advertises, and the size and sha256 it carries are the bytes at that URL.
    if (doc.apk || doc.url) {
      const assetUrl = doc.apk || doc.url;
      const got = await readAsset(assetUrl);
      const readable = got && !got.error ? got : null;
      const problems = plat === 'web' ? webDocumentProblems(doc, row, slug) : documentProblems(doc, readable);
      for (const problem of problems) {
        fails.push(`FAIL document ${label}/${plat} (${WHO.worker}): ${problem}`);
      }
      /* Three states, not two: agrees, disagrees, unknown. The unknown is printed as COULD-NOT-RUN with its
         own count, so an aborted read is never laundered into a content verdict - and never dropped either,
         because the gate still exits non-zero while it stands. */
      if (got && got.error) {
        couldNotRun.push(`COULD-NOT-RUN: document ${label}/${plat} (${WHO.worker}): the file it names (${WHO.host}) could not be read (${got.error}) after ${got.attempts} attempt(s), so whether it is the bytes this document describes is NOT MEASURED - this is not a disagreement and is not counted as one`);
      } else if (!fails.some((f) => f.includes(`document ${label}/${plat}`))) {
        console.log(`document ${label}/${plat} (${WHO.worker}): names ${served} and the file it names (${WHO.host}) is that version, ${got.bytes} bytes hashing ${got.sha256.slice(0, 12)}...`);
      }
    }
  }
}

/* The aggregate document is printed, and it stops being informational the moment its own claim
   disagrees with what the per-platform paths serve: a document that says a platform failed while that
   platform answers 200 is telling a lie about itself, and the day something depends on it that lie
   becomes an outage. */
for (const label of (onlySet.size ? [] : EXPECTED)) {
  const slug = SLUG[label];
  if (!feedRows[slug]) continue;
  let r;
  try {
    r = await getJson(`${WORKER}/version/${slug}?cb=${cb}`);
  } catch (e) {
    couldNotRun.push(`COULD-NOT-RUN: /version/${slug} could not be read (${e.message})`);
    continue;
  }
  const doc = r.body || {};
  const claims = new Set([...(Array.isArray(doc.failed) ? doc.failed : []), ...(Array.isArray(doc.absent) ? doc.absent : [])]);
  for (const [plat, entry] of Object.entries(doc.platforms || {})) {
    if (entry && entry.error) claims.add(plat);
  }
  const wrong = [...claims].filter((plat) => (perPlatform[`${slug}/${plat}`] || {}).serves);
  if (wrong.length) {
    fails.push(`FAIL aggregate /version/${slug} disagrees with its own per-platform answers: it calls ${wrong.join(', ')} unavailable or failed while /version/${slug}/<os> serves each of them`);
  } else if (r.status !== 200) {
    console.log(`INFO whole-product /version/${slug} answers ${r.status} (${doc.error || 'unknown'}); no per-platform answer contradicts it`);
  }
}

/* WHAT THIS ATTEMPT COST, printed every time so a retry's price is visible beside its verdict. */
console.log(`SPEND: ${spendLine()}` + (onlySet.size ? ` (scoped to ${ONLY.length} row(s): ${ONLY.join(', ')}; ${onlySkipped} row(s) skipped)` : ''));
for (const line of couldNotRun) console.log(line);
for (const line of throttled) console.log(line);
for (const line of unserved) console.log(line);
const asked = Object.values(feedRows).reduce((a, r) => a + r.count, 0) + EXPECTED.length;
const unservedNames = unserved.map((l) => ((l.match(/^UNSERVED version ([^:]+?)(?::|$)/) || [, '?'])[1] || '?').trim());
const unservedClause = unserved.length
  ? ` Separately, ${unserved.length} document(s) were not served at all and are NOT counted as disagreements: ${unservedNames.join(', ')} - each UNSERVED line above names the status it answered and the attempts made.`
  : '';
/* THE ROWS TO RE-READ, named so the next attempt can be scoped to them. Read off the FAIL lines rather than
   pushed at each branch: a row that fails and then continues would otherwise be dropped, and a retry that
   silently leaves out the worst row is worse than no retry. */
const disagreeing = [...new Set(fails
  .map((l) => ((l.match(/^(?:FAIL document|FAIL version) ([^/]+\/[a-z0-9-]+)/) || [, ''])[1] || '').trim())
  .filter(Boolean))];
if (disagreeing.length) console.log(`DISAGREEING: ${disagreeing.join(', ')}`);
if (fails.length) {
  for (const line of fails) console.log(line);
  /* The summary is last and it carries the count, because the sentence a reader sees is the one the
     annotation quotes - and until 2026-12-16 that sentence was the step's label, "every version document
     the feed describes reported a failure", which read as a hundred documents failing at once when six
     had. Two people spent that evening hunting a shared helper across a hundred documents. A gate that
     cannot say how bad it is sends its reader to run it by hand. */
  const named = fails.map((l) => ((l.match(/^(?:FAIL page: no row for|FAIL document|FAIL version) ([^:]+?)(?:,|:|$)/) || [, '?'])[1] || '?').trim());
  const unknownNames = couldNotRun.map((l) => ((l.match(/^COULD-NOT-RUN: (?:document |\/version\/)?([^:]+?)(?::|,|$)/) || [, '?'])[1] || '?').trim());
  console.log(`FAIL: ${fails.length} of ${asked} check(s) disagree with the feed - ${named.join(', ')}. Each line above names the version it advertises and the file it names, and says which writer produced it: the page and the feed rows are ${WHO.gen}, each /version document is ${WHO.worker}. A disagreement on a /version document may be the Worker lagging a release this deploy already published.`
    + (couldNotRun.length ? ` Separately, ${couldNotRun.length} could not be measured and are NOT counted as disagreements: ${unknownNames.join(', ')} - each COULD-NOT-RUN line above says what came back.` : '')
    + unservedClause);
  process.exit(1);
}
if (unserved.length) {
  console.log(`FAIL: ${unserved.length} of ${asked} check(s) got no document to read - ${unservedNames.join(', ')}. The updater's own path answered with an error on every attempt, so an app on each of those platforms could not check for updates. This is a break in the update path, not a disagreement with the feed, and none of these are counted as one.`);
  process.exit(4);
}
if (throttled.length) {
  console.log(`COULD-NOT-MEASURE: ${throttled.length} of ${asked} check(s) were refused by the host with a quota answer (429), so those documents were not compared this run - unverified, not a disagreement. Nothing above is a verdict about the feed. This run spent ${spendLine()}, and compare-mirror.sh reads the same host in the same run: a refusal is the spend coming back, not a fault in the document.`);
  process.exit(3);
}
if (couldNotRun.length) process.exit(3);
console.log(`OK ${shown.length} of ${EXPECTED.length} product rows present, every advertised product's version document answers clean`);
process.exit(0);
