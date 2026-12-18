#!/usr/bin/env node
// Does one product wear one version across every platform it ships?
//
// The install map found IDENT at 2.2.23 on Android, 2.2.16 on macOS and 2.2.13 on Windows and
// Linux, and LUCID at 1.9.70 on Android with everything else at 1.9.48. Each button was honest
// about its own platform and the product was three versions at once, which is what a person
// comparing a phone and a laptop sees. This reads the releases the download worker reads and
// says, per product, what each platform's newest published build actually is.
//
// It was written on 2026-12-11 and then wired to nothing, so on 2026-12-11 the same page showed
// IDENT at 2.2.13 / 2.2.16 / 2.2.29 and no run anywhere compared them. It is called from the feed
// generator now (derive-downloads.mjs), which already holds every release in both repos, so the
// answer costs no extra request and lands in the feed's own metadata instead of in a log.
//
// The authoritative answer is the feed's own `version_parity`, written by derive-downloads from the rows it
// serves (parityFromRows). This command reads the releases directly and resolves families itself, so where the
// router falls back across families the two can differ - prism's macOS image is served from the desk tag, so
// the feed agrees on 1.0.122 while this reads prism-mac-v at 1.0.68. The feed is what a person sees; this is a
// second opinion for someone looking at releases.
//
// Usage: GH_TOKEN=... node tools/release/version-parity.mjs [--product ident] [--json] [--self-test]
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };

/* The router's own declarations, for the two facts this file must not keep a second copy of: which repository a
   product releases from, and whether it is a product at all. tools/release/router-families.json is written from
   the router by router-families.mjs and compared back to it in its own step. */
const ROUTER_RAW = (() => {
  try { return JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'router-families.json'), 'utf8')).raw || {}; }
  catch { return {}; }
})();
const repoFor = (product) => (ROUTER_RAW[product] && ROUTER_RAW[product].repo) || null;

/* A candidate release belongs to the product when its tag or one of its assets names it. Redline's family is
   the prefix "v", which matches any tag beginning with v - and aethon-desktop carries a real v1.8.5 whose assets
   are Sentrix-Android.apk and friends. Comparing version numbers alone read that as REDLINE 1.8.5 and beat the
   real 0.8.43. The name is the ownership test; the version is only a tie-break among a product's own releases. */
function belongsTo(product, release) {
  const needle = product.replace(/[-_]/g, '').toLowerCase();
  const label = String(product).toLowerCase();
  const names = [String(release.tag_name || '')].concat((release.assets || []).map((a) => String(a.name || '')));
  return names.some((n) => {
    const flat = n.replace(/[-_\s]/g, '').toLowerCase();
    return flat.includes(needle) || flat.includes(label);
  });
}

