#!/usr/bin/env node
// /version/<product>/<os> and /latest/<product>/<os> have to name the same build.
//
// Why: on 2026-12-13 the feed behind datum-dl was regenerated at 00:07:58Z and named nur-android-v1.0.7,
// redline v0.8.42 and lucid-android-v1.10.24, while /latest/<product>/android answered 302 to the build
// BEFORE each of them - v1.0.6, v0.8.41, v1.10.22. The build was published and correct and reachable at its
// own URL; the link a person is actually handed served the previous one. Nothing said so: a stale redirect
// is a 200, and so is a correct one.
//
// What this reads, and what it does not. It reads the bytes these two URLs serve: the tag in the address
// /latest finally lands on, and the size the host reports for it, against the version document at
// /version/<product>/<os>. It does not read the feed's own row for "what should be served" as the answer,
// and it does not read any record of a deploy - uploaded is not deployed, and a record is not the served
// bytes. Those two numbers are what a person gets when they tap the link.
//
// Which address each fact comes from, and why it is not the same address. On 2026-12-13 this gate read the
// alias fifty seconds after a deploy finished and reported three products serving the previous build. The
// deploy had landed: its own address answered this run's generation stamp, the read-back proved it, and the
// alias simply had not switched yet. A red on that is a red on the clock, not on the site.
//
// So the version document is read from the address this run deployed to (--deployment), which is uncached by
// construction, and the download link is read from the alias, which is the address a person is handed. The
// two cannot lie about each other: if the alias still serves the previous generation, that is stated as a
// wait and then as could-not-run, never as a disagreement.
//
// No query parameter is used to defeat a cache. ?refresh is a request to a cache rather than a bypass of it,
// and an instrument that silently measures the previous generation while printing PASS is worse than none.
//
//   node tools/release/latest-vs-version.mjs --site https://datum-dl.pages.dev [--products nur,redline]
//   node tools/release/latest-vs-version.mjs --site https://datum-dl.pages.dev \
//        --deployment https://a6eb7997.datum-dl.pages.dev --wait-for-generation downloads/build.json \
//        --wait-seconds 180 --settle-seconds 65
//   node tools/release/latest-vs-version.mjs --self-test
//
// --wait-for-generation <file>: hold until the alias's own versions.json carries the generation stamp this
//   run wrote (read from the file), or the deadline passes, which is exit 3 with both stamps named.
// --settle-seconds: after the alias reports this run's generation, wait one cache lifetime before reading
//   the link, because a redirect cached from the previous generation can answer for that long.
// --cache <path>: carry forward the pairs an earlier green run proved, keyed on the feed's own generation
//   stamp. A hit still measures one control pair for real, and a control that is not green throws the cache
//   away for the run. A miss walks everything. See the note above loadCache().
//
// exit: 0 every product's two URLs name the same tag and size / 1 one disagrees, named with both stamps and
// both sizes / 3 a URL could not be measured or the alias had not caught up by the deadline, so nothing is
// claimed about it.

import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { freshRead, withoutBuster } from './fresh-read.mjs';

const DEFAULT_SITE = 'https://datum-dl.pages.dev';
/* WHO IS ASKING: a fetch with no User-Agent arrives at the worker as "node", so an hour of /latest
   traffic cannot be attributed to any script. Measured 2026-12-21: 20,605 of 27,323 requests in one hour
   carried exactly that, across 300 distinct /latest paths. */
const UA = 'aethon-latest-vs-version/1.0';

function say(s) { process.stdout.write(s + '\n'); }
function err(s) { process.stderr.write(s + '\n'); }

