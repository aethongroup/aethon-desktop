#!/usr/bin/env node
/*
 * Every alias shape the router family answers, asserted on one row per product, using one static feed read.
 *
 * Why this exists: on 2026-12-16 /latest/stash/android and /latest/eon/android answered 404 on
 * datum-dl.pages.dev while /dl/stash/android answered 302 on the same host and the same product, and
 * /version/stash/android answered 200. The artifacts, the rows and the feed were all intact; only one
 * alias shape had stopped answering. A route that quietly stops answering is worse than one that never
 * existed, because the apps and the published links already point at it - an installed program that reads
 * /latest sees "no update" while everything behind it is healthy.
 *
 * The deploy proved the shape it was about. That is the defect this closes: one change is asserted
 * against one route, and the other four shapes are assumed.
 *
 *   node tools/release/assert-router-shapes.mjs --base https://aethon-dl.aethongroup.workers.dev
 *   node tools/release/assert-router-shapes.mjs --base https://datum-dl.pages.dev --feed https://datum-dl.pages.dev/versions.json
 *   node tools/release/assert-router-shapes.mjs --base ... --self-test
 *
 * --peer adds a second host without reading the feed again; --all explicitly requests the full matrix.
 * Exit: 0 all sampled shapes answered, 1 an anomaly was found, 3 the check could not finish measuring.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);

const BASE = (opt('base', '') || '').replace(/\/$/, '');
const PEER = (opt('peer', '') || '').replace(/\/$/, '');
const FEED = opt('feed', 'https://datum-dl.pages.dev/versions.json');
const ONLY = opt('product', '');
const SHAPES = ['latest', 'dl', 'version'];
/* WHO IS ASKING. A fetch with no User-Agent arrives at the worker as "node", so an hour of /latest traffic
   cannot be attributed to any script - measured 2026-12-21: 20,605 of 27,323 requests in one hour carried
   exactly that, across 300 distinct /latest paths. The checker names itself on every request. */
const UA = 'aethon-assert-router-shapes/1.0';


/* A DIGEST ROUTE IS SLOWER THAN A ROW, AND A STOPWATCH IS NOT AN OUTAGE. Measured 2026-12-20: the router answers
   /version/ident/android in 0.67 s and /sha256/orion/windows in 16.5 s, because the digest is computed from the
   asset rather than read out of the feed. With one 20 s deadline that route looked like a host that had gone
   away, and the run printed "answered nothing" about a host that was answering the whole time - which is worse
   than a slow check, because a row that cries outage teaches everyone to ignore it. So the digest and gh shapes
   get a deadline with room in it, every probe reports how long it took, and "did not answer" and "answered
   slowly" can no longer be read as the same sentence. */
const DEADLINE_MS = 20000;
const SLOW_ROUTE_DEADLINE_MS = 45000;
const SLOW_ROUTE_MS = 5000;         // answered, but slower than a person would wait without wondering

let quotaRefusal = '';
let routeRequests = 0;
async function head(url, deadlineMs = DEADLINE_MS) {
  routeRequests++;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), deadlineMs);
  const started = Date.now();
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'manual', signal: ctl.signal, headers: { 'user-agent': UA } });
    if (r.status === 429 && !quotaRefusal) quotaRefusal = url;
    /* THE CACHE HEADERS COME BACK WITH THE ANSWER, because a 200 can be the edge's memory rather than the
       deployment's. Measured 2026-12-23: /sha256/alhayat/windows answered 200 with cf-cache-status HIT and
       age 201589 against a 60-second max-age, while the origin and the worker both answered 404. The check
       called that the deployment's defect, and there was no defect in the deployment. */
    return {
      code: r.status,
      location: r.headers.get('location') || '',
      cache: r.headers.get('cf-cache-status') || '',
      age: Number(r.headers.get('age') ?? NaN),
      ms: Date.now() - started,
      deadlineMs
    };
  } catch (e) {
    return { code: 0, location: '', ms: Date.now() - started, deadlineMs, err: String(e && e.message ? e.message : e) };
  } finally {
    clearTimeout(t);
  }
}
/* AN ALIAS ANSWERS WITH A REDIRECT AND THAT IS STILL AN ANSWER. /version/<old name>/<os> on the site host is a
   302 onto the canonical row document, because the alias rule is a redirect and not a copy of the body - the
   same rule the digest family follows. The check asked for a 200 and so reported the alias as broken on
   2026-12-22 (run 51049502299, "version: /version/orbit/linux answered 302 where the row document should be")
   while following that redirect by hand landed on exactly the row it wanted. So the version shape follows one
   redirect and judges the document at the end of it, keeping the first hop in the sentence: a redirect that
   lands on the row passes, a redirect that lands anywhere else does not. */