// The same tag families the download worker resolves, so this measures what people are served
// rather than a second opinion about it. `eon.mac` was ['eon-mac-v'] and that was wrong: the
// router serves EON's macOS image from the desktop tag (the router's own comment says so), so the
// old table measured a family that stopped carrying the product and reported mac at 1.11.8 while
// the feed served 1.12.14. derive-downloads --self-test now compares this table against the
// router's, platform by platform, so the same staleness cannot come back unnoticed.
export const PRODUCTS = {
  // mac is the router's answer, not the -mac- family alone: prefixesFor('mac') returns p.mac.concat(p.desk),
  // because the pipelines put the dmgs in the desktop release. A table that lists only the -mac- family
  // reads a build two releases old and calls it drift - that was eon at 1.11.8 and prism at 1.0.68 while
  // the feed served 1.12.17 and 1.0.122.
  forge: { desk: ['forge-desktop-v'], mac: ['forge-mac-v', 'forge-desktop-v'], android: ['forge-android-v', 'forge-v'], web: ['forge-web-v'] },
  eon: { desk: ['eon-desktop-v'], mac: ['eon-mac-v', 'eon-desktop-v'], android: ['eon-android-v'], web: ['eon-web-v'] },
  // lucid-desktop-mac-v joins the mac list here in the same push that added it to the router: the feed's
  // mac row was resolving from it while parity did not know the family, so the parity self-test refused
  // the generation and the download page could not deploy. Deriving this table from the router's own
  // PRODUCTS is the real fix and is parked; this line is what unblocks the page tonight.
  lucid: { desk: ['lucid-desktop-v'], mac: ['lucid-mac-v', 'lucid-desktop-mac-v', 'lucid-desktop-v'], android: ['lucid-android-v'], web: ['lucid-web-v'] },
  ident: { desk: ['ident-v', 'sentrix-v'], mac: ['ident-mac-v', 'sentrix-mac-v', 'ident-v', 'sentrix-v'], android: ['ident-android-v', 'sentrix-android-v'], web: ['ident-web-v', 'sentrix-web-v'] },
  prism: { desk: ['prism-v', 'prism-desktop-v'], mac: ['prism-mac-v', 'prism-v', 'prism-desktop-v'], android: ['prism-android-v'], web: ['prism-web-v'] },
  // omniverse-desktop-v is here because the router declares it retired for cortex/desk and cortex/mac
  // (RETIRED_PREFIXES in tools/release/datum-dl-worker/retired-prefixes.mjs, which is tooling data and not part of the shipped script). On 2026-12-14 this prefix was added to parity alone, the two
  // tables then disagreed, and it was reverted; now both read one declaration, and the generator refuses
  // a generation where they differ. Without it a cut under the real retired prefix (omniverse-desktop-v,
  // v3.1.1 on 30 November) was invisible: it read as a lag that never heals.
  cortex: { desk: ['cortex-desktop-v', 'omniverse-v', 'omniverse-desktop-v'], mac: ['cortex-desktop-v', 'omniverse-v', 'omniverse-desktop-v'], android: ['cortex-android-v'], web: null },
  almahdy: { android: ['almahdy-android-v'] },
  // The hub, claimed in the router on 2026-12-16 so its Linux and Windows packages could be served. It is here
  // for the same reason every other product is: a product nobody enumerates cannot be reported behind, and the
  // parity self-test compares this table to the router's families on every run. android joins it in the same
  // push that added it to the router: hub-v1.1.0 carries DATUM-1.1.0.apk on the desktop tag, so the same
  // family answers the android route and this row has to measure that family rather than omit it.
  hub: { desk: ['hub-v'], mac: ['hub-v'], android: ['hub-v'] },
  // Four products had releases and no row here, so they were absent from parity rather than lagging in
  // it - the quieter fault, because a product nobody enumerates cannot be reported behind. Each family
  // below is taken from the workflow that creates the tag (nur-desktop.yml, alhayat-desktop.yml, and the
  // router's own table for ferry), not from a release list.
  nur: { desk: ['nur-desktop-v'], mac: ['nur-desktop-v'], android: ['nur-android-v'] },
  alhayat: { desk: ['alhayat-desktop-v'], mac: ['alhayat-desktop-v'], android: ['alhayat-android-v'] },
  // FERRY is hidden from the site by the owner's rule and its versions are content hashes, so a cut is
  // unparsed rather than guessed - which is the honest answer for a family whose tags carry no order.
  ferry: { desk: ['ferry-v'], mac: null, android: ['ferry-android-v', 'ferry-v'] },
  orion: { android: ['orion-android-v'], desk: ['orion-desktop-v'] },
  // REDLINE releases from aethongroup/redline-downloads with bare "v" tags. It is measured against that
  // repository - a product is read from where it releases - and the "v" prefix is safe only because a
  // candidate release has to name the product before it counts (belongsTo): aethon-desktop carries a real
  // v1.8.5 whose assets are Sentrix builds, and a version comparison alone read it as REDLINE 1.8.5.
  // REDLINE moved off the bare "v" on 2026-12-18: the family now names the kind, and "v" stays listed
  // while the seven v0.8.* releases are still the newest anything can serve. This table is compared
  // against the router's own PRODUCTS by derive-downloads --self-test, so it has to move in the same push
  // as the router - it did not, and the page generation refused on redline/desk, redline/mac and
  // redline/android until it did.
  redline: { desk: ['redline-desktop-v', 'v'], mac: ['redline-mac-v', 'v', 'redline-desktop-v'], android: ['redline-android-v', 'v'] },
};

/* What this table does not read, and why, in one place so the gap is named rather than implied:
   - redline: it releases from aethongroup/redline-downloads, and this file is handed one repository's
     release list, so its rows cannot be measured here at all.
   - ident-android-store-v*: deliberately outside the family. Its in-app updater is compiled off
     (AppGallery review guidelines 3.9), so a store build offered as an update would hand out a download
     that can never install.
   - stash, orion-sim, cortex-full: reachable and unadvertised routes, not products on a parity row. */

