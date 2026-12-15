#!/usr/bin/env node
/* Write public/_routes.json: every path invokes Functions, every file that actually exists does not.
 *
 * Why this is not optional: without a routes file wrangler generates one, and the one it generated on
 * 2026-12-10 did not route the root catch-all, so a missing file answered the 404 page in text/html
 * while the JSON contract said it should answer JSON. The routes file is the thing that decides whether
 * a handler ever runs, so it is generated from the tree rather than assumed.
 *
 * Rules budget: Cloudflare allows 100 include+exclude entries. This writes one include plus one entry
 * per top-level file and per directory (wildcarded), and refuses to write more than 100.
 *
 *   node tools/gen-routes.mjs            # write public/_routes.json
 *   node tools/gen-routes.mjs --check    # exit 1 if the committed file is not what the tree produces
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Resolved from this file, not from the caller's working directory: deploy-cortex.sh runs it from the
// repo root, where a relative 'public' does not exist, and the first run of this check failed for that
// reason instead of for the routes. A check that cannot find its input must say so, not report a mismatch.
const here = path.dirname(fileURLToPath(import.meta.url));
const argDir = process.argv.slice(2).find((a) => !a.startsWith('--'));
const pub = path.resolve(argDir || path.join(here, '..', 'public'));
const out = path.join(pub, '_routes.json');
if (!fs.existsSync(pub) || !fs.statSync(pub).isDirectory()) {
  console.error(`FAIL: cannot read the site tree at ${pub}`);
  process.exit(1);
}

// Generated into public/ by the build and by the stamp, and served as static files. They are listed here
// rather than discovered, because a routes file that depends on whether a build has run yet is a routes
// file that differs between a clean checkout and a built one - and the deploy compares the committed file
// to the tree. version.json is the one that moved: the build writes it, build-id.py leaves it out of the
// hash, and on a tree where the build had not run it silently fell out of this list.
const GENERATED = new Set(['version.json']);
// One list, sorted by name, whether or not the file is there yet: a generated entry is declared above and
// merged with what the tree holds, so the routes file is the same on a clean checkout and on a built tree.
const entries = new Map();
for (const e of fs.readdirSync(pub, { withFileTypes: true })) {
  if (e.name === '_routes.json' || e.name === '_headers') continue; // host config, not a served path
  entries.set(e.name, e.isDirectory());
}
for (const n of GENERATED) if (!entries.has(n)) entries.set(n, false);
// byte order, not localeCompare: the sort has to give the same answer on every machine, and a
// locale-dependent one gave CI a different file from the one committed.
const exclude = ['/'];
for (const [name, isDir] of [...entries].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) {
  exclude.push(isDir ? `/${name}/*` : `/${name}`);
}
const routes = { version: 1, include: ['/*'], exclude };
const text = JSON.stringify(routes, null, 1) + '\n';
if (routes.include.length + routes.exclude.length > 100) {
  console.error(`FAIL: ${routes.include.length + routes.exclude.length} rules, and Pages allows 100`);
  process.exit(1);
}

if (process.argv.includes('--check')) {
  let have = null;
  try { have = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { have = null; }
  const same = have && JSON.stringify(have) === JSON.stringify(routes);
  if (!same) {
    console.error(`FAIL: ${out} is not what the tree produces. Run: node tools/gen-routes.mjs`);
    process.exit(1);
  }
  console.log(`${out}: ${routes.include.length} include + ${routes.exclude.length} exclude, matches the tree`);
  process.exit(0);
}
fs.writeFileSync(out, text);
console.log(`${out}: include /*, exclude ${routes.exclude.length} static paths (${routes.include.length + routes.exclude.length} of 100 rules)`);
