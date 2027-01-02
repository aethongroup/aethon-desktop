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
    const platforms = (entry && entry.platforms) || {};
    for (const [os, row] of Object.entries(platforms)) rows.push({ product, os, row: row || {} });
  }
  return rows;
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

  const index = releaseIndex(releases);
  let named = 0;
  let unnamed = 0;
  for (const { product, os, row } of rows) {
    const tag = row && typeof row.tag === 'string' ? row.tag.trim() : '';
    if (!tag) { unnamed += 1; continue; }
    named += 1;
    const hit = index.get(tag);
    if (!hit) {
      findings.push({ kind: 'tag-missing', tag, product, os, sentence: `row ${product}/${os} names ${tag}, which the release list this run read does not carry` });
    } else if (hit.draft) {
      findings.push({ kind: 'tag-draft', tag, product, os, sentence: `row ${product}/${os} names ${tag}, which is a draft release and cannot be downloaded by anyone reading this document` });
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
    const answer = await releaseByTag(repo, token, f.tag);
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
  const doc = (over = {}) => ({
    generated: '2027-01-02T10:22:38.616Z',
    staleAfter: '2027-01-02T11:22:38.616Z',
    max_age_seconds: 3600,
    products: {
      cortex: { platforms: { windows: { tag: 'cortex-desktop-v5.162.47', version: '5.162.47' }, web: { version: '5.162.47', url: 'https://datum-dl.pages.dev/download/x.zip' } } },
      prism: { platforms: { web: { tag: 'prism-web-vf8151dd16d8d', version: '1.0.160' } } },
    },
    ...over,
  });
  const releases = ['cortex-desktop-v5.162.47', 'prism-web-vf8151dd16d8d'];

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
  const missing = checkDocument(doc({ products: { prism: { platforms: { web: { tag: 'prism-web-vdeadbeef', version: '1.0.161' } } } } }), releases, now);
  ok(missing.findings.some((f) => f.kind === 'tag-missing' && f.tag === 'prism-web-vdeadbeef'), 'a row naming a release the list does not carry is a finding that names the tag');
  ok(String((missing.findings.find((f) => f.kind === 'tag-missing') || {}).sentence || '').includes('prism/web'), 'and it names the row, not only the tag');

  // A draft is not an offer.
  const draft = checkDocument(doc({ products: { prism: { platforms: { web: { tag: 'prism-web-vf8151dd16d8d' } } } } }), [{ tag_name: 'prism-web-vf8151dd16d8d', draft: true }], now);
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
  try {
    releases = args.releases ? JSON.parse(readFileSync(args.releases, 'utf8')) : await fetchReleases(args.repo, process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '');
  } catch (e) {
    console.log(`COULD-NOT-RUN: the release list could not be read (${e.message}), so no row's tag was compared with anything. Nothing here is a verdict about the rows.`);
    process.exit(3);
  }

  const result = await confirmMissingTags(checkDocument(doc, releases, nowMs), args.repo, process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '');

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
