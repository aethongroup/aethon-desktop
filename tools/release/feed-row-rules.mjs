#!/usr/bin/env node
/* THE ROW RULES, IN ONE PLACE, CALLED BY BOTH PATHS.
 *
 * The feed's rows are derived from the release list by exactly this code, and until now the only caller
 * was the generator that writes the whole tree. A publish that wants to write its own product's row would
 * have had to re-derive it, and a second copy of these rules is how the two answers get different - the
 * same class as a vendored copy, which this repository already has a rule about.
 *
 * So the rules are here, unchanged, and both callers build them with their own state: the generator with
 * the release list it already fetched, a publish with the release it just made. Nothing in here reads a
 * global or a file; every input is a parameter.
 *
 * prepareReleases travels WITH the rules on purpose: a row resolved from a draft is a wrong row, and the
 * filter that removes drafts lived inside the generator's fetch until 2026-12-21, where a publish passing
 * its own release list answered LUCID windows as 1.10.55 - a draft - against the feed's 1.10.109. Whoever
 * calls resolveOne calls this first.
 *
 * resolveOne is the whole decision: which release serves a product on a platform, which asset inside it,
 * what version that tag names, and whether a newer release held the platform back. The other three are
 * what it reads.
 */

export function makeRowRules({ router: R, products: PRODUCTS, label: LABEL, osLabel: OS_LABEL, feeds,
  publicBase: PUBLIC_BASE, publicDoor: PUBLIC_DOOR, proxyOf: PROXY_OF, staleHeld, readHeld, repoDefault: REPO_DEFAULT }) {
function versionOf(tag, prefix) {
  const rest = String(tag).slice(prefix.length).replace(/^[-v]+/, '');
  /* The router's own reader strips the rebuild suffix the same way: a feed row saying "5.87.1-r35" and a
     route saying "5.87.1" are two answers to one question, and the feed is what an app compares. */
  const plain = rest.replace(/-r\d+$/, '');
  return /\d+\.\d+/.test(plain) ? plain : rest;
}

// What the release says about itself, short enough to sit in a feed an app parses on every check.

// update card shows a line and not a changelog.
function notesOf(body) {
  const t = String(body || '').replace(/\r/g, '').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > 240 ? t.slice(0, 237).replace(/[ ,.;:-]+$/, '') + '...' : t;
}

function heldFor(rels, prefixes, rel, os) {
  const at = rels.indexOf(rel);
  if (at <= 0) return null;
  for (const newer of rels.slice(0, at)) {
    if (!prefixes.some((pre) => R.familyMatch(newer.tag_name, pre))) continue;
    const h = readHeld(newer.body).held[os];
    if (!h) continue;
    if (R.bestAsset((newer.assets || []).map((a) => a.name), os)) {
      staleHeld.push({ tag: newer.tag_name, os, version: h.version });
      continue;
    }
    return h;
  }
  return null;
}

function resolveOne(product, os, skipTags = null) {
  /* skipTags: releases this generation has measured as WITHDRAWN - gone from the tag endpoint AND absent from
     the listing. The caller fills it from a pass that asks each chosen release by tag, so a product resolves to
     the newest release that still exists instead of naming a deleted one. Measured 2026-12-24: LUCID's android
     release 1.10.160 was deleted at 01:09 after failing a device gate, the feed row kept naming it, the row's
     URL answered 404 with a 9-byte body, and /version/lucid/android served that dead tag to every installed
     client - a version route is a promise that a file is there. */

  const p = PRODUCTS[product];
  if (!p) return { ok: false, why: 'unknown_product' };
  // A route the router has retired is not a download, and the feed must not offer one for it. Until
  // 2026-12-11 the router refused a retired route at the door while the feed went on publishing a row
  // for it, so the page carried a button that answered 404 - or, worse, a button that still worked
  // because the artifact existed: alhayat/android offered com.datum.alhayat 2.5 under the DATUM page
  // for hours after the workflow that could reproduce it was deleted. The retirement lives in the
  // router's own map, so reading it here is what makes the feed and the route agree by construction
  // instead of by two people remembering the same thing.
  const retiredWhy = (R.RETIRED[product] || {})[os];
  if (retiredWhy) return { ok: false, why: 'retired', message: retiredWhy };
  const prefixes = R.prefixesFor(p, os);
  if (!prefixes) return { ok: false, why: 'no_build', message: `${LABEL[product] || product} does not build for ${OS_LABEL[os] || os}.` };
  /* A product's packages can live in more than one repository: MAJLIS's desktop packages publish from
     majlis-desktop and its Android APK from aethon-desktop. Reading `p.repo` alone put an object into feeds[...]
     and this loop then said "rels is not iterable" (worker deploy run 52981234226). */
  const repoForOs = (prod, platform) => {
    const q = PRODUCTS[prod];
    const r = q && q.repo;
    if (r && typeof r === 'object') return (platform && r[platform]) || r['default'] || REPO_DEFAULT;
    return r || REPO_DEFAULT;
  };
  const rels = feeds[repoForOs(product, os)];
  for (const rel of rels) {
    if (skipTags && skipTags.has(rel.tag_name)) continue;
    const prefix = prefixes.find((pre) => R.familyMatch(rel.tag_name, pre));
    if (!prefix) continue;
    const names = (rel.assets || []).map((a) => a.name);
    const best = R.bestAsset(names, os);
    if (!best) continue;
    const asset = rel.assets.find((a) => a.name === best);
    const repo = repoForOs(product, os);
    // The row names the release asset on github.com, not our own /gh route. /gh streams the file
    // through the Worker - a full desktop download is 87MB of Worker traffic per update, and a range
    // request answers 206 out of the Worker - which is the quota the router exists to save. github's
    // releases/download path redirects to the object store, and a range request still answers 206
    // through that redirect, so resumable downloads keep working. The router's own /version route
    // made this move first (2026-12-11); this is the same answer for the rows the feed publishes.
    const proxy = R.routerUrl(PUBLIC_BASE, repo, rel.tag_name, best);
    // routerUrl refuses an incomplete binding and answers null. A rule cut from a null would be
    // published as a path to nowhere, and a static rule is answered before the Worker can refuse it.
    if (!proxy) throw new Error('refusing to publish ' + product + '/' + os + ': the release ' + rel.tag_name + ' and its file ' + best + ' do not make a complete repo/tag/file binding');
    // The row names our own address after all - and since 2026-12-12 that address is the DATUM one:
    // the page refuses a raw github path (it dies with the repository's visibility), the site's /dl
    // rules are proved against the Worker, and the mirror serves this same /gh path itself. The quota
    // win lives on the app's own path instead: the Worker's /version route returns the release asset
    // directly, which is what an updater reads.
    /* The row publishes the DATUM door, not the router's. This is the field a person can read in a
       public document - all 66 rows used to say aethon - and the mirror serves the same path on our
       own name. `proxy` above is still built and still validated, because it is the address the
       generation itself asks (PROXY_OF), and a binding that cannot be built must still stop the run
       before anything is published. */
    const url = proxy.replace(PUBLIC_BASE, PUBLIC_DOOR);
    // Kept beside the row so the link check can still exercise the router: the first row of every run
    // is fetched through /gh, and a router that stopped serving has to fail here rather than be found
    // by the fleet. Nothing publishes this map.
    PROXY_OF.set(url, proxy);
    const digest = asset.digest && /^sha256:/i.test(asset.digest) ? String(asset.digest).slice(7).toLowerCase() : null;
    const held = heldFor(rels, prefixes, rel, os);
    return {
      ok: true,
      product, os, tag: rel.tag_name, prefix,
      version: versionOf(rel.tag_name, prefix),
      file: best, url,
      size: asset.size || 0,
      published: rel.published_at || rel.created_at,
      sha256: digest,
      notes: notesOf(rel.body),
      ...(held ? { held } : {})
    };
  }
  return { ok: false, why: 'no_asset', message: `${LABEL[product] || product} has no ${OS_LABEL[os] || os} build published yet.` };
}

  return { versionOf, notesOf, heldFor, resolveOne };
}