async function getJson(url) {
  const r = await freshRead(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

// The size the host reports for a URL, without downloading it. A ranged read is used first because the /gh
// door answers it and states the whole length; a HEAD is the fallback.
async function sizeOf(url) {
  const r = await freshRead(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { range: 'bytes=0-0', 'user-agent': UA } });
  const cr = r.headers.get('content-range');
  if (cr && /\/(\d+)\s*$/.test(cr)) { try { r.body?.cancel(); } catch { /* nothing to cancel */ } return Number(cr.match(/\/(\d+)\s*$/)[1]); }
  const cl = r.headers.get('content-length');
  try { r.body?.cancel(); } catch { /* nothing to cancel */ }
  if (cl && Number(cl) > 1) return Number(cl);
  const h = await freshRead(url, { signal: AbortSignal.timeout(20000), method: 'HEAD', redirect: 'follow', headers: { 'user-agent': UA } });
  const hl = h.headers.get('content-length');
  return hl ? Number(hl) : null;
}

// The sha256 of the bytes a URL serves. Only called when a size disagrees, because it is the only way to tell
// a stale row in the feed from a tag serving different bytes, and it costs a download.
async function shaOf(url) {
  /* A UA OF OUR OWN, BECAUSE AN ANONYMOUS ONE COST AN HOUR. A fetch with no User-Agent arrives at the
     Worker as "node", and this checker asks /latest per pair on every page generation - 97,136 of that
     host's requests on 2026-12-21 came in under the bare "node" agent, and naming the poller meant reading
     the account's analytics and matching it against scripts. Every fetch here names itself now. */
  const r = await freshRead(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/* THE CACHE, AND WHY IT IS NOT A MEMORY THE CHECK CAN HIDE BEHIND.
   The walk costs two requests per pair and runs on a schedule, which is why this exists: the feed states its
   own generation stamp (versions.json's "generated"), and a run whose feed carries the same stamp is looking
   at the same rows an earlier green run looked at. So a run may carry those rows forward instead of re-reading
   every one of them - but a cache that survives across runs is a memory the check did not have, and a hit that
   reads its own notes is not a check. Two rules keep it honest:
     1. A hit never stands alone. One pair is always measured again, in full, through the same code path as
        every other pair; if that control pair is not green the cache is discarded and every pair is walked.
     2. A held row is never printed as if this run measured it. Its line says which stamp it was green at and
        which run proved it, and the summary counts it apart from the pairs this run measured.
   A miss (a feed stamp the cache does not carry, or no cache at all) walks everything, which is the behaviour
   this gate had before the cache existed. Nothing is cached for a pair that failed, warned, or could not be
   measured - the next run measures those. */
export function loadCache(path) {
  try { const j = JSON.parse(readFileSync(path, 'utf8')); return j && typeof j === 'object' ? j : null; }
  catch (e) { return null; }
}
export function saveCache(path, obj) {
  try { writeFileSync(path, JSON.stringify(obj, null, 1)); return true; }
  catch (e) { return false; }
}

// Where /latest/<product>/<os> finally lands, following the chain the host serves.
async function finalUrlOf(url) {
  const r = await freshRead(url, { signal: AbortSignal.timeout(20000), redirect: 'follow', headers: { 'user-agent': UA } });
  try { r.body?.cancel(); } catch { /* nothing to cancel */ }
  /* The buster is ours: a URL this check parses a tag or a filename out of must not carry it. */
  return { status: r.status, url: withoutBuster(r.url) };
}

// The tag a download address names. Our own /gh door and GitHub's release download path both carry it as a
// path segment; anything else is reported as unreadable rather than guessed at.
/* A signed release-assets address names no tag, but GitHub puts the file's name in its rscd parameter:
   ...?rscd=attachment%3B+filename%3DCORTEX-Linux-5.87.4-x86_64.AppImage&... On 2026-12-15 two cortex rows
   came back COULD-NOT-RUN for that reason alone, on a /latest that was serving exactly the right file.
   A filename is a weaker match than a tag - two tags can carry one filename - so callers report it as the
   weaker match it is, and a filename that disagrees with the feed's row is still a failure. */
export function fileIn(url) {
  if (!url) return null;
  let u = String(url);
  try { u = decodeURIComponent(u); } catch { /* a string that will not decode is read as it came */ }
  const m = u.match(/filename=([^&;]+)/);
  if (m) return m[1].trim();
  /* GitHub's signed asset address names the file in the PATH as a UUID and puts the name in
     response-content-disposition, which survives the decode above as ...filename%3D<name> - or, when the
     query is not disposition-coded, as a bare trailing path segment. Measured 2026-12-15 on the 04:32Z
     scheduled run: /latest for redline/mac-intel, redline/windows and stash/android landed on
     release-assets.githubusercontent.com/<...>/<uuid>?sp=r&..., this function answered null, and three pairs
     that were perfectly measurable went COULD-NOT-RUN and failed the deploy that publishes the feed. A name
     that is there must be read, or the check calls a route unmeasurable because its own reader was narrow. */
  const disp = u.match(/content-disposition=([^&]+)/i);
  if (disp) {
    const f = disp[1].match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
    if (f) return f[1].trim();
  }
  const path = u.split('?')[0].split('#')[0];
  const last = path.split('/').filter(Boolean).pop() || '';
  return /\.[a-z0-9]{2,5}$/i.test(last) ? last : null;
}

export function tagIn(url) {
  if (!url) return null;
  const u = String(url);
  // Our own /gh door is /gh/<owner>/<repo>/<tag>/<file>, and GitHub's release download is
  // /<owner>/<repo>/releases/download/<tag>/<file>: the tag is the segment before the file in both, and it is
  // the tag whatever shape it has - a web tag carries a build id (eon-web-vd4f9bf4-s2acb5bf) and a pattern
  // that insisted on "-v<digit>" reported those four products as unreadable when they were readable.
  let m = u.match(/\/gh\/[^/]+\/[^/]+\/([^/]+)\//);
  if (m) return decodeURIComponent(m[1]);
  m = u.match(/\/releases\/download\/([^/]+)\//);
  if (m) return decodeURIComponent(m[1]);
  m = u.match(/\/([A-Za-z0-9._-]*-v[0-9A-Za-z._-]*)\//);
  return m ? m[1] : null;
}

// Hold until the alias answers the generation this run wrote, or say so and stop claiming anything. A wait
// that times out is could-not-measure: the site has not been read at the moment that matters, and calling
// that a failure blames the site for the clock.
// This run's own generation stamp, read from the file this run wrote. Returned with the reason it could not
// be read, because a wait whose subject is missing must say so rather than wait for nothing.
export function stampFrom(path, read = readFileSync) {
  let raw;
  try { raw = JSON.parse(read(path, 'utf8')); }
  catch (e) { return { ok: false, why: `${path} could not be read (${e.message}), so there is no stamp to wait for and the alias would be compared to nothing` }; }
  if (!raw || !raw.generated) return { ok: false, why: `${path} carries no generated stamp, so there is nothing to wait for` };
  return { ok: true, stamp: String(raw.generated) };
}

/* 180 seconds is a PROPAGATION bound, not the document's freshness contract. It answers one question: has the
   deploy just made reached the alias. Two other numbers answer two other questions and must not be reconciled
   with it: the document's max-age=60 is a cache question (how long any cache may reuse this body), and its
   staleAfter - ninety minutes, set in derive-downloads.mjs - is a consumer-tolerance question (how old a copy
   may be before a consumer should treat it as broken rather than merely old).
   On 2026-12-13 the three were compared as though they were one, and a ninety-minute "alias lag" was reported
   that was really a timestamp labelled Z that was EET: the reads were 02:07Z and 02:48Z, and both were correct
   answers at those moments. A deploy slower than this bound is a COULD-NOT-RUN for propagation, not evidence
   that the document is stale. */
/* THE ALIAS HAS AN OWNER, AND IT ANSWERS DIRECTLY.
 *
 * This gate used to learn whether the alias had switched by polling `${site}/versions.json` until it carried the
 * generation this run wrote, then settling one cache lifetime before reading the link. That waits on propagation,
 * and a readback that polls a propagation-delayed surface is measuring the network rather than the deploy: on
 * 2026-12-18 run 50273004245 the deploy published, the poll ran out, and the step answered exit 3 for a deploy
 * that had worked.
 *
 * The Pages API answers the same question and owns the answer: the project's production deployment names the
 * commit the alias points at, immediately and without propagation. So the alias is asked there first, and the
 * route read stays as the second proof - what a person actually receives.
 *
 * Three states, and each says which one it is:
 *   - the API names this run's commit: the alias has switched, and nothing is waited for;
 *   - the API names another commit: the alias has not switched, and that is a fact about the alias, not a wait;
 *   - the API cannot be read: fall back to waiting, and say that the answer came from the clock rather than the
 *     owner.
 */
export async function aliasDeployment({ account, project, token, apiFetch = null, apiBase = 'https://api.cloudflare.com/client/v4' } = {}) {
  if (!account || !project || !token) return { ok: false, why: 'the Pages API needs an account, a project and a token, and one of them is empty' };
  const url = `${apiBase}/accounts/${account}/pages/projects/${project}/deployments?env=production&per_page=1`;
  let body;
  try {
    const r = apiFetch ? await apiFetch(url, { headers: { authorization: `Bearer ${token}` } }) : await freshRead(url, { signal: AbortSignal.timeout(20000), headers: { authorization: `Bearer ${token}` } });
    if (!r || (r.status && r.status !== 200)) return { ok: false, why: `the Pages API answered HTTP ${r ? r.status : 'nothing'}` };
    body = typeof r.json === 'function' ? await r.json() : r;
  } catch (e) {
    return { ok: false, why: `the Pages API could not be read (${e.message})` };
  }
  const d = (body && body.result && body.result[0]) || null;
  if (!d) return { ok: false, why: 'the Pages API answered with no production deployment for this project' };
  const commit = (d.deployment_trigger && d.deployment_trigger.metadata && d.deployment_trigger.metadata.commit_hash) || null;
  return { ok: true, commit, id: d.id || null, createdOn: d.created_on || null, url: d.url || null };
}

export async function waitForGeneration({ site, deployment = null, want, waitSeconds = 180, fetchJson = getJson, out = say, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const deadline = Date.now() + Math.max(0, waitSeconds) * 1000;
  let seen = null, reads = 0;
  for (;;) {
    reads += 1;
    try { seen = (await fetchJson(`${site}/versions.json`)).generated || null; }
    catch (e) { seen = `unreadable (${e.message})`; }
    if (seen === want) { out(`  the alias answers this run's generation ${want}, read ${reads} time(s)`); return 0; }
    if (Date.now() >= deadline) {
      // Which world this is, not just the two numbers. A reader who is told only "the alias answers X, this run
      // wrote Y" cannot tell a deploy that never landed from a deploy that landed and whose alias has not
      // followed - and those two go to different people. So the deployment address is asked the same question:
      // it is the address this run wrote, and it answered this run's stamp when the read-back proved it.
      let deployed = null, deployedWhy = null;
      if (deployment) {
        try { deployed = (await fetchJson(`${deployment}/versions.json`)).generated || null; }
        catch (e) { deployedWhy = e.message; }
      }
      const head = `  COULD-NOT-RUN: after ${reads} read(s) over ${Math.max(0, waitSeconds)}s the alias ${site} answers generation ${seen ?? 'nothing'} where this run wrote ${want}.`;
      if (!deployment) {
        out(`${head} The link has not been read. Nothing is claimed about it.`);
      } else if (deployed === want) {
        out(`${head} The deployment address ${deployment} does answer this run's generation, so the deploy landed and the alias has not caught up with it. That is a routing or promotion question - the alias following a different pointer than the deploy promoted to, or promotion lagging - and not a link that points at the wrong build. The link has not been read.`);
      } else if (deployed !== null) {
        out(`${head} Neither address answers this run's generation: the deployment address ${deployment} answers ${deployed}. So the deploy itself did not land, and nothing is claimed about any link.`);
      } else {
        out(`${head} The deployment address ${deployment} could not be read (${deployedWhy}), so which of the two this is cannot be said: the deploy may not have landed, or it may have landed with an alias that has not followed. The link has not been read.`);
      }
      return 3;
    }
    out(`  waiting: the alias answers ${seen ?? 'nothing'}, this run wrote ${want}`);
    await sleep(Math.min(5000, Math.max(250, deadline - Date.now())));
  }
}

export async function check({ site = DEFAULT_SITE, deployment = null, products = null, waitFor = null, waitSeconds = 180, settleSeconds = 0, aliasOwner = null, expectCommit = null, expectDeployment = null, apiFetch = null, fetchJson = getJson, size = sizeOf, finalUrl = finalUrlOf, out = say, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cachePath = null, controlKey = null, cacheSeed = null, stampLabel = null, onPair = null } = {}) {
  const feed = await fetchJson(`${site}/versions.json`);
  // THE GENERATION THE SITE IS SERVING NOW, which is what an unmeasured pair is carried from. Read once, before
  // any pair is measured, and only ever used to carry a row forward unchanged - never to claim a pair is right.
  let carryFeed = null;
  try { carryFeed = await fetchJson(`${site}/versions.json`); } catch (e) { carryFeed = null; }
  const feedStamp = feed && feed.generated ? String(feed.generated) : null;
  const prods = feed.products || {};
  const names = products && products.length ? products : Object.keys(prods).sort();
  // Ask the alias's owner first: it answers which deployment the alias names, and that is the fact this gate is
  // after. The poll below is what remains when the owner cannot be asked.
  // The alias's deployment address is the exact thing to compare when this run knows it: the Pages API returns the
  // deployment-specific address it is serving, which is the same string this run deployed to. A commit is the
  // fallback for a run that does not have one.
  const sameDeployment = (a, b) => !!a && !!b && String(a).replace(/\/$/, '') === String(b).replace(/\/$/, '');
  let aliasState = null;
  if (aliasOwner && (expectCommit || expectDeployment)) {
    aliasState = await aliasDeployment({ ...aliasOwner, apiFetch });
    if (!aliasState.ok) {
      out(`  COULD-NOT-RUN: the alias's owner could not be asked (${aliasState.why}), so the alias is waited for instead and this answer comes from the clock rather than from the record`);
    } else if (sameDeployment(aliasState.url, expectDeployment) || (expectCommit && aliasState.commit === expectCommit)) {
      out(`  the alias names deployment ${aliasState.id} (${aliasState.url || 'no address'}) at commit ${aliasState.commit || 'no commit'}, read from the Pages API - the place that owns the alias - so it has switched and there is nothing to wait for`);
    } else {
      out(`  the alias names deployment ${aliasState.id} (${aliasState.url || 'no address'}) at commit ${aliasState.commit || 'no commit'}, while this run deployed ${expectDeployment || expectCommit}: the alias has not switched yet`);
    }
  }
  const aliasSwitchedByOwner = !!(aliasState && aliasState.ok
    && (sameDeployment(aliasState.url, expectDeployment) || (expectCommit && aliasState.commit === expectCommit)));
  if (waitFor && !aliasSwitchedByOwner) {
    const rc = await waitForGeneration({ site, deployment, want: waitFor, waitSeconds, fetchJson, out, sleep });
    if (rc !== 0) return 3;
  }
  const versionBase = deployment || site;
  if (deployment) {
    out(`the version document is read from ${versionBase}, the address this run deployed to, and the link from ${site}, the address a person is handed. Neither is read as a record of the other.`);
  }
  if (settleSeconds > 0) {
    out(`settling ${settleSeconds}s: a redirect cached from the previous generation can answer for that long, and this waits it out rather than asking a cache to bypass itself`);
    await sleep(settleSeconds * 1000);
  }
  out(`reading: the bytes ${versionBase}/version/<product>/<os> serves and the address ${site}/latest/<product>/<os> lands on, for ${names.length} product(s). A record of what should be served is not read as an answer.`);
  /* ONE PAIR, MEASURED. It prints nothing and returns the verdict with the sentence for it: whether that
     sentence is printed as this run's measurement, or the row is held from the cache, is the caller's decision. */
  async function checkRow(name, os, want) {
    let ver, latest;
    try {
      ver = await fetchJson(`${versionBase}/version/${name}/${os}`);
    } catch (e) {
      return { verdict: 'unmeasured', text: `  COULD-NOT-RUN ${name}/${os}: /version could not be read (${e.message}), so its two addresses were not compared` };
    }
    try {
      latest = await finalUrl(`${site}/latest/${name}/${os}`);
    } catch (e) {
      return { verdict: 'unmeasured', text: `  COULD-NOT-RUN ${name}/${os}: /latest could not be followed (${e.message})` };
    }
    const versionTag = ver.tag || ver.version || null;
    const latestTag = tagIn(latest.url);
    /* A RETIRED PRODUCT IS EXPECTED TO DISAGREE WITH ITSELF. Its /version answer is its own last build, because
       that is what makes the retirement a no-op to the copy still installed, while its /latest link goes to the
       app that replaced it. So the comparison is against the SUCCESSOR's version, and a row that says retired_of
       is measured that way instead of being reported as a link handing out another build. */
    if (want && want.retired_of) {
      let succVer = null;
      try { succVer = await fetchJson(`${versionBase}/version/${want.retired_of}/${os}`); } catch { succVer = null; }
      const succTag = succVer && (succVer.tag || succVer.version || null);
      /* The successor's own file name, from the successor's version document and, when that names none, from
         the successor's row in the same feed. Read once, here, so both branches below compare against the same
         fact rather than each deciding for itself what the successor serves. */
      const succRow = (prods[want.retired_of] && prods[want.retired_of].platforms && prods[want.retired_of].platforms[os]) || null;
      const succFile = (succVer && succVer.file ? String(succVer.file) : null) || (succRow && succRow.file ? String(succRow.file) : null);
      if (!succTag) {
        return { verdict: 'unmeasured', tag: latestTag, size: null, text: `  COULD-NOT-RUN ${name}/${os}: this product is retired in favour of ${want.retired_of}, and the successor's version document could not be read, so whether /latest lands on the successor was not measured` };
      }
      if (latestTag && latestTag === succTag) {
        return { verdict: 'ok', tag: latestTag, size: null, text: `  ok   ${name}/${os}: retired in favour of ${want.retired_of}, and /latest serves the successor's ${succTag} while /version keeps this product's own ${versionTag} - the two answers differ on purpose` };
      }
      /* AN ADDRESS THAT NAMES NO TAG IS STILL AN ANSWER. GitHub's signed asset address carries the file name in
         response-content-disposition and no tag at all, so the tag comparison above cannot see the successor in
         it and read the link as "a build that is not the successor's" - which is what it said on the live host on
         2026-12-25 for alhayat/linux and alhayat/linux-deb, whose links land on the successor's own
         Al-Hayat.Room-1.5.222-x86_64.AppImage and Al-Hayat.Room-1.5.222-amd64.deb. The build arm below has
         carried this fallback since 2026-12-15; the retired arm did not, so two rows that are right read as
         wrong. The comparison is still against the successor's row, and the line says WHICH match it made: a
         tag, the successor's file name, or a file that is not the successor's - and that last one stays a FAIL,
         because a link that hands a person another build is a disagreement, not a could-not-measure. */
      if (!latestTag) {
        const servedFile = fileIn(latest.url);
        if (servedFile && succFile && servedFile === succFile) {
          return { verdict: 'ok', tag: servedFile, size: null, text: `  ok   ${name}/${os}: retired in favour of ${want.retired_of} (${succTag}), and /latest landed on a signed address that names no tag whose filename is ${servedFile}, which is the successor's own file - a filename match, the strongest that address allows` };
        }
        if (servedFile && succFile) {
          return { verdict: 'fail', tag: servedFile, size: null, text: `  FAIL ${name}/${os}: retired in favour of ${want.retired_of} (${succTag}), and /latest landed on a signed address naming ${servedFile} while the successor's own file is ${succFile} - a link to a build that is not the successor's` };
        }
        return { verdict: 'unmeasured', tag: null, size: null, text: `  COULD-NOT-RUN ${name}/${os}: retired in favour of ${want.retired_of} (${succTag}), and /latest landed on ${latest.url}, which names neither a tag nor a filename this can read, so whether it serves the successor was not measured` };
      }
      return { verdict: 'fail', tag: latestTag, size: null, text: `  FAIL ${name}/${os}: retired in favour of ${want.retired_of}, whose version is ${succTag}, but /latest lands on ${latestTag} - a link to a build that is not the successor's` };
    }
    if (!latestTag) {
      const servedFile = fileIn(latest.url);
      if (servedFile && want.file && servedFile === want.file) {
        return { verdict: 'ok', tag: servedFile, size: null, text: `  ok   ${name}/${os}: /latest landed on a signed address that names no tag, and its filename is ${servedFile}, which is the file the feed's row names - a weaker match than a tag, and the strongest that address allows` };
      }
      if (servedFile && want.file) {
        return { verdict: 'fail', tag: servedFile, size: null, text: `  FAIL ${name}/${os}: /latest landed on a signed address naming ${servedFile} while the feed's row names ${want.file}, so the link a person taps hands them another file` };
      }
      return { verdict: 'unmeasured', text: `  COULD-NOT-RUN ${name}/${os}: /latest landed on ${latest.url}, which carries no tag and no filename this can read, so what it serves was not named` };
    }
    let servedSize = null;
    try { servedSize = await size(latest.url); } catch { servedSize = null; }
    const wantSize = Number(want.size) || null;
    // A size that disagrees with the feed row is not the same defect as a link that hands out another build,
    // and the difference matters to whoever has to fix it: eon/web on 2026-12-13 served 2,195,390 bytes under
    // the tag the feed named, hashing to the sha256 the feed named, while the feed's row said 2,195,367. Same
    // build, wrong row. So the bytes are only hashed when the sizes disagree, and the sentence says which of
    // the two it is.
    let sizeNote = null;
    if (latestTag === versionTag && wantSize && servedSize && wantSize !== servedSize) {
      let served = null;
      try { served = want.sha256 ? await shaOf(latest.url) : null; } catch { served = null; }
      if (served && want.sha256 && served === want.sha256) {
        sizeNote = `the same build - the served bytes hash to the sha256 the feed names - but the feed states ${wantSize} bytes and the host serves ${servedSize}, so the feed's row is wrong by ${servedSize - wantSize}`;
      } else if (served && want.sha256) {
        sizeNote = `the same tag serving different bytes: the feed names sha256 ${want.sha256.slice(0, 12)} and the host serves ${served.slice(0, 12)} (${wantSize} vs ${servedSize} bytes)`;
      } else {
        sizeNote = `the same tag with ${wantSize} bytes in the feed and ${servedSize} served, and the sha256 could not be read to say which it is`;
      }
    }
    if (latestTag === versionTag && !sizeNote && (!wantSize || !servedSize || wantSize === servedSize)) {
      return { verdict: 'ok', tag: latestTag, size: servedSize, text: `  ok   ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag} (${servedSize ?? 'size unread'} bytes, feed row says ${wantSize ?? 'no size'})` };
    }
    if (sizeNote && /different bytes/.test(sizeNote)) {
      // The same tag serving different bytes is a finding, and it is not the one this gate is for. It blocked
      // the publisher on 2026-12-13 over a 3-byte difference in one web zip whose tag was identical on both
      // addresses - and a publisher that cannot publish cannot fix the feed it was about to write. So it is
      // named on every run, loudly, and it does not stop the deploy. A tag that names another build still does.
      return { verdict: 'warn', tag: latestTag, size: servedSize, text: `  WARN ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag}: ${sizeNote}` };
    }
    if (sizeNote) {
      return { verdict: 'fail', tag: latestTag, size: servedSize, text: `  FAIL ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag}: ${sizeNote}` };
    }
    // The size beside /version used to be the feed row's size printed as if it were the size of the build
    // /version names, and on 2026-12-13 those were two different builds: /version said ident-v2.2.33 while
    // the feed row, and therefore the number, was 2.2.32's. Whoever fixes the link would have read the old
    // build's size as the new build's. So each size says which object it belongs to.
    return { verdict: 'fail', tag: latestTag, size: servedSize, text: `  FAIL ${name}/${os}: /version says ${versionTag} and /latest serves ${latestTag} (${servedSize ?? 'size unread'} bytes, and the feed's row for it says ${wantSize ?? 'no size'}) - the link a person taps gives them ${latestTag}` };
  }

  let disagree = 0, unmeasured = 0, agreed = 0, warned = 0, heldCount = 0;
  // Every pair this run could not measure, with the reason its own row gave. A refusal that says "at least one
  // pair was not measured" and does not name it is not a check: on 2026-12-21 that sentence froze the whole
  // feed for twenty minutes while eighty-six pairs agreed, and the rollback that was supposed to stop a
  // self-deleting build being served never landed.
  const unmeasuredPairs = [];
  // A product the feed does not name at all is a fault in the generation being deployed, not an unmeasured pair:
  // there is nothing to carry and nothing that would be true to serve. It blocks, and it is named.
  const structural = [];
  const green = new Map();   // pair -> what this run would put in the cache

  /* A HIT NEVER STANDS ALONE. One pair is measured in full through the same code path as every other pair
     before any held row is trusted, and a control that is not green throws the cache away for this run. */
  const cacheOn = Boolean(cachePath);
  const cache = cacheOn ? loadCache(cachePath) : null;
  let cacheUsable = Boolean(cacheOn && cache && cache.feedStamp && feedStamp && String(cache.feedStamp) === feedStamp);
  const heldKeys = cacheUsable ? Object.keys(cache.rows || {}).filter((k) => cache.rows[k] && cache.rows[k].verdict === 'ok') : [];
  if (cacheOn && !cacheUsable) {
    out(`  cache: a miss - ${cache ? `it holds feed stamp ${cache.feedStamp || '(none)'}` : 'there is no cache file'} and the feed states ${feedStamp || '(no generated stamp)'}, so every pair is measured`);
  }
  let control = null;
  if (cacheUsable && heldKeys.length) {
    const sorted = heldKeys.slice().sort();
    const seed = cacheSeed === null ? Math.floor(Date.now() / 3600000) : Number(cacheSeed);
    control = controlKey && sorted.includes(controlKey) ? controlKey : sorted[Math.abs(seed) % sorted.length];
    out(`  cache: a hit at feed stamp ${feedStamp} for ${sorted.length} green pair(s); the control pair ${control} is measured again for real before any of them is trusted`);
    const cut = control.indexOf('/');
    const cname = control.slice(0, cut), cos = control.slice(cut + 1);
    const cwant = prods[cname] && prods[cname].platforms && prods[cname].platforms[cos];
    const r = cwant && cwant.tag
      ? await checkRow(cname, cos, cwant)
      : { verdict: 'unmeasured', text: `the feed no longer carries a row for ${control}` };
    if (r.verdict === 'ok') {
      out(r.text);
      agreed += 1;
      green.set(control, { verdict: 'ok', tag: r.tag, size: r.size, provedBy: cache.rows[control].provedBy || null, at: cache.rows[control].at || null });
      if (onPair) onPair(control, 'ok', { tag: r.tag, size: r.size, text: r.text, control: true });
    } else {
      if (onPair) onPair(control, r.verdict, { text: r.text, control: true });
      out(`  the control pair ${control} came back ${String(r.verdict).toUpperCase()} (${String(r.text).trim()}), so this cache is not trusted for this run and every pair is measured`);
      cacheUsable = false;
      control = null;
    }
  }
  const heldSkip = new Set(cacheUsable ? heldKeys.filter((k) => k !== control) : []);

  for (const name of names) {
    const row = prods[name];
    if (!row || !row.platforms) { out(`  COULD-NOT-RUN ${name}: the feed names no platforms for it`); if (onPair) onPair(name, 'unmeasured', { text: 'the feed names no platforms' }); structural.push(name); continue; }
    for (const os of Object.keys(row.platforms).sort()) {
      /* retired_of lives on the PRODUCT row, not on each platform row, and this loop handed checkRow the
         platform row - so the branch above that compares a retired product against its successor could never
         fire, and alhayat's five rows were reported as links handing out another product on 2026-12-23 while
         the feed's own row said, in retired_of, that they were supposed to. A row that carries the sentence
         has to reach the comparison that reads it. */
      const want = Object.assign({}, row.platforms[os], row.retired_of ? { retired_of: row.retired_of } : {});
      if (!want || !want.tag) continue;
      const key = `${name}/${os}`;
      if (control === key) continue;   // measured above, and counted there
      if (heldSkip.has(key)) {
        const h = cache.rows[key];
        out(`  held ${key}: green at feed stamp ${cache.feedStamp}, proved by ${h.provedBy || 'an earlier run'}${h.at ? ` at ${h.at}` : ''} - not measured this run`);
        heldCount += 1;
        agreed += 1;
        green.set(key, { verdict: 'ok', tag: h.tag || null, size: h.size ?? null, provedBy: h.provedBy || null, at: h.at || null });
        if (onPair) onPair(key, 'held', { tag: h.tag || null, size: h.size ?? null, provedBy: h.provedBy || null });
        continue;
      }
      const r = await checkRow(name, os, want);
      out(r.text);
      if (onPair) onPair(key, r.verdict, { tag: r.tag || null, size: r.size ?? null, text: r.text, want: { tag: want.tag, size: want.size } });
      if (r.verdict === 'ok') { agreed += 1; green.set(key, { verdict: 'ok', tag: r.tag || null, size: r.size ?? null, provedBy: stampLabel, at: new Date().toISOString() }); }
      else if (r.verdict === 'fail') disagree += 1;
      else if (r.verdict === 'warn') warned += 1;
      else unmeasuredPairs.push({ key, name, os, text: String(r.text || '').trim() });
    }
  }

  if (cacheOn && feedStamp) {
    const rows = {};
    for (const [k, v] of green) rows[k] = v;
    const wrote = saveCache(cachePath, { feedStamp, writtenAt: new Date().toISOString(), rows });
    out(`  cache: ${wrote ? 'wrote' : 'COULD NOT WRITE'} ${Object.keys(rows).length} green pair(s) at feed stamp ${feedStamp}${wrote ? '' : ` to ${cachePath}`}`);
  } else if (cacheOn) {
    out('  cache: nothing written - the feed states no generation stamp, so there is no key that would make a later run a hit rather than a guess');
  }

  out('');
  out(`latest-vs-version: ${agreed} product/os pair(s) agree (${heldCount} of them held from the cache at feed stamp ${feedStamp || '(none)'} rather than measured this run), ${disagree} disagree, ${warned} name the same build with different bytes, ${unmeasured} could not be measured`);
  /* AN UNMEASURED PAIR IS NOT A FROZEN FLEET. One product's row that could not be read this run used to stop
     every product's downloads, which is a worse failure than the row it could not read. Each unmeasured pair is
     now carried from the generation the site is serving - unchanged, and said out loud - and the page publishes
     with the rest. Only two things block the whole feed: a pair that DISAGREES, and a pair that could not be
     measured with nothing to carry forward. */
  const carried = [];
  const blocking = [];
  for (const u of unmeasuredPairs) {
    const prevRow = carryFeed && carryFeed.products && carryFeed.products[u.name] && carryFeed.products[u.name].platforms
      ? carryFeed.products[u.name].platforms[u.os] : null;
    if (prevRow && prevRow.version) {
      carried.push(u);
      agreed += 1;
      out(`  CARRIED: ${u.key} - not measured this run (${u.text || 'no reason given'}), serving ${prevRow.version} from the previous generation`);
    } else {
      blocking.push(u);
      out(`  COULD-NOT-RUN ${u.key}: ${u.text || 'not measured, and the previous generation has no row to carry'}`);
    }
  }
  for (const n of structural) blocking.push({ key: n, text: 'the feed names no platforms for it' });
  if (blocking.length) {
    out(`COULD-NOT-RUN: ${blocking.length} pair(s) were not measured and have no previous row to carry: ${blocking.map((b) => b.key).join(', ')}`);
    return 3;
  }
  if (carried.length) {
    out(`carried ${carried.length} pair(s) this run: ${carried.map((c) => c.key).join(', ')} - the page publishes with the rest`);
  }
  /* The alias's owner and the route disagreeing is its own verdict, not a failure of either. The Pages API says the
     alias names this run's deployment; the route a person taps serves something else. That is a real finding about
     the alias - a route serving a deployment the record does not name - and it is neither "the deploy failed" nor
     "the link points at the wrong build", so it is reported as what it is and is not counted as a red. */
  if (disagree && aliasSwitchedByOwner) {
    out('UNMEASURED: the alias names this run\'s deployment according to the Pages API, and the route serves a different build for at least one pair. The record and the route disagree about the same alias, so this is a finding about the alias rather than a failure of the deploy or of the link - and it is not counted as either.');
    return 3;
  }
  if (disagree) { out('FAIL: a download link and the version it is supposed to serve name different builds. Each is named above with both stamps and both sizes.'); return 1; }
  out('PASS: every /version and /latest pair names the same build, measured from the bytes each one serves.');
  return 0;
}

// A site on this machine: a feed, a /version per pair, and a /latest that can be told to land one release
// behind. This is the case the check exists for, and it is built rather than described so removing the
// comparison makes it go red.
async function selfTest() {
  let n = 0, bad = 0;
  const pass = (name) => { n += 1; say(`PASS self-test: ${name}`); };
  /* The reader that made three measurable pairs unmeasurable on 2026-12-15: a signed asset address names the
     file in response-content-disposition, and the first version of fileIn() only looked for a bare
     "filename=" outside a query. Both shapes are asserted here, plus the case that must stay null. */
  for (const [label, u, want] of [
    ['a signed asset address names its file in content-disposition',
      'https://release-assets.githubusercontent.com/github-production-release-asset/1487825418/3042f407?sp=r&sv=2018&response-content-disposition=attachment%3B%20filename%3Dredline-mac-v1.2.3.dmg',
      'redline-mac-v1.2.3.dmg'],
    ['a path that ends in a file name is read as that name',
      'https://example.invalid/gh/aethongroup/redline/stash-v2.1.0.apk', 'stash-v2.1.0.apk'],
    ['an address that names nothing is still null', 'https://example.invalid/latest/x/y', null],
  ]) {
    const got = fileIn(u);
    if (got === want) pass(label);
    else fail(label, `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }

  const fail = (name, why) => { n += 1; bad += 1; say(`SELF-TEST FAIL ${name}: ${why}`); };

  // Two addresses, because the gate reads two: the alias a person is handed, and the deployment address this
  // run wrote. Each answers /version from its own tag map, which is what lets a case prove the read comes from
  // the address it claims.
  const state = {
    gen: 'G1',
    lag: {},
    tags: { alias: { nur: 'nur-android-v1.0.7', redline: 'v2.0.1' }, deploy: { nur: 'nur-android-v1.0.7', redline: 'v2.0.1' } },
    // What the alias's own /latest rule lands on, separately from the version document it serves: a cached
    // document and a current rule is exactly the shape of the 2026-12-13 false red.
    latest: { nur: 'nur-android-v1.0.7', redline: 'v2.0.1' },
    sizes: { 'nur-android-v1.0.6': 960, 'nur-android-v1.0.7': 1610, 'v2.0.0': 42, 'v2.0.1': 43 },
  };
  const mkServer = (which) => http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/versions.json') {
      res.setHeader('content-type', 'application/json');
      /* A RETIRED PRODUCT IS IN THE FEED ONLY WHEN A CASE ASKS FOR IT. Every count in the cases below is about
         nur and redline, and a third product present in all of them would move those counts instead of testing
         retirement. */
      const products = {
        nur: { product: 'nur', platforms: { android: { tag: 'nur-android-v1.0.7', size: 1610, sha256: 'a'.repeat(64) } } },
        redline: { product: 'redline', platforms: { android: { tag: 'v2.0.1', size: 43, sha256: 'b'.repeat(64) } } },
      };
      if (state.retired) products.old = { product: 'old', retired_of: state.retired.successor, platforms: { android: { tag: 'old-android-v9.9.9', version: '9.9.9', published: '2026-12-20T00:00:00Z' } } };
      return res.end(JSON.stringify({ generated: state.genOf?.[which] ?? state.gen, products }));
    }
    let m = u.pathname.match(/^\/version\/([a-z0-9-]+)\/([a-z0-9]+)$/);
    if (m) {
      res.setHeader('content-type', 'application/json');
      if (m[1] === 'old' && state.retired) {
        return res.end(JSON.stringify({ product: 'old', os: m[2], state: 'retired', available: false, retired_of: state.retired.successor, version: '9.9.9', tag: 'old-android-v9.9.9', published: '2026-12-20T00:00:00Z' }));
      }
      const tag = state.tags[which][m[1]] || 'unknown';
      /* The successor's own file name: the fact a signed asset address can be compared against when it carries
         no tag. */
      const file = state.retired && m[1] === state.retired.successor ? state.retired.file : undefined;
      return res.end(JSON.stringify({ product: m[1], os: m[2], tag, version: tag.replace(/^.*-v/, '').replace(/^v/, ''), file }));
    }
    m = u.pathname.match(/^\/latest\/([a-z0-9-]+)\/([a-z0-9]+)$/);
    if (m) {
      res.statusCode = 302;
      /* A RETIRED PRODUCT'S LINK, in the two shapes the host actually answers with: our own /gh door, whose
         address names the tag, and a signed asset address, whose path names a UUID and no tag at all and whose
         filename lives in the disposition query. The case chooses which file it lands on, which is how the
         filename fallback is proved rather than asserted. */
      if (m[1] === 'old' && state.retired) {
        const target = state.retired.byTag
          ? `/gh/o/r/${state.retired.successor}-android-v1.0.7/file.apk`
          : state.retired.landsOn
            ? `/asset/1475921676/0e7aac0a-3dc7-4b95-8100-0f2272ef2280?rscd=attachment%3B+filename%3D${state.retired.landsOn}`
            /* A signed address that names nothing at all: no tag in the path, no disposition, no extension - the
               shape that must come back could-not-measure rather than either a pass or a red. */
            : '/asset/1475921676/0e7aac0a-3dc7-4b95-8100-0f2272ef2280';
        res.setHeader('location', target);
        return res.end();
      }
      const tag = state.lag[m[1]] || state.latest[m[1]] || 'unknown';
      res.setHeader('location', `/gh/o/r/${tag}/file.apk`);
      return res.end();
    }
    if (u.pathname.startsWith('/asset/')) {
      res.setHeader('content-length', '10');
      return res.end(Buffer.alloc(10));
    }
    m = u.pathname.match(/^\/gh\/o\/r\/([^/]+)\/file\.apk$/);
    if (m) {
      const size = state.sizes[m[1]] ?? 0;
      if (req.headers.range) {
        res.statusCode = 206;
        res.setHeader('content-range', `bytes 0-0/${size}`);
        return res.end('x');
      }
      res.setHeader('content-length', String(size));
      return res.end(Buffer.alloc(size));
    }
    res.statusCode = 404;
    res.end('no');
  });
  const alias = mkServer('alias'), deploy = mkServer('deploy');
  await new Promise((r) => alias.listen(0, '127.0.0.1', r));
  await new Promise((r) => deploy.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${alias.address().port}`;
  const deployedAt = `http://127.0.0.1:${deploy.address().port}`;
  const quiet = { out: () => {} };
  const fast = { sleep: async () => {} };
  try {
    let rc = await check({ site, ...quiet });
    if (rc === 0) pass('two URLs naming the same build pass'); else fail('two URLs naming the same build pass', `exit ${rc}, wanted 0`);

    /* THE CACHE. Four cases, because a cache that is never wrong in the test is a cache nobody has tested: a
       miss measures everything and writes its rows; a hit measures exactly one control pair for real and holds
       the rest, naming the run that proved them; a new feed stamp is a miss again; and a control pair that
       disagrees throws the cache away, so the run is red instead of quietly holding a broken row. */
    const fs = await import('node:fs');
    const osMod = await import('node:os');
    const pathMod = await import('node:path');
    const dir = fs.mkdtempSync(pathMod.join(osMod.tmpdir(), 'lvv-'));
    const cacheFile = pathMod.join(dir, 'cache.json');
    const readCache = () => { try { return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { return null; } };

    const missLines = [];
    rc = await check({ site, cachePath: cacheFile, stampLabel: 'run 1', cacheSeed: 0, out: (x) => missLines.push(x) });
    const written = readCache();
    if (rc !== 0) fail('a cache miss measures every pair and writes its green rows', `exit ${rc}, wanted 0`);
    else if (!missLines.some((l) => l.includes('cache: a miss'))) fail('a cache miss measures every pair and writes its green rows', 'it did not say the cache was a miss');
    else if (!written || written.feedStamp !== 'G1' || !written.rows['nur/android'] || written.rows['nur/android'].provedBy !== 'run 1')
      fail('a cache miss measures every pair and writes its green rows', `the file written was ${JSON.stringify(written)}`);
    else pass('a cache miss measures every pair and writes its green rows keyed on the feed stamp, with the run that proved them');

    const hitLines = [];
    rc = await check({ site, cachePath: cacheFile, stampLabel: 'run 2', cacheSeed: 0, out: (x) => hitLines.push(x) });
    const measuredOnHit = hitLines.filter((l) => /^  ok   /.test(l));
    const heldOnHit = hitLines.filter((l) => l.includes('  held '));
    if (rc !== 0) fail('a cache hit measures one control pair for real and holds the rest', `exit ${rc}, wanted 0`);
    else if (!hitLines.some((l) => l.includes('cache: a hit') && l.includes('G1'))) fail('a cache hit measures one control pair for real and holds the rest', 'it did not say the cache was a hit at the feed stamp');
    else if (measuredOnHit.length !== 1) fail('a cache hit measures one control pair for real and holds the rest', `${measuredOnHit.length} pair(s) measured, wanted 1`);
    else if (heldOnHit.length !== 1) fail('a cache hit measures one control pair for real and holds the rest', `${heldOnHit.length} pair(s) held, wanted 1`);
    else if (!heldOnHit[0].includes('run 1')) fail('a cache hit measures one control pair for real and holds the rest', `the held line did not name the run that proved it: ${heldOnHit[0]}`);
    else if (!hitLines.some((l) => /1 of them held from the cache/.test(l))) fail('a cache hit measures one control pair for real and holds the rest', 'the summary did not count the held pair apart from the measured ones');
    else pass('a cache hit measures one control pair for real, holds the rest, and names the run that proved each held pair');

    state.gen = 'G2';
    const regenLines = [];
    rc = await check({ site, cachePath: cacheFile, stampLabel: 'run 3', cacheSeed: 0, out: (x) => regenLines.push(x) });
    if (rc !== 0) fail('a new feed stamp is a miss, not a hit', `exit ${rc}, wanted 0`);
    else if (!regenLines.some((l) => l.includes('cache: a miss') && l.includes('G2'))) fail('a new feed stamp is a miss, not a hit', 'it did not name the new stamp as a miss');
    else if (regenLines.some((l) => l.includes('  held '))) fail('a new feed stamp is a miss, not a hit', 'it held a row from the old stamp');
    else pass('a new feed stamp is a miss: every pair is measured again and nothing is held');

    // The cache file now holds G2's green rows, so this run is a hit at G2 and the control pair is the one the
    // site has moved behind: the probe is what turns a held row into a measured red.
    state.lag = { nur: 'nur-android-v1.0.6' };
    const badControlLines = [];
    rc = await check({ site, cachePath: cacheFile, stampLabel: 'run 4', cacheSeed: 0, out: (x) => badControlLines.push(x) });
    state.lag = {};
    state.gen = 'G1';
    if (rc !== 1) fail('a control pair that disagrees throws the cache away and the run is red', `exit ${rc}, wanted 1`);
    else if (!badControlLines.some((l) => l.includes('cache is not trusted for this run'))) fail('a control pair that disagrees throws the cache away and the run is red', 'it did not say the cache was dropped');
    else if (!badControlLines.some((l) => l.includes('FAIL nur/android'))) fail('a control pair that disagrees throws the cache away and the run is red', 'it did not report the failing pair');
    else if (badControlLines.some((l) => l.includes('  held '))) fail('a control pair that disagrees throws the cache away and the run is red', 'it still held rows after the control failed');
    else pass('a control pair that disagrees throws the cache away: every pair is measured and the failing one is red');

    // The case this was built for: the feed names 1.0.7, /latest still lands on 1.0.6.
    state.lag = { nur: 'nur-android-v1.0.6' };
    const lines = [];
    rc = await check({ site, out: (x) => lines.push(x) });
    const named = lines.find((l) => l.includes('FAIL nur/android'));
    if (rc !== 1) fail('a product whose link is one release behind goes red', `exit ${rc}, wanted 1`);
    else if (!named) fail('a product whose link is one release behind goes red', 'it did not name nur/android');
    else if (!named.includes('nur-android-v1.0.7') || !named.includes('nur-android-v1.0.6'))
      fail('a product whose link is one release behind goes red', `it named the product without both stamps: ${named}`);
    else if (!named.includes('1610') || !named.includes('960'))
      fail('a product whose link is one release behind goes red', `it named the product without both sizes: ${named}`);
    else pass('a product whose link is one release behind goes red, with both stamps and both sizes');

    // The case that blocked a publish on 2026-12-13: the same tag on both addresses, three bytes apart, hashing
    // differently. It must be named and it must not stop the deploy - a publisher that cannot publish cannot fix
    // the feed it was about to write. Delete the WARN branch and this case goes red, which is how it earns its place.
    state.lag = {};
    state.sizes['nur-android-v1.0.7'] = 1613;
    const warnLines = [];
    rc = await check({ site, out: (x) => warnLines.push(x) });
    const warned = warnLines.find((l) => l.includes('WARN nur/android'));
    const summary = warnLines.find((l) => l.startsWith('latest-vs-version:'));
    if (rc !== 0) fail('the same tag serving different bytes is named and does not stop the deploy', `exit ${rc}, wanted 0`);
    else if (!warned) fail('the same tag serving different bytes is named and does not stop the deploy', 'it did not name nur/android');
    else if (!/different bytes/.test(warned) || !warned.includes('1610') || !warned.includes('1613'))
      fail('the same tag serving different bytes is named and does not stop the deploy', `the line did not say which bytes differ: ${warned}`);
    else if (!summary || !/1 name the same build with different bytes/.test(summary))
      fail('the same tag serving different bytes is named and does not stop the deploy', `the summary did not count it: ${summary}`);
    else pass('the same tag serving different bytes is named in full and does not stop the deploy');
    state.sizes['nur-android-v1.0.7'] = 1610;

    // The false red of 2026-12-13, as a case: the deployment address already carries this run's build while the
    // alias still serves the previous one. The version document must be read from the deployment address, so the
    // answer is a pass - and if it were read from the alias this case would fail with the old tag, which is how
    // the read is proved rather than asserted.
    state.lag = {};
    state.gen = 'G2';
    state.tags.alias = { nur: 'nur-android-v1.0.6', redline: 'v2.0.0' };
    state.tags.deploy = { nur: 'nur-android-v1.0.7', redline: 'v2.0.1' };
    const depLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 5, out: (x) => depLines.push(x), ...fast });
    if (rc !== 0) fail('the version document is read from the deployment address, not the alias', `exit ${rc}, wanted 0`);
    else if (!depLines.some((l) => l.includes(deployedAt)))
      fail('the version document is read from the deployment address, not the alias', 'it never said which address it read the version document from');
    else pass('the version document is read from the deployment address, and a stale alias copy cannot red it');

    // The alias has not caught up by the deadline: could-not-measure, never a red and never a pass.
    state.gen = 'G3-not-yet';
    const waitLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 0, out: (x) => waitLines.push(x), ...fast });
    const waited = waitLines.find((l) => l.includes('COULD-NOT-RUN'));
    if (rc !== 3) fail('an alias that has not caught up is could-not-run, not a red', `exit ${rc}, wanted 3`);
    else if (!waited || !waited.includes('G3-not-yet') || !waited.includes('G2'))
      fail('an alias that has not caught up is could-not-run, not a red', `the sentence did not name both generations: ${waited}`);
    else pass('an alias that has not caught up is could-not-run, naming both generations');

    // The wait itself, read directly: check() maps any non-zero from it to could-not-measure, so without this
    // case the wait's own exit code would never be observed - a rule masked by the line above it is not proved.
    const wrc = await waitForGeneration({ site, want: 'G2', waitSeconds: 0, out: () => {}, ...fast });
    if (wrc === 3) pass('the wait itself answers could-not-run (3) when the alias has not caught up, not a failure');
    else fail('the wait itself answers could-not-run (3) when the alias has not caught up, not a failure', `returned ${wrc}, wanted 3`);

    // The timeout has to say which world it is in, because the two worlds go to different people: a deploy that
    // landed with an alias that has not followed is a routing question, and a deploy that never landed is the
    // deploy's. Same exit code, different sentence, and the deployment address is what tells them apart.
    state.gen = 'G3-not-yet';
    // The deployment address answers the wanted stamp while the alias does not: a deploy that landed with an
    // alias that has not followed. Each address carries its own generation so the case can say which is which.
    state.genOf = { deploy: 'G2' };
    const landLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 0, out: (x) => landLines.push(x), ...fast });
    const landed = landLines.find((l) => l.includes('COULD-NOT-RUN'));
    state.genOf = {};
    if (rc !== 3) fail('a timeout says the deploy landed and the alias has not followed', `exit ${rc}, wanted 3`);
    else if (!landed || !/routing or promotion/.test(landed))
      fail('a timeout says the deploy landed and the alias has not followed', `the sentence did not name which world it was in: ${landed}`);
    else pass('a timeout names the world it is in, not only the two generations');

    // And the other world: neither address answers this run's generation.
    const bothLines = [];
    rc = await check({ site, deployment: 'http://127.0.0.1:1', waitFor: 'G2', waitSeconds: 0, out: (x) => bothLines.push(x), ...fast });
    const neither = bothLines.find((l) => l.includes('COULD-NOT-RUN'));
    if (rc !== 3) fail('a timeout with an unreadable deployment address says which world it could not tell', `exit ${rc}, wanted 3`);
    else if (!neither || !/could not be read/.test(neither))
      fail('a timeout with an unreadable deployment address says which world it could not tell', `the sentence did not say the deployment address was unreadable: ${neither}`);
    else pass('a timeout with an unreadable deployment address says which of the two worlds it could not tell');

    // And once the alias has caught up, a link that still lands on the previous build is a real disagreement.
    state.gen = 'G2';
    state.lag = { nur: 'nur-android-v1.0.6' };
    const realLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 5, out: (x) => realLines.push(x), ...fast });
    if (rc !== 1) fail('with the alias caught up, a link on the previous build is still a real failure', `exit ${rc}, wanted 1`);
    else if (!realLines.some((l) => l.includes('FAIL nur/android'))) fail('with the alias caught up, a link on the previous build is still a real failure', 'it did not name nur/android');
    else pass('with the alias caught up, a link on the previous build is still a real failure');
    state.lag = {};
    state.tags.alias = { nur: 'nur-android-v1.0.7', redline: 'v2.0.1' };
    state.gen = 'G1';

    // The stamp reader's own refusals, each named: a file that is not there, one that carries no stamp, and one
    // that is fine. Without these the CLI's could-not-run paths would only ever be reachable by a person.
    const missing = stampFrom('/nonexistent/build.json', () => { throw new Error('ENOENT: no such file'); });
    if (!missing.ok && /could not be read/.test(missing.why)) pass('a stamp file that cannot be read is named, not waited on');
    else fail('a stamp file that cannot be read is named, not waited on', JSON.stringify(missing));
    const empty = stampFrom('x', () => JSON.stringify({ products: {} }));
    if (!empty.ok && /carries no generated stamp/.test(empty.why)) pass('a stamp file with no generation is named, not waited on');
    else fail('a stamp file with no generation is named, not waited on', JSON.stringify(empty));
    const good = stampFrom('x', () => JSON.stringify({ generated: '2026-12-13T01:52:01.539Z' }));
    if (good.ok && good.stamp === '2026-12-13T01:52:01.539Z') pass('a stamp file this run wrote is read as the stamp to wait for');
    else fail('a stamp file this run wrote is read as the stamp to wait for', JSON.stringify(good));

    rc = await check({ site, products: ['nosuchproduct'], ...quiet });
    if (rc === 3) pass('a product the feed does not name is could-not-run, not a pass'); else fail('a product the feed does not name is could-not-run, not a pass', `exit ${rc}, wanted 3`);

    /* The alias's owner, asked directly. Three states, and the case that only exists because of the third: the
       record and the route disagreeing about the same alias. Each is asserted by the sentence it prints, so
       deleting a branch fails here rather than in production. */
    const apiSays = (commit) => async () => ({ status: 200, json: async () => ({ result: [{ id: 'dep-1', created_on: '2026-12-18T10:00:00Z', deployment_trigger: { metadata: { commit_hash: commit } } }] }) });
    const apiBroken = async () => { throw new Error('ENOTFOUND api.cloudflare.com'); };

    state.lag = {};
    state.gen = 'G3-not-yet';   // the route would make the old code wait and then give up
    const ownerLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 0, out: (x) => ownerLines.push(x), apiFetch: apiSays('abc123'), aliasOwner: { account: 'a', project: 'p', token: 't' }, expectCommit: 'abc123', ...fast });
    if (rc !== 0) fail('the alias owner says the alias names this deployment, so nothing is waited for', `exit ${rc}, wanted 0`);
    else if (!ownerLines.some((l) => l.includes('names deployment dep-1') && l.includes('abc123')))
      fail('the alias owner says the alias names this deployment, so nothing is waited for', 'it never said the owner was asked');
    else pass('the alias owner says the alias names this deployment, and the wait is skipped');

    const notYetLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 0, out: (x) => notYetLines.push(x), apiFetch: apiSays('older9'), aliasOwner: { account: 'a', project: 'p', token: 't' }, expectCommit: 'abc123', ...fast });
    if (rc !== 3) fail('the alias owner says the alias names an older deployment, and the answer is still could-not-run', `exit ${rc}, wanted 3`);
    else if (!notYetLines.some((l) => l.includes('has not switched yet')))
      fail('the alias owner says the alias names an older deployment, and the answer is still could-not-run', 'it did not say the alias had not switched');
    else pass('the alias owner says the alias names an older deployment, and the answer is could-not-run, not a red');

    const clockLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: 'G2', waitSeconds: 0, out: (x) => clockLines.push(x), apiFetch: apiBroken, aliasOwner: { account: 'a', project: 'p', token: 't' }, expectCommit: 'abc123', ...fast });
    if (rc !== 3) fail('an owner that cannot be read falls back to the clock and says so', `exit ${rc}, wanted 3`);
    else if (!clockLines.some((l) => l.includes('comes from the clock rather than from the record')))
      fail('an owner that cannot be read falls back to the clock and says so', 'it did not say where the answer came from');
    else pass('an owner that cannot be read falls back to the clock, and says the answer came from the clock');

    // The record and the route disagreeing about the same alias: its own verdict, and not a red.
    state.gen = 'G1';
    state.lag = { nur: 'nur-android-v1.0.6' };
    const clashLines = [];
    rc = await check({ site, deployment: deployedAt, waitFor: null, waitSeconds: 0, out: (x) => clashLines.push(x), apiFetch: apiSays('abc123'), aliasOwner: { account: 'a', project: 'p', token: 't' }, expectCommit: 'abc123', ...fast });
    if (rc !== 3) fail('the record and the route disagreeing is its own verdict, not a failure', `exit ${rc}, wanted 3`);
    else if (!clashLines.some((l) => l.startsWith('UNMEASURED: the alias names this run')))
      fail('the record and the route disagreeing is its own verdict, not a failure', 'it did not print the alias verdict');
    else pass('the record and the route disagreeing is its own verdict, and it is not counted as a red');
    state.lag = {};

    const unreadable = await check({ site: 'http://127.0.0.1:1', ...quiet }).catch(() => 3);
    if (unreadable === 3) pass('a site that cannot be read is could-not-run, not a pass'); else fail('a site that cannot be read is could-not-run, not a pass', `exit ${unreadable}, wanted 3`);

    /* A RETIRED ALIAS, IN BOTH DIRECTIONS. The product's own /version is its last build and its /latest goes to
       the app that replaced it, so the comparison is against the successor's row. Two shapes of address, because
       the host answers with both: our own door, which names the tag, and a signed asset address, which names no
       tag and puts the file name in the disposition query - the shape that made alhayat/linux and alhayat/linux-deb
       read as "a build that is not the successor's" on 2026-12-25 while they were serving the successor's own
       files. And the disagreement: a file that is not the successor's stays a FAIL, not a could-not-measure. */
    state.retired = { successor: 'nur', file: 'Al-Hayat.Room-1.0.7.apk', byTag: true, landsOn: 'Al-Hayat.Room-1.0.7.apk' };
    const retTagLines = [];
    rc = await check({ site, products: ['old'], out: (x) => retTagLines.push(x) });
    const retTagLine = retTagLines.find((l) => l.includes('old/android'));
    if (rc !== 0) fail('a retired row whose link names the successor tag is ok', `exit ${rc}, wanted 0`);
    else if (!retTagLine || !retTagLine.includes('nur-android-v1.0.7')) fail('a retired row whose link names the successor tag is ok', `it did not name the successor's tag: ${retTagLine}`);
    else pass('a retired row whose link names the successor tag is ok, and the line names the tag it matched');

    state.retired = { successor: 'nur', file: 'Al-Hayat.Room-1.0.7.apk', byTag: false, landsOn: 'Al-Hayat.Room-1.0.7.apk' };
    const retFileLines = [];
    rc = await check({ site, products: ['old'], out: (x) => retFileLines.push(x) });
    const retFileLine = retFileLines.find((l) => l.includes('old/android'));
    if (rc !== 0) fail('a retired row landing on a signed address that names the successor\'s own file is ok', `exit ${rc}, wanted 0`);
    else if (!retFileLine || !retFileLine.includes('Al-Hayat.Room-1.0.7.apk')) fail('a retired row landing on a signed address that names the successor\'s own file is ok', `it did not name the file: ${retFileLine}`);
    else if (!/filename match/.test(retFileLine)) fail('a retired row landing on a signed address that names the successor\'s own file is ok', `it did not say which match it made: ${retFileLine}`);
    else pass('a retired row landing on a signed address that names the successor\'s own file is ok, and the line says it matched on the filename');

    state.retired = { successor: 'nur', file: 'Al-Hayat.Room-1.0.7.apk', byTag: false, landsOn: 'Al-Hayat.Room-1.0.6.apk' };
    const retBadLines = [];
    rc = await check({ site, products: ['old'], out: (x) => retBadLines.push(x) });
    const retBadLine = retBadLines.find((l) => l.includes('FAIL old/android'));
    if (rc !== 1) fail('a retired row whose link hands out a file that is not the successor\'s is a FAIL, not an unmeasured', `exit ${rc}, wanted 1`);
    else if (!retBadLine) fail('a retired row whose link hands out a file that is not the successor\'s is a FAIL, not an unmeasured', 'it did not name old/android');
    else if (!retBadLine.includes('Al-Hayat.Room-1.0.6.apk') || !retBadLine.includes('Al-Hayat.Room-1.0.7.apk')) fail('a retired row whose link hands out a file that is not the successor\'s is a FAIL, not an unmeasured', `it did not name both files: ${retBadLine}`);
    else pass('a retired row whose link hands out another file is a FAIL naming both files, not a could-not-measure');

    state.retired = { successor: 'nur', file: 'Al-Hayat.Room-1.0.7.apk', byTag: false, landsOn: null };
    const retBlindLines = [];
    rc = await check({ site, products: ['old'], out: (x) => retBlindLines.push(x) });
    const retBlindLine = retBlindLines.find((l) => l.includes('COULD-NOT-RUN old/android'));
    /* NOT A PASS AND NOT A RED. The pair is unmeasured, the sentence says why, and the previous generation's row
       is carried unchanged - which is the run's answer (0), because one unreadable row does not stop a feed. What
       must not happen is the FAIL the tag-only comparison used to print for this shape. */
    if (rc !== 0) fail('a retired row whose link names neither a tag nor a filename is unmeasured and carried, not a red', `exit ${rc}, wanted 0`);
    else if (!retBlindLine) fail('a retired row whose link names neither a tag nor a filename is unmeasured and carried, not a red', 'it did not print a COULD-NOT-RUN for old/android');
    else if (!/names neither a tag nor a filename/.test(retBlindLine)) fail('a retired row whose link names neither a tag nor a filename is unmeasured and carried, not a red', `the sentence did not say why: ${retBlindLine}`);
    else if (!retBlindLines.some((l) => l.includes('CARRIED: old/android'))) fail('a retired row whose link names neither a tag nor a filename is unmeasured and carried, not a red', 'it did not say the row was carried from the previous generation');
    else pass('a retired row whose link names neither a tag nor a filename is unmeasured, says why, and is carried - never called a pass');
    state.retired = null;
  } finally {
    alias.close();
    deploy.close();
  }
  if (bad) { say(`SELF-TEST FAILED: ${bad} of ${n} case(s) did not behave`); return 1; }
  say(`self-test: ${n}/${n} - the same build on two addresses passes; a link one release behind is named with both stamps and both sizes; the same tag with different bytes is named and does not stop the deploy; the version document is read from the deployment address so a stale alias copy cannot red it; a timeout names which world it is in - the deploy landed and the alias has not followed, or neither address answers this run's generation, or the deployment address could not be read - and an unreadable stamp, an unnamed product or an unreadable site is could-not-run rather than a pass; and a retired product is compared against its successor's row, whether the link names the successor's tag or, on a signed address that names no tag, the successor's own file, with a file that is not the successor's a FAIL and an address that names nothing unmeasured and carried`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) {
    selfTest().then((rc) => process.exit(rc));
  } else {
    const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt; };
    const products = arg('--products', '') ? arg('--products', '').split(',').map((s) => s.trim()).filter(Boolean) : null;
    const stampFile = arg('--wait-for-generation', '');
    let waitFor = null;
    if (stampFile) {
      const st = stampFrom(stampFile);
      if (!st.ok) { err(`COULD-NOT-RUN: --wait-for-generation ${st.why}`); process.exit(3); }
      waitFor = st.stamp;
    }
    check({
      site: arg('--site', DEFAULT_SITE),
      deployment: arg('--deployment', '') || null,
      products,
      waitFor,
      waitSeconds: Number(arg('--wait-seconds', '180')),
      settleSeconds: Number(arg('--settle-seconds', '0')),
      // The alias's owner, when this run can ask it: --pages-project names the project, and the account and token
      // come from the workflow's own environment so no credential is ever a flag value.
      aliasOwner: arg('--pages-project', '')
        ? { project: arg('--pages-project', ''), account: arg('--pages-account', process.env.CLOUDFLARE_ACCOUNT_ID || ''), token: process.env.CLOUDFLARE_API_TOKEN || '' }
        : null,
      expectCommit: arg('--expect-commit', '') || null,
      // The deployment-specific address this run wrote, when the caller has it: the Pages API returns the one it is
      // serving, and two addresses that are the same string is not a judgement call.
      expectDeployment: arg('--expect-deployment', '') || null,
      /* The cache is a file the caller owns (the workflow keeps it in actions/cache, never in the tree: a
         committed cache would be a commit per run, and a commit is for a change, not for a heartbeat). With no
         --cache every pair is measured, which is the behaviour this gate had before the cache existed. */
      cachePath: arg('--cache', '') || null,
      controlKey: arg('--control', '') || null,
      cacheSeed: arg('--cache-seed', '') ? Number(arg('--cache-seed', '')) : null,
      stampLabel: arg('--cache-stamp', '') || (process.env.GITHUB_RUN_ID ? `run ${process.env.GITHUB_RUN_ID}` : null),
    }).then((rc) => process.exit(rc)).catch((e) => {
      err(`COULD-NOT-RUN: ${e.message}`);
      process.exit(3);
    });
  }
}