async function headFollowing(url, deadlineMs = DEADLINE_MS) {
  const first = await head(url, deadlineMs);
  if (first.code >= 300 && first.code < 400 && first.location) {
    let next = first.location;
    try { next = new URL(first.location, url).toString(); } catch { return { ...first, hop: first.code, hopTo: first.location, hopBad: true }; }
    if (quotaRefusal) return { code: 0, hop: first.code, hopTo: next };
    const second = await head(next, deadlineMs);
    return { ...second, hop: first.code, hopTo: next };
  }
  return first;
}
const secs = (ms) => (ms / 1000).toFixed(1);
/* the sentence a probe earns, so nobody has to guess whether it timed out or was merely slow */
const answerOf = (r) => (r.code ? `${r.code} after ${secs(r.ms)} s` : `nothing within ${secs(r.deadlineMs)} s`);

/* Was this anomaly the host not answering, or the route being wrong?

   A 5xx or a request that never answered is a host being replaced, restarted or cold - not a row defect. On
   2026-12-17 this check reported 11 rows, then 15, then 4 as broken, with 502s turning into empty bodies over
   two and a half minutes, while dl-worker-deploy run 50115117228 was replacing the worker underneath it; every
   one of those routes answered 200 with its digest minutes later. A 404 on a shape that should answer is still
   a real red (the route is gone), and so is a 200 carrying the wrong document. Keeping them apart is what lets
   a run say "I could not see" instead of "this is broken". */
function unanswered(r) { return r.code === 0 || r.code === 429 || r.code >= 500; }

/* What each shape owes, per the router's own contract: /latest and /dl hand back a redirect to the asset,
   /version hands back the row. A shape that answers something else is an anomaly and is named with the code
   it answered, so the reader does not have to open the host. */
function verdict(shape, r) {
  if (shape === 'version') {
    if (r.code === 200) return null;
    if (r.hop) return `answered ${r.hop} to ${r.hopTo || 'nowhere'} and then ${r.code || 'nothing'} where the row document should be`;
    return `answered ${r.code || 'nothing'} where the row document should be`;
  }
  if (r.code === 301 || r.code === 302) {
    if (!r.location) return `answered ${r.code} with no Location`;
    return null;
  }
  if (r.code === 404) return 'answered 404 - the alias shape does not exist on this host';
  return `answered ${r.code || 'nothing'} where a redirect to the asset should be`;
}

async function rows() {
  const r = await fetch(FEED, { redirect: 'error', signal: AbortSignal.timeout(DEADLINE_MS), headers: { 'cache-control': 'no-cache', 'user-agent': UA } }).catch((e) => ({ ok: false, status: 0, err: String(e) }));
  if (!r.ok) return { err: `the feed did not answer (${r.status || r.err})` };
  const d = await r.json().catch(() => null);
  if (!d || !d.products) return { err: 'the feed carried no products' };
  const out = [];
  for (const [product, v] of Object.entries(d.products)) {
    if (ONLY && product !== ONLY) continue;
    for (const [os, row] of Object.entries(v.platforms || {})) {
      if (!row || typeof row !== 'object' || !row.tag) continue;
      /* The retired flag travels with the row: a retired product owes a refusal on /sha256 (it owns no
         download to digest) and a 302 on /latest and /dl (it hands the successor's file), so this check has
         to know which kind of row it is looking at. */
      out.push({ product, os, tag: row.tag, file: row.file || '', url: row.url || '', sha256: row.sha256 || '',
                 retired: Boolean(row.retired || row.state === 'retired') });
    }
  }
  return { rows: out, generated: d.generated || '' };
}

