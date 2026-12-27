#!/usr/bin/env node
/* Publish the web build as a release the download router can resolve, and prove it resolved.
 *
 * Why this exists, and why it is one script for every product:
 *   The router (tools/release/datum-dl-worker/worker.js) resolves /latest/<product>/web from releases
 *   tagged <product>-web-v<build>. Every product's web deploy published the site and nothing else, so
 *   no such release existed for any of them: the route answered no_asset / 404 while a perfectly good
 *   zip sat inside a payload release one tag over. LUCID and PRISM both hit it inside the same hour.
 *   Fixing it per product guarantees the next product ships the same bug, so the fix lives here and
 *   each deploy calls it with its own product name, build number and zip.
 *
 * What it does:
 *   1. Creates <product>-web-v[<version>-]<build> (or reuses it) and attaches <product>-v[<version>-]<build>-web.zip plus a
 *      SHA256SUMS.txt sidecar, unless the asset is already there with the same sha256.
 *   2. Verifies through the worker's own routes, not through the GitHub API: /version/<product>/web
 *      must name this tag and this file with this size, /latest/<product>/web must redirect into this
 *      tag, and the file must come down with the sha256 the local zip has. A publish that the router
 *      cannot see is not a publish.
 *
 * Usage:
 *   node tools/release/publish-web-release.mjs --product lucid --build 814 \
 *        --payload-tag lucide-payload-v814            # zip taken from that payload release
 *   node tools/release/publish-web-release.mjs --product lucid --build 814 --zip ./lucid-v814-web.zip
 *   node tools/release/publish-web-release.mjs --product ident --build 506d94d --server v756d5a4 --verify-only
 *   node tools/release/publish-web-release.mjs --selftest
 *
 * Token: GITHUB_TOKEN, or --token-file <path>. Worker base: --worker, default the shared router.
 *
 * Document: DL_DOC_ORIGIN is required, not defaulted. It names the downloads document this release is graded
 * against, and lucid-web-deploy.yml passes vars.DL_DOC_ORIGIN at each of its three call sites. A caller that
 * names nothing gets COULD-NOT-RUN and exit 3 instead of a document nobody chose - the default used to be the
 * production host, which meant a run that forgot to say which document it meant graded itself against
 * production and reported the answer as its own. One value, the one the verifier was proved against:
 *
 *   DL_DOC_ORIGIN=https://datum-dl.pages.dev node tools/release/publish-web-release.mjs --product ident \
 *        --build 506d94d --server v756d5a4 --verify-only
 */

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { basename } from 'node:path';

const DEFAULT_WORKER = 'https://aethon-dl.aethongroup.workers.dev';
const DEFAULT_REPO = 'aethongroup/aethon-desktop';

function arg(name, dflt = null) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

/* The tag the router reads for a product's web platform. The prefix is <product>-web-v, the same
   shape datum-dl-worker's PRODUCTS table lists, and it is the only thing a product has to get right. */
export function webTag(product, build, server, version) {
  if (!/^[a-z][a-z0-9-]*$/.test(String(product || ''))) throw new Error('bad product name: ' + product);
  /* The build id is derived from the commit (build-id.py --from-commit), so it is a short sha as often
     as it is a counter. Refusing anything that is not digits made the derived id unpublishable, which is
     how the deploy at vc8c25fd reached its publish step and stopped. What matters is that the id is one
     path segment: lowercase, no slashes, no dots that could climb out of the tag. */
  if (!/^[0-9a-z][0-9a-z_-]*$/.test(String(build || ''))) throw new Error('bad build id: ' + build);
  /* The tag carries BOTH sides of the identity, because a tag is a promise about bytes and nothing may
     change underneath one. A worker-only change keeps the build id and moves the server hash, so a name
     made of the build alone would have to be reused for different bytes - which the download feed
     correctly refuses as a hard failure, since every hash it recorded for that tag would then be a lie.
     One name per pair, always:
       build vf1764be + server v72227a6  ->  lucid-web-vf1764be-s72227a6
       build vf1764be + no host files    ->  lucid-web-vf1764be-snone
     A caller that does not pass --server gets no tag: an incomplete pair cannot be named. */
  const s = String(server || '').replace(/^v/, '');
  if (!s) throw new Error('no server id: the tag carries the pair, so pass --server from build-id.py --server-of (it answers "none" when the tree has no host files)');
  if (!/^(?:none|[0-9a-z][0-9a-z_-]*)$/.test(s)) throw new Error('bad server id: ' + server);
  /* THE VERSION IS IN THE TAG, AND IT IS NOT REDUNDANT.
     A tag is a promise about bytes, so it carries the identity of the bytes: the build id (the page's own
     content) and the server id (the host files). Measured 2026-12-21, that identity is incomplete for one
     kind of release. EON moved 1.12.33 to 1.12.34 with the page untouched - a desktop-only fix raised the
     number and the served bytes did not move - so build-id.py answered the same d922... pair, the tag was
     identical, the zip inside it differed (its version.json said 1.12.34), and the publish correctly
     refused to replace a published asset. The web row then read 1.12.33 forever, because the row states
     the version the zip carries, which is the right rule and cannot be satisfied by a name that has no
     room for the number.
     So the number joins the name. A bytes-only release keeps the same version, build and server and
     therefore the SAME TAG it has today - the promise is unchanged for the case it was designed for. A
     version-only release gets a new tag, a new zip, and a row that is true about its bytes and current at
     the same time. Do not remove this as redundant: without it, a number that moves without the page
     cannot reach the download page at all. */
  if (version) {
    const v = String(version).replace(/^v/, '');
    if (!/^[0-9][0-9A-Za-z._-]*$/.test(v)) throw new Error('bad version: ' + version);
    return `${product}-web-v${v}-${build}-s${s}`;
  }
  return `${product}-web-v${build}-s${s}`;
}

/* THE ZIP'S NAME CARRIES THE VERSION FOR THE SAME REASON THE TAG DOES.
   The tag gained the version so a version-only move could reach the download page. The asset did not,
   and on 2026-12-21 that produced two tags carrying one asset name with different bytes:
   eon-vd94bfc1b-web.zip at 2251883 bytes under eon-web-vd94bfc1b-s2acb5bf and 2251885 bytes under
   eon-web-v1.12.34-d94bfc1b-s2acb5bf. duplicate-names.mjs calls that a duplicate by its own rule -
   same name, different contents - and it is right about the name it was given. A version-only move
   must produce a new tag AND a new asset name, so no rule can read two releases as one payload
   published twice. A bytes-only release keeps its version, so its asset name is what it is today. */
export function webAsset(product, build, version) {
  if (version) {
    const v = String(version).replace(/^v/, '');
    if (!/^[0-9][0-9A-Za-z._-]*$/.test(v)) throw new Error('bad version: ' + version);
    return `${product}-v${v}-${build}-web.zip`;
  }
  return `${product}-v${build}-web.zip`;
}

export function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }

/* The verification, as a pure function so the selftest can drive it with fixture responses and prove
   it can fail. `resolved` is the parsed /version/<product>/web body, `located` is the Location header
   of /latest/<product>/web, `file` is {size, sha256} of what actually came down, and `documentTag` /
   `documentGenerated` are the product's web row and the document's own timestamp.

   It grades nothing on one reading. /version answers from the release lookup and /latest from the static
   download document, so a document that has not been rebuilt yet makes a correct publish look like a wrong
   redirect - measured on EON 2026-12-13, /version naming eon-web-ve2a6eb7-s2acb5bf while /latest still sent
   to eon-web-v4e5c40b-s2acb5bf from a document generated fifteen minutes before the publish. Three answers,
   never two:
     pass    both readings name this tag and the bytes are right
     fail    both readings name the same older tag (the release really is not published), or the bytes are wrong
     measure the two readings disagree, one is missing, or the document is behind - exit 3, not a verdict */
