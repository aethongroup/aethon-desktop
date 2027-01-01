#!/usr/bin/env node
/* PACK THE COMPLETE SOURCE ZIP, DETERMINISTICALLY, IN THE RELEASE PATH.
 *
 * Measured 2026-12-30: CORTEX's complete zip was made by hand outside CI, so release-artifacts.mjs - the check
 * that refuses a version with no changelog or no zip - could only ever run after the publish. A check that runs
 * after the publish is a post-mortem. This is the packer that gives the check something to look at before the
 * deploy, and it is deterministic: the same commit packs to the same bytes anywhere.
 *
 * WHAT IS IN IT, from CORTEX-ZIP-DEFINITION.md: one tree, cortex/site-src, at the root of the archive; the
 * generated files the repository does not hold (public/i18n/*.js and public/version.json) because the product
 * does not run without them, which is why the build must have run first; node_modules and .git left out.
 *
 * WHY IT IS DETERMINISTIC: zip stores each file's mtime, so the same tree on two machines packs to two archives.
 * Every file is staged into a copy whose mtimes are all ONE timestamp - the commit's own time - and then packed
 * with -X, which drops the extra fields (uid/gid, atimes) that vary between machines.
 *
 * THE COMMIT'S TIME IS THE ONLY CLOCK, AND THE ENVIRONMENT DOES NOT GET A VOTE. This file used to take
 * SOURCE_DATE_EPOCH from the environment ahead of git. The build machine ships SOURCE_DATE_EPOCH=1641013200 -
 * 2022-01-01T05:00:00Z, an inherited value from a toolchain image - so on that machine every packed archive was
 * stamped 2022 and said nothing about it. site-datum hit the identical thing in its deploy and answered it the
 * same way: the commit's author time is the only clock a packed tree should carry, and an inherited variable
 * must never win. A packed archive is a function of the tree; a function of the machine is the one thing it
 * must not be.
 *
 * Usage:
 *   node tools/release/pack-source.mjs --tree cortex/site-src --out <dir> [--zip-prefix CORTEX]
 *   node tools/release/pack-source.mjs --self-test
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const EXCLUDE = ['node_modules', '.git'];

function pack({ tree, out, zipPrefix = 'CORTEX', version, epoch }) {
  if (!existsSync(tree)) throw new Error(`no tree at ${tree}`);
  if (!version) version = JSON.parse(readFileSync(join(tree, 'package.json'), 'utf8')).version;
  if (!version) throw new Error('the tree carries no version, so the archive cannot be named for one');
  const name = `${zipPrefix}-v${version}-source.zip`;
  const zipPath = join(out, name);
  const stage = mkdtempSync(join(tmpdir(), 'cortex-pack-'));
  try {
    cpSync(tree, stage, { recursive: true, filter: (src) => !EXCLUDE.some((x) => basename(src) === x) });
    /* One timestamp for every entry: the commit's, not the machine's clock. */
    execFileSync('find', [stage, '-exec', 'touch', '-h', '-d', `@${epoch}`, '{}', '+']);
    execFileSync('zip', ['-qrX', zipPath, '.'], { cwd: stage });
  } finally { rmSync(stage, { recursive: true, force: true }); }
  const bytes = readFileSync(zipPath);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const files = Number(execFileSync('sh', ['-c', `unzip -Z1 ${JSON.stringify(zipPath)} | wc -l`], { encoding: 'utf8' }).trim());
  return { path: zipPath, name, version, sha256, bytes: bytes.length, files };
}

/* The one timestamp every entry gets: the commit's own time.
 *
 * THE ENVIRONMENT DOES NOT GET A VOTE, AND THAT IS THE WHOLE POINT OF THIS FUNCTION. It used to read
 * SOURCE_DATE_EPOCH first, and the build machine ships SOURCE_DATE_EPOCH=1641013200 - 2022-01-01T05:00:00Z, an
 * inherited value from a toolchain image - so every archive packed there was stamped 2022 and nothing said so.
 * site-datum hit the identical thing in its deploy and answered it the same way: a packed tree is a function of
 * the tree, so the commit's time is the clock, and an inherited variable must never win. A flag is not the
 * answer either: a flag is a second way to be wrong that somebody has to remember not to use.
 *
 * When the environment disagrees the packer says so, once, rather than overriding in silence - silence was the
 * expensive half of the original defect.
 *
 * Only when git cannot answer - a tree copied out of a checkout, a CI step without history - does the newest
 * mtime in the tree decide, which is still a function of the files rather than of the clock at pack time. */
