// A rebuild is the same version built again, and the suffix says which build of it.
//
// cortex-desktop-v5.87.1 and cortex-desktop-v5.87.1-r35 both exist. The router reported the windows row's
// version as "5.87.1-r35", which is not a version: every caller that compares it, or matches it against
// the version it already runs, gets a string that will never equal 5.87.1 even though that is the build.
// And the two tags compare equal, so which one a person gets was the order the release list arrived in.
//
// The rule: the version is 5.87.1 for both, and the rebuild is newer than the plain build of the same
// version - so it is ordered first in the descending order this router sorts with.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC = 'tools/release/datum-dl-worker/worker.js';
const src = fs.readFileSync(SRC, 'utf8');
const shimPath = path.join(os.tmpdir(), 'dl-rebuild-' + process.pid + '.mjs');
fs.writeFileSync(shimPath, src + '\nexport { versionOf, cmpTagsDesc };\n');
const R = await import(pathToFileURL(shimPath).href);
fs.rmSync(shimPath, { force: true });

const P = 'cortex-desktop-v';
let failures = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ' -> ' + JSON.stringify(got) + (ok ? '' : ', expected ' + JSON.stringify(want)));
};

// The two tags that exist, read from the provider on 2026-12-12.
check('plain build states 5.87.1', R.versionOf({ tag: P + '5.87.1' }, P), '5.87.1');
check('rebuild states 5.87.1, not 5.87.1-r35', R.versionOf({ tag: P + '5.87.1-r35' }, P), '5.87.1');

// Descending order: negative means the first argument is the newer one.
check('the rebuild sorts after the plain build', R.cmpTagsDesc(P + '5.87.1-r35', P + '5.87.1', P) < 0, true);
check('and the plain build sorts after it, the other way round', R.cmpTagsDesc(P + '5.87.1', P + '5.87.1-r35', P) > 0, true);

// The suffix must not outrank a real version bump, and a higher rebuild must outrank a lower one.
check('a new version still beats any rebuild', R.cmpTagsDesc(P + '5.87.2', P + '5.87.1-r35', P) < 0, true);
check('r36 beats r35', R.cmpTagsDesc(P + '5.87.1-r36', P + '5.87.1-r35', P) < 0, true);

// Nothing else moves: a content-id tag still states its content id, and a stated version is still the
// fallback for a tag that carries none.
check('a content-id tag states its id', R.versionOf({ tag: 'prism-web-vf1c1ad9' }, 'prism-web-v'), 'f1c1ad9');
check('a tag with no version falls back to the release', R.versionOf({ tag: 'ferry-web-vab8b440', v: '1.4.2' }, 'ferry-web-v'), '1.4.2');

if (failures) { console.log('FAIL: ' + failures + ' case(s) did not hold'); process.exit(1); }
console.log('every case held: a rebuild states its version and sorts after the plain build of it');
