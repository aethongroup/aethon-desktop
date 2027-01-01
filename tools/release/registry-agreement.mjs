#!/usr/bin/env node
/* The two registries that decide a product's releases must agree, and the disagreements must be the ones we
 * meant.
 *
 * Why this exists. products.json's release_platforms says what a family may PUBLISH; worker.js's PRODUCTS
 * says what the router can ROUTE. On 2026-12-31 a release was unrouted because the second said null for a
 * platform the first had just declared, and the whole feed refused - two files, one product, and nothing that
 * compared them. That night the fix was made by hand and the comparison was a script written for the moment.
 * This is that script with the case that would have been its false positive built in.
 *
 * THE THIRD RULE IS THE ONE THAT MATTERS. A product key that differs from the family key is usually a
 * naming that predates the family and is correct - maktab-android publishes under maktab-library,
 * majlis-rooms under majlis, ident-android-store under ident. A check that reds on those teaches the next
 * person to distrust it, so a difference is a FAILURE only when no mapping declares it, and the mapping is a
 * line in this file with the reason beside it.
 *
 * Usage:
 *   node tools/release/registry-agreement.mjs             # the tree's two files
 *   node tools/release/registry-agreement.mjs --selftest  # planted registries, both directions
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* A family whose product key is not the family key minus its platform word. Each line says why, because a
   mapping with no reason is the same silence this check exists to end. */
export const FAMILY_PRODUCT = {
  'maktab-android': 'maktab-library',
  'majlis-rooms': 'majlis',
  'ident-android-store': 'ident',
  'forge-mac': 'forge',
  'ident-mac': 'ident',
  'almahdy-desk': 'almahdy',
  'datum-tv-android': 'datum-tv',
  'alhayat-room-android': 'alhayat-room',
  'cortex-full-android': 'cortex-full',
  'maktab-library-desktop': 'maktab-library',
};
const SUFFIXES = ['-android-store', '-android', '-desktop', '-desk', '-mac', '-web', '-tv', '-rooms'];
/* A ROUTE THAT LEGITIMATELY HAS NO FAMILY, with the reason. Two products are served and cannot be published
   by a release family, and both are deliberate: a check that reds on them would be teaching the next person
   to ignore it. Anything else in this position is a real disagreement. */
export const ROUTE_WITHOUT_FAMILY = {
  orbit: "ORION's browser surface: /version/orbit/web answers not_available / simulator_only naming product orion (measured 2027-01-01), so the route exists to say that rather than to serve a release",
  'orion-sim': 'the simulator build, unlisted on the site by decision; no release family publishes it',
};
/* The platform word a family ends with, and the key the router uses for that platform. linux-deb is routed
   by the desk key: one desktop entry carries linux and its deb, which is the router's own shape. */
export const OS_KEY = { windows: 'desk', linux: 'desk', 'linux-deb': 'desk', mac: 'mac', android: 'android', web: 'web' };

export function productForFamily(family) {
  if (Object.hasOwn(FAMILY_PRODUCT, family)) return FAMILY_PRODUCT[family];
  for (const s of SUFFIXES) if (family.endsWith(s)) return family.slice(0, -s.length);
  return family;
}

export function platformsOf(cell) {
  if (Array.isArray(cell)) return cell;
  if (cell && Array.isArray(cell.platforms)) return cell.platforms;
  return [];
}

/* The comparison, as a pure function of two plain objects, so the self-test can drive every ending. */
export function compareRegistries(products, workerProducts, mapping = FAMILY_PRODUCT) {
  const declared = products.release_platforms || {};
  const families = Object.keys(declared).filter((f) => !f.startsWith('_'));
  const problems = [];
  const rows = [];
  for (const family of families) {
    const plats = platformsOf(declared[family]);
    const mapped = Object.hasOwn(mapping, family) ? mapping[family] : null;
    const stripped = SUFFIXES.reduce((acc, s) => (acc.endsWith(s) ? acc.slice(0, -s.length) : acc), family);
    const product = mapped || stripped;
    /* The third rule: a product key that is neither the stripped family nor a declared mapping. */
    if (!mapped && !Object.hasOwn(workerProducts, product)) {
      problems.push(`${family}: the family names the product "${product}" and the router has no such product, and no mapping declares the difference - either the mapping is missing or the family is named for a product that does not exist`);
      continue;
    }
    const entry = workerProducts[product];
    if (!entry || typeof entry !== 'object') {
      problems.push(`${family}: mapped to "${product}" and the router carries no entry for it`);
      continue;
    }
    const routed = Object.keys(entry);
    const missing = plats.filter((pl) => !routed.includes(OS_KEY[pl] || pl));
    if (missing.length) {
      problems.push(`${family}: declares ${missing.join(', ')} and "${product}" has no ${missing.map((m) => OS_KEY[m] || m).join('/')} entry in the router, so a release of this family could not be routed`);
    }
    rows.push(`${family} -> ${product}: declares [${plats.join(',')}], routes [${routed.join(',')}]`);
  }
  for (const key of Object.keys(workerProducts)) {
    const covered = families.some((f) => (Object.hasOwn(mapping, f) ? mapping[f] : SUFFIXES.reduce((acc, s) => (acc.endsWith(s) ? acc.slice(0, -s.length) : acc), f)) === key);
    if (!covered && !Object.hasOwn(ROUTE_WITHOUT_FAMILY, key)) problems.push(`"${key}" is a product the router serves and no family in products.json declares it, so a route exists that nothing can publish to`);
  }
  return { rows, problems };
}

