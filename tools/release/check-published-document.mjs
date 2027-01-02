#!/usr/bin/env node
/* THE DOCUMENT CONSUMERS GET, READ FROM THE HOST AND JUDGED AGAINST ITSELF.
 *
 * WHY THIS IS NOT INSIDE THE GENERATOR. Measured 2027-01-02: downloads/versions.json sat at one generation from
 * 09:34:31.897Z to 10:22:38.616Z - 48.1 minutes of a document that every app reading it was told was current -
 * and the check that should have said so could not, because it lived in the workflow that generates the document
 * and that workflow carries `cancel-in-progress: true`. The poller was red from 09:07:51Z (run 53276310440 on
 * 077ad827a, the commit that added the cadence check) to 10:22:23Z (the first poll whose head carried the fix in
 * b42e594b4): 74.5 minutes in which it could not ask the writer to run, and the whole 48.1-minute stale window
 * sits inside it. A check that shares a workflow with a generator that supersedes itself cannot report on a busy
 * morning, and a check that cannot report is a check nobody reads.
 *
 * So this reads the document a consumer gets - from the host, with a cache-defeating query, never from the tree
 * of the run that is checking - and asserts what the document says about itself:
 *
 *   1. staleAfter is exactly generated plus max_age_seconds. A document that claims a bound it does not hold is
 *      the one thing a reader cannot check without arithmetic, and it is the arithmetic that drifted before
 *      (240 minutes of tolerance against a 1560-minute claim, found 2027-01-02).
 *   2. now is inside staleAfter. This is the assertion that would have spoken at 10:34:31.897Z this morning.
 *   3. every product row that names a release names one that exists and is not a draft. A row pointing at a tag
 *      nobody can download is a dead link that reads as an offer.
 *   4. the document carries rows at all. An empty or absent products map is not a fresh document, it is a broken
 *      one, and every row-level assertion above would pass over it in silence.
 *
 * THREE ENDINGS, the same three as everywhere in this tree:
 *   0  the document is inside its own bound and every row resolves
 *   1  a finding about the document: a bound it does not hold, a row naming a release that is not there
 *   3  could not measure: the host did not answer, or the release list could not be read - never a pass
 *
 * A TAG THE LIST DOES NOT CARRY IS CONFIRMED BEFORE IT IS CALLED MISSING. The release list is paged and the
 * document is not, so a document naming a release cut in the last minute can be ahead of the page this run read.
 * Each unmatched tag is asked for by name (GET /releases/tags/<tag>); only a 404 makes it a finding, a 200 makes
 * it a fact, and an answer that is neither leaves that tag unmeasured rather than guessed.
 *
 * usage: check-published-document.mjs [--document URL] [--repo owner/name] [--releases FILE] [--now ISO]
 *        check-published-document.mjs --self-test
 *
 * --releases takes a JSON file (an array of tags, or the API's release objects) and needs no network, which is
 * how the fixture plants a row naming a release that is not there.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DEFAULT_DOCUMENT = 'https://datum-dl.pages.dev/versions.json';

const minutes = (ms) => Math.round((ms / 60000) * 10) / 10;

/** Every product/platform row the document carries, flattened, with the path that names it. */
export function flattenRows(doc) {
  const rows = [];
  const products = (doc && doc.products) || {};
  for (const [product, entry] of Object.entries(products)) {
    /* THE PRODUCT'S OWN REPOSITORY, WHICH THE DOCUMENT NOW NAMES. Measured 2027-01-02: alhayat's rows pointed at
       the download host's route and named no repository, so they could not be placed at all - and the generator
       now writes `repository` on the product block, where it already knows the answer. A row's own url still wins,
       because a product can ship one platform from another repository. */
    const productRepo = entry && typeof entry.repository === 'string' ? entry.repository.trim() : '';
    const platforms = (entry && entry.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) rows.push({ product, os, row: row || {}, productRepo });
  }
  return rows;
}

