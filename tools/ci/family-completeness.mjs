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

/* One family, one verdict. */
async function judge(ctx, fam) {
  /* Paged, because one page is not the repository. Measured 2026-12-16: this fleet published more than a hundred
     releases in the day since CORTEX's newest published tag, so the single page held no cortex release at all and
     the check answered "no release matches any declared tag pattern - the declaration and the repository
     disagree" about a repository that held cortex-desktop-v5.87.4 and v5.87.4-r51, both published. A read that
     cannot see a product must not report the product as absent from the repository. The walk stops as soon as it
     has a match plus one more page (sibling tags of one version sit next to each other), and five pages is the
     bound so a product with nothing published cannot turn this into a crawl. */
  const releases = [];
  let matched = false;
  let readAny = false;
  for (let page = 1; page <= 5; page += 1) {
    const url = `https://api.github.com/repos/${fam.repo}/releases?per_page=100&page=${page}`;
    const r = await ctx.http(url, { Authorization: `Bearer ${ctx.token}`, Accept: 'application/vnd.github+json' });
    if (!r.ok) {
      if (!readAny) return { product: fam.product, verdict: 'could-not-run', line: `${fam.product}: could not read ${fam.repo} (${r.status || 'no answer'}) - this family is unmeasured, not complete` };
      break;
    }
    readAny = true;
    const batch = Array.isArray(r.body) ? r.body : [];
    releases.push(...batch);
    const foundHere = batch.some((rel) => versionOf(rel.tag_name || '', fam.tags));
    if (foundHere && matched) break;
    if (foundHere) matched = true;
    if (batch.length < 100) break;
  }
  const versions = [];
  for (const rel of releases) {
    const v = versionOf(rel.tag_name || '', fam.tags);
    if (v) versions.push(v);
  }
  if (!versions.length) return { product: fam.product, verdict: 'could-not-run', line: `${fam.product}: no release in ${fam.repo} matches any declared tag pattern (${fam.tags.join(', ')}) - the declaration and the repository disagree` };
  const newest = versions.sort(cmp).pop();
  const family = releases.filter((rel) => versionOf(rel.tag_name || '', fam.tags) === newest);
  const names = new Set();
  for (const rel of family) for (const a of rel.assets || []) names.add(a.name);
  const declaredBy = new Map();
  for (const rel of family) for (const platform of declaredMissing(rel)) if (!declaredBy.has(platform)) declaredBy.set(platform, rel.tag_name || '');
  const missing = [];
  const accounted = [];
  for (const [platform, patterns] of Object.entries(fam.assets)) {
    for (const pat of patterns) {
      const want = pat.replace('{v}', newest);
      if ([...names].some((n) => nameMatches(want, n))) continue;
      if (declaredBy.has(platform)) accounted.push({ platform, asset: want, tag: declaredBy.get(platform) });
      else missing.push({ platform, asset: want });
    }
  }
  const tags = family.map((f) => f.tag_name).sort().join(' + ');
  const said = accounted.length ? `; declared missing by the release itself: ${accounted.map((a) => `${a.platform} (${a.asset}, ${a.tag})`).join('; ')}` : '';
  if (missing.length) {
    const listed = missing.map((m) => `${m.platform}: ${m.asset}`).join('; ');
    return { product: fam.product, verdict: 'red', line: `${fam.product} ${newest} is short its family - missing ${listed} (family: ${tags}; ${names.size} asset(s) present)${said}` };
  }
  const complete = accounted.length ? `is complete for what it declares - ${Object.keys(fam.assets).join(', ')} all present or declared missing across ${tags} (${names.size} asset(s) counted)` : `is complete: ${Object.keys(fam.assets).join(', ')} all present across ${tags} (${names.size} asset(s) counted)`;
  return { product: fam.product, verdict: 'pass', line: `${fam.product} ${newest} ${complete}${said}` };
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
    /* The family sits on page 2, behind a full page of another product's releases. */
    { product: 'PAGED', repo: 'paged/r', tags: ['pg-v{v}'], assets: { linux: ['pg-{v}.AppImage'] } }
  ];
  const ctx = {
    token: 't',
    http: async (url) => {
      if (url.includes('gone/r')) return { ok: false, status: 404, body: null };
      /* A repository whose newest hundred releases are other products': the family this check is asked about is
         on page 2. One page cannot see it, and a check that reads one page calls it absent. */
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
    ANDROIDSPLIT: 'pass', ANDROIDGONE: 'red', DECLARED: 'pass', HALFBLOCK: 'red', DECLAREDBUTPRESENT: 'pass'
  };
  return { fams, ctx, want };
}

async function main() {
  if (has('self-test')) {
    const { fams, ctx, want } = selfTest();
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
