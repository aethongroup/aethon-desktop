/* The file list the site publishes about itself: every file it serves, with its sha256, written last so
 * it covers everything above. This is the only implementation of that list. build.mjs calls it, and so
 * does tools/release/i18n_restamp.mjs, so a lane that writes a pack and a full build cannot disagree
 * about what the list says - which is what a second copy of this rule would have allowed.
 *
 * Two numbers, labelled apart: `files` hashes the bytes a mirror will receive, `stamped` hashes the same
 * bytes with the build id neutralised for the three files that carry it, and `fingerprint` is computed
 * over `stamped` so it describes the code rather than the moment it was built. Publishing the normalised
 * hash inside `files` was wrong once: a CORTEX Windows build compared it against the served bytes and
 * found three files different on a site serving exactly what it had built.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

export function writeManifest(dir, stamp, sourceCommit, builtAt) {
  const walk = (d, base = '') => readdirSync(d).flatMap((name) => {
    const full = d + '/' + name;
    const rel = base ? base + '/' + name : name;
    return statSync(full).isDirectory() ? walk(full, rel) : [rel];
  });
  const files = walk(dir).filter((f) => f !== 'manifest-files.json' && f !== 'version.json' && !/^_/.test(f.split('/').pop())).sort();
  const manifest = {};
  const norm = (f) => {
    let b = readFileSync(dir + '/' + f);
    // The stamp is the build's identity, not its content. Neutralise it before hashing so the
    // fingerprint describes what the code says and not when it was built.
    if (f === 'index.html' || f === 'sw.js' || f === 'version.json') b = Buffer.from(b.toString('utf8').split(stamp).join('__BUILD__'));
    return b;
  };
  for (const f of files) manifest[f] = createHash('sha256').update(readFileSync(dir + '/' + f)).digest('hex');
  const stamped = {};
  for (const f of files) {
    const n = norm(f);
    if (!n.equals(readFileSync(dir + '/' + f))) stamped[f] = createHash('sha256').update(n).digest('hex');
  }
  const fingerprint = createHash('sha256').update(files.map((f) => f + ':' + (stamped[f] || manifest[f])).join('\n')).digest('hex');
  /* THE COMMIT IS NOT WRITTEN HERE ANY MORE. It was carried forward so a restamp would not lose it, and the
     carry is exactly what made the field stale: a build whose id did not move kept the previous build's commit,
     so the host served a document naming a commit that was not the one that deployed it (measured 2027-01-02:
     cortex-datum served source_commit e864c77e under a deploy of de6d39e9). The field is a fact about the run,
     not about the tree - a tree's identity is its id, which is why tools/ci/generated-tree-rule.sh has to mask
     version.json:source_commit out of a "is this tree its own build" comparison. So it is written once, by the
     producer, at its own head, in version.json; a committed manifest has no run to name and names none.
     carried-stamp.mjs already answers headCommit when a previous manifest carries no commit, so the build
     records the commit that produced the bytes rather than the one an older build recorded. */
  let prev = {};
  try { prev = JSON.parse(readFileSync(dir + '/manifest-files.json', 'utf8')); } catch { prev = {}; }
  /* AND NEITHER IS THE DATE, for the same reason and by the same evidence. `built_at` is the commit's date,
     so it moves with the run and not with the tree; a tracked manifest that carries it can never be
     reproduced by a second build at a different commit, and the deploy's own "is this tree its own build"
     check refuses it - measured on 2027-01-02, run 53282010403: the manifest written at the landing commit
     carried the date of a local commit, the runner's build carried the checkout's date, and the deploy
     refused with exactly one line different. What is left in this document is what the tree decides: the
     id, the file list, the two hashes and the count. The date belongs in version.json, which the check
     already excludes. */
  writeFileSync(dir + '/manifest-files.json', JSON.stringify({ build: stamp, fingerprint, count: files.length, files: manifest, stamped }, null, 0) + '\n');
  return { count: files.length, fingerprint };
}
