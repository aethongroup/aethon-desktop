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
import { derive } from './router-families.mjs';
import { RETIRED_PREFIXES } from './datum-dl-worker/retired-prefixes.mjs';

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
/* DERIVED FROM THE ROUTER, NOT KEPT BESIDE IT.
 *
 * This table used to be hand-written, and on 2026-12-18 that cost the page an hour: REDLINE's prefixes
 * changed in worker.js and in router-families.json, and this copy still said ["v"], so derive-downloads'
 * parity self-test refused the generation on all three REDLINE platforms. Three hand-kept copies of one
 * fact is how the same hour gets lost twice, so the prefixes are now read from the router's own source at
 * load time through router-families.derive() - the same function its record is written from - and the
 * retired names come from the one declaration the router and this file share.
 *
 * What stays hand-written is the thing that is not a router fact: WHICH products get a parity row. stash,
 * orion-sim and cortex-full are reachable and unadvertised routes rather than products on a row, and that
 * is a product decision, not a family. It is the only list left here.
 *
 * The drift check stays, one level out: router-families.json is a committed record compared back to the
 * router by `node tools/release/router-families.mjs --check`, so a stale artifact still fails - and the
 * prefixes themselves can no longer disagree, because there is only one copy.
 */
const ROW_PRODUCTS = ['forge', 'eon', 'lucid', 'ident', 'prism', 'cortex', 'redline', 'almahdy', 'hub', 'nur', 'alhayat', 'ferry', 'orion'];

/* The router's RAW families, not the per-platform answers: the drift control in derive-downloads compares
   desk against p.desk, android against p.android, web against p.web, and mac against p.mac.concat(p.desk)
   because the pipelines put the dmgs in the desktop release. Deriving the per-platform answers instead
   made the two disagree about lucid/desk and read a ferry/mac family the router does not declare - which
   is the control doing its job on my first attempt at this, not a reason to weaken it. */
const ROUTER_RAW_FAMILIES = (await derive()).raw;
const union = (...lists) => {
  const out = [...new Set(lists.flat().filter(Boolean))];
  return out.length ? out : null;
};
export const PRODUCTS = Object.fromEntries(ROW_PRODUCTS.map((product) => {
  const f = ROUTER_RAW_FAMILIES[product] || {};
  const retired = RETIRED_PREFIXES[product] || {};
  /* A platform the router declares as null stays null here: the control treats a null as "no such family"
     and a list as a family to compare, so inventing a list for one would fail it. */
  return [product, {
    desk: f.desk ? union(f.desk, retired.desk || []) : null,
    mac: f.mac ? union(f.mac, f.desk || [], retired.mac || []) : null,
    android: f.android ? union(f.android, retired.android || []) : null,
    web: f.web ? union(f.web) : null
  }];
}));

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
        platforms: have.filter(([plat]) => plat !== 'web').map(([plat, v]) => `${plat} ${v.v} (${v.tag})`).join(', '),
        /* THE ROW'S OWN MOMENT, so a caller can ask whether a declared reason covers it: an entry explains
           only a row published at or before its `since`. Without it the classification below could only ask
           "is there an entry for this platform", which is how a stale entry hides a new gap. */
        rows: have.filter(([plat]) => plat !== 'web').map(([plat, v]) => ({ platform: plat, version: v.v, tag: v.tag, at: v.at || null }))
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

/* A PRODUCT'S PLATFORMS ARE NOT ALWAYS ONE SERIES.
 *
 * Measured 2026-12-23: the parity block reported 30 rows disagreeing, and six of them compared two things that
 * were never meant to meet. NUR's phone package is cut on its own lane while its desktop legs climb separately,
 * and the room's APK takes its version from the page at cut time (webVersion) while the room's desktop release
 * takes `version` - so a row "nur/windows 1.0.16 is behind nur/android 1.0.17" is not a product wearing two
 * versions, it is two series at two numbers. A check that cries wolf six times out of thirty is a check people
 * learn to ignore, which costs the real rows it exists to find.
 *
 * The declaration is tools/release/products.json's `version_series`: the platforms of a product that are cut on
 * their own lane. It is read here rather than kept as a second opinion, the same way the retired prefixes are.
 * It is not an exemption from a gap INSIDE a series: a desktop leg behind another desktop leg is still a
 * problem, and a product not named there is compared exactly as before.
 */
export const SERIES_DECL = (() => {
  try {
    const doc = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'products.json'), 'utf8'));
    const out = {};
    for (const [product, v] of Object.entries(doc.version_series || {})) {
      if (product.startsWith('_')) continue;
      const ind = (v && v.independent) || [];
      if (ind.length) out[product] = new Set(ind);
    }
    return out;
  } catch { return {}; }
})();

/* A REASON WE HOLD IS A REASON THE BLOCK CAN WRITE.
 *
 * Measured 2026-12-24: 36 platform rows were behind across the 11 split products and 0 of them carried a
 * held marker, so "unexplained" meant "lagging" - a field nothing fills makes its own count a synonym for
 * the total, and a reader cannot tell "we do not know why" from "nobody wrote it down". The marker in a
 * release body is the best place for a reason, but it is only written when someone writes the release.
 *
 * So a declared reason lives beside the check, in parity-held-reasons.json, keyed by PLATFORM, and it is
 * only allowed to explain a row published at or before its `since`. A row that publishes after that moment
 * is still unexplained, so the declaration can never swallow a new failure. An entry is removed when the
 * platform publishes again, and the check's own output names any entry that no longer explains anything.
 */
/* A REASON IS SCOPED TO THE ROWS IT WAS MEASURED ON.
 *
 * Measured 2026-12-24: a declaration was keyed by PLATFORM alone, so writing one reason for "android" wrote
 * it for every product's android row at once - five products' rows explained by one sentence about one
 * lane, and the block would read 0 unexplained without a single publish behind it. A declaration that
 * covers rows nobody measured is a waiver wearing a reason's clothes.
 *
 * So a key may name the product too: "forge:android" explains forge's android row and nothing else. A bare
 * platform key still works and still means every product, which is what the macOS runner wall genuinely is -
 * one lane, every product. The parsed shape is two maps so a caller can tell which kind it holds, and `keys`
 * keeps the file's own spelling so held_declarations_unused names the line to delete. */
