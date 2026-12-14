#!/usr/bin/env node
/* Is the live site the committed tree?
 *
 * web-drift.yml compared the site's build number to the build inside the newest APK, so a site that is
 * behind its own tree read as no drift at all: LUCID's site sat at v864 with the update-card translator
 * fix not live, and every check in that file was green about it. This asks the question the file's name
 * promises, per product, using the facts products.json already holds: the web tree, the file that names
 * the build, and the regex that reads it.
 *
 * Both sides are read the same way, so a page that answers 200 with its own HTML cannot pass as a hit -
 * the regex finds no build in it and that is a failure, not a match.
 *
 * For a product whose id is content-addressed, the tree's id is DERIVED from its bytes rather than read
 * out of the file. Reading the field the deploy writes is checking the deploy's own homework: PRISM's
 * committed sw.js said v92be51a while its tree derived v75cc730 under the same definition, so the site
 * was behind its tree and this check was green about it. LUCID is the same shape the other way round -
 * its tree keeps the word "unstamped" and derives exactly the id its live site serves.
 *
 * The definition matters, and it travels as a number. 0e8a4b68 changed the derivation on 2026-12-09
 * (definition 2 leaves out _-prefixed files, which a live site can never serve back), so an id stored
 * before that and a fresh derivation are not comparable while both still look like ids. Rather than
 * trust a recorded number the site may not have, this asks both definitions: if the live id is what the
 * tree derives today the site is the tree, if it is what definition 1 derives the site is the tree as
 * it was stamped and the next deploy moves the id, and if it is neither the tree has moved since the
 * deploy - which is drift, and the detail names all three values.
 *
 *   node tools/release/tree-drift.mjs                 # every product in products.json
 *   node tools/release/tree-drift.mjs --product lucid
 *
 * --verdict-json PATH writes one machine-readable row per product so a calling workflow can tell a
 * drifted product from a check that could not run. Those are different findings and they must not share
 * a word: drift is a fact about a build, broken is a fact about this check. The exit code is unchanged
 * (1 when anything is not clean) so a caller that ignores the file still sees today's behaviour.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const only = opt('product');
const verdictPath = opt('verdict-json');

const products = JSON.parse(fs.readFileSync('tools/release/products.json', 'utf8'));
const rows = [];
const findings = [];
let bad = 0;
let incomparable = 0;
let unreadable = 0;
const record = (name, status, detail) => findings.push({ product: name, status, detail });

const derive = (name, dir, definition) => {
  const a = ['tools/release/build-id.py', name, '--from-tree', dir];
  if (definition) a.push('--def', String(definition));
  return execFileSync('python3', a, { encoding: 'utf8' }).trim();
};

for (const [name, p] of Object.entries(products)) {
  if (!p || typeof p !== 'object') continue;
  if (only && name !== only) continue;
  const web = p.web || {};
  const build = web.build || {};
  const dir = web.dir, file = build.file, rx = build.regex, site = p.site;
  if (!dir || !file || !rx || !site) continue;

  let treeBuild = '';
  try {
    const src = fs.readFileSync(`${dir}/${file}`, 'utf8');
    const m = src.match(new RegExp(rx));
    treeBuild = m ? m[1] : '';
  } catch (e) {
    /* A tree that lives in another repository is not a broken tree. products.json names the owner
       (eon: aethongroup/eon), so reading web/public from here can only ever fail - and that made this
       row "broken" on every run for eighteen hours, which taught everyone to skim past the job. A
       check that cannot see a tree has not found a defect in it: this is COULD-NOT-RUN with the tree
       named, and the gap it stands for is tracked as "every web surface deploys from a committed
       source" rather than left sitting in a red nobody owns. */
    /* The owner is declared on the build block (eon: build.owner aethongroup/eon), not on web. */
    const owner = String(build.owner || web.owner || '').trim();
    const here = String(process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop').trim();
    if (owner && owner.toLowerCase() !== here.toLowerCase()) {
      rows.push(`${name}: COULD-NOT-RUN - its tree ${dir} is in ${owner} and cannot be read from ${here}, so its drift was not measured`);
      record(name, 'unmeasurable', `its tree ${dir}/${file} is in ${owner}, which is not ${here}, so nothing in this repository can compare its stamps`);
      unreadable++;
      continue;
    }
    rows.push(`${name}: TREE UNREADABLE ${dir}/${file} (${e.message})`); bad++;
    record(name, 'broken', `the tree file ${dir}/${file} could not be read: ${e.message}`); continue;
  }

  // The id the tree's own bytes derive, under today's definition and under the first one.
  let derivedNow = '', derivedFirst = '';
  if (build.content_addressed) {
    try {
      derivedNow = derive(name, dir, null);
      derivedFirst = derive(name, dir, 1);
    } catch (e) {
      rows.push(`${name}: TREE UNDERIVABLE ${dir} (${e.message})`); bad++;
      record(name, 'broken', `the tree's own id could not be derived from ${dir}: ${e.message}`); continue;
    }
    /* The shape is the product's own declaration, defaulting to the fleet's 7 hex; eon publishes 8. */
    const idPattern = new RegExp(((p.web && p.web.build && p.web.build.fingerprint && p.web.build.fingerprint.id_pattern) || (p.web && p.web.build && p.web.build.id_pattern)) || '^v[0-9a-f]{7}$');
    if (!idPattern.test(derivedNow)) {
      rows.push(`${name}: NO DERIVED ID ${dir} (${JSON.stringify(derivedNow)})`); bad++;
      record(name, 'broken', `the derivation of ${dir} returned ${JSON.stringify(derivedNow)}, which is not an id`); continue;
    }
  }

  let liveBuild = '';
  try {
    const r = await fetch(`${site}/${file}`, { headers: { 'cache-control': 'no-cache' } });
    const src = await r.text();
    const m = src.match(new RegExp(rx));
    liveBuild = m ? m[1] : '';
    if (!r.ok) { rows.push(`${name}: LIVE ${r.status} from ${site}/${file}`); bad++;
      record(name, 'broken', `the live site answered ${r.status} for ${site}/${file}`); continue; }
  } catch (e) {
    rows.push(`${name}: LIVE UNREACHABLE ${site}/${file} (${e.message})`); bad++;
    record(name, 'broken', `the live site could not be reached at ${site}/${file}: ${e.message}`); continue;
  }

  /* Two ids derived under different definitions are not a disagreement about the tree; they are an
     unanswerable question. On 2026-12-11 the definition moved from 2 to 3 so that a version bump changes
     the id, which means every live site stamped under 2 is incomparable with a fresh derivation until its
     next deploy - and calling that "drift" would report a fact nobody measured. It exits 3 instead. */
  let liveDef = null;
  try {
    const vr = await fetch(`${site}/version.json`, { cache: 'no-store' });
    if (vr.ok) { const vj = await vr.json().catch(() => null); if (vj && vj.id_def != null) liveDef = Number(vj.id_def); }
  } catch (e) { /* an unreadable version.json leaves the definition unknown, handled below */ }

  if (!liveBuild) {
    rows.push(`${name}: NO BUILD ID on the live side (${site}/${file})`);
    bad++;
    record(name, 'unmeasurable', `the live site names no build in ${site}/${file}`);
    continue;
  }

  if (build.content_addressed) {
    const prodDef = Number(build.id_def || currentDef);
    if (liveDef === null && prodDef >= 3) {
      rows.push(`${name}: NOT COMPARABLE - this tree derives under definition ${prodDef} and the live site records no definition, so the two ids answer different questions (live ${liveBuild}, tree ${derivedNow})`);
      record(name, 'unmeasurable', `the live site does not record which id definition stamped it, so its ${liveBuild} cannot be compared with a definition-${prodDef} derivation`);
      incomparable++;
      continue;
    }
    if (liveDef !== null && liveDef !== prodDef) {
      rows.push(`${name}: NOT COMPARABLE - the live site is stamped under id definition ${liveDef}, this tree derives under ${prodDef}; live ${liveBuild}, tree ${derivedNow}`);
      record(name, 'unmeasurable', `the live site's id is definition ${liveDef} and this tree's derivation is ${prodDef}, so the two ids answer different questions`);
      incomparable++;
      continue;
    }
    if (liveBuild === derivedNow) {
      rows.push(`${name}: live ${liveBuild} is what the tree derives (${dir}; the committed field says ${JSON.stringify(treeBuild)})`);
      record(name, 'clean', `live ${liveBuild} is what the tree's own bytes derive`);
      continue;
    }
    if (liveBuild === derivedFirst) {
      rows.push(`${name}: live ${liveBuild} matches the tree under definition 1; today's definition derives ${derivedNow}`);
      record(name, 'clean', `live ${liveBuild} matches the tree, stamped under id definition 1; the next deploy moves it to ${derivedNow}`);
      continue;
    }
    rows.push(`${name}: DRIFT - the tree derives ${derivedNow} (definition 1: ${derivedFirst}), the live site is ${liveBuild} (${site})`);
    bad++;
    record(name, 'drift', `the tree derives ${derivedNow} (definition 1: ${derivedFirst}), the live site is ${liveBuild}`);
    continue;
  }

  if (!treeBuild) {
    rows.push(`${name}: NO BUILD ID in the tree (${dir}/${file})`);
    bad++;
    record(name, 'unmeasurable', `the tree names no build in ${dir}/${file} and its id is not content-addressed`);
    continue;
  }
  if (treeBuild !== liveBuild) {
    rows.push(`${name}: DRIFT - the tree is ${treeBuild}, the live site is ${liveBuild} (${site})`);
    bad++;
    record(name, 'drift', `the tree is ${treeBuild}, the live site is ${liveBuild}`);
    continue;
  }
  rows.push(`${name}: live ${liveBuild} matches the tree`);
  record(name, 'clean', `live ${liveBuild} matches the tree`);
}

