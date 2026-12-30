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
 * Every file is staged into a copy whose mtimes are all the commit's timestamp (SOURCE_DATE_EPOCH style) and
 * then packed with -X, which drops the extra fields (uid/gid, atimes) that vary between machines.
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
  } finally { rmSync(out, { recursive: true, force: true }); }
  console.log(`pack-source self-test: ${bad ? 'FAILED' : '2 cases ran and passed'}`);
  process.exit(bad);
}

if (argv.includes('--self-test')) selfTest();

const tree = opt('--tree') || 'cortex/site-src';
const out = opt('--out');
if (!out) { console.error('usage: pack-source.mjs --tree <dir> --out <dir> [--zip-prefix CORTEX]'); process.exit(2); }
mkdirSync(out, { recursive: true });
/* The one timestamp every entry gets. --epoch first, then SOURCE_DATE_EPOCH, then the commit's own time, and
 * only if git cannot answer (a tree copied out of a checkout, a CI step without history) the newest mtime in
 * the tree - which is still a function of the files, not of the clock at pack time. */
const epochFrom = (tree) => {
  if (opt('--epoch')) return Number(opt('--epoch'));
  if (process.env.SOURCE_DATE_EPOCH) return Number(process.env.SOURCE_DATE_EPOCH);
  try { return Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()); } catch (e) { /* not a git tree */ }
  const newest = Number(execFileSync('sh', ['-c', `find ${JSON.stringify(tree)} -type f -printf '%T@\n' | sort -n | tail -1`], { encoding: 'utf8' }).trim());
  return Math.floor(newest) || 0;
};
const epoch = epochFrom(tree);
const got = pack({ tree, out, zipPrefix: opt('--zip-prefix') || 'CORTEX', version: opt('--version') || '', epoch });
console.log(JSON.stringify(got));