export const HELD_DECL = (() => {
  try {
    const doc = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'parity-held-reasons.json'), 'utf8'));
    const platform = {};
    const product = {};
    const keys = [];
    for (const [key, v] of Object.entries(doc.held || {})) {
      if (key.startsWith('_') || !v || !v.reason) continue;
      keys.push(key);
      const entry = { reason: String(v.reason), since: v.since || null, source: v.source || null };
      const scoped = /^([a-z0-9-]+):([a-z0-9-]+)$/.exec(key);
      if (scoped) (product[scoped[1]] = product[scoped[1]] || {})[scoped[2]] = entry;
      else platform[key] = entry;
    }
    return { platform, product, keys };
  } catch { return { platform: {}, product: {}, keys: [] }; }
})();

/* Every key the file declares, in the file's own spelling, for the unused-declaration finding. A caller may
   also hand parityFromRows a bare { platform: decl } map - the self-tests do - so both shapes read here. */
const declaredKeysOf = (heldDecl) => {
  if (!heldDecl) return [];
  if (heldDecl.product || heldDecl.platform) {
    return [...Object.keys(heldDecl.platform || {}),
            ...Object.entries(heldDecl.product || {}).flatMap(([prod, m]) => Object.keys(m || {}).map((os) => `${prod}:${os}`))];
  }
  return Object.keys(heldDecl);
};

/* The declaration that covers one row: the product-scoped one first, because it is the narrower statement,
   then the platform-wide one. A bare map (the self-tests' shape) is read as platform-wide. */
const declFor = (heldDecl, product, os) => {
  if (!heldDecl) return null;
  if (heldDecl.product || heldDecl.platform) {
    const scoped = heldDecl.product && heldDecl.product[product] && heldDecl.product[product][os];
    if (scoped) return { ...scoped, key: `${product}:${os}` };
    const wide = heldDecl.platform && heldDecl.platform[os];
    return wide ? { ...wide, key: os } : null;
  }
  const legacy = heldDecl[os];
  return legacy ? { ...legacy, key: os } : null;
};

