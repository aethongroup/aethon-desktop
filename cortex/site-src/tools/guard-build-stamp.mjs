/* One build number, four places.
   The page's <meta name="build">, the service worker's cache name, version.json and manifest-files.json
   are all written from the same stamp in build.mjs. If one of them drifts, a check that reads a single
   field can report a build the app is not running - which is how a package shipped 22 hours behind the
   site without anything noticing. This fails the build instead of shipping a disagreement.
   FORGE found its /version.json answering 200 with half a megabyte of HTML: a check that reads nothing
   looks exactly like a pass, so a missing field is a failure here, not a skip. */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const fail = (msg) => { console.error('build stamp: FAIL - ' + msg); process.exit(1); };
const read = (f) => {
  try { return readFileSync(f, 'utf8'); } catch { fail('cannot read ' + f); }
};

const meta = (read('public/index.html').match(/<meta name="build" content="([^"]+)">/) || [])[1];
if (!meta) fail('public/index.html carries no <meta name="build">');

const cache = (read('public/sw.js').match(/const CACHE = '([^']+)'/) || [])[1];
if (!cache) fail('public/sw.js carries no CACHE name');
const cacheStamp = cache.replace(/^cortex-/, '');
if (cacheStamp === cache) fail("public/sw.js CACHE is not named cortex-<build>");

let version;
try { version = JSON.parse(read('public/version.json')); } catch { fail('public/version.json is not JSON'); }
if (!version || !version.build) fail('public/version.json carries no build field');

let manifest;
try { manifest = JSON.parse(read('public/manifest-files.json')); } catch { fail('public/manifest-files.json is not JSON'); }
if (!manifest || !manifest.build) fail('public/manifest-files.json carries no build field');

const all = [meta, cacheStamp, version.build, manifest.build];
console.log('build stamp: page ' + meta + ' | cache ' + cacheStamp + ' | version.json ' + version.build + ' | manifest ' + manifest.build);
if (new Set(all).size !== 1) fail('the four disagree: ' + all.join(' / '));
console.log('build stamp: all four agree on ' + meta);

/* Four files agreeing is not the same as being right: they are all written from one value, so a value
   that is not this commit's would agree perfectly and describe the wrong tree. The id must be what the
   commit derives, through the one script that derives ids. */
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const derived = execFileSync('python3', [new URL('../../../tools/release/build-id.py', import.meta.url).pathname, 'cortex', '--from-commit', sha], { encoding: 'utf8' }).trim();
if (meta !== derived) fail('the build id is not the commit: the page says ' + meta + ', commit ' + sha.slice(0, 7) + ' derives ' + derived);
console.log('build stamp: the id is the commit, ' + derived);
