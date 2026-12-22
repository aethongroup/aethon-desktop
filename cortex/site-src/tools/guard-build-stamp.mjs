/* One build number, four places.
   The page's <meta name="build">, the service worker's cache name, version.json and manifest-files.json
   are all written from the same stamp in build.mjs. If one of them drifts, a check that reads a single
   field can report a build the app is not running - which is how a package shipped 22 hours behind the
   site without anything noticing. This fails the build instead of shipping a disagreement.
   FORGE found its /version.json answering 200 with half a megabyte of HTML: a check that reads nothing
   looks exactly like a pass, so a missing field is a failure here, not a skip.

   BUT A GUARD MUST KNOW WHICH KIND OF FILE IT IS MISSING, because the two absences mean opposite things.
   A file this build WRITES and the repository does not carry (public/version.json) missing means nothing was
   built: there is no defect to find and no fact to report, so the answer is COULD-NOT-RUN. A file the
   repository CARRIES (public/index.html, public/sw.js, public/manifest-files.json) missing means something was
   lost or never committed, and that is a FAIL. On 2026-12-22 this guard reported the first as the second -
   "build stamp: FAIL - cannot read public/version.json" - in a job that had only run npm ci, which sent the
   reader to inspect a file that had never existed instead of to the tree that had never been built. That is the
   general rule, not a CORTEX rule: a guard that cannot tell a written file from a carried one will eventually
   describe an unbuilt tree as a broken one. */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const fail = (msg) => { console.error('build stamp: FAIL - ' + msg); process.exit(1); };
/* A file this build WRITES and a file the repository CARRIES are two different absences, and saying the same
   sentence for both is how a red got misread on 2026-12-22: hygiene-checks ran this guard on a checkout it had
   only run `npm ci` in, so public/version.json had never been written, and the log said "build stamp: FAIL -
   cannot read public/version.json" - a fact about a file that was never produced, pointing the reader at the
   file instead of at the tree that was never built. A missing build output is COULD-NOT-RUN (3): nothing here
   says the stamp is wrong, it says the stamp was not measured. A missing committed file is still a FAIL. */
const BUILD_OUTPUTS = new Set(['public/version.json']);
const read = (f) => {
  try { return readFileSync(f, 'utf8'); }
  catch {
    if (BUILD_OUTPUTS.has(f)) {
      console.error('COULD-NOT-RUN: ' + f + ' is written by this build and is not in the tree, so the tree was '
        + 'not built here and the four places were not compared. Nothing is wrong with the stamp; nothing about '
        + 'it was measured. Build it (npm ci, then node build.mjs, which runs this guard itself) and run again.');
      process.exit(3);
    }
    fail('cannot read ' + f);
  }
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

/* The version is not the build id, but a reader takes both from this one file: a live /version.json that
   carries a build and no version is how a package ends up reporting a number nothing can match to a
   package.json. The value comes from package.json beside the tree, so it is read back from there. */
let pkg;
try { pkg = JSON.parse(read('package.json')); } catch { fail('cortex/site-src/package.json is not JSON'); }
if (!/^\d+\.\d+\.\d+$/.test(version.version || '')) fail('public/version.json carries no x.y.z version (read ' + JSON.stringify(version.version) + ')');
if (version.version !== pkg.version) fail('version.json says version ' + version.version + ', package.json says ' + pkg.version);
console.log('build stamp: version ' + version.version + ' is package.json\'s');

/* Four files agreeing is not the same as being right: they are all written from one value, so a value
   that is not this tree's would agree perfectly and describe the wrong bytes. The id is a hash of the
   web tree itself (tools/release/build-id.py --from-tree), so it moves when one byte of the shell moves
   and cannot be moved by a commit anywhere else in the repo. */
const derived = execFileSync('python3', [new URL('../../../tools/release/build-id.py', import.meta.url).pathname, 'cortex', '--from-tree', 'public'], { encoding: 'utf8' }).trim();
if (meta !== derived) fail('the build id is not this tree: the page says ' + meta + ', the bytes derive ' + derived);
console.log('build stamp: the id is the tree, ' + derived);