const fits = (name, plat) => {
  if (/\.sha256$|\.txt$|\.json$|\.yml$|\.blockmap$/i.test(name)) return false;
  if (plat === 'android') return /\.apk$/i.test(name);
  if (plat === 'web') return /\.zip$/i.test(name);
  if (plat === 'mac') return /\.dmg$/i.test(name);
  if (plat === 'desk') return /\.exe$|\.deb$|\.AppImage$/i.test(name);
  return false;
};
const verOf = (tag, prefixes) => {
  for (const p of prefixes) {
    if (tag.startsWith(p)) {
      const m = tag.slice(p.length).match(/\d+(?:\.\d+)*/);
      if (m) return m[0];
    }
  }
  return null;
};
const cmp = (a, b) => {
  const A = a.split('.').map(Number), B = b.split('.').map(Number);
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const d = (A[i] || 0) - (B[i] || 0);
    if (d) return d;
  }
  return 0;
};

/* The answer, from a release list the caller already has. Pure on purpose: the feed generator passes
   the releases it fetched for the feed itself, so this can never be measuring a different list, and
   the same function answers the command line. */
/* A rename is finished when a cut lands under the new prefix - and until it does, both families resolve,
   which is right for installs already in the field and is also what lets a lane keep cutting under the old
   name while every check stays green. On 11 December the mac lane cut sentrix-mac-v2.2.16 and the router
   answered from ident-mac-v*, and this file accepted both, so the half-finished rename was invisible.
   So: the newest release for a renamed platform must use the CURRENT prefix, and the retired one is
   tolerated only at or below the version that finished the rename (or forever, when doneAt is null because
   the rename has not finished yet - those are the ones this rule is here to force). */
export const RENAMES = [
  { product: 'ident', plat: 'mac', current: 'ident-mac-v', retired: 'sentrix-mac-v', doneAt: '2.2.31' },
  { product: 'ident', plat: 'desk', current: 'ident-v', retired: 'sentrix-v', doneAt: '2.2.31' },
  { product: 'ident', plat: 'android', current: 'ident-android-v', retired: 'sentrix-android-v', doneAt: null },
  // CORTEX was OMNIVERSE. doneAt is null because the version that finished this rename is not recorded
  // anywhere: null means a newest release cut under the retired prefix is a finding, which is the honest
  // reading of "nobody wrote down when the rename completed". Filling it in is a one-line change once
  // someone knows the version, and it should be filled in rather than guessed.
  { product: 'cortex', plat: 'desk', current: 'cortex-desktop-v', retired: 'omniverse-desktop-v', doneAt: null },
  { product: 'cortex', plat: 'mac', current: 'cortex-desktop-v', retired: 'omniverse-desktop-v', doneAt: null },
];

export function renameFindings(releases, renames = RENAMES, products = PRODUCTS) {
  const out = [];
  for (const rn of renames) {
    const prefixes = (products[rn.product] || {})[rn.plat];
    if (!prefixes) continue;
    let best = null;
    for (const r of releases) {
      if (r.draft) continue;
      const v = verOf(r.tag_name, prefixes);
      if (!v) continue;
      if (!(r.assets || []).some((a) => fits(a.name, rn.plat))) continue;
      if (!best || cmp(v, best.v) > 0) best = { v, tag: r.tag_name };
    }
    if (!best || !best.tag.startsWith(rn.retired)) continue;
    if (rn.doneAt && cmp(best.v, rn.doneAt) <= 0) continue; // inside the migration window
    out.push(`${rn.product}/${rn.plat}: the newest release is ${best.tag}, which uses the retired prefix ${rn.retired}` +
      (rn.doneAt ? `, after ${rn.current}${rn.doneAt} had already been cut` : '') +
      ' - a lane is still cutting under the old name, and every other check passes because both families resolve');
  }
  return out;
}

