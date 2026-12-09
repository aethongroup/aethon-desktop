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
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const only = opt('product');

const products = JSON.parse(fs.readFileSync('tools/release/products.json', 'utf8'));
const rows = [];
let bad = 0;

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
    rows.push(`${name}: TREE UNREADABLE ${dir}/${file} (${e.message})`); bad++; continue;
  }

  let liveBuild = '';
  try {
    const r = await fetch(`${site}/${file}`, { headers: { 'cache-control': 'no-cache' } });
    const src = await r.text();
    const m = src.match(new RegExp(rx));
    liveBuild = m ? m[1] : '';
    if (!r.ok) { rows.push(`${name}: LIVE ${r.status} from ${site}/${file}`); bad++; continue; }
  } catch (e) {
    rows.push(`${name}: LIVE UNREACHABLE ${site}/${file} (${e.message})`); bad++; continue;
  }

  if (!treeBuild || !liveBuild) {
    rows.push(`${name}: NO BUILD ID (tree=${JSON.stringify(treeBuild)} live=${JSON.stringify(liveBuild)}) read from ${file}`);
    bad++; continue;
  }
  if (treeBuild !== liveBuild) {
    rows.push(`${name}: DRIFT - the tree is ${treeBuild}, the live site is ${liveBuild} (${site})`);
    bad++; continue;
  }
  rows.push(`${name}: live ${liveBuild} matches the tree`);
}

console.log(rows.join('\n'));
if (bad) { console.log(`\nRED: ${bad} product(s) do not have a live site that matches the committed tree`); process.exit(1); }
console.log('\nok: every product with a web tree serves the build its own tree names');
