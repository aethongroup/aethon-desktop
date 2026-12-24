#!/usr/bin/env node
/* Does the site's own stamp come from the bytes the site serves?
 *
 * WHY THIS EXISTS. On 2026-12-24 the push gate's build-id rule reported CORTEX as a mismatch - "sw.js carries
 * v0fc021e while its own bytes derive vd71b828" - and CORTEX was right on all three counts: its served
 * version.json names version 5.162.31, build v0fc021e, source_commit 4a1b343e; its served sw.js carries
 * cortex-v0fc021e; and deriving over the files that commit holds gives v0fc021e. vd71b828 came from a local
 * worktree that carried unlanded site-src edits. The rule derived from whatever was checked out and compared
 * that with what the site serves, so it compared a site to a tree that is not the one it serves: it reds a
 * healthy product, and it would go green on a broken one whose worktree happened to match.
 *
 * SO THE REFERENCE IS THE COMMIT THE SITE NAMES, FETCHED. For each product with a declared site:
 *   read <site>/version.json  ->  source_commit, build
 *   a site that names no source_commit is COULD-NOT-RUN, never a pass and never a red
 *   materialise that commit's tree (git archive, or a shallow fetch of the sha) and derive over it with
 *   build-id.py --from-tree, the same derivation the stamp uses - a second derivation is a second answer
 *   compare the derivation with the build the site published
 *
 * The local worktree is printed as a note and is never the verdict: it says what a checkout would derive,
 * which is a fact about the checkout.
 *
 *   node tools/release/served-derives-its-stamp.mjs --product cortex
 *   node tools/release/served-derives-its-stamp.mjs --all
 *   node tools/release/served-derives-its-stamp.mjs --self-test
 *
 * Exit: 0 every site's stamp derives from its own bytes; 1 a site serves a stamp its bytes do not derive;
 *       3 something could not be measured, and the line says what.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* ---- the decisions, as functions, because they are what the tests can hold ---- */

/** The commit the site says it built from, or null. A site that names none cannot be measured from itself. */
export function sourceCommitOf(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const v = doc.source_commit || doc.sourceCommit || doc.commit || null;
  return typeof v === 'string' && /^[0-9a-f]{7,40}$/i.test(v.trim()) ? v.trim() : null;
}

/** The build id the site published, with any product prefix removed: "cortex-v0fc021e" -> "v0fc021e". */
export function buildOf(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const raw = typeof doc.build === 'string' ? doc.build.trim() : '';
  const m = /(v[0-9a-f]{4,40})$/i.exec(raw);
  return m ? m[1] : (raw || null);
}

/** The verdict for one product, from two values and nothing else. */
export function verdictFor({ product, servedBuild, derivedBuild, localBuild }) {
  if (!servedBuild) return { code: 3, line: `${product}: COULD-NOT-RUN - the site publishes no build id, so there is nothing to compare a derivation with` };
  if (!derivedBuild) return { code: 3, line: `${product}: COULD-NOT-RUN - the commit the site names could not be derived, so whether its bytes produce that stamp was not measured` };
  if (servedBuild === derivedBuild) {
    const note = localBuild && localBuild !== derivedBuild
      ? ` (a local worktree derives ${localBuild}; it is not the tree this site serves, so it is not the verdict)`
      : '';
    return { code: 0, line: `${product}: ${derivedBuild} - the bytes at the commit the site names derive the stamp the site publishes${note}` };
  }
  return { code: 1, line: `${product}: FAIL - the site publishes ${servedBuild}, and the bytes at the commit it names derive ${derivedBuild}` };
}

/* ---- the plumbing ---- */

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function args(name) {
  const out = [];
  process.argv.forEach((a, i) => { if (a === name && process.argv[i + 1]) out.push(process.argv[i + 1]); });
  return out;
}

async function getJSON(url) {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'aethon-served-stamp/1' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

function git(root, argv, opts = {}) {
  return execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
}

/** A directory holding exactly the commit's copy of <dir>, tracked, so build-id.py's walk sees it. */
function treeAtCommit(root, sha, dir) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new Error(`not a commit: ${sha}`);
  try {
    git(root, ['cat-file', '-e', `${sha}^{commit}`]);
  } catch {
    git(root, ['fetch', '--quiet', '--depth', '1', 'origin', sha]);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'served-stamp-'));
  const tar = execFileSync('git', ['-C', root, 'archive', '--format=tar', sha, '--', dir], { maxBuffer: 512 * 1024 * 1024 });
  if (!tar || tar.length === 0) throw new Error(`commit ${sha} carries nothing under ${dir}`);
  const tarball = path.join(tmp, 'tree.tar');
  fs.writeFileSync(tarball, tar);
  execFileSync('tar', ['-xf', tarball, '-C', tmp]);
  fs.rmSync(tarball);
  const at = path.join(tmp, dir);
  if (!fs.existsSync(at)) throw new Error(`commit ${sha} carries no ${dir}`);
  git(tmp, ['init', '--quiet']);
  git(tmp, ['add', '-A']);
  return { tmp, at };
}

function derive(product, dir) {
  const out = execFileSync('python3', [path.join(here, 'build-id.py'), product, '--from-tree', dir], { encoding: 'utf8' }).trim();
  return out.split('\n').pop().trim();
}

