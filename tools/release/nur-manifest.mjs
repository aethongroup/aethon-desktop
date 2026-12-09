#!/usr/bin/env node
/* Write the Nur web manifest for a directory the deploy just published.
 *
 * Why this exists: the manifest used to be a file a person updated by hand after a deploy. It was
 * right for v103, the tree moved to v147, and the last step of a working Android pipeline stopped on
 * a number nobody bumped. A manifest is a description of bytes that were uploaded, so the deploy that
 * uploaded them is the only thing that can write it correctly.
 *
 * Usage:
 *   node tools/release/nur-manifest.mjs --dir <published dir> --stamp nur-web-v147 \
 *        --url https://<deployment>.nur-bpc.pages.dev [--out <path>] [--exclude a,b]
 *
 * The digest recipe is the one the site publishes in build.json and this reproduces it exactly:
 * sha256 over each file as 'path\0bytes\0sha256\n', sorted by path, UTF-8. The manifest's build.digest
 * is that digest's first 16 characters, which is what the site's build.json and the Android pin read.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir');
const stamp = arg('stamp');
const url = arg('url');
if (!dir || !stamp || !url) { console.error('usage: nur-manifest.mjs --dir DIR --stamp nur-web-vNNN --url URL [--out PATH] [--exclude a,b]'); process.exit(2); }
/* The repository directory also holds the manifest itself and the fetcher that reads it; neither is
   part of the published bundle, so both are excluded by default. A deploy passing its own output
   directory has nothing to exclude. */
const exclude = new Set(String(arg('exclude', 'nur-files.json,fetch-nur-web.py')).split(',').filter(Boolean));

function walk(root, rel = '') {
  const out = [];
  for (const name of readdirSync(path.join(root, rel)).sort()) {
    const r = rel ? rel + '/' + name : name;
    if (exclude.has(r)) continue;
    if (statSync(path.join(root, r)).isDirectory()) out.push(...walk(root, r));
    else out.push(r);
  }
  return out;
}

const files = walk(dir).map(p => {
  const b = readFileSync(path.join(dir, p));
  return { path: p, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') };
});
const bytes = files.reduce((n, f) => n + f.bytes, 0);
const digest = createHash('sha256')
  .update(files.map(f => `${f.path}\0${f.bytes}\0${f.sha256}\n`).join(''), 'utf8')
  .digest('hex');
const out = {
  product: 'Nur', slug: 'nur', count: files.length, bytes,
  deployment_url: url.replace(/\/+$/, ''),
  note: 'generated from the published bundle by tools/release/nur-manifest.mjs; every entry was hashed from the bytes that were uploaded',
  build: { stamp, files: files.length, bytes, digest: digest.slice(0, 16) },
  files,
};
const target = arg('out');
const json = JSON.stringify(out, null, 1) + '\n';
if (target) { writeFileSync(target, json); console.log(`wrote ${target}: ${files.length} files, ${bytes} bytes, stamp ${stamp}, digest ${digest.slice(0, 16)}`); }
else process.stdout.write(json);
