#!/usr/bin/env node
/* Re-stamp a tree in the commit that moved its bytes, instead of in the commit after it.
 *
 * Why this exists. CORTEX's build id is derived from the bytes of its web tree, and the language packs
 * under i18n/ are part of those bytes. So a pack fill moves the id, and a fill that does not re-stamp
 * leaves a tree whose carriers name the previous build. That happened twice on 2026-12-13: 16d5a625c and
 * 2be081d67 changed nothing but i18n/*.json and left sw.js saying v534fccb while the bytes derived
 * vbab3df1, so the push-time invariant and the deploy both refused, and a person re-stamped by hand.
 *
 * A gate that catches it is not the same as a step that cannot forget. This runs the product's own
 * restamp - i18n_restamp.mjs, which derives the id the same way build.mjs does and calls the product's
 * own writeManifest - for any stamped-in-tree product whose carriers disagree with the bytes, so the
 * commit that fills packs carries the stamp. tools/ci/install-pre-push-hook.sh installs it as a
 * pre-commit hook, and it runs standalone too.
 *
 * It refuses rather than guesses: a stamped-in-tree product with no restamp module beside its tree, or a
 * carrier whose field is not where products.json says it is, stops with the reason. A restamp that picks
 * whichever id it finds is how version.json's server field got overwritten on 2026-12-13.
 *
 *   node tools/release/restamp-stale-trees.mjs            restamp what disagrees, print what it wrote
 *   node tools/release/restamp-stale-trees.mjs --check    report only, exit 1 if anything disagrees
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { TREES, checkTree } from './web-tree-stamp.mjs';

const checkOnly = process.argv.includes('--check');
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const products = JSON.parse(fs.readFileSync(path.join(root, 'tools/release/products.json'), 'utf8'));

const restamped = [];
const blocked = [];
const skipped = [];
const clean = [];
const undeclared = [];

/* Which descriptor covers this product's tree. products.json names the tree twice: web.dir is the served
 * directory, and web.build.served lists the roots the id is derived from. Either can name a tree the
 * descriptor map knows; a product whose tree this tool cannot read is SAID so rather than guessed at. */
function treeKeyFor(web) {
  const candidates = [web.dir, ...(web.build && web.build.served) || []].filter(Boolean);
  for (const c of candidates) {
    const hit = Object.keys(TREES).find((k) => c === k || c.startsWith(k + '/'));
    if (hit) return hit;
  }
  return null;
}