/* A ROW'S TAG LIVES IN THE ROW'S OWN REPOSITORY, NOT IN THIS ONE. Measured 2027-01-02, this check's first live
   run: 11 findings, every one of them a row for redline or majlis naming a tag "the release list this run read
   does not carry" - and the list it read was aethon-desktop's, while redline's releases live in
   redline-downloads and majlis's in majlis-desktop. derive-downloads resolves every row through repoOf(product)
   for exactly that reason. So the repository is read off the row itself: its download url names
   github.com/<owner>/<repo>/releases/download/<tag>/<file>, which is the release that file came from. A row whose
   url does not name one is UNMEASURED, not missing - the document did not say where to look. */
export function repoOfRow(row) {
  const explicit = row && typeof row.repository === 'string' ? row.repository.trim() : '';
  if (/^[\w.-]+\/[\w.-]+$/.test(explicit)) return explicit;
  const url = row && typeof row.url === 'string' ? row.url : '';
  const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/download\//i);
  return m ? `${m[1]}/${m[2]}` : '';
}

/** A tag index from either an array of tags or the API's release objects. */
export function releaseIndex(releases) {
  const index = new Map();
  for (const r of releases || []) {
    if (typeof r === 'string') { index.set(r, { tag: r, draft: false }); continue; }
    if (!r || !r.tag_name) continue;
    index.set(r.tag_name, { tag: r.tag_name, draft: Boolean(r.draft) });
  }
  return index;
}

/* The pure decision. `nowMs` is passed in rather than read from the clock so the fixture can stand the reader at
   any moment it likes - a document that goes stale at 10:34 cannot be tested by waiting until 10:34. */
