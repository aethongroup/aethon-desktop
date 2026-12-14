#!/usr/bin/env node
/* Restamp a content-addressed product tree after a write, through the product's own manifest writer.
 *
 * A pack fill changes the bytes the build id derives from, so the id in sw.js, index.html and
 * version.json is stale and manifest-files.json describes bytes the tree no longer has. The repair is
 * not a second copy of either rule: the id comes from tools/release/build-id.py --from-tree, the same
 * program build.mjs calls, and the list comes from the product's own writeManifest module - the same
 * function build.mjs calls. This file only decides which fields carry the id and when to write.
 *
 * Usage: node tools/release/i18n_restamp.mjs --tree cortex/site-src/public --module cortex/site-src/tools/stamp-manifest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const tree = opt('--tree');
const modPath = opt('--module');
if (!tree) { console.error('restamp: --tree <dir> is required'); process.exit(1); }
if (!modPath) { console.error('restamp: --module <stamp-manifest.mjs> is required - the manifest writer belongs to the product, not to this script'); process.exit(1); }
if (!fs.existsSync(modPath)) { console.error('restamp: no manifest writer at ' + modPath); process.exit(1); }
const { writeManifest } = await import(path.resolve(modPath));
const here = path.dirname(new URL(import.meta.url).pathname);
const product = opt('--product') || path.basename(path.dirname(path.dirname(tree)));
const stamp = execFileSync('python3', [path.join(here, 'build-id.py'), product, '--from-tree', tree], { encoding: 'utf8' }).trim();
if (!/^v[0-9a-z]+$/.test(stamp)) { console.error('restamp: build-id.py printed ' + JSON.stringify(stamp)); process.exit(1); }
/* Each carrier is addressed by the field it means, never by "whatever id this file holds".
 *
 * The previous version scanned every carrier for a v-hex token and replaced the one that did not already
 * match. On a tree whose build field was already correct, the only token left to replace was version.json's
 * SERVER field - so a restamp quietly rewrote the server build id to the site's build id and said nothing.
 * Found on CORTEX 2026-12-13 (v8b4096e -> vbab3df1), by reading the diff, which is not a check.
 *
 * So: the service worker's cache name, the page's <meta name="build"> and version.json's build field, each
 * read through the pattern products.json declares for that product. A carrier whose field is not there is a
 * refusal, not a skip: a tree that cannot name the field cannot be restamped by this tool, and guessing is
 * how the server field got written the first time.
 */
const SPEC_PATH = path.join(here, 'products.json');
const spec = JSON.parse(fs.readFileSync(SPEC_PATH, 'utf8'))[product];
if (!spec) { console.error('restamp: products.json has no entry for ' + JSON.stringify(product) + ', so this tool does not know which fields carry the id'); process.exit(1); }
const webSpec = spec.web || {};
const swRe = webSpec.build && webSpec.build.regex ? new RegExp(webSpec.build.regex) : null;
const pageRe = ((webSpec.published_pointer && webSpec.published_pointer.derived) || [])
  .map((d) => d.regex).find((r) => /meta/.test(r));
if (!swRe) { console.error('restamp: products.json declares no web.build.regex for ' + product + ', so the cache name cannot be addressed'); process.exit(1); }
if (!pageRe) { console.error('restamp: products.json declares no <meta> pointer for ' + product + ', so the page stamp cannot be addressed'); process.exit(1); }

const swap = (file, re, get, set) => {
  const p = path.join(tree, file);
  if (!fs.existsSync(p)) { console.error('restamp: no ' + file + ' in ' + tree); process.exit(1); }
  const b = fs.readFileSync(p, 'utf8');
  const m = b.match(new RegExp(re));
  if (!m || m[1] === undefined) {
    console.error('restamp: ' + file + ' does not carry the field this tool writes (pattern ' + re + '), so nothing was changed. A restamp that guesses which value is the build id is how the server field got overwritten on 2026-12-13.');
    process.exit(1);
  }
  return { file, p, before: m[1], after: set, body: b.replace(new RegExp(re), (all, id) => all.replace(id, set)) };
};

const edits = [
  swap('sw.js', swRe.source, null, stamp),
];
// The page carries TWO metas, and the restamp wrote only one of them. products.json's published_pointer
// reads <meta name="build">, and products.json's build.meta names the product's own meta - lucid-build for
// LUCID - which the deploy writes and the page shows. On 2026-12-14 that second one was left behind:
// lucid-web/index.html carried content="v7188a5f" in lucid-build while its build meta, sw.js and
// version.json all said vf27fe9f, so the tree held a stale carrier in the page a visitor loads and the next
// reader to grep for the old id found it. The derivation already normalises both names (build-id.py:390),
// so writing it cannot move the id - leaving it stale is only a lie in the file.
{
  const p = path.join(tree, 'index.html');
  const b = fs.readFileSync(p, 'utf8');
  const m = b.match(new RegExp(pageRe));
  if (!m || m[1] === undefined) {
    console.error('restamp: index.html does not carry the field this tool writes (pattern ' + pageRe + '), so nothing was changed. A restamp that guesses which value is the build id is how the server field got overwritten on 2026-12-13.');
    process.exit(1);
  }
  let body = b.replace(new RegExp(pageRe), (all, id) => all.replace(id, stamp));
  const metaName = webSpec.build && webSpec.build.meta;
  if (metaName) {
    const metaRe = new RegExp('(<meta\\s+name=["\']' + metaName.replace(/-/g, '\\-') + '["\']\\s+content=["\'])([^"\']*)(["\'])');
    const m2 = body.match(metaRe);
    if (m2) {
      console.log('restamp: index.html: <meta name="' + metaName + '">: ' + m2[2] + ' -> ' + stamp);
      body = body.replace(metaRe, (all, a, id, c) => a + stamp + c);
    } else {
      console.log('restamp: index.html carries no <meta name="' + metaName + '">, so there is nothing to write there (the deploy writes it)');
    }
  }
  edits.push({ file: 'index.html', p, before: m[1], after: stamp, body });
}
// version.json is JSON, so it is edited as a field rather than as text.
{
  const p = path.join(tree, 'version.json');
  if (!fs.existsSync(p)) { console.error('restamp: no version.json in ' + tree); process.exit(1); }
  const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (typeof doc.build !== 'string' || !/^v[0-9a-f]{7,8}$/.test(doc.build)) {
    console.error('restamp: version.json has no build field to write (got ' + JSON.stringify(doc.build) + '), so nothing was changed');
    process.exit(1);
  }
  edits.push({ file: 'version.json', p, before: doc.build, after: stamp, json: doc });
}
for (const e of edits) {
  if (e.json) { e.json.build = stamp; fs.writeFileSync(e.p, JSON.stringify(e.json, null, 2) + '\n'); }
  else fs.writeFileSync(e.p, e.body);
  console.log('restamp: ' + e.file + ': ' + e.before + ' -> ' + stamp);
}
const prev = [edits[0].before];
const { count, fingerprint } = writeManifest(tree, stamp);
console.log(`restamped ${prev[0] || '(none)'} -> ${stamp}, ${count} files, fingerprint ${fingerprint}`);
