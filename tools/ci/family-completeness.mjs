#!/usr/bin/env node
/*
 * Is the newest version family of each product complete?
 *
 * The gap this exists for: nothing publishes a family atomically. Each platform's workflow cuts its own tag and
 * uploads its own assets, so a family is complete only if every sibling workflow happened to run for the same
 * version - and FERRY 0.1.13 went public with its APK while the desktop assets arrived an hour later. Per-workflow
 * completeness ("did I upload what I built") cannot see that; only a rule written down by hand can.
 *
 * The expected set is DECLARED in tools/ci/family-assets.json, never derived from what a release holds: a set
 * inferred from reality can never be short, so it can never refuse. A family is the union of every release whose
 * tag matches one of the product's declared patterns for the newest version, because LUCID and CORTEX ship one
 * version across several releases, and FERRY's APK is published under its own tag by its own workflow. Only the
 * newest family per product is judged;
 * older tags are history, and a check that reports every historical tag red is noise nobody reads.
 *
 * Only PUBLISHED releases are judged. A draft is a release mid-cut: the fleet creates one, uploads to it, and
 * publishes it last, and tools/release/annotate-platforms.sh writes the platform-set block during that publish
 * step - so a draft is a release nobody can download, whose account of itself is not written yet. Judging one is
 * how LUCID went red on lucid-desktop-v1.10.142, a draft with six assets and a body of 257 characters, every six
 * hours while its cut was in progress. When the newest version is a draft the line says so, because a product
 * that stops publishing must not look the same as one that is merely mid-cut.
 *
 * Exit codes are the fleet's: 0 every declared family complete, 1 a family is short (product, version, platform
 * and asset named), 3 nothing failed but a family could not be read - which is never a pass.
 *
 *   node tools/ci/family-completeness.mjs
 *   node tools/ci/family-completeness.mjs --self-test
 *   node tools/ci/family-completeness.mjs --product LUCID
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
const DECLARED = opt('declared', path.join('tools', 'ci', 'family-assets.json'));
const ONLY = opt('product', '');
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

async function http(url, headers = {}) {
  try {
    const r = await fetch(url, { headers });
    const body = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, body };
  } catch (e) { return { ok: false, status: 0, body: String(e && e.message || e) }; }
}

/* A pattern is literal text with two placeholders: {v} is the version, * is anything. Escaping happens around
   the placeholders, not before them - escaping first turned {v} into literal text and made the check refuse every
   family, which is the bug the self-test caught on its first run. */
const toRegex = (pattern, capture) => {
  let s = pattern.split('{v}').join('\u0000').split('*').join('\u0001');
  s = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  s = s.split('\u0000').join(capture ? '(\\d+\\.\\d+\\.\\d+)' : '(?:\\d+\\.\\d+\\.\\d+)');
  s = s.split('\u0001').join('.*');
  return new RegExp('^' + s + '$');
};

const versionOf = (tag, patterns) => {
  for (const p of patterns) {
    const m = tag.match(toRegex(p, true));
    if (m) return m[1];
  }
  return null;
};