export function checkDocument(doc, releases, nowMs) {
  const findings = [];
  const unmeasured = [];
  const facts = [];

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { findings, unmeasured: ['the document is not a JSON object, so nothing about it was measured'], facts };
  }

  const generated = Date.parse(String(doc.generated || ''));
  const staleAfter = Date.parse(String(doc.staleAfter || ''));
  const maxAge = doc.max_age_seconds;

  if (!Number.isFinite(generated)) unmeasured.push(`the document carries no readable generated moment (${JSON.stringify(doc.generated)})`);
  if (!Number.isFinite(staleAfter)) unmeasured.push(`the document carries no readable staleAfter (${JSON.stringify(doc.staleAfter)})`);
  if (!Number.isInteger(maxAge) || maxAge <= 0) unmeasured.push(`the document carries no positive whole max_age_seconds (${JSON.stringify(doc.max_age_seconds)})`);

  if (!unmeasured.length) {
    const declaredMs = staleAfter - generated;
    if (declaredMs !== maxAge * 1000) {
      findings.push({
        kind: 'bound-not-held',
        sentence: `staleAfter is ${minutes(declaredMs)} minutes after generated, and max_age_seconds declares ${minutes(maxAge * 1000)} minutes - the document claims a bound it does not hold`,
      });
    } else {
      facts.push(`the bound is held: generated ${doc.generated}, staleAfter ${doc.staleAfter}, max_age_seconds ${maxAge}`);
    }
    const overrun = nowMs - staleAfter;
    if (overrun > 0) {
      findings.push({
        kind: 'stale',
        sentence: `the document is ${minutes(nowMs - generated)} minutes old and passed its own staleAfter ${minutes(overrun)} minutes ago, so every reader of it is being told a stale row is current`,
      });
    } else {
      facts.push(`inside its own bound: ${minutes(nowMs - generated)} minutes old, ${minutes(-overrun)} minutes of the ${minutes(maxAge * 1000)} it claims to have left`);
    }
  }

  const rows = flattenRows(doc);
  if (!rows.length) {
    findings.push({ kind: 'no-rows', sentence: 'the document carries no product rows at all, so every row assertion below would pass over an empty document' });
    return { findings, unmeasured, facts };
  }

  /* `releases` is an index for ONE repository or a map of repository -> index; a row is compared with the index of
     the repository its own url names. */
  const byRepo = (releases && typeof releases === 'object' && !Array.isArray(releases) && !(releases instanceof Map) && typeof releases.get !== 'function')
    ? releases
    : { '': releases };
  const indexFor = (repo) => (byRepo[repo] ? releaseIndex(byRepo[repo]) : null);
  let named = 0;
  let unnamed = 0;
  const unmeasuredRepos = new Set();
  const unmeasuredRows = [];
  const productsSeen = new Map();
  for (const { product, os, row, productRepo } of rows) {
    const tag = row && typeof row.tag === 'string' ? row.tag.trim() : '';
    if (!tag) { unnamed += 1; continue; }
    named += 1;
    const repo = repoOfRow(row) || (productRepo || '');
    const seen = productsSeen.get(product) || { rows: 0, placed: 0 };
    seen.rows += 1; if (repo) seen.placed += 1; productsSeen.set(product, seen);
    /* NO FALLBACK FOR A ROW THAT NAMES NO REPOSITORY. Measured 2027-01-02 on the first run of this fix: the CLI
       hands the default repository's list to the empty key so a single-repository document still resolves, and a
       row whose url named nothing therefore compared against AETHON-DESKTOP's releases - alhayat's tags happened
       to be there, so the row passed while the summary line at the bottom correctly said every alhayat row was
       unmeasured. Two halves of the same run disagreeing is worse than either: the row was not measured, and it
       must say so. */
    const index = repo ? indexFor(repo) : null;
    if (!index) {
      /* The document did not say which repository this tag lives in, so whether it exists was not measured. */
      unmeasuredRepos.add(repo || '<unnamed>');
      unmeasuredRows.push(`${product}/${os}`);
      unmeasured.push(`row ${product}/${os} names ${tag} and its url does not name the repository that tag lives in, so whether the release exists was not measured`);
      continue;
    }
    const hit = index.get(tag);
    if (!hit) {
      findings.push({ kind: 'tag-missing', tag, repo, product, os, sentence: `row ${product}/${os} names ${tag}, which ${repo || 'the release list'} does not carry` });
    } else if (hit.draft) {
      findings.push({ kind: 'tag-draft', tag, repo, product, os, sentence: `row ${product}/${os} names ${tag}, which is a draft release in ${repo || 'the release list'} and cannot be downloaded by anyone reading this document` });
    }
  }
  /* A COUNT THAT CAN ONLY GO DOWN, AND A FINDING WHEN A PRODUCT CANNOT BE PLACED AT ALL. "Unmeasured" is the word
     that hides things, so it is a number here rather than a silence: N rows named, N printed on one line, and a
     product whose every row fails to name a repository is a finding about the DOCUMENT - the reader cannot tell
     where that product ships from, which is not the row's fault and not a shrug either. */
  if (unmeasuredRows.length) facts.push(`rows not measured: ${unmeasuredRows.length} (${unmeasuredRows.join(', ')}) - their urls name no repository, so whether those releases exist was not measured; this count may only go down`);
  for (const [product, seen] of productsSeen) {
    if (seen.rows > 0 && seen.placed === 0) {
      findings.push({ kind: 'repo-unresolvable', product, sentence: `every row of ${product} (${seen.rows}) names a release without naming the repository it lives in, so nothing about ${product}'s rows was measured - that is a finding about the document, which must say where a product ships from` });
    }
  }
  facts.push(`${rows.length} row(s): ${named} name a release, ${unnamed} name none (a product with nothing published says so rather than naming a release, and that is reported here, not failed)`);
  return { findings, unmeasured, facts };
}

function ghHeaders(token) {
  const h = { accept: 'application/vnd.github+json', 'user-agent': 'datum-ci' };
  if (token) h.authorization = `Bearer ${token}`;
  return h;
}