for (const [name, spec] of Object.entries(products)) {
  if (name.startsWith('_') || !spec || typeof spec !== 'object') continue;
  const web = spec.web || {};
  /* Which products this tool manages is declared in products.json, not listed here - but the declaration is
   * opt-in, and an absent one used to mean "not managed" in silence. That is how ident-web stayed stale: it
   * declares a content-addressed id and its tree is in the descriptor table, and nothing re-stamped it in the
   * commit that moved its bytes because web.build.stamped_in_tree was never written beside it. A product that
   * is in every other sense covered is now SAID to be uncovered, so the next product does not depend on
   * someone remembering. It is reported and does not fail: turning a hook into a blocker for two other lanes'
   * commits is a decision for those lanes, not a side effect of a report. */
  if (!(web.build && web.build.stamped_in_tree)) {
    const add = (web.build && web.build.content_addressed) && treeKeyFor(web);
    if (add) {
      /* Declaring the flag is not enough on its own: this tool re-stamps through the product's own
       * writeManifest module, and only CORTEX ships one. A product whose module is missing would be declared
       * managed and then refuse at every commit, so the message says which of the two gaps it has rather than
       * offering a declaration that cannot work. */
      const mod = path.join(root, (web.build && web.build.stamp_manifest) || path.join(add, 'tools/stamp-manifest.mjs'));
      const why = fs.existsSync(mod)
        ? 'declare it true (this tool re-stamps) or false (something else does)'
        : `and even declared true this tool could not re-stamp it, because there is no ${path.join(add, 'tools/stamp-manifest.mjs')} - the product's own manifest writer, which is the module this tool calls. So the gap is a missing module, not only a missing declaration`;
      undeclared.push(`${name}: declares a content-addressed id and its tree ${add} is in the descriptor table, but web.build.stamped_in_tree is not declared beside it, so nothing re-stamps it in the commit that moves its bytes - ${why}`);
    }
    continue;
  }

  const treeKey = treeKeyFor(web);
  if (!treeKey) {
    /* A product whose tree lives in another repository cannot be covered by a descriptor here, and saying
     * "no descriptor covers its tree" invites someone to add one that could never be measured. Name the repo. */
    const owner = (spec.owner || '').trim();
    const where = owner && !/^(this repo|aethon-desktop)$/.test(owner)
      ? `its served tree lives in ${owner}, which is not this checkout, so no descriptor here could measure it`
      : 'no descriptor in web-tree-stamp.mjs covers its tree, so this tool does not manage it';
    skipped.push(`${name}: ${where}`);
    continue;
  }

  const r = checkTree(root, treeKey);
  if (r.couldNotRun) { skipped.push(`${name}: ${r.couldNotRun}`); continue; }

  /* The carriers agreeing with EACH OTHER is not the tree agreeing with its bytes: four carriers can all
   * say the previous id and agree perfectly. web-tree-stamp.mjs says so in its own header - it does not
   * compare against a derivation, the product's guard does. The first version of this file used only that
   * check, and a probe that changed one pack left the tree stale while it printed "already agrees".
   * So the derived id is read here, and the carriers are held to it. */
  const dir = web.dir || treeKey;
  /* A tree whose version carrier is generated and not tracked has no version.json in a clean clone, and the
   * restamp below refused at every commit because there was nothing to edit (CORTEX: public/version.json is in
   * cortex/site-src/.gitignore, written by build.mjs). The descriptor now names that generator; running it
   * writes every carrier from the tree's own bytes, which is the repair, not a guess at the id. */
  const generator = web.build && web.build.generator;
  if (generator && !fs.existsSync(path.join(root, dir, 'version.json'))) {
    try {
      execFileSync('sh', ['-c', generator], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
      console.error(`restamp: ${name} had no version.json - ran its generator (${generator})`);
    } catch (e) {
      skipped.push(`${name}: no version.json in ${dir} and its generator failed - ${String((e.stderr || e.stdout || e.message)).trim().split('\n')[0]}`);
      continue;
    }
  }
  let derived = '';
  try {
    derived = execFileSync('python3', [path.join(root, 'tools/release/build-id.py'), name, '--from-tree', dir], { encoding: 'utf8' }).trim();
  } catch (e) {
    skipped.push(`${name}: its id could not be derived - ${String((e.stderr || e.stdout || e.message)).trim().split('\n')[0]}`);
    continue;
  }
  if (!/^v[0-9a-z]+$/.test(derived)) { skipped.push(`${name}: build-id.py printed ${JSON.stringify(derived)} instead of an id`); continue; }
  /* A carrier products.json declares that web-tree-stamp does not read: web.build.meta names the meta the
   * page shows (lucid-build for LUCID), and the derivation normalises that meta away (build-id.py:390), so a
   * stale value in it cannot move the id and no comparison of ids can see it. On 2026-12-14 lucid-web's
   * index.html still said content="v7188a5f" there while its build meta, sw.js and version.json all said
   * vf27fe9f - found by main grepping the file, not by any check in this repo. So it is read here and held
   * to the derived id like every other carrier. */
  const metaName = web.build && web.build.meta;
  let staleMeta = '';
  if (metaName) {
    const page = path.join(root, dir, 'index.html');
    if (fs.existsSync(page)) {
      const m = fs.readFileSync(page, 'utf8').match(new RegExp('<meta\\s+name=["\']' + metaName.replace(/-/g, '\\-') + '["\']\\s+content=["\']([^"\']*)'));
      if (m && m[1] !== derived) staleMeta = `<meta name="${metaName}"> says ${m[1]}`;
    }
  }
  if (!staleMeta && r.ok && r.build === derived) { clean.push(name); continue; }

  const detail = staleMeta ? `${staleMeta} and the bytes derive ${derived}` : (r.ok ? `carriers say ${r.build}, the bytes derive ${derived}` : (r.fails || r.absent || []).join('; '));
  /* The module that writes this tree's identity. A product may declare where it lives (web.build.stamp_manifest)
   * - ident and lucid share tools/release/stamp-identity.mjs rather than each carrying a copy - and a product
   * that declares nothing keeps the older convention of one module beside its tree, which is where CORTEX's
   * lives. Either way the module is the product's, not this tool's. */
  const declared = web.build && web.build.stamp_manifest;
  const mod = declared ? path.join(root, declared) : path.join(root, treeKey, 'tools/stamp-manifest.mjs');
  if (!fs.existsSync(mod)) {
    const msg = `${name}: carriers disagree with the bytes (${detail}) and there is no module to restamp it with (looked for ${declared || path.join(treeKey, 'tools/stamp-manifest.mjs')})`;
    if (checkOnly) blocked.push(msg); else skipped.push(msg + ' - this tool will not guess which field holds the id');
    continue;
  }
  if (checkOnly) { blocked.push(`${name}: carriers disagree with the bytes (${detail})`); continue; }

  try {
    const out = execFileSync('node', [path.join(root, 'tools/release/i18n_restamp.mjs'), '--tree', dir, '--module', mod, '--product', name], { encoding: 'utf8' });
    for (const line of out.trim().split('\n')) if (line.trim()) console.error('  ' + line.trim());
    restamped.push(name);
    for (const f of ['sw.js', 'index.html', 'version.json']) console.log('RESTAMPED ' + path.join(dir, f));
    const man = path.join(dir, 'manifest-files.json');
    if (fs.existsSync(man)) console.log('RESTAMPED ' + man);
  } catch (e) {
    blocked.push(`${name}: the restamp refused - ${String((e.stderr || e.stdout || e.message)).trim().split('\n')[0]}`);
  }
}

for (const u of undeclared) console.error('restamp: uncovered - ' + u);
if (restamped.length) console.error(`restamp: re-stamped ${restamped.join(', ')}`);
if (clean.length) console.error(`restamp: already agrees - ${clean.join(', ')}`);
for (const k of skipped) console.error('restamp: not managed here - ' + k);
if (blocked.length) {
  for (const b of blocked) console.error('restamp: FAIL ' + b);
  console.error('restamp: nothing was guessed. Fix the tree by hand or fix products.json, then run this again.');
  process.exit(1);
}
console.error('restamp: every tree this tool manages agrees with its own bytes' + (undeclared.length ? `, and ${undeclared.length} product(s) above are not managed here at all` : ''));