const cmp = (a, b) => {
  const pa = a.split('.').map(Number); const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

const nameMatches = (pattern, name) => toRegex(pattern, false).test(name);

/* A release that ships without a platform can say so, and every one of them does: the publish step writes a
   platform-set block into the release body listing the platforms its own assets carry, and marking the ones it
   does not have "MISSING" with the files it looked for. LUCID 1.10.140 published "**mac: MISSING** (dmg,
   dmg.sha256 not on the release)" and this check still called it short every six hours, because it judged only
   the hand-declared set and never read the sentence the release had already written.
   
   Read here, and read narrowly: only inside the marked block, only lines the release itself marks MISSING, and
   only for a platform no release in the family provides. A block without both markers accounts for nothing, so a
   half-written body cannot excuse a gap, and a declaration never overrides a file that is actually present. */
const declaredMissing = (rel) => {
  const body = typeof rel.body === 'string' ? rel.body : '';
  const start = body.indexOf('<!-- platform-set:start -->');
  const end = body.indexOf('<!-- platform-set:end -->');
  if (start < 0 || end < 0 || end < start) return new Set();
  const out = new Set();
  for (const m of body.slice(start, end).matchAll(/\*\*([A-Za-z0-9_.-]+):\s*MISSING\*\*/g)) out.add(m[1].toLowerCase());
  return out;
};

/* A PLATFORM CAN BE WAIVED, ON THE RECORD, AND ONLY WITH A REASON AND A DATE.

   The declaration used to have two settings for a platform: required, or not written down at all. So a product
   that deliberately does not ship a platform had to choose between a gate that stayed red forever (FERRY's mac,
   which no release has ever carried) and deleting the requirement, which hides the decision instead of recording
   it. Neither is the fact. The fact is "we know this platform is missing, we decided not to build it, here is
   why and here is when" - and a check that cannot say that pushes people to the deletion.

   The shape keeps the requirement visible while suspending it:

     "mac": { "assets": ["*.dmg"], "waived": { "reason": "...", "date": "2026-12-30" } }

   A waiver with no reason, no date, or no asset list is refused by name - a waiver that can be written without
   saying why is a deletion with extra steps, and one that drops the asset list deletes the requirement itself.
   A waiver whose asset IS present is not a red: it is a waiver that can come out, and the line says so. */
function platformsOf(fam) {
  const out = [];
  for (const [platform, spec] of Object.entries(fam.assets || {})) {
    if (Array.isArray(spec)) { out.push({ platform, patterns: spec, waiver: null, shape: 'list' }); continue; }
    if (spec && typeof spec === 'object' && Array.isArray(spec.assets) && spec.assets.length
        && spec.waived && typeof spec.waived === 'object') {
      out.push({
        platform,
        patterns: spec.assets,
        waiver: {
          reason: String(spec.waived.reason || '').trim(),
          date: String(spec.waived.date || '').trim(),
          by: spec.waived.by ? String(spec.waived.by) : ''
        },
        shape: 'waived'
      });
      continue;
    }
    out.push({ platform, patterns: null, waiver: null, shape: 'unreadable' });
  }
  return out;
}

/* Refused before anything is read, so a broken declaration is named even on a day the API is down: the sentence
   a person needs is about their file, not about GitHub's availability. */
function declarationFault(fam) {
  const platforms = platformsOf(fam);
  for (const p of platforms) {
    if (p.shape === 'unreadable') {
      return `${fam.product}: the declaration for ${p.platform} is neither a list of asset names nor {"assets":[...],"waived":{...}} - the platform cannot be judged, so this family is not a pass`;
    }
    if (!p.waiver) continue;
    if (!p.waiver.reason) return `${fam.product}: ${p.platform} is waived with no reason. A waiver records a decision; one that does not say why is a deleted requirement wearing a waiver's shape`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.waiver.date)) return `${fam.product}: ${p.platform} is waived with ${p.waiver.date ? `a date of "${p.waiver.date}"` : 'no date'} - a waiver carries the day the decision was made, as YYYY-MM-DD, or nobody can tell a decision from an oversight`;
  }
  return null;
}

