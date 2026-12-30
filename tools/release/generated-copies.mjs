#!/usr/bin/env node
/* Every generated copy in this tree must equal what its generator produces.
 *
 * Four generated copies fell behind their source in one day: the web tree's id, the desk's console page,
 * the phone page and the CORTEX pair. Each was found by a person noticing, which is not a check. This is
 * the one command that asks all of them, and it names the file and the two digests when a copy is stale -
 * a sentence like "the tree is out of date" only tells the next person that something is wrong.
 *
 * TWO MODES, AND THEY DO DIFFERENT THINGS.
 *
 *   no flags   compares only. It runs no generator, every failure names the file, both digests and the exact
 *              command that regenerates it, and this is what pre-push and CI call. A gate that repairs its own
 *              finding has two failure modes and no verdict - it passes because the repair worked, hiding the
 *              stale copy that was committed, or it fails on the repair and says nothing about the copy.
 *   --update   repairs, then re-checks. It runs each copy's recorded fix command IN THE ORDER THE CHECKS ARE
 *              LISTED, which is the console bundle first because the two pages are derived from it, and it
 *              makes at most two passes: a page built from a bundle that was itself stale is the case the
 *              order fixes, and a second failure is the generator's problem, not the copy's. This is for a
 *              person or a lane before pushing, never for a gate.
 *
 * The order is the part that bites: on 2026-12-18 the copies were regenerated without rebuilding the console,
 * the desk page that came out had lost the Lift treatment, and the check said "0 stale" - right about the
 * wrong thing, because the copies agreed with a stale generator. --update does that order for you; a hand
 * regeneration has to do it itself.
 *
 * Usage: node tools/release/generated-copies.mjs [--quiet] [--update]
 * Exit:  0 every copy matches its generator, 1 a copy does not, 3 a check could not run.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const quiet = process.argv.includes('--quiet');
const update = process.argv.includes('--update');
/* --only <name,name>: run the checks whose name contains one of these. A lane checks the copies it ships and
 * leaves the rest to the lane that produces them - the desk release was failing on the console bundle, which
 * it does not carry, and a gate reaching outside its own subject blocks a release for something it cannot fix. */
const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg > -1 ? String(process.argv[onlyArg + 1] || '').split(',').map((x) => x.trim()).filter(Boolean) : null;
const wanted = (name) => !ONLY || ONLY.some((o) => name.includes(o));

/* Each check is the generator's own comparison, run rather than reimplemented: a second opinion about
 * what a copy should contain is the drift this file exists to prevent.
 *
 * fix: the command that regenerates the copy, in the order the checks are listed - the console bundle
 * first, because the two pages are derived from it and a page built from a stale bundle is still stale. */
const BUNDLE_PATH = path.join(os.tmpdir(), 'generated-copies-bundle-' + process.pid + '.mjs');
process.on('exit', () => { try { fs.unlinkSync(BUNDLE_PATH); } catch {} });

const CHECKS = [
  {
    name: 'console bundle',
    /* Not a comparison: dist/ is not committed, so the question is whether this checkout has a bundle at all.
       Absent is COULD-NOT-RUN with the command, never a build from inside the gate. */
    run: () => {
      /* BUILT HERE, INTO A TEMP FILE, AND NOT READ FROM dist/. dist/ is not committed, so whatever sits there
       * is what a previous local build left: measured 2026-12-24, a working clone's stale bundle said the
       * committed desk page was wrong (423332 bytes on disk against 421714 "console builds") while a fresh
       * clone of the same commit answered COULD-NOT-MEASURE because the file was not there at all. A verdict
       * that depends on which machine ran it is not a verdict. --bundle-out joins the sources and touches no
       * dependant, so this cannot repair the finding it is about to report. */
      try {
        execFileSync('node', ['ident-console/build.mjs', '--bundle-out', BUNDLE_PATH], { encoding: 'utf8', stdio: 'pipe' });
      } catch (e) {
        const err = new Error('COULD-NOT-MEASURE: ident-console/build.mjs could not join its sources into a bundle in this checkout ('
          + String((e && (e.stderr || e.message)) || e).trim().split('\n').slice(-1)[0] + '), so the pages derived from it were not compared.');
        err.status = 3;
        throw err;
      }
      return 'ident-console sources joined into a bundle for this run, touching no dependant\n';
    },
    fix: ['node', ['ident-console/build.mjs']],
  },
  {
    name: 'desk console page',
    needsBundle: true,
    run: () => execFileSync('node', ['tools/release/console-page-sync.mjs', '--check', '--bundle', BUNDLE_PATH], { encoding: 'utf8', stdio: 'pipe' }),
    fix: ['node', ['tools/release/console-page-sync.mjs', '--write']],
  },
  {
    name: 'web tree (page, catalogue, 96 language packs)',
    run: () => execFileSync('node', ['ident-web/build.mjs', '--check'], { encoding: 'utf8', stdio: 'pipe' }),
    fix: ['node', ['ident-web/build.mjs']],
  },
  {
    name: 'phone page and its packs',
    run: () => execFileSync('node', ['tools/release/build-phone-page.mjs', '--check'], { encoding: 'utf8', stdio: 'pipe' }),
    fix: ['node', ['tools/release/build-phone-page.mjs']],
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
    fix: () => fs.copyFileSync('android/sentrix/assets/catalog.js', 'sentrix-desk-src/src/ui/catalog.js'),
  },
  {
    name: 'catalogue prose source',
    /* The catalogue's Arabic template prose is a copy of the engine source's own descriptions, and nothing else
       in this tree compares the two: the web tree and the desk copy are both copies OF the catalogue, so they
       agree with it while it disagrees with the engine. The catalogue is not generated in this repo, so there is
       no fix command - the repair is a person changing both files, and a gate that wrote Arabic by script would
       be inventing the prose it is supposed to be checking. */
    run: () => execFileSync('node', ['ident-console/tools/catalog-source-check.mjs'], { encoding: 'utf8', stdio: 'pipe' }),
  },
];