async function fetchDocument(url) {
  const u = new URL(url);
  if (!u.searchParams.has('cb')) u.searchParams.set('cb', String(Date.now() * 1000));
  const res = await fetch(u, { headers: { 'user-agent': 'datum-ci' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`the host answered ${res.status} for ${u.origin}${u.pathname}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`the host answered 200 and the body is not JSON (${e.message})`);
  }
}

async function fetchReleases(repo, token) {
  const all = [];
  for (let page = 1; page <= 6; page += 1) {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, { headers: ghHeaders(token), signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`the release list answered ${res.status} on page ${page}`);
    const batch = await res.json();
    if (!Array.isArray(batch)) throw new Error(`the release list answered page ${page} with something that is not a list`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
  return all;
}

async function releaseByTag(repo, token, tag) {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, { headers: ghHeaders(token), signal: AbortSignal.timeout(20000) });
  if (res.status === 404) return { found: false };
  if (!res.ok) return { found: null, why: `the API answered ${res.status} when asked for ${tag}` };
  const body = await res.json();
  return { found: true, draft: Boolean(body && body.draft) };
}

/* A tag the list did not carry is asked for by name before it is called missing. */
async function confirmMissingTags(result, repo, token) {
  if (!repo || !token) return result;
  const kept = [];
  for (const f of result.findings) {
    if (f.kind !== 'tag-missing') { kept.push(f); continue; }
    const answer = await releaseByTag(f.repo || repo, token, f.tag);
    if (answer.found === true && !answer.draft) {
      result.facts.push(`${f.tag} is not on the page of releases this run read, and the API confirms it exists and is published - the list was behind, not the row`);
      continue;
    }
    if (answer.found === true && answer.draft) {
      kept.push({ ...f, kind: 'tag-draft', sentence: `row ${f.product}/${f.os} names ${f.tag}, which is a draft release and cannot be downloaded by anyone reading this document` });
      continue;
    }
    if (answer.found === null) {
      result.unmeasured.push(`${f.tag} could not be confirmed either way: ${answer.why}`);
      continue;
    }
    kept.push(f);
  }
  result.findings = kept;
  return result;
}

function selfTest() {
  const failures = [];
  const ok = (condition, label) => {
    if (condition) { console.log(`PASS ${label}`); } else { failures.push(label); console.log(`FAIL ${label}`); }
  };
  const now = Date.parse('2027-01-02T10:40:00Z');
  const url = (tag) => `https://github.com/aethongroup/aethon-desktop/releases/download/${tag}/${tag}.zip`;
  const doc = (over = {}) => ({
    generated: '2027-01-02T10:22:38.616Z',
    staleAfter: '2027-01-02T11:22:38.616Z',
    max_age_seconds: 3600,
    products: {
      cortex: { platforms: { windows: { tag: 'cortex-desktop-v5.162.47', version: '5.162.47', url: url('cortex-desktop-v5.162.47') }, web: { version: '5.162.47', url: 'https://datum-dl.pages.dev/download/x.zip' } } },
      prism: { platforms: { web: { tag: 'prism-web-vf8151dd16d8d', version: '1.0.160', url: url('prism-web-vf8151dd16d8d') } } },
    },
    ...over,
  });
  const REPO = 'aethongroup/aethon-desktop';
  const releases = { [REPO]: ['cortex-desktop-v5.162.47', 'prism-web-vf8151dd16d8d'] };

  const good = checkDocument(doc(), releases, now);
  ok(good.findings.length === 0, 'a document inside its bound whose rows resolve has no findings');
  ok(good.unmeasured.length === 0, 'and nothing about it is unmeasured');
  ok(good.facts.some((f) => f.includes('2 row(s)') || f.includes('3 row(s)')), 'and it reports how many rows it read rather than only that it passed');

  // THE PLANTED CASE: the document claims a bound it does not hold, by one second.
  const off = checkDocument(doc({ staleAfter: '2027-01-02T11:22:37.616Z' }), releases, now);
  ok(off.findings.some((f) => f.kind === 'bound-not-held'), 'a staleAfter one second off generated plus max_age_seconds is a finding');
  ok(off.findings[0].sentence.includes('60 minutes') || off.findings.some((f) => f.sentence.includes('60 minutes')), 'and the sentence names both numbers so a reader can check the arithmetic');

  // THE PLANTED CASE: the reader stands one second past the bound.
  const stale = checkDocument(doc(), releases, Date.parse('2027-01-02T11:22:39.616Z'));
  ok(stale.findings.some((f) => f.kind === 'stale'), 'a document read one second past its own staleAfter is a finding');
  ok(String((stale.findings.find((f) => f.kind === 'stale') || {}).sentence || '').includes('passed its own staleAfter'), 'and the sentence says it passed its own bound, not that it is old');

  // THE PLANTED CASE: a row names a release that is not in the list.
  const missing = checkDocument(doc({ products: { prism: { platforms: { web: { tag: 'prism-web-vdeadbeef', version: '1.0.161', url: url('prism-web-vdeadbeef') } } } } }), releases, now);
  ok(missing.findings.some((f) => f.kind === 'tag-missing' && f.tag === 'prism-web-vdeadbeef'), 'a row naming a release the list does not carry is a finding that names the tag');
  ok(String((missing.findings.find((f) => f.kind === 'tag-missing') || {}).sentence || '').includes('prism/web'), 'and it names the row, not only the tag');

  // A draft is not an offer.
  const draft = checkDocument(doc({ products: { prism: { platforms: { web: { tag: 'prism-web-vf8151dd16d8d', url: url('prism-web-vf8151dd16d8d') } } } } }), { [REPO]: [{ tag_name: 'prism-web-vf8151dd16d8d', draft: true }] }, now);
  ok(draft.findings.some((f) => f.kind === 'tag-draft'), 'a row naming a draft release is a finding');

  // An empty document is broken, not fresh.
  const empty = checkDocument(doc({ products: {} }), releases, now);
  ok(empty.findings.some((f) => f.kind === 'no-rows'), 'a document with no product rows is a finding rather than a pass');

  // Unreadable is not a pass.
  const unreadable = checkDocument({ products: {} }, releases, now);
  ok(unreadable.unmeasured.length >= 2, 'a document with no readable generated/staleAfter/max_age is unmeasured, not passed');
  ok(unreadable.findings.every((f) => f.kind !== 'bound-not-held'), 'and an unreadable bound is never reported as a bound that failed');

  // A row that names nothing is reported, not failed: a product with no published release says so.
  const unnamed = checkDocument(doc({ products: { forge: { platforms: { windows: { version: '1.0.59', note: 'no release yet' } } } } }), releases, now);
  ok(unnamed.findings.length === 0, 'a row that names no release is not a finding');
  ok(unnamed.facts.some((f) => f.includes('name none')), 'and it is counted in the report rather than dropped');

  /* A ROW IS CHECKED IN ITS OWN REPOSITORY. Measured on this check's first live run: 11 findings, every one of them
     a redline or majlis row judged against aethon-desktop's release list while its releases live in
     redline-downloads and majlis-desktop. */
  const other = 'aethongroup/redline-downloads';
  const placed = checkDocument(doc({ products: { redline: { platforms: { windows: { tag: 'redline-desktop-v0.8.60', url: 'https://github.com/aethongroup/redline-downloads/releases/download/redline-desktop-v0.8.60/R.exe' } } } } }), { [REPO]: [], [other]: ['redline-desktop-v0.8.60'] }, now);
  ok(placed.findings.length === 0, "a row whose url names another repository is checked there, not here");
  const absentThere = checkDocument(doc({ products: { redline: { platforms: { windows: { tag: 'redline-desktop-v0.9.99', url: 'https://github.com/aethongroup/redline-downloads/releases/download/redline-desktop-v0.9.99/R.exe' } } } } }), { [REPO]: [], [other]: ['redline-desktop-v0.8.60'] }, now);
  ok(absentThere.findings.some((f) => f.kind === 'tag-missing' && f.repo === other), "and a tag that is missing IN ITS OWN repository is still a finding, naming that repository");
  const unplaced = checkDocument(doc({ products: { majlis: { platforms: { windows: { tag: 'v1.1.1', url: 'https://example.invalid/v1.1.1/x.zip' } } } } }), releases, now);
  ok(unplaced.findings.some((f) => f.kind === 'repo-unresolvable'), "a product whose every row names no repository is a finding about the document, not a shrug");
  ok(unplaced.facts.some((f) => /rows not measured: 1 /.test(f)), "and the unmeasured rows are counted and named rather than silently skipped");
  /* AND IT IS NOT RESCUED BY THE DEFAULT REPOSITORY'S LIST. The tag below IS in the list this run read for
     aethon-desktop; a row that names no repository must still be unmeasured rather than quietly compared against
     whichever list happens to be the default. */
  const rescued = checkDocument(doc({ products: { alhayat: { platforms: { windows: { tag: 'cortex-desktop-v5.162.47', url: 'https://datum-dl.pages.dev/dl/alhayat/windows' } } } } }), releases, now);
  ok(rescued.findings.every((f) => f.kind !== 'tag-missing'), "a row naming no repository is not compared against the default repository's releases");
  ok(rescued.unmeasured.some((u) => /alhayat\/windows/.test(u)), 'and it is named as unmeasured, row and all');
  /* AND A PRODUCT THAT NAMES ITS REPOSITORY ONCE IS PLACED. The document writes it on the product block, because a
     product ships from one repository and repeating it on six rows is six chances to disagree. */
  const productRepo = checkDocument(doc({ products: { alhayat: { repository: 'aethongroup/alhayat-downloads', platforms: { windows: { tag: 'alhayat-desktop-v2.6.25', url: 'https://datum-dl.pages.dev/dl/alhayat/windows' } } } } }), { [REPO]: [], 'aethongroup/alhayat-downloads': ['alhayat-desktop-v2.6.25'] }, now);
  ok(productRepo.findings.length === 0 && productRepo.unmeasured.length === 0, 'a row is placed by the repository its product names', JSON.stringify(productRepo.findings) + JSON.stringify(productRepo.unmeasured));

  console.log(`check-published-document: ${failures.length === 0 ? 'all cases as expected' : `${failures.length} case(s) did not behave`}`);
  if (failures.length) process.exit(1);
}

function parseArgs(argv) {
  const args = { document: DEFAULT_DOCUMENT, repo: '', releases: '', now: '', selfTest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--self-test') args.selfTest = true;
    else if (a === '--document') args.document = argv[++i];
    else if (a === '--repo') args.repo = argv[++i];
    else if (a === '--releases') args.releases = argv[++i];
    else if (a === '--now') args.now = argv[++i];
    else if (a === '--help' || a === '-h') { console.log('usage: check-published-document.mjs [--document URL] [--repo owner/name] [--releases FILE] [--now ISO] | --self-test'); process.exit(0); }
    else { console.error(`unknown argument: ${a}`); process.exit(3); }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.selfTest) return selfTest();

  const nowMs = args.now ? Date.parse(args.now) : Date.now();
  if (!Number.isFinite(nowMs)) {
    console.log(`COULD-NOT-RUN: --now "${args.now}" is not a readable instant, so the document's age was not measured`);
    process.exit(3);
  }

  let doc;
  try {
    doc = args.releases || args.document.startsWith('http')
      ? await fetchDocument(args.document)
      : JSON.parse(readFileSync(args.document, 'utf8'));
  } catch (e) {
    console.log(`COULD-NOT-RUN: the document could not be read from ${args.document} (${e.message}), so nothing about it was measured. Nothing here is a verdict about the feed.`);
    process.exit(3);
  }

  let releases;
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  try {
    if (args.releases) {
      releases = JSON.parse(readFileSync(args.releases, 'utf8'));
    } else {
      /* ONE RELEASE LIST PER REPOSITORY THE DOCUMENT NAMES, plus this one for a row whose url names none. The rows
         decide which repositories are read: a product that ships from its own repository is checked there. */
      const repos = new Set([args.repo]);
      for (const { row, productRepo } of flattenRows(doc)) { const r = repoOfRow(row) || productRepo; if (r) repos.add(r); }
      releases = {};
      for (const repo of repos) releases[repo] = await fetchReleases(repo, token);
      releases[''] = releases[args.repo] || [];
      console.log(`fact: read the release list of ${repos.size} repositories (${[...repos].join(', ')})`);
    }
  } catch (e) {
    console.log(`COULD-NOT-RUN: the release list could not be read (${e.message}), so no row's tag was compared with anything. Nothing here is a verdict about the rows.`);
    process.exit(3);
  }

  const result = await confirmMissingTags(checkDocument(doc, releases, nowMs), args.repo, token);

  for (const f of result.facts) console.log(`fact: ${f}`);
  for (const u of result.unmeasured) console.log(`unmeasured: ${u}`);
  for (const f of result.findings) console.log(`FINDING: ${f.sentence}`);

  if (result.findings.length) {
    console.log(`FAIL: ${result.findings.length} finding(s) about the document at ${args.document}`);
    process.exit(1);
  }
  if (result.unmeasured.length) {
    console.log(`COULD-NOT-RUN: ${result.unmeasured.length} thing(s) about the document could not be measured, so it is not called good`);
    process.exit(3);
  }
  console.log(`PASS: the document at ${args.document} is inside its own bound and every row that names a release names one that exists`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => {
    console.log(`COULD-NOT-RUN: the check itself threw (${e && e.message ? e.message : e}), so nothing about the document was measured`);
    process.exit(3);
  });
}
