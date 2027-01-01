/* THE PUBLISHED COPY OF THE SERVER MUST BE THE SOURCE, BYTE FOR BYTE.
 *
 * build.sh copies server/room-server.js over deploy/room-server.js. That copy is TRACKED in git - unlike the
 * inbox's, which is ignored - so a copy one commit behind sits in the tree looking exactly like source.
 * Measured 2026-01-01: the rename delivered -> echoed landed in the source and in the Worker's Durable Object
 * (deploy/src/room.js, which is what the deployed entry src/index.js actually serves) and not in this copy, and
 * main read the tree, found five `delivered` in it and had to ask whether production was answering the old field.
 * Production was right and the tree was wrong, which is the worst way round for a reader to find it.
 *
 * Three endings, and they are not the same news:
 *   0  the published copy is byte-identical to its source
 *   1  it differs, or the published copy is missing - the deploy must not run
 *   3  COULD-NOT-RUN: there is no source to compare against, so nothing was established
 *
 * The refusal names both files and both digests, so the next reader does not have to guess which end is stale.
 *
 * Run: node check/room-server-copy-identity.mjs [--self-test]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = 'server/room-server.js';
const DST = 'deploy/room-server.js';

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

/* a path as a reader sees it: relative to the room directory when it is inside it, absolute otherwise */
const show = (p) => { try { const r = path.relative(root, p); return r && !r.startsWith('..') ? r : p; } catch (e) { return p; } };

export function compare(srcFile, dstFile) {
  if (!fs.existsSync(srcFile)) return { code: 3, why: `there is no source at ${show(srcFile)}` };
  if (!fs.existsSync(dstFile)) return { code: 1, why: `${show(dstFile)} is not there at all, so nothing was published from ${show(srcFile)} (sha256 ${sha(srcFile)})` };
  const a = sha(srcFile), b = sha(dstFile);
  if (a === b) return { code: 0, src: srcFile, dst: dstFile, sha: a };
  return { code: 1, why: `${show(dstFile)} (sha256 ${b}) is not ${show(srcFile)} (sha256 ${a}) - the published copy is stale or was edited by hand; run the build's own copy, do not patch either file` };
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) {
  const dir = fs.mkdtempSync(path.join(root, '.roomcopy-'));
  let fails = 0;
  const w = (n, s) => { const p = path.join(dir, n); fs.writeFileSync(p, s); return p; };
  try {
    const src = w('src.js', 'same\n'), same = w('same.js', 'same\n'), stale = w('stale.js', 'older\n');
    let r = compare(src, same);
    if (r.code !== 0) { console.error('self-test FAILED: identical files did not pass'); fails++; }

    r = compare(src, stale);
    if (r.code !== 1) { console.error(`self-test FAILED: a differing copy passed (code ${r.code})`); fails++; }
    if (!r.why.includes('src.js') || !r.why.includes('stale.js')) { console.error('self-test FAILED: the refusal does not name both files'); fails++; }
    if (!/sha256 [0-9a-f]{64}/.test(r.why) || (r.why.match(/sha256 [0-9a-f]{64}/g) || []).length < 2) { console.error('self-test FAILED: the refusal does not carry both digests'); fails++; }

    r = compare(src, path.join(dir, 'absent.js'));
    if (r.code !== 1) { console.error(`self-test FAILED: a missing published copy passed (code ${r.code})`); fails++; }
    if (!r.why.includes('absent.js')) { console.error('self-test FAILED: a missing copy does not say which file is missing'); fails++; }

    r = compare(path.join(dir, 'nope.js'), same);
    if (r.code !== 3) { console.error(`self-test FAILED: no source was not could-not-run (code ${r.code})`); fails++; }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  if (fails) { console.error(`room-server-copy-identity: self-test FAILED (${fails})`); process.exit(1); }
  console.log('room-server-copy-identity: self-test passed (identical, differing with both digests named, missing copy, no source)');
  process.exit(0);
}

const r = compare(path.join(root, SRC), path.join(root, DST));
if (r.code === 0) { console.log(`ok  the published room server is byte-identical to its source (sha256 ${r.sha})`); process.exit(0); }
if (r.code === 3) { console.log(`COULD-NOT-RUN: the published room server cannot be compared with a source: ${r.why}`); process.exit(3); }
console.error(`FAIL: ${r.why}`);
process.exit(1);
