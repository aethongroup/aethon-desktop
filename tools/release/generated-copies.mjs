#!/usr/bin/env node
/* Every generated copy in this tree must equal what its generator produces.
 *
 * Four generated copies fell behind their source in one day: the web tree's id, the desk's console page,
 * the phone page and the CORTEX pair. Each was found by a person noticing, which is not a check. This is
 * the one command that asks all of them, and it names the file and the two digests when a copy is stale -
 * a sentence like "the tree is out of date" only tells the next person that something is wrong.
 *
 * Usage: node tools/release/generated-copies.mjs [--quiet]
 * Exit:  0 every copy matches its generator, 1 a copy does not, 3 a check could not run.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const quiet = process.argv.includes('--quiet');

/* Each check is the generator's own comparison, run rather than reimplemented: a second opinion about
 * what a copy should contain is the drift this file exists to prevent. */
const CHECKS = [
  {
    name: 'desk console page',
    run: () => execFileSync('node', ['tools/release/console-page-sync.mjs', '--check'], { encoding: 'utf8', stdio: 'pipe' }),
  },
  {
    name: 'web tree (page, catalogue, 96 language packs)',
    run: () => execFileSync('node', ['ident-web/build.mjs', '--check'], { encoding: 'utf8', stdio: 'pipe' }),
  },
  {
    name: 'phone page and its packs',
    run: () => execFileSync('node', ['tools/release/build-phone-page.mjs', '--check'], { encoding: 'utf8', stdio: 'pipe' }),
  },
  {
    name: 'console bundle',
    run: () => execFileSync('node', ['ident-console/build.mjs'], { encoding: 'utf8', stdio: 'pipe' }),
  },
  {
    name: 'desk catalogue beside the page',
    /* Not a generator's own check: the catalogue is one file that three trees carry a copy of, so the
       comparison is a digest against the file the engine source generates it into. */
    run: () => {
      const from = 'android/sentrix/assets/catalog.js', to = 'sentrix-desk-src/src/ui/catalog.js';
      const a = sha(from), b = sha(to);
      if (a !== b) {
        const e = new Error(`FAIL: ${to} is not the catalogue the tree carries.\n  source : ${from} ${fs.statSync(from).size} bytes, sha256 ${a}\n  copy   : ${to} ${fs.statSync(to).size} bytes, sha256 ${b}\n  Fix: cp ${from} ${to}`);
        e.couldNotRun = false;
        throw e;
      }
      return `PASS: ${to} is the catalogue the tree carries (sha256 ${a})\n`;
    },
  },
];

/* dist/ is not committed, so a fresh checkout has no bundle for the desk-page check to read. Run the
   generator rather than reporting a missing file as "could not measure" on a clean machine. */
if (!fs.existsSync('ident-console/dist/worker.mjs')) {
  execFileSync('node', ['ident-console/build.mjs'], { stdio: 'pipe' });
  console.log('built ident-console/dist/worker.mjs (it is not committed)');
}

let bad = 0, couldNotRun = 0;
for (const c of CHECKS) {
  try {
    const out = c.run();
    if (!quiet) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
    console.log(`ok    ${c.name}`);
  } catch (e) {
    const out = String((e.stdout || '') + (e.stderr || '')).trim();
    const notRun = e.status === 3 || /COULD-NOT-MEASURE/.test(out);
    if (notRun) { couldNotRun++; console.log(`COULD-NOT-RUN ${c.name}\n${out}`); }
    else { bad++; console.log(`FAIL  ${c.name}\n${out || e.message}`); }
  }
}
console.log(`generated copies: ${CHECKS.length} checked, ${bad} stale, ${couldNotRun} could not run`);
if (couldNotRun) process.exit(3);
process.exit(bad ? 1 : 0);