const epochFrom = (tree) => {
  let commit = 0;
  try { commit = Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()) || 0; } catch (e) { /* not a git tree */ }
  const inherited = process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) : 0;
  if (commit) {
    if (inherited && inherited !== commit) {
      console.error(`pack-source: ignoring SOURCE_DATE_EPOCH=${inherited} (${new Date(inherited * 1000).toISOString()}) - a packed archive carries the commit's own time, ${new Date(commit * 1000).toISOString()}`);
    }
    return commit;
  }
  if (inherited) {
    console.error(`pack-source: no commit time here, so the newest file's mtime decides; SOURCE_DATE_EPOCH=${inherited} is not used even as a fallback, because an inherited value is a fact about the machine`);
  }
  const newest = Number(execFileSync('sh', ['-c', `find ${JSON.stringify(tree)} -type f -printf '%T@\n' | sort -n | tail -1`], { encoding: 'utf8' }).trim());
  return Math.floor(newest) || 0;
};

/* What the first entry in a packed archive is stamped, read back out of the file rather than trusted from the
 * variable that produced it. zip stores local time, so the comparison is made in local time too. */
const entryStamp = (zipPath) => {
  const out = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
  const m = out.match(/^\s*\d+\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/m);
  return m ? `${m[1]} ${m[2]}` : null;
};
const localStamp = (t) => {
  const d = new Date(t * 1000); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

function selfTest() {
  /* The packer must produce the same bytes twice, or a hash comparison downstream means nothing. */
  const out = mkdtempSync(join(tmpdir(), 'cortex-pack-out-'));
  let epoch = 0; try { epoch = Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()) || 0; } catch (e) { epoch = 1700000000; }
  let bad = 0;
  try {
    const a = pack({ tree: 'cortex/site-src', out, version: '9.9.9', epoch });
    const b = pack({ tree: 'cortex/site-src', out, version: '9.9.9', epoch });
    if (a.sha256 !== b.sha256) { console.log(`FAIL: two packs of one tree differ (${a.sha256} vs ${b.sha256})`); bad = 1; }
    else console.log(`PASS two packs of one tree are the same bytes (${a.sha256.slice(0, 16)}, ${a.files} files)`);
    const c = pack({ tree: 'cortex/site-src', out, version: '9.9.9', epoch: epoch + 86400 });
    if (c.sha256 === a.sha256) { console.log('FAIL: a different epoch produced the same archive, so the timestamp is not being applied'); bad = 1; }
    else console.log('PASS a different epoch produces different bytes, so the timestamp is applied');

    /* THE INHERITED VALUE MUST NOT WIN, AND THIS PLANTS THE ONE THE BUILD MACHINE SHIPS.
       1641013200 is 2022-01-01T05:00:00Z. With it in the environment the packer must still stamp the commit's
       own time, and the archive itself must say so - read back out of the file, not out of the variable. */
    const saved = process.env.SOURCE_DATE_EPOCH;
    try {
      process.env.SOURCE_DATE_EPOCH = '1641013200';
      const chosen = epochFrom('cortex/site-src');
      if (chosen !== epoch) { console.log(`FAIL: with SOURCE_DATE_EPOCH=1641013200 the packer chose ${chosen}, not the commit's ${epoch}`); bad = 1; }
      else console.log('PASS an inherited SOURCE_DATE_EPOCH does not win over the commit time');
      const planted = pack({ tree: 'cortex/site-src', out, version: '9.9.9', epoch: chosen });
      const stamp = entryStamp(planted.path);
      const want = localStamp(epoch);
      if (stamp !== want) { console.log(`FAIL: the archive is stamped ${stamp}, not the commit's time ${want} - an inherited environment value decided the date`); bad = 1; }
      else if (/^2022-/.test(String(stamp))) { console.log('FAIL: the archive carries a 2022 stamp, which is the build machine\'s inherited value'); bad = 1; }
      else console.log(`PASS the archive is stamped the commit's own time (${stamp}), not the inherited 2022`);
    } finally {
      if (saved === undefined) delete process.env.SOURCE_DATE_EPOCH; else process.env.SOURCE_DATE_EPOCH = saved;
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
  console.log(`pack-source self-test: ${bad ? 'FAILED' : '4 cases ran and passed'}`);
  process.exit(bad);
}

if (argv.includes('--self-test')) selfTest();

const tree = opt('--tree') || 'cortex/site-src';
const out = opt('--out');
if (!out) { console.error('usage: pack-source.mjs --tree <dir> --out <dir> [--zip-prefix CORTEX]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const epoch = epochFrom(tree);
const got = pack({ tree, out, zipPrefix: opt('--zip-prefix') || 'CORTEX', version: opt('--version') || '', epoch });
console.log(JSON.stringify(got));