export function parityReport(releases, products = PRODUCTS, only = null) {
  const rows = [];
  const problems = [];
  let checked = 0;
  // `releases` is one repository's list, or { byRepo: {repo: [...]}, fallback: [...] }. A product that
  // releases from another repository is measured against that repository: reading it out of aethon-desktop
  // measured nothing, which is what let a Sentrix tag be read as REDLINE's newest build.
  const listFor = (product) => {
    if (Array.isArray(releases)) return releases;
    const repo = repoFor(product);
    const byRepo = (releases && releases.byRepo) || {};
    if (repo && byRepo[repo]) return byRepo[repo];
    return (releases && releases.fallback) || [];
  };
  for (const [product, fams] of Object.entries(products)) {
    if (only && product !== only) continue;
    const productReleases = listFor(product);
    if (!fams || typeof fams !== 'object') continue;
    checked += 1;
    const found = {};
    for (const [plat, prefixes] of Object.entries(fams)) {
      if (!prefixes) continue;
      let best = null;
      for (const r of productReleases) {
        if (r.draft) continue;
        if (!belongsTo(product, r)) continue;
        const v = verOf(r.tag_name, prefixes);
        if (!v) continue;
        if (!(r.assets || []).some((a) => fits(a.name, plat))) continue;
        if (!best || cmp(v, best.v) > 0) best = { v, tag: r.tag_name, at: r.published_at };
      }
      found[plat] = best;
    }
    const have = Object.entries(found).filter(([, v]) => v);
    for (const [plat, v] of Object.entries(found)) {
      rows.push({ product, platform: plat, version: v ? v.v : '(no published release)', tag: v ? v.tag : '' });
    }
    // The web family numbers a payload build (v816, v270), not the product, so it is printed for
    // context and kept out of the comparison. Everything else has to agree.
    const versions = [...new Set(have.filter(([plat]) => plat !== 'web').map(([, v]) => v.v))];
    if (versions.length > 1) {
      problems.push({
        product,
        versions,
        platforms: have.filter(([plat]) => plat !== 'web').map(([plat, v]) => `${plat} ${v.v} (${v.tag})`).join(', ')
      });
    }
  }
  return { rows, problems, products_checked: checked, count: problems.length };
}

/* The same question asked of the answer the feed actually serves, row by row. This is the one the feed
   publishes: a release-level table can disagree with the page where the router falls back across families
   (prism's macOS image is served from the desk tag, so the feed agrees on 1.0.122 while a release-level read
   of prism-mac-v says 1.0.68), and a number that contradicts the page is the fault this whole check exists
   to catch. Rows come from the generator's own resolution, so this cannot measure a different thing.

   `products` is {product: {platform: {version, held?}}} - the resolved rows, exactly as versions.json
   carries them. `rows` names the platforms that describe a product release; web is excluded because a web
   build id names bytes, not a version. */
export const PRODUCT_ROWS = ['windows', 'linux', 'linux-deb', 'mac', 'mac-intel', 'android'];

const vnum = (v) => String(v).split('.').map((n) => parseInt(n, 10) || 0);
/* A version is a dotted number or it is not orderable. vnum() coerces, which is right for a row whose
   number is "1.12.29" and wrong for one whose number is a build id: measured 2026-12-17,
   vnum('03e8a027c528') is [3] because parseInt stops at the first letter, and [3] beats [2,2,64] - so
   IDENT's web row, whose version field held a build id, silently won the "top version" slot in this
   file's own comparison and could make a real lagging platform look explained. A value that is not a
   dotted number is named unorderable instead of being ranked by whatever digits it starts with. */
const numeric = (v) => /^\d+(\.\d+)*(-[A-Za-z0-9]+)?$/.test(String(v == null ? '' : v).trim());

export const vcmp = (a, b) => {
  const A = vnum(a), B = vnum(b);
  for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0);
  return 0;
};