export function parityFromRows(products, rows = PRODUCT_ROWS, seriesDecl = SERIES_DECL, heldDecl = HELD_DECL) {
  /* ONE ARRAY, ONE PASS, AND THE COUNT IS ITS LENGTH.
   *
   * Measured 2026-12-23 16:48: the block said count 8 while the document's own rows showed ten products
   * carrying more than one version - nur (android 1.0.17 against five rows at 1.0.16) and prism (web 1.0.156
   * against six rows at 1.0.155) were missing from it. The summary was computed beside the rows rather than
   * from them: a series declaration and a platform whitelist each dropped a product the reader could see.
   * So every row the feed carries for a product is read, the entries ARE the count, and a row that is
   * excluded from the comparison is still named in its entry with the reason, never silently dropped.
   *
   * `rows` is kept for callers that want a subset, but a product's own platforms decide what is compared:
   * a platform outside that list is still printed, because a reader comparing the page with the block must
   * be able to account for every row they can see. */
  const entries = [];
  let checked = 0;
  /* EVERY PRODUCT ROW THE DOCUMENT CARRIES IS COUNTED, INCLUDING THE ONES WITH NOTHING TO COMPARE.
     Measured 2026-12-24: the published block said products_checked 19 while the document it came from
     carried 20 product rows, because a product with no versioned platform was skipped before the counter.
     A count that disagrees with its own document makes every other number in it suspect, so the count is
     the rows read and the ones that contributed no version are named instead of silently dropped. */
  const withoutVersions = [];
  for (const [product, platforms] of Object.entries(products || {})) {
    if (!platforms || typeof platforms !== 'object') continue;
    const all = Object.entries(platforms)
      .filter(([, r]) => r && r.version)
      .map(([os, r]) => ({ os, version: r.version, held: (r.held && r.held.version) || null,
                                 published: r.published || null,
                                 /* A ROW'S OWN EVIDENCE THAT SOMETHING NEWER EXISTS FOR ITS PLATFORM. Without
                                    this the only thing the block can see is that a SIBLING moved, which says
                                    nothing about this row: every row here is already the newest release that
                                    platform has. */
                                 superseded: r.superseded || null,
                                 /* A ROW THIS GENERATION DID NOT READ. Its release was outside what the run
                                    read, so the row was carried forward and nothing here can say whether a
                                    newer release for its platform exists. Unverified is its own state: not a
                                    pass, not a gap. */
                                 unverified: r.unverified_in_read === true }));
    if (!all.length) { checked += 1; withoutVersions.push(product); continue; }
    checked += 1;
    const own = (seriesDecl && seriesDecl[product]) || null;
    /* A BARE INTEGER IS A BUILD COUNTER, NOT A VERSION. ident's web row states 816 - a payload build number -
       and counting it as a fourth version would make every web row look like drift. A dotted number is a
       version; anything else is printed and never ranked. */
    const dotted = (v) => /^\d+\.\d+/.test(String(v == null ? '' : v).trim());
    const numericRows = all.filter((r) => dotted(r.version));
    const unorderable = all.filter((r) => !dotted(r.version));
    // A build id is context, not a version: it is printed and never ranked. A dotted number on any row -
    // web included - is a version a reader compares, so it counts.
    /* A BUILD SUFFIX IS NOT A DIFFERENT VERSION. EON's web row states 1.12.35-6eca25e7 and its six binary rows
       state 1.12.35: one product, one version, and a distinct-strings comparison called that two. The base
       number is what a reader compares; the suffix is the build it was cut from. */
    /* "unknown" IS NOT A VERSION AND MUST NOT READ LIKE ONE. forge's web row carries the literal string
       "unknown" in a field typed as a version, which a reader has to interpret; the state is that no web
       build has been published for that product, and that is what the line says. A bare integer is left
       alone - it is a build counter, not a missing value. */
    const shownVersion = (v) => {
      const t = String(v == null ? '' : v).trim();
      if (!t) return '(none published)';
      if (/^unknown$/i.test(t)) return '(no version published)';
      return t;
    };
    const base = (v) => String(v == null ? '' : v).trim().split('-')[0];
    const versions = [...new Set(numericRows.map((r) => base(r.version)))];
    if (versions.length < 2) continue;
    const apart = own ? all.filter((r) => own.has(r.os)) : [];
    const compared = numericRows.filter((r) => !(own && own.has(r.os)));
    const top = compared.reduce((m, r) => (vcmp(r.version, m) > 0 ? r.version : m), '0');
    const lagging = compared.filter((r) => vcmp(r.version, top) < 0);
    /* A declaration may only explain a row it actually covers: the platform must be named, and the row must
       have been published at or before the moment the declaration says nothing has published since. A row
       published after that is still unexplained, which is what stops a stale declaration hiding a new gap. */
    const declaredFor = (r) => {
      const d = declFor(heldDecl, product, r.os);
      if (!d) return null;
      /* A row with no published date cannot be matched to the moment a declaration names, and an undated row
         is unknown, not explained. Only a row the declaration actually covers is allowed to use it. */
      if (!r.published) return null;
      if (d.since && String(r.published) > String(d.since)) return null;
      return d;
    };
    const whyOf = (r) => {
      if (own && own.has(r.os)) return 'separate-series';
      if (r.held) return 'held';
      if (!dotted(r.version)) return 'unorderable';
      if (vcmp(r.version, top) >= 0) return 'top';
      /* A ROW AT THE TOP OF ITS OWN PLATFORM SERIES IS NOT BEHIND.
       *
       * Measured 2026-12-26 20:09 on the served document: eon's windows, linux and linux-deb rows were all
       * 1.12.35 - the newest desktop release there is, tag eon-desktop-v1.12.35 - and all three were reported
       * as "behind" with no reason, because android and web carried 1.12.36. The same shape flagged orbit's
       * and orion's android rows, alhayat-room's two mac rows and redline's two linux rows: ten rows called
       * problems that were the top of their own series, which is what a document reports when it compares a
       * row to its family's best instead of to the series the row belongs to. Twenty-six lagging rows and
       * three real ones teaches a reader to ignore the block.
       *
       * So the family's newest is carried as context - family_top, and which platforms carry it - and a row
       * below it is only "behind" when the row itself says a newer release for that platform exists. A row
       * with no such evidence is family-ahead: the family moved, this platform did not cut, and the row is
       * the newest that platform has. */
      if (declaredFor(r)) return 'held-declared';
      return r.superseded ? 'behind' : 'family-ahead';
    };
    entries.push({
      product,
      /* WHERE THIS PRODUCT'S RELEASES LIVE, BECAUSE THE READER SHOULD NOT HAVE TO GUESS. Measured 2027-01-02 on
         the published document: alhayat's six rows pointed at the download host's route and named no repository,
         so a check that resolves a row's tag against its repository could not place them at all - and redline and
         majlis could only be placed because their urls happen to carry github.com/<owner>/<repo>. A document that
         leaves a reader to infer where a release lives is the same defect as a page that hides its own staleness,
         one layer down. repoFor reads the router's own declaration, so this is not a second copy of the fact. */
      ...(repoFor(product) ? { repository: repoFor(product) } : {}),
      versions,
      platforms: all.map((r) => `${r.os} ${shownVersion(r.version)}`).join(', '),
      lagging,
      /* EVERY ROW THAT DISAGREES, IN ONE LIST A READER CAN ACT ON. Measured 2026-12-23: nur was reported as a
         split product with lagging [] and unexplained [], because its android row is on a declared separate
         series and the lagging list only ever held rows that were BEHIND - so the entry named a product and no
         row of it, which is a number nobody can act on. `rows` carries every row of the product with the reason
         it is where it is: separate-series, held, behind, top, or unorderable. A product in this block always
         has at least two of these disagreeing, which is why it is here. */
      rows: all.map((r) => {
        const why = whyOf(r);
        const d = why === 'held-declared' ? declaredFor(r) : null;
        return { os: r.os, version: r.version, why,
                 ...(d ? { reason: d.reason, since: d.since } : {}) };
      }),
      // A platform behind the newest number is only a lie when nothing says why. A held marker names the
      // release that skipped it and the release note's reason; without one, the gap is the drift.
      unexplained: lagging.filter((r) => whyOf(r) === 'behind'),
      /* THE SPREAD IS CONTEXT. A reader comparing the page with the block needs to see that the family has a
         newer number and which platforms carry it - that is the fact the old "behind" rows were trying to
         say, and it stays, named as what it is rather than as a defect in the row. */
      family_top: top,
      ...(all.some((r) => r.unverified)
        ? { unverified_rows: all.filter((r) => r.unverified).map((r) => ({ os: r.os, version: r.version })) }
        : {}),
      ...(all.some((r) => whyOf(r) === 'family-ahead')
        ? { family_ahead: all.filter((r) => whyOf(r) === 'family-ahead')
              .map((r) => ({ os: r.os, version: r.version, family_top: top,
                             carried_by: compared.filter((x) => vcmp(x.version, top) === 0).map((x) => x.os) })) }
        : {}),
      ...(all.some((r) => whyOf(r) === 'held-declared')
        ? { held_declared: all.filter((r) => whyOf(r) === 'held-declared')
              .map((r) => ({ os: r.os, version: r.version, reason: declaredFor(r).reason, since: declaredFor(r).since,
                             declared_key: declaredFor(r).key })) }
        : {}),
      /* BOTH DIRECTIONS, NAMED. A platform on its own release flow can be ahead of the rest of its product
         or behind it, and the two are the same defect seen from different ends. nur was reported as a split
         product with nothing lagging because its android row was ahead; the direction is now in the block. */
      ...(apart.length ? { separate_series: apart.map((r) => `${r.os} ${r.version}`).join(', '),
        separate_series_detail: apart.map((r) => ({ os: r.os, version: r.version,
          against: top, direction: vcmp(r.version, top) > 0 ? 'ahead' : 'behind' })) } : {}),
      ...(unorderable.length ? { unorderable } : {}),
    });
  }
  const series = entries.filter((e) => e.separate_series)
    .map((e) => ({ product: e.product, platforms: e.separate_series }));
  const unexplained_count = entries.filter((e) => e.unexplained.length).length;
  /* ONE UNIT, NAMED, AND THE ROWS BESIDE IT. 11 products, 10 products and 36 rows were three numbers a
     reader could not tell apart; the block now says which is which and prints both. */
  const behindRows = entries.reduce((n, e) => n + e.lagging.length, 0);
  const unexplainedRows = entries.reduce((n, e) => n + e.unexplained.length, 0);
  const declaredRows = entries.reduce((n, e) => n + (e.held_declared || []).length, 0);
  const familyAheadRows = entries.reduce((n, e) => n + (e.family_ahead || []).length, 0);
  const seriesRows = entries.reduce((n, e) => n + (e.separate_series_detail || []).length, 0);
  const seriesAhead = entries.reduce((n, e) => n + (e.separate_series_detail || []).filter((x) => x.direction === 'ahead').length, 0);
  /* A DECLARATION THAT EXPLAINS NOTHING IS ITSELF A FINDING: the platform published, or the row moved, and
     the file still claims a block. It is named here rather than left to rot. */
  const usedDeclaredKeys = new Set();
  for (const e of entries) for (const r of (e.held_declared || [])) if (r.declared_key) usedDeclaredKeys.add(r.declared_key);
  const unusedDeclarations = declaredKeysOf(heldDecl).filter((k) => !usedDeclaredKeys.has(k));
  /* THE COUNT IS OF PRODUCTS THAT DISAGREE, AND THE UNIT HAS TO SAY SO. The block said count_unit: 'products'
     beside count: 13 and products_checked: 21, and the standing review read that as "13 products at parity" -
     which is the opposite of what it measures. Both numbers are right; the unit was the sentence a reader got
     wrong, so it names the thing counted now, and at_parity answers the question a reader was actually asking
     without arithmetic. Measured 2026-12-28 on the live feed: 13 of 21 disagree, so 8 are at one version. */
  /* EVERY ROW THAT TRAILS ITS OWN PRODUCT, NAMED WITH BOTH NUMBERS. The block carried the two numbers inside
   * `problems` and left the reader to compare them row by row, so on 2027-01-02 it reported 11 products with
   * problems, at_parity 10 and unexplained_count 0 while IDENT's mac sat at 2.2.81 against its own windows at
   * 2.2.102 - twenty-one versions, and nothing said so. A count is not a finding; a row with both numbers is.
   * This is context for a row that is the top of its own series (why: family-ahead - the family moved, this
   * platform did not cut) and a defect for one its own platform's releases superseded (why: behind); the
   * classification stays exactly as it was, and what changes is that every trailing row is now readable. */
  const trailing = [];
  for (const e of entries) {
    const top = e.family_top;
    if (!top) continue;
    const carried = e.rows.filter((r) => vcmp(r.version, top) === 0).map((r) => r.os);
    for (const r of e.rows) {
      if (vcmp(r.version, top) < 0) {
        trailing.push({ product: e.product, os: r.os, version: r.version, family_top: top, carried_by: carried, why: r.why });
      }
    }
  }
  return { products_checked: checked, count: entries.length, at_parity: Math.max(0, checked - entries.length),
           unexplained_count, problems: entries,
           count_unit: 'products carrying more than one version', unexplained_unit: 'products',
           lagging_rows: behindRows, unexplained_rows: unexplainedRows, held_declared_rows: declaredRows,
           family_ahead_rows: familyAheadRows,
           trailing_rows: trailing.length, trailing,
           unverified_row_count: entries.reduce((n, e) => n + ((e.unverified_rows || []).length), 0),
           /* WHAT THIS BLOCK CANNOT SEE, SAID WHERE A READER MEETS IT.
              A quiet block is not a clean fleet. Two things are outside what it can measure:
              1. a row carried forward from the live feed is unverified in this read - the release that could
                 supersede it is outside what the run read, so its row is neither confirmed nor accused;
              2. this block compares a product's rows with the releases it read, and by construction a row IS
                 the newest release carrying that platform. A surface advertising a version with no download
                 behind it is therefore not a case this block can see at all; that belongs to the check that
                 compares each product's surface version against the newest release. */
           scope: 'rows against releases: a row is the newest release carrying its platform by construction, so a surface advertising a version with nothing downloadable behind it is not visible here; a row carried forward from the live feed is unverified in this read, not verified',
           separate_series_rows: seriesRows,
           ...(seriesRows ? { separate_series_direction: { ahead: seriesAhead, behind: seriesRows - seriesAhead } } : {}),
           ...(unusedDeclarations.length ? { held_declarations_unused: unusedDeclarations } : {}),
           ...(withoutVersions.length ? { products_without_versions: withoutVersions } : {}),
           ...(series.length ? { separate_series: series } : {}) };
}

