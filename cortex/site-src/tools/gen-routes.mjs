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

const pub = process.argv.includes('--check') ? 'public' : (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'public');
const out = path.join(pub, '_routes.json');

const exclude = ['/'];
// byte order, not localeCompare: the sort has to give the same answer on every machine, and a
// locale-dependent one gave CI a different file from the one committed.
for (const e of fs.readdirSync(pub, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
  if (e.name === '_routes.json' || e.name === '_headers') continue; // host config, not a served path
  exclude.push(e.isDirectory() ? `/${e.name}/*` : `/${e.name}`);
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