/* WHAT THE ZIP SAYS IT IS.
   A tag is a promise about bytes, and the id in the tag is the promise's name. Until now nothing compared
   the two: the tag's id came from whatever build-id.py the deploy had pinned, and the bytes carried their
   own version.json written by the product's own stamper. On 14 December those disagreed - eon's deploy named
   eon-web-v9fa375e-s2acb5bf while the zip inside it said build e0c941ba, because the pinned build-id.py
   predated the rule the product publishes. One fact, two derivations, free to disagree, and the release name
   was the one that got it wrong.

   So the bytes are asked directly. This reads version.json out of the zip with no dependency (zlib is in
   node) and refuses when the id in the tag is not the id the bytes carry, or when the zip's own build and
   fingerprint disagree - an artifact that does not describe itself cannot be named by either. */
function zipEntry(buf, name) {
  let eocd = -1;
  const floor = Math.max(0, buf.length - 22 - 65536);
  for (let i = buf.length - 22; i >= floor; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const fname = buf.toString('utf8', off + 46, off + 46 + nameLen);
    if (fname === name) {
      if (buf.readUInt32LE(lho) !== 0x04034b50) return null;
      const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
      const data = buf.subarray(start, start + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRawSync(data);
      return null;
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

export function zipCarriedId(buf) {
  let raw;
  try { raw = zipEntry(buf, 'version.json'); } catch (e) { return { state: 'unreadable', why: 'the zip could not be read (' + e.message + ')' }; }
  if (!raw) return { state: 'absent', why: 'the zip carries no version.json' };
  let vj;
  try { vj = JSON.parse(raw.toString('utf8')); }
  catch (e) { return { state: 'unreadable', why: "the zip's version.json is not readable JSON (" + e.message + ')' }; }
  const strip = (v) => String(v == null ? '' : v).replace(/^v/, '');
  const build = strip(vj.build);
  if (!build) return { state: 'unreadable', why: "the zip's version.json names no build" };
  return { state: 'found', build, fingerprint: vj.fingerprint == null ? null : strip(vj.fingerprint), version: vj.version };
}

export function judge({ product, build, tag, resolved, located, file, wantSize, wantSha, documentTag = null, documentGenerated = null }) {
  const pass = (why) => ({ ok: true, code: 0, why });
  const fail = (why) => ({ ok: false, code: 1, why });
  const measure = (why) => ({ ok: false, code: 3, why });
  const docNote = documentTag
    ? ` the document names ${documentTag}${documentGenerated ? ` (generated ${documentGenerated})` : ''};`
    : ' the document was not read;';
  const tagIn = (url) => {
    const m = String(url || '').match(/\/([a-z0-9][a-z0-9-]*-web-v[^/]+)\//);
    return m ? m[1] : null;
  };
  if (!resolved || typeof resolved !== 'object') return measure(`the worker gave no version body for ${product}/web, so there is no reading to grade`);
  if (resolved.error) {
    /* "nothing is published" is a verdict; "could not ask" is not. The worker already draws that line
       for its own /latest answers, and grading a rate limit as a missing release is how a red teaches
       people to ignore reds. */
    const transient = /lookup_failed|rate|timeout|unavailable/i.test(String(resolved.error));
    if (transient) return measure(`the worker could not look this up ("${resolved.error}"), so this is not a verdict;${docNote}`);
    return fail(`the worker answers "${resolved.error}" for ${product}/web (tag it named: ${resolved.tag || 'none'});${docNote}`);
  }
  const latestTag = tagIn(located);
  if (resolved.tag !== tag) {
    /* Both readings on the same older tag is the one shape that is a verdict: the publish did not land. */
    if (latestTag && latestTag === resolved.tag) return fail(`the release is not published: /version and /latest both name ${resolved.tag}, not ${tag};${docNote}`);
    return measure(`the readings disagree - /version names ${resolved.tag || 'nothing'}, /latest sends to ${latestTag || 'nothing'} - so neither is a verdict;${docNote}`);
  }
  if (!located) return measure(`/version names ${tag} and /latest did not redirect, so there is no second reading to agree with it;${docNote}`);
  if (latestTag !== tag) return measure(`/version names ${tag} and /latest sends to ${latestTag || 'a path that is not a tag'}, so one reading has moved and the other has not;${docNote}`);
  if (documentTag && documentTag !== tag) return measure(`both live readings name ${tag} but the document still names ${documentTag}${documentGenerated ? ` (generated ${documentGenerated})` : ''}, so the document has not caught up;`);
  if (!resolved.file) return fail(`/version/${product}/web names ${tag} but no file for it`);
  if (!file) return measure(`both readings name ${tag} but the file did not come down, so its bytes were not read`);
  if (Number(file.size) !== Number(wantSize)) return fail(`the file came down as ${file.size} bytes, not ${wantSize}`);
  if (file.sha256 !== wantSha) return fail(`the file came down with sha256 ${file.sha256}, not ${wantSha}`);
  return pass(`${tag} resolves through /version and /latest, and the file comes down with the right size and sha256`);
}

async function gh(path, { token, method = 'GET', body, accept = 'application/vnd.github+json', raw = false } = {}) {
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: { authorization: 'token ' + token, accept, 'user-agent': 'datum-web-release' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return res;
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub ${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function uploadAsset(uploadUrl, token, name, bytes) {
  const res = await fetch(uploadUrl.replace('{?name,label}', '') + '?name=' + encodeURIComponent(name), {
    method: 'POST',
    headers: { authorization: 'token ' + token, 'content-type': 'application/octet-stream', 'user-agent': 'datum-web-release' },
    body: bytes,
  });
  if (!res.ok) throw new Error(`upload ${name} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/* A tag is a promise about bytes. If the tag already carries the zip under the same name, either it is
   the same file or it is a different build wearing that tag's name. Uploading again would not fix the
   second case: GitHub keeps the asset that is already there, the router goes on serving it, and the tag
   ends up meaning two builds. That is how lucid-web-v868 came to serve a zip nobody had just built. So:
   same sha, nothing to do; different sha, refuse and let the build number move. A file under the tag
   that is neither the zip nor the sums file is removed, because a release that carries a stray file is
   how the download route finds the wrong name.

   The build id is a hash of the bytes the site serves, and by convention it deliberately leaves out every
   file whose basename starts with "_" - Pages never answers a request for _headers, so a tree pulled back
   from the live site could never match it. That is why a worker-only change kept the same id, and why
   this guard refused a correct deploy on 9 December: the tag said vf1764be and the bytes were right. The
   identity is the pair (build, server), where server is the hash over those _-prefixed host files, and the
   two predicates are complements so every file in the tree is in exactly one of them. The pair is what a
   release body records and what this guard compares:
     same pair, same bytes   -> nothing to do;
     same pair, other bytes  -> refuse; one pair with two builds is the thing this guard exists to stop;
     other pair              -> a genuinely different build, and the upload replaces it.
   A release with no pair in its body is an old one, and there a different sha still refuses: the pair is
   not known, so the conservative answer is the one that cannot publish two builds under one name. */
export function planAssets({ existing, assetName, wantSha, existingPair, wantPair, wantVersion }) {
  const remove = [];
  const why = [];
  let needZip = true;
  let skip = '';
  const zip = existing.get(assetName);
  if (zip) {
    const have = String(zip.digest || '').replace(/^sha256:/, '');
    const known = !!(existingPair && existingPair.build);
    const samePair = known && !!(wantPair && wantPair.build)
      && existingPair.build === wantPair.build && existingPair.server === wantPair.server;
    if (have && have === wantSha) needZip = false;
    else if (have && samePair) {
      /* Same build, same server, different bytes. Every file the id covers is identical by definition of
         the id, so what differs is a file the id excludes - and the only one of those that moves on its own
         is version.json, the label. A label may lag the app; it may not run ahead of it. So the web
         download stays as it is, and the line names the version the tag actually carries, because
         "nothing happened" is not the same statement as "the row is serving 1.10.12". */
      const carried = (existingPair && existingPair.version) || 'not recorded';
      needZip = false;
      skip = `the tag already carries ${assetName} for build ${wantPair.build} server ${wantPair.server}, published as version ${carried}, and this deploy advertises ${wantVersion || 'no version'}. The two zips differ only in files the build id excludes - the label - so nothing is republished and nothing is replaced. The web row keeps serving ${carried} until a change to the tree moves the build id`;
    } else why.push(`the tag already carries ${assetName} with sha256 ${have || 'no digest reported'} and this build is ${wantSha}; a tag names one build, and replacing the bytes under an existing tag makes every hash recorded against it a lie - so nothing is replaced here. The tag carries the pair, so a different build or a different server is a different tag`);
    void known;
  }
  for (const [name, a] of existing) {
    if (name !== assetName && name !== 'SHA256SUMS.txt') remove.push({ id: a.id, name });
  }
  const sums = existing.get('SHA256SUMS.txt');
  if (sums) remove.push({ id: sums.id, name: 'SHA256SUMS.txt' });
  /* The zip is never removed to make room for another one. GitHub keeps the name reserved, and the only
     way to put different bytes under it is to delete it first - which is the replacement this guard now
     refuses outright. A tag that already carries a different zip is a tag that cannot be published to. */
  void needZip;
  /* A skip writes nothing, so it also removes nothing: a release that is being left alone is left alone. */
  return { refuse: why.join('; '), remove: skip ? [] : remove, needZip, skip };
}

/* Every release, so a guard can look past the one tag it is about to write. Bounded on purpose: the
   repository holds a few hundred releases and the pages are cheap, but a scan that walked forever would
   turn a publish into a hang. */
async function listReleases({ repo, token, maxPages = 10 }) {
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const batch = await gh(`/repos/${repo}/releases?per_page=100&page=${page}`, { token }).catch(() => null);
    if (!Array.isArray(batch) || batch.length === 0) break;
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

/* planAssets only looks at the tag this deploy is about to write, and the tag carries the pair - so two
   tags naming the same pair are two names for one promise, and nothing compared them. On 9 December
   lucid-web-vfb7d905 and lucid-web-vfb7d905-s72227a6 both recorded build vfb7d905 / server v72227a6 and
   carried different bytes: 240 files each, one of them version.json, 1.9.97 against 1.9.99. The older tag
   is the one without the server suffix, cut before the pair was part of the name, so the guard's own tag
   never met it. This is the rule as written, applied across every tag that names the same build. */
export function siblingTags({ releases, product, build, tag }) {
  /* THE TAG MAY CARRY A VERSION BEFORE THE BUILD, AND THE RULE HAS TO READ THE BUILD OUT OF IT RATHER THAN
     ASSUME WHERE IT SITS. A version-only release names its tag <product>-web-v<version>-<build>-s<server>, so a
     pattern anchored on "v<build>" immediately after the product stopped matching any tag that carries a
     number - which means the duplicate check silently found no siblings for exactly the releases it was
     written for. Measured 2026-12-21 on lucid-web-v1.10.110-f74ac9e-s552c29e: the versioned tag and the older
     unversioned tag for the same bytes are one payload under two names, and nothing compared them.
     So the build is matched as a segment, with an optional version segment before it, and the server suffix
     after it. The version segment is expected, not a failure. */
  const want = new RegExp(`^${product}-web-v(?:[0-9][0-9A-Za-z._-]*-)?${build}(?:-s[0-9a-z_-]+)?$`);
  return (releases || []).filter(r => r && typeof r.tag_name === 'string' && r.tag_name !== tag && want.test(r.tag_name));
}

export function planSiblings({ siblings, wantPair, assetName, wantSha }) {
  const why = [];
  for (const rel of siblings || []) {
    /* The pair a release records about itself decides this, not the shape of its name: a moved server is
       a different pair and a different tag, which the tree allows on purpose. */
    const pair = pairFromBody(rel.body);
    if (pair.build !== wantPair.build || (pair.server || '') !== (wantPair.server || '')) continue;
    /* THE VERSION IS PART OF THE IDENTITY TOO, since 2026-12-21. A release whose number moved while the page
       stood still has the same (build, server) pair and different bytes - its zip's version.json carries the
       new number - so it is a different promise under a different name, not the same name with different
       bytes. Comparing the pair alone refused EON 1.12.34's own deploy for doing exactly what the tag change
       exists to allow. The guard still fires where it must: same name, different bytes. */
    if (String(pair.version || '') !== String(wantPair.version || '')) continue;
    const a = (rel.assets || []).find(x => x && x.name === assetName);
    if (!a) continue;
    const have = String(a.digest || '').replace(/^sha256:/, '');
    if (!have) {
      why.push(`${rel.tag_name} records the same (build, server) pair and carries ${assetName} with no digest reported, so whether it is the same file cannot be told; refusing rather than assuming it matches`);
      continue;
    }
    if (have !== wantSha) {
      const rv = pairFromBody(rel.body).version;
      const vnote = rv || wantPair.version ? ` (${rel.tag_name} records version ${rv || 'unknown'}, this deploy records version ${wantPair.version || 'unknown'})` : '';
      why.push(`${rel.tag_name} records the same (build, server) pair and carries ${assetName} with sha256 ${have}, while this deploy would put sha256 ${wantSha} under that name${vnote}; one pair is one promise about bytes, so both tags cannot stand - one of them has to go first`);
    }
  }
  return { refuse: why.join('; ') };
}

/* Every removal is a hole in the release until an upload fills it, and the holes are made first. On 9
   December a deploy died between the two and left lucid-web-vf1764be carrying a zip with no
   SHA256SUMS.txt: a file anyone can download and nobody can verify. "The next deploy restores it" makes
   that window as long as the next failure, so the step restores it itself.

   The rule: read before you delete, and if anything after the deletions fails, put the release back the
   way you found it - remove what you added, restore what you removed - then fail. A step that only knows
   how to go forwards leaves debris every time it stops. */
export async function applyAssets({ assetName, bytes, sums, remove, deps }) {
  const { removeAsset, uploadAsset, readAsset, log = () => {} } = deps;
  const saved = [];
  for (const a of remove) {
    /* Nothing is deleted that cannot be put back. If the old bytes cannot be read, the step stops before
       it has removed anything, which leaves the release exactly as it was. */
    const b = await readAsset(a.id).catch(() => null);
    if (b === null) throw new Error(`cannot read asset ${a.id} (${a.name}) before removing it, so nothing was removed`);
    saved.push({ ...a, bytes: b });
  }
  const created = [];
  const putBack = async () => {
    for (const c of [...created].reverse()) {
      if (!c.id) continue;
      await removeAsset(c.id).catch(e => log(`could not remove the ${c.name} this step added: ${e.message}`));
    }
    for (const s of [...saved].reverse()) {
      await uploadAsset(s.name, s.bytes).catch(e => log(`could not put ${s.name} back: ${e.message}`));
    }
  };
  try {
    for (const s of saved) {
      await removeAsset(s.id);
      log(`removed asset ${s.id} (${s.name}) so the tag carries only this build's files`);
    }
    const uploads = [];
    if (bytes) uploads.push([assetName, bytes]);
    uploads.push(['SHA256SUMS.txt', sums]);
    for (const [name, buf] of uploads) {
      const up = await uploadAsset(name, buf);
      created.push({ id: up && up.id, name });
      log(`uploaded ${name}`);
    }
  } catch (e) {
    log(`FAIL: ${e.message}; putting the release back the way it was`);
    await putBack();
    throw new Error(`${e.message} - the release was put back: nothing this step added stayed, and every file it removed was restored`);
  }
  return created;
}

/* THE RULE: NO ROW WITHOUT ITS DIGEST. A release anyone can download and nobody can verify is not a
 * publish, and on 2026-12-13 at 23:01:52Z a row was created by an account with exactly one asset and no
 * sibling and no workflow run behind it (prism-web-v329d65a) - a shape this tool cannot produce, because it
 * always writes the pair, and one nothing refused either. So every publish reads its own row back and fails
 * naming what is missing, and a hand-made row cannot stand as a published one. */
export function missingDigestPair(names, assetName) {
  const have = new Set(names || []);
  return [assetName, 'SHA256SUMS.txt'].filter((n) => !have.has(n));
}

/* The pair a release records about itself. Absent on releases published before the pair existed, and
   absent means unknown, which the guard treats conservatively rather than as a match. */
export function pairFromBody(body) {
  const b = /\bbuild (v[0-9a-z]+)\b/.exec(String(body || ''));
  const s = /\bserver (v[0-9a-z]+|none)\b/.exec(String(body || ''));
  /* The product version, recorded beside the pair. It is not part of the build id - version.json is the
     stamp itself and the id hashes the tree without it - which is how one build id came to carry 1.9.97
     and 1.9.99. Recording it makes that drift visible on the row instead of only in the bytes. */
  const v = /\bversion ([0-9][0-9A-Za-z._-]*)\b/.exec(String(body || ''));
  return { build: b ? b[1] : '', server: s ? s[1] : '', version: v ? v[1] : '' };
}

/* THE COMMIT'S HOME BELONGS IN THE SENTENCE WHEN IT IS NOT THE RELEASE'S OWN. eon's web deploy runs in
   aethongroup/eon and its release is created here in aethon-desktop, so a body naming the eon commit without
   saying so sends a reader to this repository to look for a tree that is not in it - which is guessing, not
   provenance. The repository is named whenever it differs from the one the release lives in, and the caller's
   own repository is the default, because that is where a deploy's $GITHUB_SHA comes from. */
export function provenanceSentence(commit, commitRepo, releaseRepo) {
  const home = commit && commitRepo && commitRepo !== releaseRepo ? ` in ${commitRepo}` : '';
  return `provenance: published from commit ${commit || 'unread'}${home}`;
}

async function ensureRelease({ repo, tag, product, build, token, server, version, commit, commitRepo }) {
  const existing = await gh(`/repos/${repo}/releases/tags/${tag}`, { token }).catch(() => null);
  if (existing) return { release: existing, created: false };
  /* THE COMMIT SENTENCE. This body named a web build id and a server id and no commit, and on 2026-12-26 it was
     one of exactly two releases that day whose body named none - the other being the payload packed for the same
     build. A build id is derived from a commit but it is not one: a reader cannot resolve v709d86f to a tree, and
     the release-body rule asks for the commit the release was built from. Named when the caller gives it, and the
     body says "unread" rather than staying silent when it does not, because silence is what this line was. */
  const body = `${product} web build v${build}, server ${server || 'none'}${version ? `, version ${version}` : ''}. Published by the product's web deploy so the download ` +
    `router resolves /latest/${product}/web to a file instead of answering 404. ` +
    provenanceSentence(commit, commitRepo, repo) + '.';
  const release = await gh(`/repos/${repo}/releases`, {
    token, method: 'POST', body: { tag_name: tag, name: `${product.toUpperCase()} web v${build}`, body, draft: false, prerelease: false },
  });
  return { release, created: true };
}

async function main() {
  if (arg('selftest')) return await selftest();

  const product = String(arg('product') || '');
  const build = String(arg('build') || '');
  const repo = String(arg('repo') || DEFAULT_REPO);
  const worker = String(arg('worker') || DEFAULT_WORKER).replace(/\/$/, '');
  const payloadTag = arg('payload-tag');
  /* The commit the release was built from: the caller passes it, or it is the runner's own. Empty is allowed and
     the body then says "unread" - which is a visible gap rather than the silence this line used to have. */
  const commit = String(arg('commit') || process.env.GITHUB_SHA || '');
  /* Which repository that commit lives in. The deploy's own, unless the caller says otherwise: a deploy that
     packages another tree names the tree's repository here, and the body then says where to look. */
  const commitRepo = String(arg('commit-repo') || process.env.GITHUB_REPOSITORY || '');
  const zipPath = arg('zip');
  /* The other half of the build identity: build-id.py --server-of is the one place that hashes the host
     files, so this never computes it itself. Absent means the caller did not pass it, and then the pair is
     incomplete and the guard behaves as it did before the pair existed. */
  const server = String(arg('server') || '');
  if (server && !/^(v[0-9a-z]+|none)$/.test(server)) throw new Error(`--server must be build-id.py --server-of's answer (vXXXXXXX or none), read ${JSON.stringify(server)}`);
  /* The product version, for the release body. Optional so an older caller keeps working, but the deploy
     passes it: it is the one field the build id cannot carry. */
  const version = String(arg('version') || '');
  if (version && !/^[0-9][0-9A-Za-z._-]*$/.test(version)) throw new Error(`--version must be the product version (1.9.99), read ${JSON.stringify(version)}`);
  const tokenFile = arg('token-file');
  const token = process.env.GITHUB_TOKEN || (tokenFile ? readFileSync(String(tokenFile), 'utf8').trim() : '');
  if (!token) throw new Error('no GitHub token: set GITHUB_TOKEN or pass --token-file');
  if (!product || !build) throw new Error('--product and --build are required');

  const tag = webTag(product, build, server, version);
  const assetName = webAsset(product, build, version);

  /* --verify-only: the routes are read on their own, after the feed and the static rules have been
     asked for. /latest is answered from rules the router deploy generates, and those rules cannot
     name a tag before the feed has been regenerated from it, so a publish and its verification are
     two moments. The bytes are taken from the release the publish made, not from a local file, so
     what is verified is what a person downloads. */
  if (process.argv.includes('--verify-only')) {
    const rel = await gh(`/repos/${repo}/releases/tags/${tag}`, { token });
    const asset = (rel.assets || []).find(a => a.name === assetName);
    if (!asset) {
      console.log(`[web-release] FAIL: ${tag} carries no ${assetName}, so there is nothing to verify`);
      process.exit(1);
    }
    const dl = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${asset.id}`, {
      headers: { authorization: 'token ' + token, accept: 'application/octet-stream', 'user-agent': 'datum-web-release' },
    });
    if (!dl.ok) {
      console.log(`[web-release] FAIL: ${assetName} could not be downloaded for verification (${dl.status})`);
      process.exit(1);
    }
    const buf = Buffer.from(await dl.arrayBuffer());
    await verifyRoutes({ product, tag, worker, wantSize: buf.length, wantSha: sha256(buf) });
    return;
  }

  let bytes;
  if (zipPath && zipPath !== true) {
    bytes = readFileSync(String(zipPath));
  } else if (payloadTag && payloadTag !== true) {
    const rel = await gh(`/repos/${repo}/releases/tags/${payloadTag}`, { token });
    const asset = (rel.assets || []).find(a => a.name === assetName);
    if (!asset) throw new Error(`${payloadTag} carries no ${assetName}`);
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${asset.id}`, {
      headers: { authorization: 'token ' + token, accept: 'application/octet-stream', 'user-agent': 'datum-web-release' },
    });
    if (!res.ok) throw new Error(`download ${assetName} -> ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
  } else {
    throw new Error('give --zip <path> or --payload-tag <tag> so the bytes come from somewhere known');
  }

  const wantSha = sha256(bytes);
  const wantSize = bytes.length;
  console.log(`[web-release] ${tag}: ${assetName} ${wantSize} bytes sha256 ${wantSha}`);

  /* the tag's id against the bytes it is about to name */
  const carried = zipCarriedId(bytes);
  if (carried.state === 'found') {
    if (carried.fingerprint && carried.fingerprint !== carried.build) {
      console.log(`[web-release] FAIL: the zip's own version.json says build ${carried.build} and fingerprint ${carried.fingerprint}, so the artifact does not describe itself. Nothing is published under either name.`);
      process.exit(1);
    }
    if (carried.build !== String(build)) {
      console.log(`[web-release] FAIL: the zip's own version.json says build ${carried.build}, and this deploy would name it v${build}. The tag's id and the bytes disagree, which means one of the two derivations is reading something the other is not - usually a build-id.py pinned behind the rule the product publishes. Move the pin; do not rename the bytes.`);
      process.exit(1);
    }
    console.log(`[web-release] the zip's own version.json agrees: build ${carried.build}`);
  } else {
    console.log(`[web-release] NOTE: ${carried.why}, so the tag's id is compared against nothing in the bytes it publishes`);
  }

  const { release, created } = await ensureRelease({ repo, tag, product, build, token, server, version, commit, commitRepo });
  console.log(`[web-release] release ${created ? 'created' : 'reused'}: ${release.id}`);
  if (server) console.log(`[web-release] the pair this deploy publishes: build v${build} server ${server}`);

  const have = new Map((release.assets || []).map(a => [a.name, a]));
  const plan = planAssets({
    existing: have, assetName, wantSha,
    existingPair: pairFromBody(release.body),
    /* The version belongs in the pair the caller compares, not only in the tag: without it the sibling
       guard read this deploy's version as unknown, matched it against a release that records none, and
       refused EON 1.12.34's deploy twice for the change that exists to allow it. */
    wantPair: { build: 'v' + build, server: server || '', version } ,
    wantVersion: version,
  });
  if (plan.refuse) {
    console.log('[web-release] FAIL: ' + plan.refuse);
    process.exit(1);
  }
  /* The label moved and the tree did not. The tag already promises this build, so there is nothing to
     publish: say which version the tag carries and stop, rather than replacing bytes under a tag that
     already names them. */
  if (plan.skip) {
    console.log('[web-release] NOTHING TO REPUBLISH: ' + plan.skip);
    return;
  }
  const sums = Buffer.from(`${wantSha}  ${assetName}\n`, 'utf8');
  /* Before anything is written: does another tag already promise this same pair with different bytes? */
  const sib = planSiblings({
    siblings: siblingTags({ releases: await listReleases({ repo, token }), product, build, tag }),
    wantPair: { build: 'v' + build, server: server || '', version },
    assetName, wantSha,
  });
  if (sib.refuse) {
    console.log('[web-release] FAIL: ' + sib.refuse);
    process.exit(1);
  }
  try {
    await applyAssets({
      assetName, bytes: plan.needZip ? bytes : null, sums, remove: plan.remove,
      deps: {
        log: m => console.log('[web-release] ' + m),
        removeAsset: id => gh(`/repos/${repo}/releases/assets/${id}`, { token, method: 'DELETE' }),
        uploadAsset: (name, buf) => uploadAsset(release.upload_url, token, name, buf),
        readAsset: async id => {
          const res = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${id}`, {
            headers: { authorization: 'token ' + token, accept: 'application/octet-stream', 'user-agent': 'datum-web-release' },
          });
          if (!res.ok) throw new Error(`download asset ${id} -> ${res.status}`);
          return Buffer.from(await res.arrayBuffer());
        },
      },
    });
  } catch (e) {
    console.log('[web-release] FAIL: ' + e.message);
    process.exit(1);
  }
  if (!plan.needZip) console.log(`[web-release] the tag already carries ${assetName} with these exact bytes`);

  /* Read the row back rather than trusting the uploads above: a row with the zip and no sibling is the
     shape that made prism-web-v329d65a unverifiable, and it must be impossible to leave one behind. */
  const written = await gh(`/repos/${repo}/releases/${release.id}`, { token });
  const missing = missingDigestPair((written.assets || []).map(a => a.name), assetName);
  if (missing.length) {
    console.log(`[web-release] FAIL: ${tag} carries no ${missing.join(' and no ')}, so whoever downloads it cannot verify it. A row without its digest is not a publish.`);
    process.exit(1);
  }

  if (process.argv.includes('--publish-only')) {
    console.log('[web-release] published; the route verification is a separate step, because /latest is answered from static rules the router deploy generates and those cannot name this tag until the feed has been regenerated from it');
    return;
  }

  await verifyRoutes({ product, tag, worker, wantSize, wantSha });
}

/* The route verification, as its own step. Run 48359108270 is why: the paired tag
   lucid-web-vfb7d905-s72227a6 was created and its assets uploaded correctly, and the check failed
   because /latest still pointed at the tag before it - the static rule had not been regenerated from
   a feed that named the new tag yet. The publish is right; the order was wrong. */
async function verifyRoutes({ product, tag, worker, wantSize, wantSha }) {

  /* Verify through the worker. refresh=1 bypasses its release-list cache, and the random `cb` gives the
     edge a different cache key for the response itself: /version answers with max-age=300, so without it
     a check seconds after a publish reads the previous build's body and calls a correct publish a
     failure. That is exactly what happened at ve1ddae1 - the release was published and the router was
     still answering with v6a2df01 from its own edge cache. */
  const cb = Math.random().toString(36).slice(2);
  const version = await (await fetch(`${worker}/version/${product}/web?refresh=1&cb=${cb}`, { headers: { 'cache-control': 'no-cache' } })).json();
  const latest = await fetch(`${worker}/latest/${product}/web?refresh=1&cb=${cb}`, { redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
  const located = latest.headers.get('location');
  let file = null;
  if (located) {
    /* The worker answers with a root-relative Location, so it has to be resolved against the worker
       before it can be fetched; taken literally it is a path on this machine and fetch refuses it. */
    const target = new URL(located, worker).toString();
    const res = await fetch(target, { redirect: 'follow' });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      file = { size: buf.length, sha256: sha256(buf) };
    }
  }
  /* The third reading. /latest answers from this document, so without it a stale row and a wrong redirect
     are the same sentence - and on 2026-12-13 that sentence sent a reader to EON's release tags when the
     answer was a feed fifteen minutes behind. Unreadable is not a failure of the release: the judge says
     the document was not read and grades nothing on it. */
  let documentTag = null;
  let documentGenerated = null;
  try {
    /* The document this grades against is the one the CALLER names. It used to default to the production
     * downloads host, which meant a run that forgot to say which document it meant graded itself against
     * production and reported the answer as its own - the plausible-host fault this file's lint was written
     * for. A caller that means production says production (lucid-web-deploy.yml passes vars.DL_WORKER_HOST),
     * and a caller that says nothing gets COULD-NOT-RUN rather than a document nobody chose. */
    if (!process.env.DL_DOC_ORIGIN) {
      console.error('COULD-NOT-RUN: DL_DOC_ORIGIN names no downloads document, so whether this release agrees with it was not measured');
      process.exit(3);
    }
    const docRes = await fetch(`${process.env.DL_DOC_ORIGIN}/versions.json?cb=${cb}`, { headers: { 'cache-control': 'no-cache' } });
    if (docRes.ok) {
      const doc = await docRes.json();
      documentGenerated = doc.generated || null;
      const row = doc && doc.products && doc.products[product] && doc.products[product].platforms ? doc.products[product].platforms.web : null;
      documentTag = row ? row.tag || null : null;
    }
  } catch (e) { /* unreadable: named in the verdict, never assumed */ }
  const verdict = judge({ product, build: tag, tag, resolved: version, located, file, wantSize, wantSha, documentTag, documentGenerated });
  console.log(`[web-release] readings: /version ${version && version.tag ? version.tag : 'nothing'}; /latest ${located || 'no redirect'}; document ${documentTag || 'not read'}${documentGenerated ? ' (generated ' + documentGenerated + ')' : ''}`);
  console.log('[web-release] ' + (verdict.ok ? 'PASS' : verdict.code === 3 ? 'COULD-NOT-MEASURE' : 'FAIL') + ': ' + verdict.why);
  if (!verdict.ok) process.exit(verdict.code);
} 

/* The selftest drives judge() with fixtures. A guard that has never been seen to fail is not a guard,
   so each case below is one the check must reject, plus the one it must accept. */
async function selftest() {
  const base = { product: 'lucid', build: '814', tag: 'lucid-web-v814', wantSize: 100, wantSha: 'aa' };
  const good = {
    resolved: { tag: 'lucid-web-v814', file: 'lucid-v814-web.zip', version: '814' },
    located: 'https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/lucid-web-v814/lucid-v814-web.zip',
    file: { size: 100, sha256: 'aa' },
  };
  const old = { tag: 'lucid-web-v61', file: 'lucid-web-v61.tar.gz' };
  const oldLocated = 'https://x/gh/o/r/lucid-web-v61/lucid-v61-web.zip';
  /* Each case is a shape the check has actually met, and the code is what the caller acts on: 0 pass,
     1 a verdict of failure, 3 could-not-measure. The disagreement cases are the ones this table was
     missing when a stale document was graded as a wrong redirect. */
  /* The digest rule, proved both ways: a row carrying the zip and no sibling is refused naming what is
     missing, and the normal row passes. */
  {
    const noSibling = missingDigestPair(['lucid-v814-web.zip'], 'lucid-v814-web.zip');
    const both = missingDigestPair(['lucid-v814-web.zip', 'SHA256SUMS.txt'], 'lucid-v814-web.zip');
    const empty = missingDigestPair([], 'lucid-v814-web.zip');
    if (!(noSibling.length === 1 && noSibling[0] === 'SHA256SUMS.txt')) {
      console.error('selftest FAIL: a row with the zip and no sibling was not refused naming SHA256SUMS.txt: ' + JSON.stringify(noSibling));
      process.exit(1);
    }
    if (both.length) { console.error('selftest FAIL: a row carrying both was refused: ' + JSON.stringify(both)); process.exit(1); }
    if (!(empty.length === 2)) { console.error('selftest FAIL: an empty row was not refused naming both: ' + JSON.stringify(empty)); process.exit(1); }
    console.log('selftest ok: a row with the zip and no SHA256SUMS.txt is refused naming it, and a row carrying both passes');
  }

  const cases = [
    ['a publish the router resolves', good, 0],
    ['both readings name the old tag, so the release is not published', { ...good, resolved: old, located: oldLocated }, 1],
    ['the router has no asset for the platform', { ...good, resolved: { error: 'no_asset', tag: 'lucid-web-v61' } }, 1],
    ['the readings disagree: /version has moved, /latest has not', { ...good, located: oldLocated }, 3],
    ['the document has not regenerated yet', { ...good, located: oldLocated, documentTag: 'lucid-web-v61', documentGenerated: '2026-12-13T08:50:58Z' }, 3],
    ['both live readings agree but the document is behind', { ...good, documentTag: 'lucid-web-v61', documentGenerated: '2026-12-13T08:50:58Z' }, 3],
    ['a lookup that failed is not a verdict', { ...good, resolved: { error: 'lookup_failed' } }, 3],
    ['latest does not redirect at all', { ...good, located: null }, 3],
    ['the file never came down', { ...good, file: null }, 3],
    ['the file is the right name but the wrong bytes', { ...good, file: { size: 100, sha256: 'bb' } }, 1],
    ['the file is the wrong size', { ...good, file: { size: 99, sha256: 'aa' } }, 1],
  ];
  let failed = 0;
  for (const [name, fixture, expectCode] of cases) {
    const got = judge({ ...base, ...fixture });
    const ok = got.code === expectCode;
    if (!ok) failed++;
    const word = got.code === 0 ? 'pass' : got.code === 3 ? 'could-not-measure' : 'fail';
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> ${word} (${got.why})`);
  }
  /* THE NAME CARRIES THE VERSION, and the pair below is the one that failed on 2026-12-21: same build,
     same server, version moved. The two names must differ, or the duplicate rule reads them as one
     payload published twice with different bytes - which is what it did. */
  {
    const cases = [
      ['a version-only move names a new asset', webAsset('eon', 'd94bfc1b', '1.12.34'), 'eon-v1.12.34-d94bfc1b-web.zip'],
      ['a bytes-only release keeps the name it has today', webAsset('eon', 'd94bfc1b', ''), 'eon-vd94bfc1b-web.zip'],
      ['the v prefix is not doubled', webAsset('lucid', '814', 'v1.10.13'), 'lucid-v1.10.13-814-web.zip'],
      ['the old shape is what this changes', webAsset('eon', 'd94bfc1b', ''), 'eon-vd94bfc1b-web.zip'],
    ];
    for (const [name, got, want] of cases) {
      const ok = got === want;
      if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> ${got}${ok ? '' : ' (wanted ' + want + ')'}`);
    }
    const moved = webAsset('eon', 'd94bfc1b', '1.12.34');
    const before = webAsset('eon', 'd94bfc1b', '1.12.33');
    const ok = moved !== before;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  the two sides of a version-only move carry different asset names -> ${before} / ${moved}`);
  }
  const A = 'lucid-v814-web.zip';
  const asset = (id, sha) => [A, { id, digest: sha ? 'sha256:' + sha : undefined }];
  /* The pair is what the guard compares now. wantPair is this deploy's (build v814, server v72227a6);
     existingPair is what the tag's release body records. A worker-only change moves server and must be
     accepted as a different build, while one pair with two different byte streams must still refuse. */
  const wantPair = { build: 'v814', server: 'v72227a6' };
  const samePair = { build: 'v814', server: 'v72227a6', version: '1.10.12' };
  const olderServer = { build: 'v814', server: 'v0212d1c' };
  const noPair = { build: '', server: '' };
  const planCases = [
    ['a fresh tag uploads the zip', new Map(), noPair, true, 0, ''],
    ['a tag that already carries these exact bytes uploads nothing', new Map([asset(1, 'aa')]), samePair, false, 0, ''],
    ['one pair with a moved label republishes nothing and names the version the tag carries', new Map([asset(1, 'bb')]), samePair, false, 0, ''],
    ['a tag with no digest reported refuses rather than assume', new Map([asset(1, '')]), samePair, true, 0, 'refuses'],
    ['a moved server is a different tag, so this tag is left alone', new Map([asset(1, 'bb')]), olderServer, true, 0, 'refuses'],
    ['an old release with no recorded pair still refuses different bytes', new Map([asset(1, 'bb')]), noPair, true, 0, 'refuses'],
    ['a stray file under the tag is removed', new Map([['lucid-v61-web.tar.gz', { id: 9 }]]), noPair, true, 1, ''],
  ];
  for (const [name, existing, existingPair, needZip, removeCount, refuse] of planCases) {
    const got = planAssets({
      existing, assetName: A, wantSha: 'aa', existingPair, wantPair,
      wantVersion: '1.10.13',
    });
    /* A refusal and a skip are different outcomes and both must write nothing. The skip must also name
       the version the tag carries and the one this deploy advertises, or the run says "nothing happened"
       without saying what the web row is serving. */
    const wrote = got.needZip || got.remove.length > 0;
    const names = !got.skip || (got.skip.includes('version 1.10.12') && got.skip.includes('advertises 1.10.13'));
    const ok = got.needZip === needZip && got.remove.length === removeCount && names &&
      (refuse ? got.refuse.length > 0 : got.refuse === '');
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> upload ${got.needZip} remove ${got.remove.length} refuse "${got.refuse}" skip "${got.skip}"`);
  }
  /* The tag's body has no version, so the skip cannot name one: it must say so rather than print a blank
     where a version goes. */
  {
    const got = planAssets({
      existing: new Map([asset(1, 'bb')]), assetName: A, wantSha: 'aa',
      existingPair: { build: 'v814', server: 'v72227a6', version: '' },
      wantPair, wantVersion: '1.10.13',
    });
    const ok = got.skip.includes('not recorded') && got.skip.includes('advertises 1.10.13') && !got.needZip && got.remove.length === 0;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  a tag whose body records no version says "not recorded" -> "${got.skip}"`);
  }
  /* The same pair under two names. planAssets cannot see this because it only ever reads the tag it is
     about to write; the real shape of the 9 December fault is the first case below - an older tag with no
     server suffix whose body records the pair anyway. */
  const sibReleases = [
    { tag_name: 'lucid-web-v814', body: 'lucid web build v814, server v72227a6. Published', assets: [{ name: A, digest: 'sha256:bb' }] },
    { tag_name: 'lucid-web-v814-s72227a6', body: 'lucid web build v814, server v72227a6. Published', assets: [{ name: A, digest: 'sha256:aa' }] },
    { tag_name: 'lucid-web-v814-s0212d1c', body: 'lucid web build v814, server v0212d1c. Published', assets: [{ name: A, digest: 'sha256:cc' }] },
    { tag_name: 'lucid-web-v814-snone', body: 'lucid web build v814, server none. Published', assets: [{ name: A, digest: 'sha256:' }] },
  ];
  const sibCases = [
    ['an older tag with no server suffix, same pair, other bytes, refuses and names both tags',
      sibReleases, 'lucid-web-v814-s72227a6', 'aa', 'v72227a6', true, ['lucid-web-v814', 'sha256 bb', 'sha256 aa']],
    ['a sibling carrying these exact bytes does not refuse',
      sibReleases, 'lucid-web-v814-s72227a6', 'bb', 'v72227a6', false, []],
    ['a moved server is a different pair, so its tag is not a sibling',
      sibReleases, 'lucid-web-v814-s0212d1c', 'ee', 'v0212d1c', false, []],
    ['a sibling with no digest reported refuses rather than assume',
      [{ tag_name: 'lucid-web-v814', body: 'lucid web build v814, server v72227a6. Published', assets: [{ name: A, digest: '' }] }],
      'lucid-web-v814-s72227a6', 'aa', 'v72227a6', true, ['no digest reported']],
    /* THE VERSIONED SHAPE, both directions. A tag may carry a version before the build; the rule has to find
       the build segment inside it. Measured 2026-12-21: anchored on "v<build>" straight after the product, the
       sibling scan found nothing for any tag that carries a number, so the duplicate check stopped working for
       exactly the releases it exists for. */
    ['a versioned tag finds its unversioned sibling for the same bytes',
      [{ tag_name: 'lucid-web-v814-s72227a6', body: 'lucid web build v814, server v72227a6. Published', assets: [{ name: A, digest: 'sha256:bb' }] }],
      'lucid-web-v1.10.110-814-s72227a6', 'bb', 'v72227a6', false, []],
    /* The direction that proves the fix: the tag this deploy is about to write is the OLD shape, and the
       sibling already published is the versioned one. Anchored on the build straight after the product, the
       scan cannot see that sibling at all - which is how a versioned tag and an unversioned one for the same
       payload came to stand as one payload under two names. */
    ['an unversioned tag finds a versioned sibling for the same bytes',
      [{ tag_name: 'lucid-web-v1.10.110-814-s72227a6', body: 'lucid web build v814, server v72227a6. Published', assets: [{ name: A, digest: 'sha256:bb' }] }],
      'lucid-web-v814-s72227a6', 'bb', 'v72227a6', false, []],
    ['a versioned tag does not adopt a sibling of a different build',
      [{ tag_name: 'lucid-web-v813-s72227a6', body: 'lucid web build v813, server v72227a6. Published', assets: [{ name: A, digest: 'sha256:bb' }] }],
      'lucid-web-v1.10.110-814-s72227a6', 'bb', 'v72227a6', false, []],
  ];
  /* The sibling COUNT is the thing the versioned shape changes, and a refusal case cannot see it: an empty
     sibling list refuses nothing and passes the same assertion. So the count is asserted directly, in both
     directions, against a tag that carries a version before its build. */
  {
    const vrel = [{ tag_name: 'lucid-web-v1.10.110-814-s72227a6' }];
    const found = siblingTags({ releases: vrel, product: 'lucid', build: '814', tag: 'lucid-web-v814-s72227a6' });
    if (found.length !== 1) { console.error('selftest FAIL: an unversioned tag did not find the versioned sibling for its own build: ' + JSON.stringify(found.map(r => r.tag_name))); failed++; }
    else console.log('ok    an unversioned tag finds the versioned sibling that carries its build');
    const other = siblingTags({ releases: [{ tag_name: 'lucid-web-v1.10.110-813-s72227a6' }], product: 'lucid', build: '814', tag: 'lucid-web-v814-s72227a6' });
    if (other.length !== 0) { console.error('selftest FAIL: a tag of a different build was adopted as a sibling: ' + JSON.stringify(other.map(r => r.tag_name))); failed++; }
    else console.log('ok    a versioned tag of a different build is not a sibling');
  }
  for (const [name, releases, tag, wantSha, wantServer, refuse, needles] of sibCases) {
    const got = planSiblings({
      siblings: siblingTags({ releases, product: 'lucid', build: '814', tag }),
      wantPair: { build: 'v814', server: wantServer }, assetName: A, wantSha,
    });
    const refused = got.refuse.length > 0;
    const missing = needles.filter(n => !got.refuse.includes(n));
    const ok = refused === refuse && missing.length === 0;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> refuse "${got.refuse}"${missing.length ? ' MISSING ' + missing.join(',') : ''}`);
  }
  const bodyCases = [
    ['a body that records the pair', 'lucid web build v814, server v72227a6. Published by the product\'s web deploy', { build: 'v814', server: 'v72227a6' }],
    ['a body from before the pair existed', 'lucid web build v814. Published by the product\'s web deploy', { build: 'v814', server: '' }],
    ['a tree with no host config says none, and that is a value', 'lucid web build v814, server none. Published', { build: 'v814', server: 'none' }],
    ['a body that records the pair and the version beside it', 'lucid web build v814, server v72227a6, version 1.9.99. Published', { build: 'v814', server: 'v72227a6', version: '1.9.99' }],
    ['a body from before the version was recorded', 'lucid web build v814, server v72227a6. Published', { build: 'v814', server: 'v72227a6', version: '' }],
  ];
  for (const [name, body, want] of bodyCases) {
    const got = pairFromBody(body);
    const ok = got.build === want.build && got.server === want.server
      && (!('version' in want) || got.version === want.version);
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> ${JSON.stringify(got)}`);
  }
  /* The tag carries the pair, so the only thing that matters is that the name changes whenever either
     side does. Each case below is a pair that must NOT collide with the first one. */
  {
    const tagCases = [
      ['the pair as it stands', webTag('lucid', 'f1764be', 'v72227a6'), 'lucid-web-vf1764be-s72227a6'],
      ['a worker-only change names a different tag', webTag('lucid', 'f1764be', 'v0212d1c'), 'lucid-web-vf1764be-s0212d1c'],
      ['a build-only change names a different tag', webTag('lucid', 'f1764bf', 'v72227a6'), 'lucid-web-vf1764bf-s72227a6'],
      ['a tree with no host files says none in the name', webTag('lucid', 'f1764be', 'none'), 'lucid-web-vf1764be-snone'],
      ['a version-only release names a new tag, so the number can reach the page', webTag('lucid', 'f1764be', 'v72227a6', '1.0.39'), 'lucid-web-v1.0.39-f1764be-s72227a6'],
      ['and a bytes-only release at the same version names the same tag it does today', webTag('lucid', 'f1764be', 'v72227a6', '1.0.38'), 'lucid-web-v1.0.38-f1764be-s72227a6'],
    ];
    for (const [name, got, want] of tagCases) {
      const ok = got === want;
      if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name} -> ${got}`);
    }
    const seen = new Set(tagCases.map(c => c[1]));
    const ok = seen.size === tagCases.length;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  no two pairs share a tag name`);
    let threw = '';
    try { webTag('lucid', 'f1764be', ''); } catch (e) { threw = e.message; }
    const ok2 = /no server id/.test(threw);
    if (!ok2) failed++;
    console.log(`${ok2 ? 'ok  ' : 'FAIL'}  a pair with no server id gets no tag (${threw || 'it produced a name'})`);
  }
  /* The failure path is part of the operation, so it is driven here with a planted fault: the zip upload
     dies after the old zip and the old sums were deleted, and the release has to end up exactly as it
     started. Two things are asserted, because either alone can pass while the release is broken: that the
     old bytes came back under their own names, and that nothing this step added was left behind. */
  {
    const calls = [];
    const bodies = { 1: Buffer.from('OLDSTRAY'), 7: Buffer.from('old sums\n') };
    const have = new Map([['lucid-v61-web.tar.gz', { id: 1 }], ['SHA256SUMS.txt', { id: 7 }]]);
    const plan = planAssets({ existing: have, assetName: A, wantSha: 'bb', existingPair: olderServer, wantPair });
    const deps = {
      log: m => calls.push('log ' + m),
      readAsset: async id => { calls.push('read ' + id); return bodies[id]; },
      removeAsset: async id => { calls.push('delete ' + id); },
      uploadAsset: async (name, buf) => {
        calls.push(`upload ${name} ${buf.toString()}`);
        if (name === A && buf.toString() === 'NEWZIP') throw new Error('upload -> 500');
        return { id: 99 };
      },
    };
    let msg = '';
    try { await applyAssets({ assetName: A, bytes: Buffer.from('NEWZIP'), sums: Buffer.from('new sums\n'), remove: plan.remove, deps }); }
    catch (e) { msg = e.message; }
    const back = calls.slice(calls.findIndex(c => c.includes('putting the release back')));
    const checks = [
      ['the failure says the release was put back', /put back/.test(msg)],
      ['nothing is deleted before its bytes are read', calls.indexOf('read 1') < calls.indexOf('delete 1') && calls.indexOf('read 7') < calls.indexOf('delete 7')],
      ['the stray file came back under its own name', back.includes('upload lucid-v61-web.tar.gz OLDSTRAY')],
      ['the old sums came back', back.includes('upload SHA256SUMS.txt old sums\n')],
      ['nothing this step added was left behind', !back.some(c => /NEWZIP|new sums/.test(c))],
    ];
    for (const [name, ok] of checks) { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}`); }
  }
  {
    /* A read that fails stops the step before it has removed anything: the release is untouched. */
    const calls = [];
    const have = new Map([['lucid-v61-web.tar.gz', { id: 1 }]]);
    const plan = planAssets({ existing: have, assetName: A, wantSha: 'bb', existingPair: olderServer, wantPair });
    let msg = '';
    try {
      await applyAssets({ assetName: A, bytes: Buffer.from('NEWZIP'), sums: Buffer.from('new sums\n'), remove: plan.remove,
        deps: { log: m => calls.push('log ' + m), readAsset: async () => { throw new Error('404'); }, removeAsset: async id => calls.push('delete ' + id), uploadAsset: async n => calls.push('upload ' + n) } });
    } catch (e) { msg = e.message; }
    const ok = /so nothing was removed/.test(msg) && !calls.some(c => c.startsWith('delete ') || c.startsWith('upload '));
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  an unreadable old asset stops the step before anything is removed (${msg})`);
  }
  /* The id in the tag against the id in the bytes. Each case builds a one-entry stored zip, so the reader
     is exercised on real zip bytes rather than on a fixture object. */
  {
    const mkzip = (vj) => {
      const name = Buffer.from('version.json', 'utf8');
      const body = Buffer.from(JSON.stringify(vj), 'utf8');
      const crc = (() => { let c = ~0; for (const b of body) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; })();
      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(0, 8);
      lh.writeUInt32LE(0, 10); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(body.length, 22);
      lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0, 8); cd.writeUInt16LE(0, 10);
      cd.writeUInt32LE(0, 12); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(body.length, 24);
      cd.writeUInt16LE(name.length, 28); cd.writeUInt16LE(0, 30); cd.writeUInt16LE(0, 32); cd.writeUInt16LE(0, 34);
      cd.writeUInt16LE(0, 36); cd.writeUInt32LE(0, 38); cd.writeUInt32LE(0, 42);
      const cdOff = 30 + name.length + body.length;
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
      eocd.writeUInt32LE(cd.length + name.length, 12); eocd.writeUInt32LE(cdOff, 16); eocd.writeUInt16LE(0, 20);
      return Buffer.concat([lh, name, body, cd, name, eocd]);
    };
    const z = mkzip({ product: 'eon', version: '1.12.23', build: 'e0c941ba', fingerprint: 'e0c941ba' });
    const got = zipCarriedId(z);
    const ok = got.state === 'found' && got.build === 'e0c941ba';
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  the reader takes the build id out of the zip's own version.json (${JSON.stringify(got)})`);

    const stale = zipCarriedId(mkzip({ build: 'e0c941ba', fingerprint: 'e0c941ba' }));
    const mismatch = stale.build !== '9fa375e';
    if (!mismatch) failed++;
    console.log(`${mismatch ? 'ok  ' : 'FAIL'}  a tag named v9fa375e against bytes that say e0c941ba is a disagreement the caller can refuse on`);

    const self = zipCarriedId(mkzip({ build: 'e0c941ba', fingerprint: 'aaaa1111' }));
    const caught = self.fingerprint !== self.build;
    if (!caught) failed++;
    console.log(`${caught ? 'ok  ' : 'FAIL'}  a zip whose build and fingerprint disagree is caught as an artifact that does not describe itself`);

    const none = zipCarriedId(Buffer.from('not a zip at all'));
    const said = none.state !== 'found' && /no version.json|could not be read/.test(none.why);
    if (!said) failed++;
    console.log(`${said ? 'ok  ' : 'FAIL'}  bytes that are not a zip are named as uncheckable rather than silently passed (${none.why})`);
  }
  {
    const SHA40 = 'a'.repeat(40);
    const same = provenanceSentence(SHA40, 'aethongroup/aethon-desktop', 'aethongroup/aethon-desktop');
    const other = provenanceSentence(SHA40, 'aethongroup/eon', 'aethongroup/aethon-desktop');
    const unread = provenanceSentence('', 'aethongroup/eon', 'aethongroup/aethon-desktop');
    if (same !== `provenance: published from commit ${SHA40}`) { console.error('selftest FAIL: a commit of the release\'s own repository carried a repository it did not need: ' + same); failed++; }
    if (other !== `provenance: published from commit ${SHA40} in aethongroup/eon`) { console.error('selftest FAIL: a commit of another repository was not named with its repository: ' + other); failed++; }
    if (unread !== 'provenance: published from commit unread') { console.error('selftest FAIL: an unread commit claimed a home: ' + unread); failed++; }
    if (!failed) console.log('selftest ok: the commit sentence names the repository only when the commit lives elsewhere');
  }
  console.log(failed ? `selftest FAILED: ${failed} case(s)` : 'selftest passed: every case was judged as it must be');
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(e => { console.error('[web-release] ERROR: ' + e.message); process.exit(1); });
}