/* A PRODUCT THAT MOVED MUST NOT LAND SPLIT.
 *
 * The count above is a fact, not a gate, and it has to stay that way: on 2026-12-12 eight of thirteen
 * products carried more than one version, and a rule that refused every generation until all of them
 * aligned would have refused every generation forever. What is not acceptable is the narrower case - a
 * release moves a product's version and the generation publishes it while one of that product's own
 * platforms stays behind. That is the Al-Hayat shape: 1.5.58 published, a platform still serving 1.5.38,
 * and the feed saying so in a log line nobody reads.
 *
 * So: a product whose version moved in this generation, and is still split, is a failure. A product that
 * did not move is not this generation's problem, however split it already was. The products that were
 * already split when the rule landed are named in a known-red file with the reason, and that list may
 * only shrink - a named product that is no longer split is a failure too, because a list nobody prunes is
 * a list that quietly becomes the rule.
 */
export function movedSplitFailures({ problems, rows = {}, previous = {}, knownRed = {} }) {
  const failures = [];
  const stillRed = new Set();
  const movedIn = (product) => {
    const now = rows[product] || {};
    const prev = previous[product] || null;
    if (!prev) return true; // a product the previous feed did not carry is new, and new counts as moved
    for (const [os, row] of Object.entries(now)) {
      const before = (prev[os] && prev[os].version) || null;
      const after = (row && row.version) || null;
      if (before !== after) return true;
    }
    return false;
  };
  for (const pr of problems || []) {
    stillRed.add(pr.product);
    if (!movedIn(pr.product)) continue;
    if (knownRed[pr.product]) continue;
    failures.push(`${pr.product} moved and is still split: ${pr.platforms}`);
  }
  for (const product of Object.keys(knownRed)) {
    if (!stillRed.has(product)) failures.push(`${product} is on the known-red list but no longer carries more than one version: remove it from tools/release/version-parity-known-red.json`);
  }
  return { failures, stillRed: [...stillRed] };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (!isMain) {
  // imported by the feed generator: nothing else runs
} else if (process.argv.includes('--self-test')) {
  // Three planted cases. The first is the fault this file had on the day it was written: EON's macOS
  // image is served from the desktop tag, so a table that only reads eon-mac-v measures a family that
  // stopped carrying the product.
  const failures = [];
  // movedSplitFailures: four cases, both directions, because a gate nobody can pass is a gate everyone routes around.
  {
    const rowsMoved = { alhayat: { windows: { version: '1.5.58' }, android: { version: '1.5.38' } } };
    const rowsStill = { alhayat: { windows: { version: '1.5.38' }, android: { version: '1.5.38' } } };
    const problemsMoved = [{ product: 'alhayat', platforms: 'windows 1.5.58, android 1.5.38', lagging: [{ os: 'android', version: '1.5.38', held: null }], unexplained: [{ os: 'android', version: '1.5.38', held: null }] }];
    const prev = { alhayat: { windows: { version: '1.5.38' }, android: { version: '1.5.38' } } };
    const a = movedSplitFailures({ problems: problemsMoved, rows: rowsMoved, previous: prev, knownRed: {} });
    if (a.failures.length !== 1) failures.push('a product that moved and landed split was not refused: ' + JSON.stringify(a.failures));
    const b = movedSplitFailures({ problems: problemsMoved, rows: rowsStill, previous: prev, knownRed: {} });
    if (b.failures.length !== 0) failures.push('a product that did not move was refused for being split: ' + JSON.stringify(b.failures));
    const c = movedSplitFailures({ problems: problemsMoved, rows: rowsMoved, previous: prev, knownRed: { alhayat: '1.5.38 on android since 2026-12-19' } });
    if (c.failures.length !== 0) failures.push('a known-red product was refused for a split it was named for: ' + JSON.stringify(c.failures));
    const d = movedSplitFailures({ problems: [], rows: {}, previous: {}, knownRed: { alhayat: 'x' } });
    if (d.failures.length !== 1 || !/remove it from/.test(d.failures[0])) failures.push('a known-red entry that is no longer split was not named for removal: ' + JSON.stringify(d.failures));
    const e = movedSplitFailures({ problems: problemsMoved, rows: rowsMoved, previous: {}, knownRed: {} });
    if (e.failures.length !== 1) failures.push('a product the previous feed did not carry was not treated as moved: ' + JSON.stringify(e.failures));
  }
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
  /* THE FIXTURE MOVED WITH THE RULE. This case used to assert five unexplained rows, and it was asserting the
     fault: every one of those five was the newest release its own platform had, and they were only below the
     family's best because android had moved. The row that IS behind is the one carrying evidence of a newer
     release for its own platform, and that case is planted below. */
  if (!(ipr && ipr.lagging.length === 5 && ipr.unexplained.length === 0 && (ipr.family_ahead || []).length === 5)) {
    failures.push('a row at the top of its own platform series was reported as unexplained because a sibling moved: ' + JSON.stringify(ipr));
  }
  if (!(ipr && ipr.family_top === '2.2.29' && (ipr.family_ahead || []).every((r) => r.family_top === '2.2.29' && r.carried_by.includes('android')))) {
    failures.push('the family newest was not carried as context beside the rows: ' + JSON.stringify(ipr && ipr.family_ahead));
  }
  if (ipr && ipr.versions.includes('816')) failures.push('the web build id was counted as a product version: ' + JSON.stringify(ipr));
  /* EVERY TRAILING ROW NAMED WITH BOTH NUMBERS. The block said "11 products with problems, at_parity 10,
     unexplained 0" while IDENT's mac was 21 versions behind its own windows, and a reader had to compare two
     numbers out of a table to see it. This is the case that would have said so. */
  const itr = identRowsRt.trailing || [];
  const imac = itr.find((r) => r.product === 'ident' && r.os === 'mac');
  if (!(imac && imac.version === '2.2.16' && imac.family_top === '2.2.29' && (imac.carried_by || []).includes('android'))) {
    failures.push('a row trailing its own product was not named with both numbers: ' + JSON.stringify(itr));
  }
  if (!(itr.length === 5 && itr.every((r) => r.product === 'ident' && r.why === 'family-ahead'))) {
    failures.push('the trailing rows were not the five below the family newest, or their classification moved: ' + JSON.stringify(itr));
  }
  if (!((ok.trailing || []).length === 0)) failures.push('a product at parity carried trailing rows: ' + JSON.stringify(ok.trailing));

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
  if (!(ep && ep.unexplained.length === 0 && (ep.family_ahead || []).map((r) => r.os).join(',') === 'windows,linux,linux-deb')) {
    failures.push('rows at the top of their own series were not carried as context instead of being called gaps: '
      + JSON.stringify({ unexplained: ep && ep.unexplained, ahead: ep && ep.family_ahead }));
  }
  if (!(eonRows.unexplained_count === 0)) failures.push('the unexplained count was not 0: ' + eonRows.unexplained_count);

  /* THE ROW THAT IS ACTUALLY BEHIND, planted so the narrowing cannot swallow it. eon's windows row states
     1.12.35 while eon-desktop-v1.12.36 exists - the row itself says so - and that is a gap a publish lane
     owns. A narrowing that only looked at the family would lose it; a narrowing that only looked at the row
     would lose the three above. Both are here. */
  const supersededRows = parityFromRows({
    eon: {
      windows: { version: '1.12.35', superseded: '1.12.36' },
      linux: { version: '1.12.35' },
      android: { version: '1.12.36' },
    },
  });
  const sp = supersededRows.problems[0];
  if (!(sp && sp.unexplained.map((r) => r.os).join(',') === 'windows' && (sp.family_ahead || []).map((r) => r.os).join(',') === 'linux')) {
    failures.push('a row superseded for its own platform was not reported as behind, or a row at the top of its series was: '
      + JSON.stringify({ unexplained: sp && sp.unexplained, ahead: sp && sp.family_ahead }));
  }
  if (!(supersededRows.unexplained_rows === 1 && supersededRows.family_ahead_rows === 1)) {
    failures.push('the row counts did not follow the narrowing: '
      + JSON.stringify({ u: supersededRows.unexplained_rows, f: supersededRows.family_ahead_rows }));
  }

  /* A ROW THIS RUN DID NOT READ IS UNVERIFIED, NOT CLEAN AND NOT ACCUSED. The generator marks a row it carried
     forward from the live feed (its release was outside what this generation read), and the block must carry
     that state rather than let a quiet block read as a clean fleet. Planted both ways: one row unverified, one
     row read. */
  const unverifiedRows = parityFromRows({
    forge: {
      windows: { version: '1.0.59', unverified_in_read: true },
      linux: { version: '1.0.60' },
    },
  });
  const uv = unverifiedRows.problems ? unverifiedRows.problems[0] : null;
  if (!(unverifiedRows.unverified_row_count === 1 && uv && (uv.unverified_rows || []).map((r) => r.os).join(',') === 'windows')) {
    failures.push('a row carried forward was not marked unverified in this read: '
      + JSON.stringify({ n: unverifiedRows.unverified_row_count, rows: uv && uv.unverified_rows }));
  }
  if (!(typeof unverifiedRows.scope === 'string' && /unverified in this read/.test(unverifiedRows.scope)
        && /not visible here/.test(unverifiedRows.scope))) {
    failures.push('the block did not say what it cannot see: ' + JSON.stringify(unverifiedRows.scope));
  }
  const verifiedRows = parityFromRows({ forge: { windows: { version: '1.0.59' }, linux: { version: '1.0.59' } } });
  if (verifiedRows.unverified_row_count !== 0) failures.push('a read row was marked unverified: ' + JSON.stringify(verifiedRows.unverified_row_count));

  // A DECLARED REASON IS A REASON THE BLOCK CAN WRITE, and it is bounded by the moment it names. Measured
  // 2026-12-24: 36 rows were behind and none carried a marker, so unexplained_count was the total.
  const decl = { mac: { reason: 'the macOS lane has produced nothing since T', since: '2026-12-23T03:29:17Z' },
                 'mac-intel': { reason: 'the macOS lane has produced nothing since T', since: '2026-12-23T03:29:17Z' } };
  const declaredRows = parityFromRows({
    forge: { windows: { version: '1.0.59' },
             mac: { version: '1.0.56', published: '2026-12-22T09:09:29Z' },
             'mac-intel': { version: '1.0.56', published: '2026-12-22T09:09:29Z' } },
  }, undefined, undefined, decl);
  const dp = declaredRows.problems[0];
  if (!(dp && dp.unexplained.length === 0)) failures.push('a declared reason did not explain the rows it covers: ' + JSON.stringify(dp && dp.unexplained));
  if (!(dp && (dp.held_declared || []).map((r) => r.os).join(',') === 'mac,mac-intel')) {
    failures.push('the declared rows were not named with their reason: ' + JSON.stringify(dp && dp.held_declared));
  }
  if (!(declaredRows.unexplained_count === 0 && declaredRows.held_declared_rows === 2 && declaredRows.lagging_rows === 2)) {
    failures.push('the declared counts were wrong: ' + JSON.stringify({ u: declaredRows.unexplained_count, h: declaredRows.held_declared_rows, l: declaredRows.lagging_rows }));
  }

  // A ROW PUBLISHED AFTER THE DECLARED MOMENT IS STILL UNEXPLAINED, so a stale reason cannot hide a new gap.
  // The mac row carries its own evidence of a newer mac cut, because a row below the family's newest is only a
  // gap when something says a newer release for ITS platform exists - that is the narrowing, and this case is
  // about the declaration's bound, not about the spread.
  const afterSince = parityFromRows({
    forge: { windows: { version: '1.0.59' }, mac: { version: '1.0.56', published: '2026-12-24T10:00:00Z', superseded: '1.0.59' } },
  }, undefined, undefined, decl);
  if (!(afterSince.problems[0].unexplained.map((r) => r.os).join(',') === 'mac')) {
    failures.push('a row published after the declared moment was explained away: ' + JSON.stringify(afterSince.problems[0].unexplained));
  }

  // A DECLARATION THAT EXPLAINS NOTHING IS NAMED, so a file nobody prunes cannot become the rule.
  const unusedDecl = parityFromRows({ forge: { windows: { version: '1.0.59' }, mac: { version: '1.0.59' } } }, undefined, undefined, decl);
  if (!(unusedDecl.count === 0 && (unusedDecl.held_declarations_unused || []).join(',') === 'mac,mac-intel')) {
    failures.push('an unused declaration was not named: ' + JSON.stringify(unusedDecl.held_declarations_unused));
  }

  // A REASON NAMED FOR ONE PRODUCT'S ROW EXPLAINS THAT ROW AND NOT ANOTHER PRODUCT'S. Measured 2026-12-24: the
  // key was the platform alone, so one sentence about the android lane explained five products' android rows
  // and the block could read 0 unexplained with nothing published behind it.
  const scopedDecl = { platform: { mac: { reason: 'the macOS lane has produced nothing since T', since: '2026-12-23T03:29:17Z' } },
                       product: { forge: { android: { reason: 'FORGE android: the last cut died on the gate', since: '2026-12-23T03:12:25Z' } } },
                       keys: ['mac', 'forge:android'] };
  const scopedRows = parityFromRows({
    forge: { windows: { version: '1.0.59' }, android: { version: '1.0.57', published: '2026-12-23T03:02:02Z' } },
    ident: { windows: { version: '2.2.90' }, android: { version: '2.2.86', published: '2026-12-23T03:46:35Z', superseded: '2.2.90' } },
  }, undefined, undefined, scopedDecl);
  const scopedForge = scopedRows.problems.find((e) => e.product === 'forge');
  const scopedIdent = scopedRows.problems.find((e) => e.product === 'ident');
  if (!(scopedForge && scopedForge.unexplained.length === 0)) failures.push('a product-scoped reason did not explain its own row: ' + JSON.stringify(scopedForge && scopedForge.unexplained));
  if (!(scopedIdent && scopedIdent.unexplained.map((r) => r.os).join(',') === 'android')) failures.push("a product-scoped reason explained another product's row: " + JSON.stringify(scopedIdent && scopedIdent.unexplained));
  if (scopedRows.unexplained_count !== 1) failures.push('the product-scoped unexplained count was not 1: ' + scopedRows.unexplained_count);
  if (!(scopedForge && (scopedForge.held_declared || [])[0] && scopedForge.held_declared[0].declared_key === 'forge:android')) {
    failures.push('the declared row did not name the key that explained it: ' + JSON.stringify(scopedForge && scopedForge.held_declared));
  }
  // A product-scoped key that explains nothing is named in the file's own spelling, so the line to delete is findable.
  const scopedUnused = parityFromRows({ forge: { windows: { version: '1.0.59' }, android: { version: '1.0.59' } } }, undefined, undefined, scopedDecl);
  if ((scopedUnused.held_declarations_unused || []).join(',') !== 'mac,forge:android') {
    failures.push('an unused product-scoped declaration was not named by its own spelling: ' + JSON.stringify(scopedUnused.held_declarations_unused));
  }
  // And a product-scoped reason still cannot explain a row published after the moment it names.
  const scopedLate = parityFromRows({ forge: { windows: { version: '1.0.59' }, android: { version: '1.0.57', published: '2026-12-24T10:00:00Z', superseded: '1.0.59' } } }, undefined, undefined, scopedDecl);
  if ((scopedLate.problems[0].unexplained.map((r) => r.os).join(',') || '') !== 'android') {
    failures.push('a product-scoped reason explained a row published after the moment it names: ' + JSON.stringify(scopedLate.problems[0].unexplained));
  }

  // BOTH DIRECTIONS OF A SEPARATE SERIES ARE COUNTED: a platform ahead of its product is the same defect as
  // one behind, and the block used to call the ahead case explained because nothing was lagging.
  const aheadSeries = parityFromRows({ nur: { windows: { version: '1.0.16' }, android: { version: '1.0.20' } } }, undefined, { nur: new Set(['android']) }, {});
  if (!(aheadSeries.separate_series_direction && aheadSeries.separate_series_direction.ahead === 1 && aheadSeries.separate_series_direction.behind === 0)) {
    failures.push('an android ahead of its desktop legs was not counted as ahead: ' + JSON.stringify(aheadSeries.separate_series_direction));
  }
  const behindSeries = parityFromRows({ nur: { windows: { version: '1.0.20' }, android: { version: '1.0.16' } } }, undefined, { nur: new Set(['android']) }, {});
  if (!(behindSeries.separate_series_direction && behindSeries.separate_series_direction.behind === 1)) {
    failures.push('an android behind its desktop legs was not counted as behind: ' + JSON.stringify(behindSeries.separate_series_direction));
  }

  // THE UNIT IS NAMED, because 11 products, 10 products and 36 rows were three numbers a reader conflated.
  if (!(/^products carrying more than one version$/.test(eonRows.count_unit) && eonRows.unexplained_unit === 'products'
        && typeof eonRows.lagging_rows === 'number')) {
    failures.push('the block did not name its unit or its row count: ' + JSON.stringify({ c: eonRows.count_unit, u: eonRows.unexplained_unit, l: eonRows.lagging_rows }));
  }
  // AND THE COMPLEMENT IS STATED, NOT LEFT TO ARITHMETIC: 13 of 21 disagree, so 8 agree, and a reader asking
  // "how many are at one version" should not have to subtract.
  if (!(eonRows.at_parity === eonRows.products_checked - eonRows.count)) {
    failures.push('at_parity is not the complement of the count: ' + JSON.stringify({ a: eonRows.at_parity, c: eonRows.count, p: eonRows.products_checked }));
  }

  // A product that agrees is not drift, and a version with a revision suffix still orders numerically.
  const prismRows = parityFromRows({ prism: { windows: { version: '1.0.122' }, mac: { version: '1.0.122' }, android: { version: '1.0.122' } } });
  if (prismRows.count !== 0) failures.push('rows that agree were reported as drift: ' + JSON.stringify(prismRows.problems));
  const cortexRows = parityFromRows({ cortex: { windows: { version: '5.87.1-r29' }, android: { version: '5.16.20', superseded: '5.87.1-r29' } } });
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

  // A ROW THAT COMPARES TWO SERIES IS NOT A PRODUCT WEARING TWO VERSIONS. Measured 2026-12-23: nur's phone
  // cut and its desktop legs are two lanes, and the room's APK takes its version from the page at cut time.
  // Both ways are tested, because a rule that silences a row without its declaration would be the fault.
  {
    const nurRows = { nur: { windows: { version: '1.0.16' }, linux: { version: '1.0.16' }, 'linux-deb': { version: '1.0.16' },
                             mac: { version: '1.0.16' }, 'mac-intel': { version: '1.0.16' }, android: { version: '1.0.17' } } };
    const undeclared = parityFromRows(nurRows, PRODUCT_ROWS, {});
    if (undeclared.count !== 1 || undeclared.problems[0].lagging.length !== 5) {
      failures.push('a declared-series product without its declaration was not reported as split: ' + JSON.stringify(undeclared.problems));
    }
    // THE ROW LIST AND THE COUNT ARE THE SAME ARRAY. A declared lane still appears in the list, because a
    // reader comparing the block with the document's rows must find every product whose rows disagree there -
    // it simply carries no lagging rows, so it is not a disagreement. Measured 2026-12-23 16:48: the block said
    // count 8 while its own rows showed ten, and the two missing were exactly this shape.
    const declared = parityFromRows(nurRows, PRODUCT_ROWS, { nur: new Set(['android']) });
    if (declared.count !== 1 || !declared.problems.length) {
      failures.push('a product whose rows disagree was left out of the count: ' + JSON.stringify(declared));
    }
    if ((declared.problems[0] || {}).lagging.length) {
      failures.push('a declared lane still produced lagging rows: ' + JSON.stringify(declared.problems));
    }
    if (!(declared.problems[0] || {}).separate_series) {
      failures.push('a declared lane was not named in its own entry: ' + JSON.stringify(declared.problems));
    }
    if (!(declared.separate_series || []).some((x) => x.product === 'nur' && /android 1\.0\.17/.test(x.platforms))) {
      failures.push('the phone lane left the comparison without being named as its own series: ' + JSON.stringify(declared.separate_series));
    }
    // The declaration must not silence a gap INSIDE the desktop series: the room's mac legs are behind its own
    // windows legs, and that stays a problem naming exactly those two rows.
    const room = parityFromRows({ 'alhayat-room': { windows: { version: '1.5.82' }, linux: { version: '1.5.82' },
                                                    'linux-deb': { version: '1.5.82' }, mac: { version: '1.5.75' },
                                                    'mac-intel': { version: '1.5.75' }, android: { version: '1.5.148' } } },
                                PRODUCT_ROWS, { 'alhayat-room': new Set(['android']) });
    const roomLag = room.problems[0] ? room.problems[0].lagging.map((r) => r.os) : [];
    if (room.count !== 1 || roomLag.join(',') !== 'mac,mac-intel') {
      failures.push('the room\'s own desktop legs behind each other were not reported once the APK left the comparison: ' + JSON.stringify(room.problems));
    }
    // A ROW OUTSIDE THE OLD WHITELIST IS STILL A ROW A READER SEES. prism's web row carried a dotted version
    // while its six other rows carried another, and the whitelist dropped it from the count entirely.
    const prism = parityFromRows({ prism: { windows: { version: '1.0.155' }, linux: { version: '1.0.155' },
                                             'linux-deb': { version: '1.0.155' }, mac: { version: '1.0.155' },
                                             'mac-intel': { version: '1.0.155' }, android: { version: '1.0.155' },
                                             web: { version: '1.0.156' } } }, PRODUCT_ROWS, {});
    if (prism.count !== 1 || (prism.problems[0].lagging || []).length !== 6) {
      failures.push('a dotted web row was left out of the row list, which is how prism stayed invisible: '
        + JSON.stringify(prism.problems));
    }
    // And a product the declaration does not name is compared exactly as before.
    const cortex = parityFromRows({ cortex: { windows: { version: '5.162.24' }, mac: { version: '5.162.21' }, android: { version: '5.162.23' } } },
                                  PRODUCT_ROWS, { nur: new Set(['android']) });
    if (cortex.count !== 1 || cortex.problems[0].lagging.length !== 2) {
      failures.push('a product outside the declaration changed shape: ' + JSON.stringify(cortex.problems));
    }
    /* AN ENTRY MUST NAME THE ROWS THAT DISAGREE, not just the product. Measured 2026-12-23: nur was listed as
       a split product with lagging [] and unexplained [], because its android row is on a declared separate
       series and lagging only ever held rows that were behind it. The entry named a product and no row of it. */
    const nur = parityFromRows({ nur: { windows: { version: '1.0.16' }, linux: { version: '1.0.16' },
                                        'linux-deb': { version: '1.0.16' }, mac: { version: '1.0.16' },
                                        'mac-intel': { version: '1.0.16' }, android: { version: '1.0.20' } } },
                               PRODUCT_ROWS, { nur: new Set(['android']) });
    const nurEntries = (nur.problems[0] && nur.problems[0].rows) || [];
    const nurAndroid = nurEntries.find((r) => r.os === 'android');
    if (nur.count !== 1 || nur.problems[0].lagging.length !== 0 || !nurAndroid || nurAndroid.why !== 'separate-series') {
      failures.push('a split product whose only disagreeing row is on a declared series did not name that row: '
        + JSON.stringify(nur.problems));
    }
  }

  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  console.log('version-parity self-test: EON macOS is read from the desktop tag that carries it; at the row level a product at three versions is one problem naming all three, the web build id is context and not a version, a held row is explained and an unheld one is not, a declared reason explains only rows published at or before the moment it names and an unused declaration is named, both directions of a separate series are counted, and the block states its unit, a product that agrees is not drift, a revision suffix orders numerically, and a cut under a retired prefix is a failure only above the version that finished the rename, a row below the family newest is family-ahead unless the row itself says a newer cut exists for its platform, and a row this generation carried forward is unverified in this read rather than clean');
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
        let pagedToEnd = false;
        // pagination-cap-ok: the read ends on a short page, and reaching this ceiling with a full last page is loud - it names the truncated history and refuses to report a total - so a longer list cannot pass as the whole list
        for (let page = 1; page <= 40; page++) {
          const body = execFileSync('curl', ['-s', '-H', `Authorization: Bearer ${TOKEN}`,
            `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`], { maxBuffer: 64 << 20 }).toString();
          const batch = JSON.parse(body);
          if (!Array.isArray(batch)) throw new Error(`${repo}: the release listing could not be read: ${(batch && batch.message) || 'not an array'}`);
          if (!batch.length) break;
          out.push(...batch);
          if (batch.length < 100) { pagedToEnd = true; break; }
        }
        /* A FULL LAST PAGE IS NOT THE END OF THE LIST. This read pages until a page comes back short; the
           ceiling of 40 exists only so a host that always answers a full page cannot spin here forever. Reaching
           it with a full last page means the history is longer than this reader can see, and saying nothing would
           turn the oldest releases into ones that do not exist. */
        if (!pagedToEnd) throw new Error(`${repo}: 40 full pages of 100 releases and the list is still not read to the end, so this comparison would be against a truncated history`);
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
    /* UNEXPLAINED DRIFT FAILS; EXPLAINED DRIFT IS A NUMBER.
     *
     * This used to exit 1 whenever any product carried more than one version, so the exit code meant "the
     * fleet has drift" - a condition we have decided to live with while the mac rows and a few phone lanes
     * are behind. A gate that is red for a condition nobody is going to fix today is a gate nobody reads,
     * and after a week of red nobody can tell the day it went red for something new.
     *
     * So a row is explained when its platform is a declared separate series for that product, or when
     * parity-held-reasons.json carries an entry for it and the row published at or before that entry's
     * `since`. Everything else is unexplained and fails. The exit code now means "something is wrong that
     * nobody has explained", and the count of explained rows is the number to watch fall as the entries are
     * retired one by one. */
    const classify = (p) => {
      const series = SERIES_DECL[p.product] || new Set();
      const held = (r) => {
        const decl = declFor(HELD_DECL, p.product, r.platform);
        return decl && (!decl.since || !r.at || r.at <= decl.since) ? `held by ${decl.key}` : null;
      };
      /* THE SERIES EXPLAINS THE SPLIT, NOT ONLY ITS OWN ROWS. A product that declares a platform apart is
         compared on what is left: nur's phone package is cut on its own lane, so desk 1.0.16 and mac 1.0.16
         agreeing is the whole of the comparison and the android row being ahead is the declared series, not
         a second gap. Marking only the series row explained left its siblings looking unexplained, which is
         the same mistake in the other direction. So the compared rows decide: if they all name one version,
         the split is the series and nothing is unexplained; if they disagree, the rows that carry no reason
         are the ones nobody has explained. */
      const compared = (p.rows || []).filter((r) => !series.has(r.platform));
      const agree = new Set(compared.map((r) => r.version)).size <= 1;
      return (p.rows || []).map((r) => {
        if (series.has(r.platform)) return { ...r, how: 'declared separate series' };
        const why = held(r);
        if (why) return { ...r, how: why };
        if (agree) return { ...r, how: 'the compared rows agree; the split is the declared series' };
        return { ...r, how: null };
      });
    };
    const classified = report.problems.map((p) => ({ ...p, rows: classify(p) }));
    const unexplained = classified.filter((p) => p.rows.some((r) => !r.how));
    for (const p of classified) {
      console.log(`version-parity: ${p.product} carries ${p.versions.length} versions: ${p.versions.join(', ')}`);
      for (const r of p.rows) {
        console.log(`  ${r.how ? 'explained  ' : 'UNEXPLAINED'}: ${r.platform} ${r.version} (${r.tag}${r.at ? ', ' + r.at : ''})${r.how ? ' - ' + r.how : ''}`);
      }
    }
    const explainedCount = classified.reduce((n, p) => n + p.rows.filter((r) => r.how).length, 0);
    if (!report.count && !renames.length) console.log(`version-parity: every product carries one version across its platforms, and every renamed platform cuts under its current prefix - read from ${REL.length} release(s), so a pass here is about ${REL.length} and not about nothing`);
    else if (!unexplained.length) console.log(`version-parity: ${explainedCount} row(s) of drift across ${classified.length} product(s), every one of them explained - by a declared separate series or by an entry in parity-held-reasons.json that covers the row it explains. Nothing here is unexplained, so this is a number to watch fall, not a failure.`);
    else {
      console.log(`version-parity: ${unexplained.length} product(s) carry drift NOBODY HAS EXPLAINED - ${unexplained.map((p) => p.product).join(', ')}. Add a measured entry to parity-held-reasons.json, declare the series in products.json, or fix the lane.`);
      process.exitCode = 1;
    }
  }
}