function sampleRows(rows, all = false) {
  if (all) return rows;
  const seen = new Set();
  return rows.filter(({ product }) => {
    if (seen.has(product)) return false;
    seen.add(product);
    return true;
  });
}

if (has('self-test')) {
  /* The cases are the three verdicts this tool exists to tell apart, run without a network: a redirect with a
     Location is fine, a redirect with no Location is not, and a 404 on a shape that should answer is the exact
     failure measured on 2026-12-16. A check nobody has watched fail is a receipt. */
  let bad = 0;
  /* the count is counted, not typed: it said "11 passed" while twelve cases ran, which is the same defect as a
     check that reports a number it did not measure. */
  let passed = 0;
  const pass = (why) => { passed += 1; console.log(`PASS: ${why}`); };
  const fixture = [{ product: 'a', os: 'win' }, { product: 'a', os: 'linux' }, { product: 'b', os: 'web' }];
  const sampled = sampleRows(fixture);
  if (sampled.length === 2 && sampled[0] === fixture[0] && sampled[1] === fixture[2] && sampleRows(fixture, true) === fixture) {
    pass('the default samples one row per product; only --all selects the full matrix');
  } else { bad += 1; console.log('FAIL: per-product sample or explicit full matrix changed'); }
  const cases = [
    ['latest', { code: 302, location: 'https://x/a.apk' }, null, 'a redirect to the asset passes'],
    ['latest', { code: 302, location: '' }, 'no Location', 'a redirect with no Location fails'],
    ['latest', { code: 404, location: '' }, '404', 'a 404 on an alias shape fails'],
    ['dl', { code: 0, location: '', err: 'timeout' }, 'nothing', 'a request that never answered fails'],
    ['version', { code: 200, location: '' }, null, 'the row document passes'],
    ['version', { code: 404, location: '' }, '404', 'a missing row document fails'],
    ['version', { code: 200, location: '', hop: 302, hopTo: 'https://x/version/orion/linux' }, null, 'an alias that redirects onto the row document passes'],
    ['version', { code: 404, location: '', hop: 302, hopTo: 'https://x/version/orion/linux' }, '404', 'an alias whose redirect lands on a 404 still fails, and the sentence names the hop'],
  ];
  for (const [shape, r, want, why] of cases) {
    const got = verdict(shape, r);
    const ok = want === null ? got === null : got !== null && got.includes(want);
    if (ok) pass(why);
    else { bad += 1; console.log(`FAIL: ${why} (got ${JSON.stringify(got)})`); }
  }
  /* And the distinction the run needs: the same 502 is a host that could not be read, never a row that is
     broken. Measured against the real thing on 2026-12-17, when another run's worker deploy produced exactly
     these answers for routes that were healthy minutes later. */
  const kinds = [
    [{ code: 429, location: '' }, true, 'a 429 means the route is unmeasured, not broken'],
    [{ code: 502, location: '' }, true, 'a 502 is the host not answering'],
    [{ code: 0, location: '', err: 'timeout' }, true, 'a request that never answered is the host not answering'],
    [{ code: 503, location: '' }, true, 'a 503 is the host not answering'],
    [{ code: 404, location: '' }, false, 'a 404 is a real red, not a host that could not be read'],
    [{ code: 200, location: '' }, false, 'a 200 is an answer'],
  ];
  /* The sentence a probe earns, which is the fix of 2026-12-20: a digest route that answered in 16.5 s was
     reported as "answered nothing", so the reader was told the host was down when it was merely slow. The two
     must not be able to print the same words, and this is the case that says so. */
  const sentences = [
    [{ code: 0, ms: 20000, deadlineMs: 20000 }, 'nothing within 20.0 s', 'a probe that timed out says nothing within its deadline'],
    [{ code: 200, ms: 16500, deadlineMs: 45000 }, '200 after 16.5 s', 'a slow probe says what it answered and how long it took'],
  ];
  for (const [r, want, why] of sentences) {
    const got = answerOf(r);
    if (got === want) pass(why);
    else { bad += 1; console.log(`FAIL: ${why} (got ${JSON.stringify(got)})`); }
  }
  if (SLOW_ROUTE_DEADLINE_MS <= DEADLINE_MS) { bad += 1; console.log('FAIL: the digest deadline is not longer than the default one, so the slow route is still measured with a stopwatch'); }
  else pass('the digest and gh shapes get a longer deadline than the row shapes');
  for (const [r, want, why] of kinds) {
    const got = unanswered(r);
    if (got === want) pass(why);
    else { bad += 1; console.log(`FAIL: ${why} (got ${got})`); }
  }
  if (bad) { console.log(`assert-router-shapes self-test: FAILED (${bad})`); process.exit(1); }
  console.log(`assert-router-shapes self-test: ${passed} passed`);
  process.exit(0);
}

