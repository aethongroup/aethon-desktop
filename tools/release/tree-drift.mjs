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
 *   node tools/release/tree-drift.mjs                 # every product in products.json
 *   node tools/release/tree-drift.mjs --product lucid
 *
 * --verdict-json PATH writes one machine-readable row per product so a calling workflow can tell a
 * drifted product from a check that could not run. Those are different findings and they must not
 * share a word: drift is a fact about a build, broken is a fact about this check. The exit code is
 * unchanged (1 when anything is not clean) so a caller that ignores the file still sees today's
 * behaviour.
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
const record = (name, status, detail) => findings.push({ product: name, status, detail });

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
    /* A content-addressed product keeps a placeholder in its source tree and the deploy writes the real
     * id into it, so the committed field is not an id at all. Reading it as one is a red that accuses the
     * site of being behind when the bytes are identical: LUCID's tree said "unstamped" while the live site
     * served vf1764be, and the derivation of that same tree is vf1764be. So when the field does not hold a
     * build id, derive the tree's id from its own bytes with the product's own derivation - the one the
     * deploy uses - rather than comparing a placeholder. Not a per-product exception: the rule is "derive
     * when the tree does not name an id", and it applies to whichever product stops naming one. */
    if (build.content_addressed && !/^v[0-9a-f]{7}$/.test(treeBuild)) {
      const derived = execFileSync('python3', ['tools/release/build-id.py', name, '--from-tree', dir], { encoding: 'utf8' }).trim();
      if (/^v[0-9a-f]{7}$/.test(derived)) {
        rows.push(`${name}: the tree names no id (${JSON.stringify(treeBuild)}); its own bytes derive ${derived}`);
        treeBuild = derived;
      }
    }
  } catch (e) {
    rows.push(`${name}: TREE UNREADABLE ${dir}/${file} (${e.message})`); bad++;
    record(name, 'broken', `the tree file ${dir}/${file} could not be read: ${e.message}`); continue;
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

  if (!treeBuild || !liveBuild) {
    rows.push(`${name}: NO BUILD ID (tree=${JSON.stringify(treeBuild)} live=${JSON.stringify(liveBuild)}) read from ${file}`);
    bad++;
    record(name, 'unmeasurable', !treeBuild && !liveBuild
      ? `neither the tree nor the live site names a build in ${file}`
      : !treeBuild ? `the tree is unstamped: ${dir}/${file} names no build` : `the live site names no build in ${site}/${file}`);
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
if (bad) { console.log(`\nRED: ${bad} product(s) do not have a live site that matches the committed tree`); process.exit(1); }
console.log('\nok: every product with a web tree serves the build its own tree names');
