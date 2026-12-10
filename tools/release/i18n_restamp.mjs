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
const carriers = ['sw.js', 'index.html', 'version.json'];
const prev = [];
for (const f of carriers) {
  const p = path.join(tree, f);
  if (!fs.existsSync(p)) { console.error('restamp: no ' + f + ' in ' + tree); process.exit(1); }
  const b = fs.readFileSync(p, 'utf8');
  const ids = [...new Set(b.match(/v[0-9a-f]{7,8}/g) || [])].filter((x) => x !== stamp);
  if (!ids.length) { if (!b.includes(stamp)) console.log('restamp: ' + f + ' carries no id to replace'); continue; }
  if (ids.length > 1) { console.error('restamp: ' + f + ' carries more than one id: ' + ids.join(', ')); process.exit(1); }
  prev.push(ids[0]);
  fs.writeFileSync(p, b.split(ids[0]).join(stamp));
}
const { count, fingerprint } = writeManifest(tree, stamp);
console.log(`restamped ${prev[0] || '(none)'} -> ${stamp}, ${count} files, fingerprint ${fingerprint}`);