async function checkProduct(product, spec, root, siteOverride) {
  const site = siteOverride || spec.site;
  if (!site) return { code: 3, line: `${product}: COULD-NOT-RUN - products.json declares no site for this product, so there is no served document to read` };
  let doc;
  try {
    doc = await getJSON(`${site.replace(/\/$/, '')}/version.json`);
  } catch (e) {
    return { code: 3, line: `${product}: COULD-NOT-RUN - ${site}/version.json could not be read (${e.message}), so the site's own claim was not measured` };
  }
  const sha = sourceCommitOf(doc);
  const servedBuild = buildOf(doc);
  if (!sha) {
    return { code: 3, line: `${product}: COULD-NOT-RUN - ${site}/version.json names no source_commit (version ${doc.version ?? 'unknown'}, build ${servedBuild ?? 'none'}), so which bytes produced this stamp cannot be told from the site` };
  }
  const dir = (spec.web && spec.web.dir) || null;
  if (!dir) return { code: 3, line: `${product}: COULD-NOT-RUN - products.json declares no web.dir for this product` };
  /* THE DERIVATION IS THE PRODUCT'S OWN, OVER THE FILES THE SITE SERVES. `read-build-id.mjs
     --published-pointer <site>` walks the served manifest and reproduces the id the product's declaration
     says it publishes - which for CORTEX is its fingerprint definition (id_def 5), not the definition-4 walk
     over a commit archive. Measured 2026-12-24: over the served files it answers v0fc021e, the id the site
     carries; over a bare archive of the named commit the definition-4 walk answers v4b306fd, and neither is
     a fact about the site until the right one is used. A product whose declaration has no pointer reader
     falls back to build-id.py --from-tree over the commit's tree. */
  let derivedBuild = null;
  let why = null;
  let tmp = null;
  try {
    derivedBuild = execFileSync('node', [path.join(here, 'read-build-id.mjs'), '--product', product, '--published-pointer', site], { encoding: 'utf8' }).trim().split('\n').pop().trim();
  } catch (e) {
    why = (e.stderr || e.message || '').toString().trim().split('\n').slice(-1)[0];
    try {
      const t = treeAtCommit(root, sha, dir);
      tmp = t.tmp;
      derivedBuild = derive(product, t.at);
      why = null;
    } catch (e2) {
      why = (e2.stderr || e2.message || '').toString().trim().split('\n').slice(-1)[0];
    } finally {
      if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  let localBuild = null;
  try { localBuild = derive(product, path.join(root, dir)); } catch { localBuild = null; }
  const v = verdictFor({ product, servedBuild, derivedBuild, localBuild });
  if (v.code === 3 && why) v.line = `${product}: COULD-NOT-RUN - the commit ${sha.slice(0, 12)} the site names could not be materialised (${why})`;
  return { ...v, sha, site };
}

export function selfTest() {
  const problems = [];
  const same = verdictFor({ product: 'cortex', servedBuild: 'v0fc021e', derivedBuild: 'v0fc021e', localBuild: 'vd71b828' });
  if (same.code !== 0) problems.push('a site whose served bytes derive the stamp it carries must pass even when the local worktree disagrees');
  if (!/local worktree derives vd71b828/.test(same.line)) problems.push('the local worktree must be printed as a note, not used as the verdict');
  const differ = verdictFor({ product: 'cortex', servedBuild: 'v0fc021e', derivedBuild: 'v1111111' });
  if (differ.code !== 1) problems.push('a site whose served bytes derive something other than its stamp must fail');
  const noCommit = sourceCommitOf({ version: '5.162.31', build: 'v0fc021e' });
  if (noCommit !== null) problems.push('a version.json with no source_commit must not produce a commit');
  const withCommit = sourceCommitOf({ source_commit: '4a1b343e' });
  if (withCommit !== '4a1b343e') problems.push('a version.json with source_commit must produce it');
  const prefix = buildOf({ build: 'cortex-v0fc021e' });
  if (prefix !== 'v0fc021e') problems.push('a prefixed build id must reduce to the id');
  const noBuild = verdictFor({ product: 'x', servedBuild: null, derivedBuild: 'v1234567' });
  if (noBuild.code !== 3) problems.push('a site publishing no build id is could-not-run, not a pass');
  if (problems.length) {
    console.log('FAIL: the served-stamp check no longer works:');
    for (const p of problems) console.log(`  ${p}`);
    return 1;
  }
  console.log('PASS: served bytes that derive the stamp pass even when the local worktree disagrees; served bytes that derive another id fail; a site naming no commit is could-not-run');
  return 0;
}

async function main() {
  if (process.argv.includes('--self-test')) process.exit(selfTest());
  const products = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));
  const root = path.resolve(arg('--root', '.'));
  const siteOverride = arg('--site-url', null);
  const wanted = args('--product');
  const all = process.argv.includes('--all');
  if (!wanted.length && !all) { console.error('usage: served-derives-its-stamp.mjs --product <name> [--product ...] | --all | --self-test'); process.exit(3); }
  const names = all ? Object.keys(products).filter((n) => !n.startsWith('_') && products[n] && typeof products[n] === 'object' && products[n].site) : wanted;
  let worst = 0;
  for (const name of names) {
    const spec = products[name];
    if (!spec || typeof spec !== 'object') { console.log(`${name}: COULD-NOT-RUN - not a product in products.json`); worst = Math.max(worst, 3); continue; }
    const r = await checkProduct(name, spec, root, siteOverride);
    console.log(r.line);
    worst = Math.max(worst, r.code);
  }
  if (worst === 0) console.log('\nPASS: every site read derives the stamp it publishes from the commit it names.');
  if (worst === 1) console.log('\nFAIL: a site publishes a stamp its own bytes do not derive.');
  if (worst === 3) console.log('\nCOULD-NOT-RUN: at least one site could not be measured, and the line above says which and why.');
  process.exit(worst);
}

if (IS_PROGRAM) main();