/* One family, one verdict. */
async function judge(ctx, fam) {
  /* Paged, because one page is not the repository. Measured 2026-12-16: this fleet published more than a hundred
     releases in the day since CORTEX's newest published tag, so the single page held no cortex release at all and
     the check answered "no release matches any declared tag pattern - the declaration and the repository
     disagree" about a repository that held cortex-desktop-v5.87.4 and v5.87.4-r51, both published. A read that
     cannot see a product must not report the product as absent from the repository. The walk stops as soon as it
     has a match plus one more page (sibling tags of one version sit next to each other), and five pages is the
     bound so a product with nothing published cannot turn this into a crawl. */
  /* NEWEST FIRST, AND ONLY AS FAR AS THE NEWEST FAMILY NEEDS.
     This read used to walk to the end of the repository - forty pages of a hundred - and refuse the whole
     product if it could not reach the last page. On 2026-12-24 that is exactly what it did: LUCID's release
     list is longer than four thousand, the fortieth page was full, and the check answered "the newest version
     cannot be named from a truncated history" about a repository whose newest version was on the FIRST page.
     The API answers newest first, and everything this check judges - the newest published version, the
     releases that make up its family, and whether a draft is newer than it - sits at the top of the list.
     So the walk stops as soon as it has read a page that holds none of the newest version: the family cannot
     extend past that page, because a release created later is read earlier. The oldest releases are never
     needed to name the newest one, and paging to them was the wrong shape whatever the page limit was -
     raising the limit would only move the wall. */
  const fault = declarationFault(fam);
  if (fault) return { product: fam.product, verdict: 'red', line: fault };
  const platforms = platformsOf(fam);
  const releases = [];
  let readAny = false;
  let pagesRead = 0;
  let familyReadPast = false;
  let newestPublished = null;
  const PAGE_CAP = 40;
  // pagination-cap-ok: the walk ends when a page holds none of the newest version, or on a short page; the cap only stops a host that always answers a full page, and reaching it is reported as could-not-run naming the pages read
  for (let page = 1; page <= PAGE_CAP; page += 1) {
    const url = `https://api.github.com/repos/${fam.repo}/releases?per_page=100&page=${page}`;
    const r = await ctx.http(url, { Authorization: `Bearer ${ctx.token}`, Accept: 'application/vnd.github+json' });
    if (!r.ok) {
      if (!readAny) return { product: fam.product, verdict: 'could-not-run', line: `${fam.product}: could not read ${fam.repo} (${r.status || 'no answer'}) - this family is unmeasured, not complete` };
      break;
    }
    readAny = true;
    pagesRead = page;
    const batch = Array.isArray(r.body) ? r.body : [];
    releases.push(...batch);
    /* THE NEWEST PUBLISHED VERSION IS THE FIRST PUBLISHED MATCH IN THE LIST, because the list is newest first. */
    if (!newestPublished) {
      for (const rel of batch) {
        if (rel.draft === true) continue;
        const v = versionOf(rel.tag_name || '', fam.tags);
        if (v) { newestPublished = v; break; }
      }
    }
    /* A PAGE WITH NONE OF IT ENDS THE FAMILY. Sibling tags of one version are created within hours of each
       other, so a release created later - and therefore read earlier - is the only way the family could still
       be growing, and it cannot be on a later page. */
    if (newestPublished) {
      const familyHere = batch.some((rel) => rel.draft !== true && versionOf(rel.tag_name || '', fam.tags) === newestPublished);
      if (!familyHere) { familyReadPast = true; break; }
    }
    if (batch.length < 100) { familyReadPast = true; break; }
  }
  /* THE CAP, AND ONLY THE CAP, IS A REFUSAL HERE. A list that ended on its own was READ: if it holds no
     published match, the sentence about drafts below is the right one and it names the draft; refusing above it
     would throw that away and say only "no published release was seen". */
  if (!familyReadPast) {
    return { product: fam.product, verdict: 'could-not-run', line: `${fam.product}: ${pagesRead} page(s) of 100 releases read newest-first and the newest family still had releases on the last page read (${newestPublished ? `the newest published version is ${newestPublished}` : 'no published release matching any declared tag pattern was seen yet'}), so this family is unmeasured, not complete` };
  }
  const published = releases.filter((rel) => rel.draft !== true);
  const versions = [];
  for (const rel of published) {
    const v = versionOf(rel.tag_name || '', fam.tags);
    if (v) versions.push(v);
  }
  /* The newest version anyone can download, and separately the newest one that exists only as a draft. */
  const draftVersions = [];
  for (const rel of releases) {
    if (rel.draft !== true) continue;
    const v = versionOf(rel.tag_name || '', fam.tags);
    if (v) draftVersions.push(v);
  }
  const newestDraft = draftVersions.length ? draftVersions.sort(cmp).pop() : null;
  const draftTags = newestDraft ? releases.filter((rel) => rel.draft === true && versionOf(rel.tag_name || '', fam.tags) === newestDraft).map((rel) => rel.tag_name).sort().join(' + ') : '';
  if (!versions.length) {
    const tail = newestDraft ? ` (${newestDraft} exists only as a draft: ${draftTags})` : '';
    return { product: fam.product, verdict: 'could-not-run', line: `${fam.product}: no published release in ${fam.repo} matches any declared tag pattern (${fam.tags.join(', ')})${tail} - nothing is served, so there is no published family to judge` };
  }
  const newest = versions.sort(cmp).pop();
  const family = published.filter((rel) => versionOf(rel.tag_name || '', fam.tags) === newest);
  const draftNote = newestDraft && cmp(newestDraft, newest) > 0 ? `; the newer ${newestDraft} is a draft (${draftTags}) and is not judged until it publishes` : '';
  const names = new Set();
  for (const rel of family) for (const a of rel.assets || []) names.add(a.name);
  const declaredBy = new Map();
  for (const rel of family) for (const platform of declaredMissing(rel)) if (!declaredBy.has(platform)) declaredBy.set(platform, rel.tag_name || '');
  const missing = [];
  const accounted = [];
  const waivedAbsent = [];
  const waivedPresent = [];
  for (const p of platforms) {
    for (const pat of p.patterns) {
      const want = pat.replace('{v}', newest);
      const present = [...names].some((n) => nameMatches(want, n));
      if (present) {
        /* A waiver is not a reason to stop looking. If the file it waives is on the release, the waiver is
           unnecessary and the line says so - that is how a decision made once stops outliving its reason. */
        if (p.waiver) waivedPresent.push({ platform: p.platform, asset: want });
        continue;
      }
      if (p.waiver) { waivedAbsent.push({ platform: p.platform, asset: want }); continue; }
      if (declaredBy.has(p.platform)) accounted.push({ platform: p.platform, asset: want, tag: declaredBy.get(p.platform) });
      else missing.push({ platform: p.platform, asset: want });
    }
  }
  const tags = family.map((f) => f.tag_name).sort().join(' + ');
  const said = accounted.length ? `; declared missing by the release itself: ${accounted.map((a) => `${a.platform} (${a.asset}, ${a.tag})`).join('; ')}` : '';
  const waivedSaid = waivedAbsent.map((w) => {
    const p = platforms.find((x) => x.platform === w.platform);
    return `${w.platform} (${w.asset}) waived ${p.waiver.date}${p.waiver.by ? ` by ${p.waiver.by}` : ''}: ${p.waiver.reason}`;
  }).join('; ');
  const waived = waivedSaid ? `; waived by the declaration: ${waivedSaid}` : '';
  const stale = waivedPresent.length ? `; the waiver on ${waivedPresent.map((w) => `${w.platform} (${w.asset})`).join('; ')} is unnecessary - the family carries it, so the waiver can come out` : '';
  if (missing.length) {
    const listed = missing.map((m) => `${m.platform}: ${m.asset}`).join('; ');
    return { product: fam.product, verdict: 'red', line: `${fam.product} ${newest} is short its family - missing ${listed} (family: ${tags}; ${names.size} asset(s) present)${said}${waived}${draftNote}` };
  }
  const complete = accounted.length || waivedAbsent.length ? `is complete for what it declares - ${Object.keys(fam.assets).join(', ')} all present, declared missing, or waived across ${tags} (${names.size} asset(s) counted)` : `is complete: ${Object.keys(fam.assets).join(', ')} all present across ${tags} (${names.size} asset(s) counted)`;
  return { product: fam.product, verdict: 'pass', line: `${fam.product} ${newest} ${complete}${said}${waived}${stale}${draftNote}` };
}