if (!BASE || (has('peer') && !PEER)) { console.log('COULD-NOT-RUN: a required host URL was not given'); process.exit(3); }
const feed = await rows();
if (feed.err) { console.log(`COULD-NOT-RUN: ${feed.err}`); process.exit(3); }
if (!feed.rows.length) { console.log('COULD-NOT-RUN: the feed resolved no build row, so no shape was asserted'); process.exit(3); }

const selected = sampleRows(feed.rows, has('all'));
console.log(`one feed read: ${FEED} (generation ${feed.generated || 'unknown'}); user-agent ${UA}`);

async function checkHost(BASE, isOrigin = false) {
  const before = routeRequests;
  const anomalies = [];
  const unansweredRoutes = [];
  /* A person received something the deployment does not publish. Its own verdict, because the next reader
     must not go looking for a bug in a router that is right. */
  const edgeStale = [];
  const perShape = {};
  for (const shape of SHAPES) perShape[shape] = { checked: 0, bad: 0, unmeasured: 0 };
  /* The first planned route doubles as the cold-start check. No extra warm-up call. */
  const CHUNK = 12;
  for (let i = 0; i < selected.length && !quotaRefusal; i += i === 0 ? 1 : CHUNK) {
    const batch = selected.slice(i, i + (i === 0 ? 1 : CHUNK));
    await Promise.all(batch.map(async (row) => {
      for (const shape of SHAPES) {
        if (quotaRefusal) break;
        const deadline = row === selected[0] && shape === SHAPES[0] ? SLOW_ROUTE_DEADLINE_MS : DEADLINE_MS;
        /* THE DIGEST DOCUMENT'S KEY CARRIES THE DIGEST, AND ONLY THE ORIGIN SERVES IT. main's ruling, 2026-12-24
           09:46: the stable key /sha256/<product>/<os> was removed on purpose at the origin, because a node that
           still holds it answers it and no deploy evicts it. A retired row keeps the OLD path here on purpose - it
           owns no digest, and the probe of that path is what catches the edge still handing out a withdrawn one.
           The Worker keeps its own 2-segment route (it computes the digest from the release it serves, so its
           answer cannot go stale), which is why the new key is asked of the origin only. */
        const r = shape === 'version'
          ? await headFollowing(`${BASE}/${shape}/${row.product}/${row.os}`, deadline)
          : shape === 'sha256' && !row.retired && row.sha256 && isOrigin
            ? await head(`${BASE}/sha256/${row.product}/${row.os}/${row.sha256}`, deadline)
            : await head(`${BASE}/${shape}/${row.product}/${row.os}`, deadline);
        perShape[shape].checked += 1;
        /* A RETIRED ROW OWES A REFUSAL ON /sha256, NOT A DIGEST. main's decision, 2026-12-23 08:40: /sha256 is
           a download-layer route, a retired product owns no download, and naming its file is the same lie /dl
           would have told - in the one place a person goes to verify bytes. The router now refuses it with
           404 no_asset and retired:true, so this check must expect that refusal rather than a digest document.
           Measured 2026-12-23 07:29 on run 51274681187: "sha256: /sha256/alhayat/windows answered 404 after
           0.0 s where the digest document should be" - the check was demanding the lie back. /latest and /dl
           keep their 302 for a retired row (they hand the successor's file) and verdict() already allows it. */
        const v = shape === 'sha256' && row.retired
          ? (r.code === 404 ? null : `answered ${r.code || 'nothing'} where a refusal should be - a retired product owns no download to digest`)
          : verdict(shape, r);
        if (v) {
          const line = `${shape}: /${shape}/${row.product}/${row.os} ${v}${row.tag ? ` (the feed resolves ${row.tag})` : ''}`;
          if (unanswered(r)) { perShape[shape].unmeasured++; unansweredRoutes.push(line); continue; }
          perShape[shape].bad += 1;
          anomalies.push(line);
        }
      }
    }));
  }

  /* The other two shapes are per product, not per platform: /sha256/<product> and /gh/<owner>/<repo>/<tag>/<file>
     for one real row of each product. They are asked once per product because asking them 84 times measures the
     same route 84 times. */
  const products = [...new Set(feed.rows.map((r) => r.product))];
  const slowRoutes = [];
  for (const p of products) {
    if (quotaRefusal) break;
    /* /sha256/<product>/<os>, not /sha256/<product>: the router names a digest per platform row, and the one-segment
       form is not a route it answers (measured 2026-12-16: /sha256/lucid 404s on the Worker while /sha256/lucid/web
       answers). Asserting a shape the router never had would report a loss that never happened. */
    const shaRow = feed.rows.find((r) => r.product === p);
    /* THE NEW KEY, AND THE OLD ONE ASSERTED GONE. Two probes per product, and the second is the one main asked
       for on 2026-12-24: the stable key was removed on purpose, so a 200 there is either the edge's memory of a
       withdrawn object (EDGE-STALE, with the age) or a real regression that put the file back. A 404 is the
       answer the removal wants, and the sentence below says so once per product rather than leaving the first
       person who sees the 404 to read it as a break. */
    const shaUrl = isOrigin && shaRow && shaRow.sha256 ? `${BASE}/sha256/${p}/${shaRow.os}/${shaRow.sha256}` : null;
    /* THE STABLE KEY IS ASSERTED GONE AT THE ORIGIN, NOT AT THE ROUTER. The Worker computes a digest from the
       release it serves, so its answer on that path cannot go stale and nothing was removed there - asserting a
       404 on it would report a working route as a regression. The removal was of the STATIC OBJECT on the Pages
       host, so the assertion belongs to that host only (isOrigin). */
    const oldKey = isOrigin && shaRow ? await head(`${BASE}/sha256/${p}/${shaRow.os}`, SLOW_ROUTE_DEADLINE_MS) : null;
    /* THE ROUTER'S OWN 2-SEGMENT ROUTE IS STILL ASKED ON THE ROUTER'S HOST. It computes the digest from the release
       it serves, so it cannot go stale, and nothing was removed there - the change is about the static object. A
       probe that demanded the new key of the Worker would report a working route as a regression, which is the same
       mistake this file has already paid for twice. */
    const sha = shaUrl
      ? await head(shaUrl, SLOW_ROUTE_DEADLINE_MS)
      : (shaRow ? await head(`${BASE}/sha256/${p}/${shaRow.os}`, SLOW_ROUTE_DEADLINE_MS) : null);
    /* A RETIRED PRODUCT OWES A REFUSAL HERE, NOT A DIGEST. main's decision, 2026-12-23 08:40: /sha256 is a
       download-layer route, a retired product owns no download, and the router now answers 404 no_asset with
       retired:true. Measured 2026-12-23 07:29 on run 51274681187: this line reported "/sha256/alhayat/windows
       answered 404 ... where the digest document should be" - the check was demanding the lie back. The
       version layer's digest is still asserted where a client reads it, on /version. */
    if (shaRow && shaRow.retired) {
      /* A RETIRED PRODUCT HAS NO DIGEST ROUTE, SO THERE IS NO ALIAS TO ASSERT. main's decision, 2026-12-23
         16:13: asserting a route that should not exist and then reporting the assertion as a defect in the
         deployment is two mistakes in one line. What is still worth reporting is a person receiving a digest
         for a product that owns no download - and when that comes from the edge's memory rather than from
         the origin, it is EDGE-STALE, with the age, not a failure of the deployment. The OLD key is the probe
         here on purpose: it is the withdrawn path, and a 200 on it is the cache. */
      const probe = oldKey;
      if (probe && probe.code === 200) {
        if (probe.cache === 'HIT' && Number.isFinite(probe.age) && probe.age > 60) {
          edgeStale.push(`EDGE-STALE: /sha256/${p}/${shaRow.os} answered 200 from the edge, age ${probe.age}s (${Math.round(probe.age / 3600)}h) against the origin's max-age 60. The origin and the worker both refuse it; the deployment is clean and this is a cached object that is not decaying.`);
        } else {
          anomalies.push(`sha256: /sha256/${p}/${shaRow.os} answered 200 where a retired product owns no digest, and not from cache (cf-cache-status '${probe.cache || 'none'}', age ${probe.age})`);
        }
      } else if (probe && probe.code !== 404 && unanswered(probe)) {
        unansweredRoutes.push(`sha256: /sha256/${p}/${shaRow.os} answered ${answerOf(probe)} and a retired product owes a refusal here`);
      }
    } else if (!shaUrl && isOrigin) {
      unansweredRoutes.push(`sha256: ${p} carries no digest in the feed, so /sha256/${p}/<os>/<digest> was not asked - the key now carries the digest, so there is nothing to ask for`);
    } else if (sha.code !== 200 && sha.code !== 302) (unanswered(sha) ? unansweredRoutes : anomalies).push(`sha256: /sha256/${p}/${shaRow.os}${shaUrl ? '/' + shaRow.sha256.slice(0, 12) : ''} answered ${answerOf(sha)} where the digest document should be`);
    else if (shaUrl) {
      if (sha.ms >= SLOW_ROUTE_MS) slowRoutes.push(`sha256: /sha256/${p}/${shaRow.os}/${shaRow.sha256.slice(0, 12)} answered ${sha.code} after ${secs(sha.ms)} s, which a person clicking it also waits`);
      /* AND THE STABLE KEY MUST BE GONE. Removed on purpose on 2026-12-24 (main's ruling): a stable key is
         answered by any node that still holds it and no deploy evicts it. A 200 here is the edge's memory of a
         withdrawn object, or a regression that put the file back - and the two are told apart by the age. */
      if (oldKey && oldKey.code === 200) {
        if (oldKey.cache === 'HIT' && Number.isFinite(oldKey.age) && oldKey.age > 60) {
          edgeStale.push(`EDGE-STALE: /sha256/${p}/${shaRow.os} answered 200 from the edge, age ${oldKey.age}s (${Math.round(oldKey.age / 3600)}h) against the origin's max-age 60. The stable key was removed on purpose on 2026-12-24 and the origin answers 404 for it; this is a cached object that is not decaying, not a failure of the deployment.`);
        } else {
          anomalies.push(`sha256: /sha256/${p}/${shaRow.os} answered 200 where the stable key was removed on purpose on 2026-12-24 (cf-cache-status '${oldKey.cache || 'none'}', age ${oldKey.age}) - the digest document lives at /sha256/<product>/<os>/<digest> now, so either a node is answering a withdrawn key or the file was put back`);
        }
      } else if (oldKey && oldKey.code !== 404 && unanswered(oldKey)) {
        unansweredRoutes.push(`sha256: /sha256/${p}/${shaRow.os} answered ${answerOf(oldKey)} and the removed stable key owes a 404 here`);
      }
    }
    if (quotaRefusal) break;
    const row = feed.rows.find((r) => r.product === p && r.url);
    if (row) {
      const gh = await head(`${BASE}/gh/aethongroup/aethon-desktop/${row.tag}/${row.file}`, SLOW_ROUTE_DEADLINE_MS);
      if (gh.code !== 200 && gh.code !== 302) (unanswered(gh) ? unansweredRoutes : anomalies).push(`gh: /gh/aethongroup/aethon-desktop/${row.tag}/${row.file} answered ${answerOf(gh)} for ${p}`);
      else if (gh.ms >= SLOW_ROUTE_MS) slowRoutes.push(`gh: /gh/aethongroup/aethon-desktop/${row.tag}/${row.file} answered ${gh.code} after ${secs(gh.ms)} s`);
    }
  }

  console.log(`host ${BASE}, feed generated ${feed.generated}, ${selected.length}/${feed.rows.length} build row(s) selected across ${products.length} product(s), ${routeRequests - before} route request(s) attempted`);
  for (const shape of SHAPES) {
    const s = perShape[shape];
    console.log(`  ${shape.padEnd(8)} ${s.checked - s.bad - s.unmeasured}/${s.checked} answered as expected${s.bad ? `, ${s.bad} wrong` : ''}${s.unmeasured ? `, ${s.unmeasured} unmeasured` : ''}`);
  }
  if (slowRoutes.length) {
    /* Not a red: the route answered. It is a measurement the lane needs, because sixteen seconds is a real wait for
       a person clicking a digest link, and a number nobody writes down is a number nobody fixes. */
    console.log('');
    for (const a of slowRoutes.slice(0, 40)) console.log(`SLOW: ${a}`);
    if (slowRoutes.length > 40) console.log(`  ... and ${slowRoutes.length - 40} more`);
  }
  if (edgeStale.length) {
    /* ITS OWN VERDICT, SEPARATE FROM THE ORIGIN'S ANSWER. main's decision, 2026-12-23 16:13: the check
       describes what a person receives, because that is what a person experiences - and it must not report
       that as the deployment's verdict, because the deployment is clean and the difference is the fact
       somebody needs. This entry is 56 hours old against a 60-second max-age: it is not decaying on its own,
       and no purge is available on pages.dev. */
    console.log('');
    for (const a of edgeStale.slice(0, 40)) console.log(a);
    if (edgeStale.length > 40) console.log(`  ... and ${edgeStale.length - 40} more`);
    console.log(`EDGE-STALE: ${edgeStale.length} object(s) on ${BASE} are served from the edge's cache and are not what the deployment publishes.`);
    console.log(`EDGE-STALE is not a verdict on the deployment: the origin answers as it should, and this is what a person still receives.`);
    /* AND IT DOES NOT FAIL THE RUN, which is main's ruling of 2026-12-23 16:31 applied here rather than a red
       removed to make a run green. That ruling: a red no action can clear and no person can reach teaches people
       to ignore reds. These paths are the WITHDRAWN stable key - nothing served links to them any more (the feed
       never carried them, the page carries no sha256 link, _redirects has no rule, and the Worker's sha256_url
       now names the content-addressed key or null), the origin answers 404 for every one of them, and the edge
       holds its own copy for days with no purge available on pages.dev.

       Until 2026-12-24 this branch returned 1 because it only ever fired for a retired row - one or two entries,
       and a person could act on them. Removing the stable key for every product turned that into eighteen entries
       on every run, so the check red the edge job on a state that is exactly what the change asked for. The
       entries are still printed, counted and dated, which is the record; what changed is that a fact nobody can
       act on no longer wears the colour of a fault. A LIVE route answered stale is a different thing and still
       fails through the anomalies branch above. */
  }
  if (anomalies.length) {
    console.log('');
    for (const a of anomalies.slice(0, 40)) console.log(`FAIL: ${a}`);
    if (anomalies.length > 40) console.log(`  ... and ${anomalies.length - 40} more`);
    console.log(`FAIL: ${anomalies.length} alias shape(s) do not answer on ${BASE}`);
    return 1;
  }
  if (unansweredRoutes.length || quotaRefusal) {
    console.log('');
    for (const a of unansweredRoutes.slice(0, 40)) console.log(`NOT ANSWERED: ${a}`);
    if (unansweredRoutes.length > 40) console.log(`  ... and ${unansweredRoutes.length - 40} more`);
    if (quotaRefusal) console.log(`COULD-NOT-RUN: HTTP 429 from ${quotaRefusal}; no further route probes will be started. Already running probes may have finished.`);
    else console.log(`COULD-NOT-RUN: ${unansweredRoutes.length} shape(s) on ${BASE} answered 5xx or nothing; those routes are unmeasured, not proved broken.`);
    return 3;
  }
  console.log(`every sampled shape answers on ${BASE}`);
  return 0;
}

let overall = 0;
for (const host of new Set([BASE, PEER].filter(Boolean))) {  if (quotaRefusal) {
    console.log(`COULD-NOT-RUN: ${host} was not probed after HTTP 429 from ${quotaRefusal}`);
    if (!overall) overall = 3;
    break;
  }
  const result = await checkHost(host, host === BASE);
  if (result === 1 || (result === 3 && !overall)) overall = result;
}
process.exitCode = overall;
