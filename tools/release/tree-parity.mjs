#!/usr/bin/env node
/* tree-parity.mjs - the web tree and the app trees must be the same bytes.
 *
 * Why: LUCID's app trees were synced by copying only the files that changed, so they drifted. The
 * v64 cut regressed 97 files to pre-rename copies while the web tree was current, and a name-level
 * comparison would not have said so. The only assertion that closes this is byte equality with a
 * declared list of app-only files, so a product whose trees are still copies fails and that failure
 * is the truth about that product.
 *
 *   node tree-parity.mjs --web DIR --app DIR [--allow native.js,...] [--floor 20]
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const WEB = arg('web', ''), APP = arg('app', '');
const ALLOW = new Set((arg('allow', '') || '').split(',').filter(Boolean));
const FLOOR = Number(arg('floor', '20'));
if (!WEB || !APP) { console.error('tree-parity: need --web and --app'); process.exit(2); }
const md5 = p => createHash('md5').update(readFileSync(p)).digest('hex');
const walk = (d, root = d, out = new Map()) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, root, out);
    else out.set(relative(root, p), md5(p));
  }
  return out;
};
if (!existsSync(WEB) || !existsSync(APP)) { console.error('tree-parity: one of the trees does not exist'); process.exit(2); }
const w = walk(WEB), a = walk(APP);
if (w.size < FLOOR || a.size < FLOOR) { console.error('FAIL floor: web ' + w.size + ' files, app ' + a.size + ', floor ' + FLOOR); process.exit(1); }
let bad = 0;
for (const [f, d] of w) {
  if (!a.has(f)) { console.error('FAIL missing from the app tree: ' + f); bad++; continue; }
  if (a.get(f) !== d) { console.error('FAIL different bytes: ' + f + ' (web ' + d + ', app ' + a.get(f) + ')'); bad++; }
}
for (const f of a.keys()) if (!w.has(f) && !ALLOW.has(f)) { console.error('FAIL only in the app tree, and not declared: ' + f); bad++; }
console.log(bad ? 'tree-parity: ' + bad + ' difference(s) between the web tree and the app tree'
                : 'tree-parity: ' + w.size + ' files byte-identical (' + ALLOW.size + ' declared app-only)');
process.exit(bad ? 1 : 0);