/* ---------- self-test: every verdict, from planted facts, no network ---------- */
function selfTest() {
  const fams = [
    { product: 'COMPLETE', repo: 'o/r', tags: ['p-v{v}'], assets: { linux: ['p-{v}.AppImage'] } },
    { product: 'SPLIT', repo: 'o/r', tags: ['p-v{v}', 'p-mac-v{v}'], assets: { linux: ['p-{v}.AppImage'], mac: ['p-{v}.dmg'] } },
    { product: 'SHORT', repo: 'o/r', tags: ['f-v{v}'], assets: { apk: ['*.apk'], mac: ['*.dmg'] } },
    { product: 'UNREADABLE', repo: 'gone/r', tags: ['x-v{v}'], assets: { apk: ['*.apk'] } },
    /* FERRY's shape: the APK is published under its own tag by its own workflow, so a family built from the
       desktop tag alone could never see it. Declared here as two tags, present here as two releases. */
    { product: 'ANDROIDSPLIT', repo: 'split/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: { apk: ['*.apk'], linux: ['f-{v}.AppImage'] } },
    /* The other direction, and the one that must never go quiet: the same declaration, and the APK really is
       not there. A family that cannot be short is not a check. */
    { product: 'ANDROIDGONE', repo: 'goneapk/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: { apk: ['*.apk'], linux: ['f-{v}.AppImage'] } },
    /* LUCID's shape: the release carries its own platform-set block and says mac is missing, with the files it
       looked for. It has accounted for the gap, so the gap is not a red. */
    { product: 'DECLARED', repo: 'decl/r', tags: ['l-v{v}'], assets: { linux: ['l-{v}.AppImage'], mac: ['l-{v}.dmg'] } },
    /* A body that opens the block and never closes it accounts for nothing - otherwise a half-written release
       would silence a real gap. */
    { product: 'HALFBLOCK', repo: 'half/r', tags: ['l-v{v}'], assets: { linux: ['l-{v}.AppImage'], mac: ['l-{v}.dmg'] } },
    /* A declaration never overrides a file: the body says mac is missing and the dmg is on the release anyway. */
    { product: 'DECLAREDBUTPRESENT', repo: 'declpresent/r', tags: ['l-v{v}'], assets: { linux: ['l-{v}.AppImage'], mac: ['l-{v}.dmg'] } },
    /* LUCID's shape on 2026-12-23: the published family is complete, and the newest version is a draft mid-cut
       with its mac legs not uploaded yet. A draft is not judged, and the line says it exists. */
    { product: 'DRAFTNEWEST', repo: 'draftnewest/r', tags: ['l-v{v}'], assets: { linux: ['l-{v}.AppImage'], mac: ['l-{v}.dmg'] } },
    /* The other end of the same rule: nothing is published at all. That is not a pass and not a red - it is
       nothing served yet, and the line has to say which draft is the reason. */
    { product: 'DRAFTRONLY', repo: 'draftonly/r', tags: ['l-v{v}'], assets: { linux: ['l-{v}.AppImage'] } },
    /* FERRY's shape on 2026-12-30: the apk is there, mac is declared AND waived with a reason and a date. This
       must be a pass, and the line must carry the waiver so the debt is visible in the output as well as in the
       file. A gate that can only be made green by deleting the requirement teaches people to delete it. */
    { product: 'WAIVED', repo: 'waived/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: {
      apk: ['*.apk'],
      mac: { assets: ['*.dmg'], waived: { reason: 'macOS is a bonus, not part of the minimum: FERRY ships Windows, Android and Linux', date: '2026-12-30' } }
    } },
    /* The waiver with no reason, the waiver with no date, and the waiver that drops the asset list. All three are
       refusals: the first two are an oversight wearing a decision's clothes, and the third is a deletion. */
    { product: 'WAIVEDNOREASON', repo: 'waivednoreason/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: {
      apk: ['*.apk'], mac: { assets: ['*.dmg'], waived: { date: '2026-12-30' } }
    } },
    { product: 'WAIVEDNODATE', repo: 'waivednodate/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: {
      apk: ['*.apk'], mac: { assets: ['*.dmg'], waived: { reason: 'we do not build it' } }
    } },
    { product: 'WAIVERNOLIST', repo: 'waivernolist/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: {
      apk: ['*.apk'], mac: { waived: { reason: 'we do not build it', date: '2026-12-30' } }
    } },
    /* A waiver whose asset turns up is not a red and not a pass to be proud of: it is a waiver that can come out,
       and the line has to say so or the next person never learns the platform started shipping. */
    { product: 'WAIVEDBUTPRESENT', repo: 'waivedpresent/r', tags: ['f-v{v}', 'f-android-v{v}'], assets: {
      apk: ['*.apk'], mac: { assets: ['*.dmg'], waived: { reason: 'not built yet', date: '2026-12-30' } }
    } },
    /* The family sits on page 2, behind a full page of another product's releases. */
    { product: 'PAGED', repo: 'paged/r', tags: ['pg-v{v}'], assets: { linux: ['pg-{v}.AppImage'] } },
    /* LUCID's shape on 2026-12-24: more than forty full pages of releases, and the newest family on page 1.
       This read walked to the end, could not reach it, and refused the product for a truncated history it
       never needed to name a version that was sitting at the top of the list. */
    { product: 'DEEP', repo: 'deep/r', tags: ['dp-v{v}'], assets: { linux: ['dp-{v}.AppImage'] } }
  ];
  const deepPages = [];
  const ctx = {
    token: 't',
    http: async (url) => {
      if (url.includes('gone/r')) return { ok: false, status: 404, body: null };
      /* A repository whose newest hundred releases are other products': the family this check is asked about is
         on page 2. One page cannot see it, and a check that reads one page calls it absent. */
      if (url.includes('deep/r')) {
        const page = Number((url.match(/[?&]page=(\d+)/) || [])[1] || 1);
        deepPages.push(page);
        if (page === 1) {
          return { ok: true, status: 200, body: [
            { tag_name: 'dp-v3.0.0', assets: [{ name: 'dp-3.0.0.AppImage' }] },
            ...Array.from({ length: 99 }, (_, i) => ({ tag_name: 'other-v9.9.' + i, assets: [] }))
          ] };
        }
        return { ok: true, status: 200, body: Array.from({ length: 100 }, (_, i) => ({ tag_name: 'old-v0.' + page + '.' + i, assets: [] })) };
      }
      if (url.includes('waived/r') || url.includes('waivednoreason/r') || url.includes('waivednodate/r') || url.includes('waivernolist/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'f-v0.4.0', body: '', assets: [] },
          { tag_name: 'f-android-v0.4.0', body: '', assets: [{ name: 'FERRY-0.4.0.apk' }] }
        ] };
      }
      if (url.includes('waivedpresent/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'f-v0.4.0', body: '', assets: [{ name: 'FERRY-0.4.0.dmg' }] },
          { tag_name: 'f-android-v0.4.0', body: '', assets: [{ name: 'FERRY-0.4.0.apk' }] }
        ] };
      }
      if (url.includes('paged/r')) {
        const page = Number((url.match(/[?&]page=(\d+)/) || [])[1] || 1);
        if (page === 1) return { ok: true, status: 200, body: Array.from({ length: 100 }, (_, i) => ({ tag_name: 'other-v9.9.' + i, assets: [] })) };
        return { ok: true, status: 200, body: [{ tag_name: 'pg-v2.0.0', assets: [{ name: 'pg-2.0.0.AppImage' }] }] };
      }
      if (url.includes('split/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'f-v0.2.0', body: '', assets: [{ name: 'f-0.2.0.AppImage' }] },
          { tag_name: 'f-android-v0.2.0', body: '', assets: [{ name: 'FERRY-0.2.0.apk' }] }
        ] };
      }
      if (url.includes('goneapk/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'f-v0.2.0', body: '', assets: [{ name: 'f-0.2.0.AppImage' }] }
        ] };
      }
      if (url.includes('decl/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'l-v1.0.0', assets: [{ name: 'l-1.0.0.AppImage' }], body: [
            'LUCID desktop 1.0.0.', '',
            '<!-- platform-set:start -->',
            'Platforms on this release, read from its own assets:', '',
            '- linux: l-1.0.0.AppImage',
            '- **mac: MISSING** (dmg, dmg.sha256 not on the release)', '',
            'This release is incomplete: mac. A platform marked MISSING has no file on it yet.',
            '<!-- platform-set:end -->', '' ].join('\n') }
        ] };
      }
      if (url.includes('half/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'l-v1.0.0', assets: [{ name: 'l-1.0.0.AppImage' }], body: [
            'LUCID desktop 1.0.0.', '', '<!-- platform-set:start -->', '- **mac: MISSING** (dmg not on the release)' ].join('\n') }
        ] };
      }
      if (url.includes('draftnewest/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'l-v1.0.0', draft: false, assets: [{ name: 'l-1.0.0.AppImage' }, { name: 'l-1.0.0.dmg' }] },
          { tag_name: 'l-v1.1.0', draft: true, assets: [{ name: 'l-1.1.0.AppImage' }] }
        ] };
      }
      if (url.includes('draftonly/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'l-v2.0.0', draft: true, assets: [{ name: 'l-2.0.0.AppImage' }] }
        ] };
      }
      if (url.includes('declpresent/r')) {
        return { ok: true, status: 200, body: [
          { tag_name: 'l-v1.0.0', assets: [{ name: 'l-1.0.0.AppImage' }, { name: 'l-1.0.0.dmg' }], body: [
            '<!-- platform-set:start -->', '- **mac: MISSING** (dmg not on the release)', '<!-- platform-set:end -->' ].join('\n') }
        ] };
      }
      const all = [
        { tag_name: 'p-v1.0.0', assets: [{ name: 'p-1.0.0.AppImage' }] },
        { tag_name: 'p-v1.1.0', assets: [{ name: 'p-1.1.0.AppImage' }] },
        { tag_name: 'p-mac-v1.1.0', assets: [{ name: 'p-1.1.0.dmg' }] },
        { tag_name: 'f-v0.1.13', assets: [{ name: 'ferry-0.1.13.apk' }] }
      ];
      return { ok: true, status: 200, body: all };
    }
  };
  const want = {
    COMPLETE: 'pass', SPLIT: 'pass', SHORT: 'red', UNREADABLE: 'could-not-run', PAGED: 'pass',
    ANDROIDSPLIT: 'pass', ANDROIDGONE: 'red', DECLARED: 'pass', HALFBLOCK: 'red', DECLAREDBUTPRESENT: 'pass',
    DRAFTNEWEST: 'pass', DRAFTRONLY: 'could-not-run', DEEP: 'pass',
    WAIVED: 'pass', WAIVEDNOREASON: 'red', WAIVEDNODATE: 'red', WAIVERNOLIST: 'red', WAIVEDBUTPRESENT: 'pass'
  };
  return { fams, ctx, want, deepPages };
}

