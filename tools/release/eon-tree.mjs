/* Where EON's web tree lives, and what to say when it cannot be read.
 *
 * EON's shipped web tree is aethongroup/eon's web/public at the ref being built. This repository used to
 * carry a committed copy at eon-android-src/www, and six i18n gates plus the oauth check read THAT as the
 * product: a snapshot of an older build, replaced by every eon-android-build run, measured as if it were
 * the truth. A committed copy of another repository's tree is a fork of the truth, and the day the fork
 * disagrees the gate reports the fork.
 *
 * So the readers resolve the tree here, in one place:
 *   1. EON_TREE_DIR, when a workflow has already cloned it;
 *   2. ./eon-tree/web/public, the path eon-android-build.yml clones to;
 *   3. a clone of aethongroup/eon at EON_REF (default: main), which is the ref a build would use.
 * A reader that cannot reach any of them says COULD-NOT-RUN naming the repo and the ref, and stops -
 * it never passes by measuring a tree it did not read.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const REPO = 'aethongroup/eon';
export const ref = () => process.env.EON_REF || 'main';

const hasPacks = (dir) => {
  try { return fs.statSync(path.join(dir, 'i18n')).isDirectory(); } catch { return false; }
};

function cloneAt(where, why) {
  const token = process.env.EON_READ_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  const r = ref();
  const root = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eon-tree-')), 'eon');
  const dir = path.join(root, 'web', 'public');
  try {
    const url = token
      ? `https://x-access-token:${token}@github.com/${REPO}`
      : `https://github.com/${REPO}`;
    execFileSync('git', ['clone', '--quiet', '--filter=blob:none', '--depth', '1', '--branch', r, url, root],
      { stdio: 'pipe', timeout: 180000 });
  } catch (e) {
    const said = (e.stderr || e.stdout || '').toString().trim().split('\n').slice(-1)[0] || String(e.message || e);
    console.error(`COULD-NOT-RUN: ${REPO} at ${r} could not be read, so ${why} was not measured.`);
    console.error(`      the clone said: ${said}`);
    console.error('      the instrument is the clone (EON_TREE_DIR, ./eon-tree/web/public, or a clone of '
      + `${REPO} at ${r}); it is not a statement about EON's packs.`);
    process.exit(3);
  }
  if (!fs.existsSync(dir)) {
    console.error(`COULD-NOT-RUN: ${REPO} at ${r} cloned but carries no web/public, so ${why} was not measured.`);
    process.exit(3);
  }
  return dir;
}

/** EON's web tree (the served site, i.e. the directory that holds index.html and i18n/). */
export function eonTreeDir(why = 'the EON tree') {
  const explicit = process.env.EON_TREE_DIR;
  if (explicit) {
    if (!fs.existsSync(explicit)) {
      console.error(`COULD-NOT-RUN: EON_TREE_DIR is set to ${explicit} and nothing is there, so ${why} was not measured.`);
      process.exit(3);
    }
    return explicit;
  }
  const local = path.join('eon-tree', 'web', 'public');
  if (fs.existsSync(local)) return local;
  return cloneAt(local, why);
}

/** The i18n pack directory the shipped tree carries. */
export function eonAndroidPacks(why = "EON android's packs") {
  const dir = path.join(eonTreeDir(why), 'i18n');
  if (!hasPacks(eonTreeDir(why))) {
    console.error(`COULD-NOT-RUN: ${REPO} at ${ref()} carries no i18n/ in web/public, so ${why} was not measured.`);
    process.exit(3);
  }
  return dir;
}