/* Load the router's own program and data. worker.js is an ES module that ends in an export default, so
   the names these rules need are appended and imported from a temporary file beside it - the same shim
   the generator has always built, moved here so a publish does not build a second, different one. */
export async function loadRouter(routerPath, { readFileSync, writeFileSync, tmpdir, join, pathToFileURL }) {
  const src = readFileSync(routerPath, 'utf8');
  const already = new Set([...src.matchAll(/^export\s*\{([^}]*)\}/gm)]
    .flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()))
    .filter(Boolean));
  /* RETIRED_REDIRECTS IS THE SAME KIND OF FACT AS ALIASES AND WAS MISSING FROM THIS LIST. The generator reads it
     to write `retired_of` on a retired product's feed row - the sentence latest-vs-version reads to compare the
     link against the successor instead of against the retired build - and with the name absent from this shim,
     R.RETIRED_REDIRECTS was undefined, the loop that writes the field iterated an empty object, and no
     generation could ever carry it. Measured 2026-12-22: the live feed's alhayat row had no retired_of while
     38247c43, which writes it, was in the served generation's tree; the download page check then failed four
     rows because the marker it reads for exactly this case was never written. A table the generator needs and
     the loader does not export is a table that does not exist. */
  const want = ['PRODUCTS', 'ALIASES', 'PLATFORMS', 'NO_BUILD_REASON', 'RETIRED', 'RETIRED_REDIRECTS', 'canonical',
    'familyMatch', 'prefixesFor', 'scoreAsset', 'bestAsset', 'repoFor', 'routerUrl'];
  const shim = src + `\nexport { ${want.filter((n) => !already.has(n)).join(', ')} };\n`;
  const shimPath = join(tmpdir(), 'dl-router-shim-' + process.pid + '.mjs');
  writeFileSync(shimPath, shim);
  return import(pathToFileURL(shimPath).href);
}

/* WHAT COUNTS AS A RELEASE FOR A ROW. Published and not a prerelease, newest first by the date it was
   published - a draft is not installable and a release is routinely created as a draft days before it is
   published. This lived inside the generator's fetch; a publish that passes its own list in has to apply
   the same rule or it resolves a row from a draft. Measured 2026-12-21 while proving the publish path:
   without this filter LUCID's windows row came back as 1.10.55, a draft, where the feed says 1.10.109. */
export function prepareReleases(all) {
  return all.filter((r) => !r.draft && !r.prerelease).sort((a, b) => {
    const ta = Date.parse(a.published_at || a.created_at || 0);
    const tb = Date.parse(b.published_at || b.created_at || 0);
    return tb - ta;
  });
}