console.log(rows.join('\n'));

if (verdictPath) {
  const counts = { clean: 0, drift: 0, unmeasurable: 0, broken: 0 };
  for (const f of findings) counts[f.status] = (counts[f.status] || 0) + 1;
  fs.writeFileSync(verdictPath, JSON.stringify({ products: findings, counts }, null, 2) + '\n');
  console.log(`\nverdict written to ${verdictPath}: ${JSON.stringify(counts)}`);
}

if (incomparable) console.log(`\nCOULD-NOT-RUN: ${incomparable} product(s) carry an id derived under a different definition, so whether they drift was not measured`);
if (bad) { console.log(`\nRED: ${bad} product(s) do not have a live site that matches the committed tree`); process.exit(1); }
if (unreadable) {
  const names = findings.filter(f => f.status === 'unmeasurable' && /which is not /.test(f.detail)).map(f => f.product);
  console.log(`\nCOULD-NOT-RUN: ${unreadable} product(s) have a tree that is not in this repository, so their drift was not measured: ${names.join(', ')}`);
}
/* Both unmeasured cases are the same verdict - COULD-NOT-RUN, exit 3 - and both say which product and
   why before the exit, so a reader never sees one of them and infers the other did not happen. */
if (incomparable || unreadable) process.exit(3);
/* The count, because "every product" without one is a sentence a reader cannot check: a pass over two
 * products and a pass over six read identically. counts is what this run actually recorded, per state. */
console.log(`\nok: every product with a web tree serves the build its own tree names - counts ${JSON.stringify(counts)}`);