async function main() {
  if (has('self-test')) {
    const { fams, ctx, want, deepPages } = selfTest();
    let bad = 0;
    for (const f of fams) {
      const v = await judge(ctx, f);
      const ok = v.verdict === want[f.product];
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${f.product}: ${v.verdict} (wanted ${want[f.product]}) - ${v.line}`);
    }
    /* The property that matters most: the declared set, not the release, decides. A family holding extra assets
       must still be judged against the declaration. */
    const shortLine = (await judge(ctx, fams.find((f) => f.product === 'SHORT'))).line;
    if (!/mac: \*\.dmg/.test(shortLine)) { bad++; console.log('FAIL: the short family did not name the platform and the asset'); }
    /* The two halves of the new rule, stated as properties rather than as exit codes. A real gap must be named as
       a gap even when the declaration exists, and a declared gap must be named as declared rather than dropped. */
    const goneLine = (await judge(ctx, fams.find((f) => f.product === 'ANDROIDGONE'))).line;
    if (!/missing apk: \*\.apk/.test(goneLine)) { bad++; console.log('FAIL: an absent apk was not named as missing'); }
    if (/declared missing/.test(goneLine)) { bad++; console.log('FAIL: an absent apk was excused by a declaration that does not exist'); }
    const declLine = (await judge(ctx, fams.find((f) => f.product === 'DECLARED'))).line;
    if (!/declared missing by the release itself: mac/.test(declLine)) { bad++; console.log('FAIL: a release that declares mac missing did not have it named as declared'); }
    if (/missing mac:/.test(declLine)) { bad++; console.log('FAIL: a declared gap was still reported as a plain gap'); }
    /* A draft is not judged, and it is not silent either: the published family is the verdict, and the draft is
       named in the same line so a product that stops publishing cannot hide behind "mid-cut". */
    const draftLine = (await judge(ctx, fams.find((f) => f.product === 'DRAFTNEWEST'))).line;
    if (!/is a draft/.test(draftLine)) { bad++; console.log('FAIL: a newer draft was not named in the line'); }
    if (!/DRAFTNEWEST 1\.0\.0 is complete/.test(draftLine)) { bad++; console.log('FAIL: the published family was not the verdict when a newer draft existed'); }
    /* A LONG LIST IS NOT A REASON TO REFUSE, AND IT IS NOT A REASON TO CRAWL EITHER. The repository here holds
       more than forty full pages; the family is on page 1, so the read must stop after the page that proves the
       family is not still growing - two pages - and never walk to the end. */
    if (deepPages.length === 0) { bad++; console.log('FAIL: the long-list case was never read at all'); }
    else if (Math.max(...deepPages) > 2) { bad++; console.log(`FAIL: a family on page 1 was read to page ${Math.max(...deepPages)}, so the walk still crawls the history`); }
    const onlyLine = (await judge(ctx, fams.find((f) => f.product === 'DRAFTRONLY')));
    if (onlyLine.verdict === 'pass') { bad++; console.log('FAIL: a product with nothing published came back as a pass'); }
    if (!/exists only as a draft/.test(onlyLine.line)) { bad++; console.log('FAIL: a product with nothing published did not say which draft it has'); }
    /* THE WAIVER, PROVED IN BOTH DIRECTIONS. It must make a deliberately-absent platform green, it must be
       visible in the line rather than silent, and it must never be a way to write a decision that does not say
       why or when. A waiver that hides the debt is worse than the red it replaced. */
    const waivedLine = (await judge(ctx, fams.find((f) => f.product === 'WAIVED'))).line;
    if (!/waived 2026-12-30/.test(waivedLine)) { bad++; console.log('FAIL: a waived platform was not named with its date'); }
    if (!/macOS is a bonus/.test(waivedLine)) { bad++; console.log('FAIL: a waived platform did not carry its reason into the line'); }
    if (/missing mac:/.test(waivedLine)) { bad++; console.log('FAIL: a waived platform was still reported as a plain gap'); }
    const noReason = (await judge(ctx, fams.find((f) => f.product === 'WAIVEDNOREASON'))).line;
    if (!/no reason/.test(noReason)) { bad++; console.log('FAIL: a waiver with no reason was not refused by name'); }
    const noDate = (await judge(ctx, fams.find((f) => f.product === 'WAIVEDNODATE'))).line;
    if (!/carries the day the decision was made/.test(noDate)) { bad++; console.log('FAIL: a waiver with no date was not refused by name'); }
    const noList = (await judge(ctx, fams.find((f) => f.product === 'WAIVERNOLIST'))).line;
    if (!/neither a list of asset names/.test(noList)) { bad++; console.log('FAIL: a waiver that dropped the asset list was not refused - that is a deleted requirement'); }
    const staleWaiver = (await judge(ctx, fams.find((f) => f.product === 'WAIVEDBUTPRESENT'))).line;
    if (!/waiver can come out/.test(staleWaiver)) { bad++; console.log('FAIL: a waiver whose asset is present did not say the waiver can come out'); }
    console.log(bad ? `FAIL: ${bad} planted case(s) did not come back as expected` : 'ok: every planted case came back as expected');
    process.exit(bad ? 1 : 0);
  }

  const declared = JSON.parse(fs.readFileSync(DECLARED, 'utf8'));
  let list = declared.families || [];
  if (ONLY) list = list.filter((f) => f.product === ONLY);
  if (!list.length) { console.log(`FAIL: --product ${ONLY} names no family in ${DECLARED}`); process.exit(1); }
  if (!TOKEN) { console.log('COULD-NOT-RUN: this run holds no GITHUB_TOKEN, so no release list can be read - no family is a pass'); process.exit(3); }

  const verdicts = [];
  for (const fam of list) verdicts.push(await judge({ token: TOKEN, http }, fam));
  for (const v of verdicts) console.log(`${v.verdict === 'pass' ? 'PASS' : v.verdict === 'red' ? 'FAIL' : 'COULD-NOT-RUN'}: ${v.line}`);
  const red = verdicts.filter((v) => v.verdict === 'red').length;
  const cnr = verdicts.filter((v) => v.verdict === 'could-not-run').length;
  console.log(`\n${verdicts.length - red - cnr} complete, ${red} short, ${cnr} could not be read`);
  if (red) process.exit(1);
  if (cnr) process.exit(3);
  process.exit(0);
}

main().catch((e) => { console.log(`COULD-NOT-RUN: the check failed before it could judge a family: ${e && e.message || e}`); process.exit(3); });
