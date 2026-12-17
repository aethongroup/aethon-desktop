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
 * version across several releases while FERRY ships one tag. Only the newest family per product is judged;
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
  const missing = [];
  for (const [platform, patterns] of Object.entries(fam.assets)) {
    for (const pat of patterns) {
      const want = pat.replace('{v}', newest);
      if (![...names].some((n) => nameMatches(want, n))) missing.push({ platform, asset: want });
    }
  }
  const tags = family.map((f) => f.tag_name).sort().join(' + ');
  if (missing.length) {
    const listed = missing.map((m) => `${m.platform}: ${m.asset}`).join('; ');
    return { product: fam.product, verdict: 'red', line: `${fam.product} ${newest} is short its family - missing ${listed} (family: ${tags}; ${names.size} asset(s) present)` };
  }
  return { product: fam.product, verdict: 'pass', line: `${fam.product} ${newest} is complete: ${Object.keys(fam.assets).join(', ')} all present across ${tags} (${names.size} asset(s) counted)` };
}

/* ---------- self-test: every verdict, from planted facts, no network ---------- */
function selfTest() {
  const fams = [
    { product: 'COMPLETE', repo: 'o/r', tags: ['p-v{v}'], assets: { linux: ['p-{v}.AppImage'] } },
    { product: 'SPLIT', repo: 'o/r', tags: ['p-v{v}', 'p-mac-v{v}'], assets: { linux: ['p-{v}.AppImage'], mac: ['p-{v}.dmg'] } },
    { product: 'SHORT', repo: 'o/r', tags: ['f-v{v}'], assets: { apk: ['*.apk'], mac: ['*.dmg'] } },
    { product: 'UNREADABLE', repo: 'gone/r', tags: ['x-v{v}'], assets: { apk: ['*.apk'] } },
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
      const all = [
        { tag_name: 'p-v1.0.0', assets: [{ name: 'p-1.0.0.AppImage' }] },
        { tag_name: 'p-v1.1.0', assets: [{ name: 'p-1.1.0.AppImage' }] },
        { tag_name: 'p-mac-v1.1.0', assets: [{ name: 'p-1.1.0.dmg' }] },
        { tag_name: 'f-v0.1.13', assets: [{ name: 'ferry-0.1.13.apk' }] }
      ];
      return { ok: true, status: 200, body: all };
    }
  };
  const want = { COMPLETE: 'pass', SPLIT: 'pass', SHORT: 'red', UNREADABLE: 'could-not-run', PAGED: 'pass' };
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
