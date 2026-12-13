#!/usr/bin/env node
/* Does every product's build id actually name its content?
 *
 * The LUCID invariant (tests/build-id-invariant.mjs) proves the property for the one product whose id is
 * a hash of its tree. The same question applies to every product that calls the shared build-id script,
 * and the answer cannot be "we remembered to check": a product whose id is a value typed into its service
 * worker answers no, and that is worth knowing before someone ships it.
 *
 * For each product in tools/release/products.json with a web tree this asks two things of a copy:
 *   1. stamping the tree twice leaves it hashing the same (the stamp is idempotent, nothing accumulates)
 *   2. one byte changed in a file the page ships moves the product's id
 * A product that fails (2) carries an id that is not a function of its content.
 *
 *   node tests/build-id-fleet.mjs            every product
 *   node tests/build-id-fleet.mjs --product lucid
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, cpSync, rmSync, readFileSync, appendFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';

const here = dirname(new URL(import.meta.url).pathname);
const root = resolve(here, '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const products = JSON.parse(readFileSync(join(root, 'tools/release/products.json'), 'utf8'));
const only = opt('product');

const idOf = (p, dir) => execFileSync('python3', [join(root, 'tools/release/build-id.py'), p, dir === 'URL' ? '' : dir], { encoding: 'utf8' }).trim();
const idFromFile = (p, file) => execFileSync('python3', [join(root, 'tools/release/build-id.py'), p, file], { encoding: 'utf8' }).trim();

/* Each product stamps its own way. LUCID's stamp takes the id; the others read it out of their service
   worker and write the meta, which is the thing this check is about. */
function stamp(p, dir, id) {
  if (p === 'lucid') return execFileSync('node', [join(root, 'tools/release/lucid-stamp.mjs'), '--dir', dir, '--build', id], { encoding: 'utf8', stdio: 'pipe' });
  /* --product, because this test copies each tree to a temp directory: stamp-build recognises a product by
     its web.dir inside the repo, and a copied tree is not at that path. The product is the one this check is
     already looping over, so it is named rather than guessed from a path that does not exist here. */
  /* --version-authority-is-this-tree, because this check measures the content id and not the number: the
     tree it copies is the only place the version it stamps can come from, and naming that is what the
     stamper now requires instead of preserving silently. Passing a product's package.json here would
     make the id check depend on a file it does not measure. */
  return execFileSync('node', [join(root, 'tools/release/stamp-build.mjs'), '--src', dir, '--product', p, '--version-authority-is-this-tree'], { encoding: 'utf8', stdio: 'pipe' });
}

function biggestShippedJs(dir) {
  const walk = (d, out = []) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(js|css|html)$/.test(e.name) && !/sw\.js$/.test(e.name)) out.push([p, statSync(p).size]);
    }
    return out;
  };
  return walk(dir).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