/* dist/ is not committed, so a fresh checkout has no bundle for the desk-page check to read. Run the
   generator rather than reporting a missing file as "could not measure" on a clean machine. */
/* dist/ is not committed, so a fresh checkout has no bundle for the page checks to read. That is a fact about
 * this checkout, not a finding about the tree: the checks below report COULD-NOT-RUN and name the command,
 * and nothing here runs it. */

function sweep() {
  let bad = 0, couldNotRun = 0;
  const failed = [];
  const details = [];
  /* A CHECK THAT READS THE BUNDLE CANNOT PASS WITHOUT THE STEP THAT WRITES IT. `--only 'desk console page'`
   * used to filter out the bundle step and then report COULD-NOT-MEASURE for the page, because the temp
   * bundle it compares against had never been made - a filter that makes a check impossible to pass is the
   * instrument answering a question nobody asked. Measured 2026-12-31: the full run was green and the same
   * check under --only could not measure. So the bundle step runs whenever any selected check needs it. */
  const bundleNeeded = CHECKS.some((c) => c.needsBundle && wanted(c.name));
  for (const c of CHECKS) {
    if (!wanted(c.name) && !(c.needsBundle === undefined && bundleNeeded && c.name === 'console bundle')) continue;
    try {
      const out = c.run();
      if (!quiet) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
      if (!quiet) console.log(`ok    ${c.name}`);
    } catch (e) {
      const out = String((e.stdout || '') + (e.stderr || '')).trim();
      const notRun = e.status === 3 || /COULD-NOT-MEASURE/.test(out);
      if (notRun) { couldNotRun++; console.log(`COULD-NOT-RUN ${c.name}\n${out}`); }
      else {
        bad++; failed.push(c);
        /* The generator's own refusal line, kept so the summary at the end can name the copy and both
           digests again: the last lines of a failed step are what a reader sees first, and "2 stale" on
           its own says neither which copies nor how far off they are. */
        const lines = (out || e.message).split('\n').map((l) => l.trim()).filter(Boolean);
        const first = lines.find((l) => l.startsWith('FAIL')) || lines[0] || '';
        /* Both digests, always: the copy's and what the generator builds now. They are usually on their
           own lines under the refusal, so they are carried rather than assumed to be inside it. */
        const dig = lines.filter((l) => l.includes('sha256')).slice(0, 2).join(' | ');
        details.push(`${c.name}: ${first}${dig && !first.includes('sha256') ? '\n      ' + dig : ''}`);
        console.log(`FAIL  ${c.name}\n${out || e.message}`);
      }
    }
  }
  return { bad, couldNotRun, failed, details };
}

function applyFixes(checks) {
  let ran = 0, skipped = [];
  for (const c of checks) {
    if (!c.fix) { skipped.push(c.name); continue; }
    if (typeof c.fix === 'function') {
      c.fix();
      console.log(`fixed ${c.name}: copied the file it is a copy of`);
    } else {
      const [cmd, args] = c.fix;
      execFileSync(cmd, args, { stdio: 'pipe' });
      console.log(`fixed ${c.name}: ${cmd} ${args.join(' ')}`);
    }
    ran++;
  }
  return { ran, skipped };
}

let { bad, couldNotRun, failed, details } = sweep();

if (update && failed.length) {
  const { skipped } = applyFixes(failed);
  if (skipped.length) {
    console.log(`no regeneration command for: ${skipped.join(', ')}`);
  }
  /* Two passes at most: a page built from a bundle that was itself stale is the case the order above
     fixes, and if a second pass still fails, the generator is the thing to look at, not the copy. */
  ({ bad, couldNotRun, failed, details } = sweep());
  if (failed.length) {
    const { skipped: again } = applyFixes(failed);
    ({ bad, couldNotRun, failed, details } = sweep());
    if (again.length) console.log(`still no regeneration command for: ${again.join(', ')}`);
  }
}

console.log(`generated copies: ${CHECKS.filter((c) => wanted(c.name)).length} checked${ONLY ? ` (only: ${ONLY.join(', ')})` : ''}, ${bad} stale, ${couldNotRun} could not run`);
if (couldNotRun) process.exit(3);
if (bad && !update) {
  /* Said again, last, because a failed job is read from the bottom: a bare count next to any other line
     about a file reads like a path problem, and the copies with both digests are the whole answer. */
  console.log(`STALE COPIES (${bad}): each one is not what its own generator builds now`);
  for (const d of details) console.log(`  ${d}`);
  console.log('run this again with --update to regenerate the copies whose generator is recorded here.');
}
process.exit(bad ? 1 : 0);