export function parityFromRows(products, rows = PRODUCT_ROWS) {
  const problems = [];
  let checked = 0;
  for (const [product, platforms] of Object.entries(products || {})) {
    if (!platforms || typeof platforms !== 'object') continue;
    const seen = rows.filter((os) => platforms[os] && platforms[os].version)
      .map((os) => ({ os, version: platforms[os].version, held: (platforms[os].held && platforms[os].held.version) || null }));
    if (!seen.length) continue;
    checked += 1;
    const versions = [...new Set(seen.map((r) => r.version))];
    if (versions.length < 2) continue;
    const orderable = seen.filter((r) => numeric(r.version));
    const unorderable = seen.filter((r) => !numeric(r.version));
    const top = orderable.reduce((m, r) => (vcmp(r.version, m) > 0 ? r.version : m), '0');
    const lagging = orderable.filter((r) => vcmp(r.version, top) < 0);
    // A platform behind the newest number is only a lie when nothing says why. A held marker names the
    // release that skipped it and the release note's reason; without one, the gap is the drift.
    problems.push({
      product,
      versions,
      platforms: seen.map((r) => `${r.os} ${r.version}`).join(', '),
      lagging,
      unexplained: lagging.filter((r) => !r.held),
      ...(unorderable.length ? { unorderable } : {}),
    });
  }
  const unexplained_count = problems.filter((pr) => pr.unexplained.length).length;
  return { products_checked: checked, count: problems.length, unexplained_count, problems };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (!isMain) {
  // imported by the feed generator: nothing else runs
} else if (process.argv.includes('--self-test')) {
  // Three planted cases. The first is the fault this file had on the day it was written: EON's macOS
  // image is served from the desktop tag, so a table that only reads eon-mac-v measures a family that
  // stopped carrying the product.
  const failures = [];
  const rel = (tag, names, at) => ({ tag_name: tag, published_at: at, assets: names.map((name) => ({ name })) });
  const eonReleases = [
    rel('eon-desktop-v1.12.14', ['EON-1.12.14-arm64.dmg', 'EON-1.12.14-x64.dmg', 'EON-1.12.14-x64.exe'], '2026-12-10T09:00:00Z'),
    rel('eon-mac-v1.11.8', ['EON-1.11.8-arm64.dmg'], '2026-12-02T09:00:00Z'),
    rel('eon-android-v1.12.14', ['EON-Android-1.12.14.apk'], '2026-12-10T09:00:00Z'),
  ];
  const eon = parityReport(eonReleases, PRODUCTS, 'eon');
  const macRow = eon.rows.find((r) => r.platform === 'mac');
  if (!(macRow && macRow.version === '1.12.14')) {
    failures.push('EON macOS was read from the eon-mac-v family instead of the desktop tag that carries it: ' + JSON.stringify(macRow));
  }
  if (eon.count !== 0) failures.push('EON was reported as carrying more than one version when it does not: ' + JSON.stringify(eon.problems));

  // The shape that was on the page: one product, three numbers.
  const identReleases = [
    rel('ident-v2.2.13', ['IDENT-Setup-2.2.13.exe', 'IDENT-Linux-x64-2.2.13.deb'], '2026-12-07T15:14:07Z'),
    rel('sentrix-mac-v2.2.16', ['IDENT-macOS-arm64.dmg'], '2026-12-08T11:04:06Z'),
    rel('ident-android-v2.2.29', ['IDENT-Android-2.2.29.apk'], '2026-12-10T13:37:27Z'),
    rel('ident-web-v816', ['ident-v816-web.zip'], '2026-12-10T13:00:00Z'),
  ];
  const ident = parityReport(identReleases, PRODUCTS, 'ident');
  const ip = ident.problems[0];
  if (!(ident.count === 1 && ip && ip.versions.join(',') === '2.2.13,2.2.16,2.2.29')) {
    failures.push('a product at three versions was not reported as one problem naming all three: ' + JSON.stringify(ident.problems));
  }
  // The web row numbers a payload build, not the product, and must not count as a fourth version.
  if (ident.rows.find((r) => r.platform === 'web') === undefined) failures.push('the web row was dropped instead of printed for context');
  if (ip && /web/.test(ip.platforms)) failures.push('the web build id was counted as a product version: ' + JSON.stringify(ip));

  // A product whose platforms agree is not a problem, which is what makes the count worth publishing.
  const agree = [
    rel('forge-desktop-v1.0.27', ['FORGE-Setup.exe'], '2026-12-10T00:00:00Z'),
    rel('forge-mac-v1.0.27', ['FORGE-macOS-arm64.dmg'], '2026-12-10T00:00:00Z'),
  ];
  // The REDLINE case, planted: a product whose family is the bare prefix "v", read from a list that also
  // carries another product's v-prefixed tag. Without the ownership check the higher version number wins and
  // a Sentrix build is reported as REDLINE 1.8.5 - which is what happened on 2026-12-15 when redline was
  // measured against aethon-desktop instead of its own repository.
  {
    const sentrix = { tag_name: 'v1.8.5', published_at: '2026-11-30T11:23:29Z', draft: false,
      assets: [{ name: 'Sentrix-Android.apk' }, { name: 'Sentrix-macOS-arm64.dmg' }] };
    const redline = { tag_name: 'v0.8.43', published_at: '2026-12-13T17:07:04Z', draft: false,
      assets: [{ name: 'REDLINE-android.apk' }, { name: 'REDLINE-0.8.43-mac-arm64.dmg' }] };
    const r = parityReport([sentrix, redline], { redline: PRODUCTS.redline }, 'redline');
    const wrong = r.rows.filter((x) => x.version === '1.8.5');
    if (wrong.length) failures.push('a v-prefixed tag from another product was reported as REDLINE: ' + JSON.stringify(wrong));
    // desk has no row because v0.8.43 carries no Windows build; the two platforms it does ship must be its own
    // newest, not the higher-numbered tag from another product.
    const shipped = r.rows.filter((x) => x.platform !== 'desk');
    if (!shipped.length || !shipped.every((x) => x.version === '0.8.43')) failures.push('redline did not resolve to its own newest release: ' + JSON.stringify(r.rows));
  }
  const ok = parityReport(agree, PRODUCTS, 'forge');
  if (ok.count !== 0) failures.push('a product with one version on every platform was reported as drift: ' + JSON.stringify(ok.problems));

  // The row-level answer, which is the one the feed publishes. Three cases, one of them the shape that
  // makes a single product version honest: a platform behind with a held marker is explained, and one
  // behind with nothing saying why is the drift.
  const identRowsRt = parityFromRows({
    ident: {
      windows: { version: '2.2.13' }, linux: { version: '2.2.13' }, 'linux-deb': { version: '2.2.13' },
      mac: { version: '2.2.16' }, 'mac-intel': { version: '2.2.16' },
      android: { version: '2.2.29' },
      web: { version: '816' },
    },
  });
  const ipr = identRowsRt.problems[0];
  if (!(identRowsRt.count === 1 && ipr && ipr.versions.join(',') === '2.2.13,2.2.16,2.2.29')) {
    failures.push('rows at three versions were not one problem naming all three: ' + JSON.stringify(identRowsRt.problems));
  }
  if (!(ipr && ipr.unexplained.length === 5 && ipr.lagging.length === 5)) {
    failures.push('rows behind with no held marker were not reported as unexplained: ' + JSON.stringify(ipr));
  }
  if (ipr && ipr.versions.includes('816')) failures.push('the web build id was counted as a product version: ' + JSON.stringify(ipr));

  const eonRows = parityFromRows({
    eon: {
      windows: { version: '1.12.16' }, linux: { version: '1.12.16' }, 'linux-deb': { version: '1.12.16' },
      mac: { version: '1.12.14', held: { version: '1.12.16', reason: 'x' } },
      'mac-intel': { version: '1.12.14', held: { version: '1.12.16', reason: 'x' } },
      android: { version: '1.12.17' },
    },
  });
  const ep = eonRows.problems[0];
  if (!(ep && ep.lagging.length === 5)) failures.push('rows behind the newest were not named: ' + JSON.stringify(ep));
  if (!(ep && ep.lagging.filter((r) => r.held).map((r) => r.os).join(',') === 'mac,mac-intel')) {
    failures.push('the held rows were not the ones reported as explained: ' + JSON.stringify(ep && ep.lagging));
  }
  if (!(ep && ep.unexplained.map((r) => r.os).join(',') === 'windows,linux,linux-deb')) {
    failures.push('the unexplained rows were not the ones with no marker: ' + JSON.stringify(ep && ep.unexplained));
  }
  if (!(eonRows.unexplained_count === 1)) failures.push('the unexplained count was not 1: ' + eonRows.unexplained_count);

  // A product that agrees is not drift, and a version with a revision suffix still orders numerically.
  const prismRows = parityFromRows({ prism: { windows: { version: '1.0.122' }, mac: { version: '1.0.122' }, android: { version: '1.0.122' } } });
  if (prismRows.count !== 0) failures.push('rows that agree were reported as drift: ' + JSON.stringify(prismRows.problems));
  const cortexRows = parityFromRows({ cortex: { windows: { version: '5.87.1-r29' }, android: { version: '5.16.20' } } });
  if (!(cortexRows.count === 1 && cortexRows.problems[0].unexplained.map((r) => r.os).join(',') === 'android')) {
    failures.push('a revision suffix was not ordered numerically, or the behind row was not named: ' + JSON.stringify(cortexRows.problems));
  }

  // The rename rule, both directions. A cut under the retired prefix at the version that finished the
  // rename is the window and is tolerated; the same prefix above it is the failure this rule exists for.
  const macRels = (tag, v) => [{ tag_name: tag, draft: false, published_at: '2026-12-11T00:00:00Z', assets: [{ name: `IDENT-macOS-arm64-${v}.dmg` }, { name: `IDENT-macOS-x64-${v}.dmg` }] }];
  const insideWindow = renameFindings(macRels('sentrix-mac-v2.2.16', '2.2.16'));
  if (insideWindow.length) failures.push('a cut at the version that finished the rename was reported as a rename failure: ' + JSON.stringify(insideWindow));
  const afterWindow = renameFindings(macRels('sentrix-mac-v2.2.32', '2.2.32'));
  if (afterWindow.length !== 1 || !afterWindow[0].includes('sentrix-mac-v2.2.32')) failures.push('a cut under the retired prefix above the rename was not reported: ' + JSON.stringify(afterWindow));
  const current = renameFindings(macRels('ident-mac-v2.2.32', '2.2.32'));
  if (current.length) failures.push('a cut under the current prefix was reported as a failure: ' + JSON.stringify(current));

  /* The two refusals the empty-read fix added, each planted and watched through the real command line. */
  {
    const dir = mkdtempSync(join(tmpdir(), 'vp-fixture-'));
    const run = (body) => {
      const f = join(dir, 'releases.json');
      writeFileSync(f, JSON.stringify(body));
      return spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
        env: { ...process.env, GH_TOKEN: process.env.GH_TOKEN || 'fixture', VP_RELEASES_FIXTURE: f },
        encoding: 'utf8',
      });
    };
    const empty = run([]);
    if (empty.status !== 3 || !/COULD-NOT-RUN/.test(empty.stderr + empty.stdout)) {
      failures.push(`an empty release listing did not refuse as COULD-NOT-RUN (exit ${empty.status}): ${(empty.stdout || '').trim().split('\n').pop()}`);
    }
    const err = run({ message: 'API rate limit exceeded' });
    if (err.status !== 3 || !/COULD-NOT-RUN: the release listing could not be read/.test(err.stderr + err.stdout)) {
      failures.push(`an API error object was not reported as a failed read (exit ${err.status})`);
    }
    rmSync(dir, { recursive: true, force: true });
  }

  // A caller that DOES include the web row must not let a build id win the comparison by its leading
  // digits. Measured 2026-12-17: vnum('03e8a027c528') is [3], and [3] beats [2,2,64].
  {
    const withWeb = parityFromRows(
      { ident: { windows: { version: '2.2.55' }, web: { version: '03e8a027c528' }, android: { version: '2.2.64' } } },
      ['windows', 'web', 'android']);
    const pr = withWeb.problems[0] || {};
    if (!(pr.unorderable || []).some((r) => r.os === 'web')) {
      failures.push('a build id in a version field was not named unorderable: ' + JSON.stringify(pr));
    }
    if ((pr.lagging || []).some((r) => r.version === '2.2.64')) {
      failures.push('a build id became the top version and made a real version look lagging: ' + JSON.stringify(pr));
    }
  }

  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  console.log('version-parity self-test: EON macOS is read from the desktop tag that carries it; at the row level a product at three versions is one problem naming all three, the web build id is context and not a version, a held row is explained and an unheld one is not, a product that agrees is not drift, a revision suffix orders numerically, and a cut under a retired prefix is a failure only above the version that finished the rename');
} else {
  const REPO = arg('repo', 'aethongroup/aethon-desktop');
  const ONLY = arg('product', null);
  const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  if (!TOKEN) { console.error('FAIL: no GH_TOKEN'); process.exit(1); }

  function releases() {
    /* VP_RELEASES_FIXTURE reads the listing from a file instead of the API. It exists so the two refusals
     * below can be planted and watched: an empty listing, and a listing that is an API error object. A
     * refusal nobody has seen fire is trusted on faith, and these two are exactly the ones that used to
     * pass in silence. */
    const fix = process.env.VP_RELEASES_FIXTURE;
    if (fix) {
      const body = JSON.parse(readFileSync(fix, 'utf8'));
      if (!Array.isArray(body)) throw new Error(`the release listing could not be read: ${(body && body.message) || JSON.stringify(body).slice(0, 120)}`);
      return body;
    }
    const out = [];
    const CAP = 50;
    for (let page = 1; page <= CAP; page++) {
      const body = execFileSync('curl', ['-s', '-H', `Authorization: Bearer ${TOKEN}`,
        `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`], { maxBuffer: 64 << 20 }).toString();
      const batch = JSON.parse(body);
      // A page that is not an array is a FAILED READ, not an empty list: the API answers 403 with
      // {"message":"API rate limit exceeded"} and that object used to break this loop and hand the caller
      // [] - which then printed "every product carries one version across its platforms" over zero
      // releases. An empty read is not a fleet in step.
      if (!Array.isArray(batch)) throw new Error(`the release listing could not be read: ${(batch && batch.message) || JSON.stringify(batch).slice(0, 120)}`);
      if (!batch.length) break;
      out.push(...batch);
      if (batch.length < 100) break;
      if (page === CAP) throw new Error(`the release listing hit the ${CAP}-page cap with a full page, so some releases were not read`);
    }
    return out;
  }

  /* A product that releases from another repository is measured against that repository. The listing is
     fetched once per repository the table names, and the report picks the product's own list. */
  let REL;
  try {
    const foreign = [...new Set(Object.keys(PRODUCTS).map((p) => repoFor(p)).filter(Boolean))];
    if (foreign.length) {
      const byRepo = {};
      const main = releases();
      byRepo[REPO] = main;
      for (const repo of foreign) {
        const out = [];
        for (let page = 1; page <= 20; page++) {
          const body = execFileSync('curl', ['-s', '-H', `Authorization: Bearer ${TOKEN}`,
            `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`], { maxBuffer: 64 << 20 }).toString();
          const batch = JSON.parse(body);
          if (!Array.isArray(batch)) throw new Error(`${repo}: the release listing could not be read: ${(batch && batch.message) || 'not an array'}`);
          if (!batch.length) break;
          out.push(...batch);
          if (batch.length < 100) break;
        }
        byRepo[repo] = out;
      }
      REL = { byRepo, fallback: main };
    } else {
      REL = releases();
    }
  } catch (e) {
    // A listing that could not be read is COULD-NOT-RUN, not a failure of the fleet and not a pass.
    console.error(`COULD-NOT-RUN: ${e.message}`);
    process.exit(3);
  }
  if (!(Array.isArray(REL) ? REL.length : (REL.fallback || []).length)) {
    console.error('COULD-NOT-RUN: the release list came back empty, so nothing was compared. An empty read is not a fleet whose versions agree.');
    process.exit(3);
  }
  /* A fixture run must never be readable as a finding about the world. On 2026-12-15 a synthetic release I
     wrote for the self-test produced "(no published release)" for redline/desk, and I quoted it to main as
     though the report had said it - while the real report had the row. The rows a fixture prints are labelled
     here, on every line that leaves this file while VP_RELEASES_FIXTURE is set. */
  const FIXTURE = Boolean(process.env.VP_RELEASES_FIXTURE);
  const fixtureNote = FIXTURE ? 'FIXTURE ' + process.env.VP_RELEASES_FIXTURE + ': this describes a fixture, not the world - ' : '';
  if (FIXTURE) console.log(`FIXTURE: reading releases from ${process.env.VP_RELEASES_FIXTURE}. Every row below describes that file, not a repository.`);
  const report = parityReport(REL, PRODUCTS, ONLY);

  // A versionName is only half of an Android release. A phone compares versionCodes, so the next cut
  // needs a versionName whose derived code clears the last one that actually went out - 1.12.8 is
  // 11208 and it clears 11207, and a cut at 1.12.7 would have been 11207 and refused. That floor is a
  // file the Android workflow writes on publish; print it here so a parity run cannot miss it.
  const FLOOR_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../../tools/published-versioncode.txt');
  let floor = null;
  if (existsSync(FLOOR_FILE)) {
    floor = readFileSync(FLOOR_FILE, 'utf8').trim().split(/\s/)[0] || null;
  } else {
    console.error(`FAIL: the Android versionCode floor was not read: ${FLOOR_FILE} does not exist, so this run cannot say what the next cut has to clear`);
    process.exitCode = 1;
  }

  // Renames are about one repository's tags (sentrix -> ident inside aethon-desktop), so they read that
  // repository's list rather than the per-repo map.
  const renameRows = renameFindings(Array.isArray(REL) ? REL : (REL.fallback || []));
  if (renameRows.length) process.exitCode = 1;
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ rows: report.rows, problems: report.problems, renames: renameRows, android_versioncode_floor: floor }, null, 2));
  } else {
    const w = (s, n) => String(s).padEnd(n);
    console.log(w('product', 10) + w('platform', 9) + w('version', 14) + 'tag');
    for (const r of report.rows) console.log(w(r.product, 10) + w(r.platform, 9) + w(r.version, 14) + r.tag);
    console.log('');
    if (floor) console.log(`android versionCode floor: ${floor} (tools/published-versioncode.txt) - the next Android cut needs a versionName whose derived code clears it; check-versioncode.py enforces both halves.`);
    const renames = renameRows;
    for (const f of renames) console.log('RENAME: ' + f);
    if (!report.count && !renames.length) console.log(`version-parity: every product carries one version across its platforms, and every renamed platform cuts under its current prefix - read from ${REL.length} release(s), so a pass here is about ${REL.length} and not about nothing`);
    else {
      for (const p of report.problems) console.log(`version-parity: ${p.product} carries ${p.versions.length} versions: ${p.versions.join(', ')}`);
      process.exitCode = 1;
    }
  }
}
