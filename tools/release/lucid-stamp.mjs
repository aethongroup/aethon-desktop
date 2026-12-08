#!/usr/bin/env node
/* Write LUCID's reported build from the build itself, the way stamp-build.mjs does for PRISM.
 *
 * LUCID's service worker names its cache with `const C = "vNNN"` rather than a CACHE="prism-static-..."
 * line, so the shared stamp script cannot read it and the meta was left at whatever number was typed
 * the day it was added. That number is the one a person or a tool reads to ask "which build is live",
 * so it is written from the service worker at deploy time and never by hand.
 *
 * Usage:
 *   node tools/release/lucid-stamp.mjs --dir lucid-web          (stamps in place)
 *   node tools/release/lucid-stamp.mjs --dir lucid-web --out /tmp/deploy
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const dir = opt('dir', 'lucid-web');
const out = opt('out', '');
const swPath = path.join(dir, 'sw.js');
const htmlPath = path.join(dir, 'index.html');

const sw = fs.readFileSync(swPath, 'utf8');
const m = sw.match(/const C\s*=\s*"([^"]*)"/);
if (!m) { console.error(`FAIL [lucid-stamp]: ${swPath} carries no const C = "vNNN" to read the build from`); process.exit(1); }
const build = m[1];

const html = fs.readFileSync(htmlPath, 'utf8');
if (!/<meta name="build" content="[^"]*">/.test(html)) { console.error('FAIL [lucid-stamp]: index.html carries no <meta name="build"> to stamp'); process.exit(1); }
let stamped = html.replace(/<meta name="build" content="[^"]*">/, `<meta name="build" content="${build}">`);
if (/<meta name="lucid-build" content="[^"]*">/.test(stamped)) stamped = stamped.replace(/<meta name="lucid-build" content="[^"]*">/, `<meta name="lucid-build" content="${build}">`);

/* Every asset index.html pulls is cache-busted with a hand-typed ?v=NNN, and a file that changes
   without its number changing is a file the edge can keep serving from before the change. That is
   how a CSS fix shipped and never reached a browser. So the numbers are written from the build too,
   and the check below refuses a page that still points at an old one. */
const num = (build.match(/(\d+)/) || [])[1];
let bumped = 0;
if (num) {
  stamped = stamped.replace(/((?:src|href)="[^"?]+\.(?:js|css))\?v=\d+"/g, (m0, base) => {
    /* aethon-auth.js is the one exception, and it is the user's own instruction: its tag stays exactly
       <script src="aethon-auth.js?v=5" defer></script>. The file is served with cache-control: no-cache
       and an ETag, so it revalidates on every load and a new version still reaches the browser without
       the query number moving. */
    if (/aethon-auth\.js$/.test(base)) return m0;
    bumped++; return `${base}?v=${num}"`;
  });
}
const stale = [...stamped.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))\?v=(\d+)"/g)]
  .filter(x => !/aethon-auth\.js$/.test(x[1]))
  .filter(x => num && x[2] !== num).map(x => x[1] + '?v=' + x[2]);
if (stale.length) { console.error(`FAIL [lucid-stamp]: ${stale.join(', ')} still point at another build`); process.exit(1); }

const found = [...stamped.matchAll(/<meta name="(build|lucid-build)" content="([^"]*)">/g)].map(x => `${x[1]}=${x[2]}`);
if (new Set([...found.map(f => f.split('=')[1])]).size !== 1) { console.error(`FAIL [lucid-stamp]: the stamps disagree after stamping: ${found.join(' ')}`); process.exit(1); }

/* /version.json: a drift check that fetches a URL has to get JSON, not the app's HTML. Before this
   the path fell through to the single-page fallback and answered 200 with 55KB of index.html, so a
   check saw a hit and read nothing. Written from the same build string as the two stamps. */
const versionJson = JSON.stringify({ product: 'lucid', build, web: build }, null, 2) + '\n';
fs.writeFileSync(path.join(dir, 'version.json'), versionJson);

if (out) {
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(dir, out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), stamped);
  fs.writeFileSync(path.join(out, 'version.json'), versionJson);
} else {
  fs.writeFileSync(htmlPath, stamped);
}
console.log(`stamped ${build}: ${found.join(' ')}, ${bumped} asset reference(s) cache-busted to v${num}`);