const rows = [];
for (const [name, spec] of Object.entries(products)) {
  if (name.startsWith('_') || !spec || typeof spec !== 'object') continue;
  const web = spec.web || {};
  if (!web.dir || (only && only !== name)) continue;
  const src = join(root, web.dir);
  /* A product whose tree lives in another repository is not in this checkout, and this check cannot copy
     what it cannot see. Saying that is different from calling the product's id broken: the first is a fact
     about this run, the second is a claim about the product, and on 11 December EON's entry made this check
     report "claims a content-addressed id and does not have one" for a tree it had never looked at. So the
     tree's own repository decides it - products.json web.build.owner, and only when it names a repository
     other than this one. A tree that is supposed to be here and is not is still a failure. */
  const owner = String((spec.web && spec.web.build && spec.web.build.owner) || spec.owner || '');
  const elsewhere = owner && owner !== 'aethongroup/aethon-desktop';
  if (!existsSync(src) && elsewhere) {
    rows.push({ product: name, id: '', idempotent: 'not run', moves: 'not run', away: `the tree ${web.dir} lives in ${owner}, which is not in this checkout`, why: '' });
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), `fleet-id-${name}-`));
  let row = { product: name, id: '', idempotent: 'not run', moves: 'not run', why: '' };
  try {
    /* A git work tree, not a copy. The id is a hash of the files git tracks, so a plain copy has no git
       to ask and the derivation refuses - which is the fix working, not a broken check. A work tree also
       keeps each product's real layout (LUCID reads ../lucid-desk-src/package.json, the others
       ../package.json), because it is the repository at HEAD, checked out somewhere else. */
    execFileSync('git', ['-C', root, 'worktree', 'add', '--detach', work, 'HEAD'], { stdio: 'pipe' });
    const tree = join(work, web.dir);
    /* The work tree must be clean before anything is stamped. A fresh work tree at HEAD is clean by
       construction, but saying so is what keeps this check about the commit rather than about the machine:
       if a step ever leaves a file behind, the next measurement is of that file. */
    const dirty = execFileSync('git', ['-C', work, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
    if (dirty) throw new Error(`the work tree at ${work} is not clean before stamping, so what this measures is the machine and not the commit: ${dirty.split('\n')[0]}`);
    const idFile = join(tree, web.build.file);
    /* A product whose id is content-addressed is asked for the derivation, not for whatever value its
       service worker happens to hold: the value in the file is what the stamp wrote, so reading it back
       proves the stamp ran and proves nothing about whether the id follows the content. products.json's
       web.build.content_addressed is the signal, which is why LUCID stopped being a special case here. */
    const contentAddressed = !!(products[name]?.web?.build?.content_addressed);
    const derive = () => execFileSync('python3', [join(root, 'tools/release/build-id.py'), name, '--from-tree', tree], { encoding: 'utf8' }).trim();
    const derived = contentAddressed ? derive() : idFromFile(name, idFile);
    row.id = derived;

    stamp(name, tree, row.id);
    const first = idFromFile(name, idFile);
    stamp(name, tree, row.id);
    const second = idFromFile(name, idFile);
    row.idempotent = first === second && first === row.id ? 'yes' : `no (${row.id} -> ${first} -> ${second})`;

    const target = biggestShippedJs(tree);
    if (!target) row.why = 'no shipped .js/.css/.html to change';
    else {
      appendFileSync(target, '\n/* one byte, for the check */\n');
      const after = contentAddressed ? derive() : idFromFile(name, idFile);
      row.moves = after !== row.id ? 'yes' : 'no';
      if (row.moves === 'no') row.why = `the id ${row.id} is a value in ${web.build.file} and does not move with the content`;

      /* And the property FERRY found missing on 2026-12-13: an untracked file in the tree must not move the
         id. The id hashed whatever was on disk, so a build output sitting in the directory gave one commit
         three ids - v7bc421d locally, v96fad7b in CI and in a git-archive extraction. This case fails on a
         disk walk and passes on a list of tracked files, which is the difference being fixed. */
      appendFileSync(join(tree, 'untracked-build-output.txt'), 'not in git\n');
      const withJunk = contentAddressed ? derive() : idFromFile(name, idFile);
      row.untracked = withJunk === after ? 'yes' : `no (${after} -> ${withJunk})`;
      if (row.untracked !== 'yes') row.why = 'an untracked file in the tree moved the id, so the id is a hash of the disk rather than of the build';
    }
  } catch (e) {
    row.why = String(e.message || e).split('\n')[0];
  } finally {
    try { execFileSync('git', ['-C', root, 'worktree', 'remove', '--force', work], { stdio: 'pipe' }); } catch (e) {}
    rmSync(work, { recursive: true, force: true });
  }
  rows.push(row);
}

/* products.json says which products claim a content-addressed id. The others are reported, not failed:
   a product whose id is typed into sw.js fails this check by construction, and a check that is red for a
   known reason every day stops being read. Flipping web.build.content_addressed is the migration. */
let failed = 0, typed = 0, away = 0;
for (const r of rows) {
  if (r.away) {
    away++;
    console.log(`away  ${r.product.padEnd(10)} id ${''.padEnd(12)} not tested here: ${r.away}`);
    continue;
  }
  const claims = !!(products[r.product]?.web?.build?.content_addressed);
  const ok = r.idempotent === 'yes' && r.moves === 'yes' && (r.untracked === undefined || r.untracked === 'yes');
  if (!ok && claims) failed++;
  if (!ok && !claims) typed++;
  const label = ok ? 'ok  ' : (claims ? 'FAIL' : 'typed');
  console.log(`${label}  ${r.product.padEnd(10)} id ${String(r.id).padEnd(12)} stamp twice: ${r.idempotent}   id moves with content: ${r.moves}   untracked file leaves it: ${r.untracked === undefined ? 'not run' : r.untracked}${r.why ? '   ' + r.why : ''}`);
}
if (typed) console.log(`\n${typed} product(s) carry an id typed into their tree and are not yet content-addressed; see web.build.content_addressed in products.json`);
if (away) console.log(`\n${away} product(s) declare a web tree in another repository (products.json web.build.owner); this checkout cannot see them, so their id was not tested here`);
if (failed) console.log(`${failed} product(s) claim a content-addressed id and do not have one`);
process.exit(failed ? 1 : 0);