function loadTree() {
  const products = JSON.parse(fs.readFileSync(path.join(HERE, 'products.json'), 'utf8'));
  const src = fs.readFileSync(path.join(HERE, 'datum-dl-worker', 'worker.js'), 'utf8');
  const start = src.indexOf('var PRODUCTS = {');
  const i = src.indexOf('{', start);
  let depth = 0, end = -1;
  for (let j = i; j < src.length; j += 1) {
    if (src[j] === '{') depth += 1;
    else if (src[j] === '}') { depth -= 1; if (depth === 0) { end = j + 1; break; } }
  }
  const workerProducts = new Function('return (' + src.slice(i, end) + ')')();
  return { products, workerProducts };
}

function selftest() {
  let failed = 0;
  const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); if (!ok) failed += 1; };
  const worker = (keys) => Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, Object.fromEntries(v.map((p) => [p, []]))]));

  const route = worker({ almahdy: ['desk', 'mac', 'android', 'web'] });
  const declared = { release_platforms: { 'almahdy-desk': ['windows', 'linux'], 'almahdy-android': ['android'] } };
  check('a family whose platforms are all routed agrees',
    compareRegistries(declared, route, {}).problems.length === 0, JSON.stringify(compareRegistries(declared, route, {}).problems));

  const noMac = worker({ almahdy: ['desk', 'android', 'web'] });
  const gap = { release_platforms: { 'almahdy-desk': ['windows', 'mac'] } };
  const gapProblems = compareRegistries(gap, noMac, {}).problems;
  check('a family that declares a platform with no route is a failure, and names both',
    gapProblems.length === 1 && gapProblems[0].includes('mac') && gapProblems[0].includes('almahdy'), JSON.stringify(gapProblems));

  const orphan = worker({ almahdy: ['desk'], zeta: ['web'] });
  const orphanProblems = compareRegistries({ release_platforms: { 'almahdy-desk': ['windows'] } }, orphan, {}).problems;
  check('a route with no product is a failure',
    orphanProblems.some((p) => p.includes('"zeta"') && p.includes('no family')), JSON.stringify(orphanProblems));

  const renamed = { release_platforms: { 'maktab-android': ['android'] } };
  const maktab = worker({ 'maktab-library': ['desk', 'mac', 'android', 'web'] });
  const unmapped = compareRegistries(renamed, maktab, {});
  check('a product key that differs from the family key is a failure when no mapping declares it',
    unmapped.problems.some((p) => p.includes('maktab-library')), JSON.stringify(unmapped.problems));
  const mapped = compareRegistries(renamed, maktab, { 'maktab-android': 'maktab-library' });
  check('and the same registries agree once the mapping declares the difference - the case that would have been a false positive',
    mapped.problems.length === 0, JSON.stringify(mapped.problems));

  const unwrapped = { release_platforms: { 'almahdy-desk': { platforms: ['linux'], assets: {} } } };
  check('a family that names its own assets is read the same way as a bare list',
    compareRegistries(unwrapped, route, {}).problems.length === 0, JSON.stringify(compareRegistries(unwrapped, route, {}).problems));

  if (failed) { console.log(`FAILED: ${failed} case(s)`); process.exit(1); }
  console.log('SELFTEST: every planted case behaved, in both directions');
}

if (IS_PROGRAM) {
  if (process.argv.includes('--selftest')) selftest();
  else {
    const { products, workerProducts } = loadTree();
    const { rows, problems } = compareRegistries(products, workerProducts);
    for (const r of rows) console.log(r);
    if (problems.length) {
      for (const p of problems) console.log('FAIL ' + p);
      console.log(`REGISTRY-AGREEMENT: FAIL - ${problems.length} disagreement(s) between what may publish and what can be routed`);
      process.exit(1);
    }
    console.log(`REGISTRY-AGREEMENT: PASS - ${rows.length} family(ies) compared, every declared platform is routable and every route has a family that can publish it`);
  }
}
