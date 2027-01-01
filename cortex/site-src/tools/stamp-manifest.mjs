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
  /* THE COMMIT TRAVELS WITH THE ID, and it is not allowed to be lost by a caller that does not pass one.
     i18n_restamp.mjs rewrites this manifest too; a writer that dropped the field on the way through would
     turn a recorded commit into null every time a pack was restamped, and the next build would take its own
     HEAD back as the answer. So an absent argument keeps the commit this id already carries, and a new id
     carries none rather than inheriting one from bytes it did not describe. */
  let prev = {};
  try { prev = JSON.parse(readFileSync(dir + '/manifest-files.json', 'utf8')); } catch { prev = {}; }
  const commit = /^[0-9a-f]{40}$/.test(String(sourceCommit || '')) ? String(sourceCommit)
    : (prev.build === stamp && /^[0-9a-f]{40}$/.test(String(prev.source_commit || '')) ? String(prev.source_commit) : null);
  /* THE DATE IS CARRIED THE SAME WAY, and for the same reason: a writer that dropped it would send the next
     build back to its own clock for bytes it did not build. */
  const when = /^\d{4}-\d{2}-\d{2}T/.test(String(builtAt || '')) ? String(builtAt)
    : (prev.build === stamp && /^\d{4}-\d{2}-\d{2}T/.test(String(prev.built_at || '')) ? String(prev.built_at) : null);
  writeFileSync(dir + '/manifest-files.json', JSON.stringify({ build: stamp, source_commit: commit, built_at: when, fingerprint, count: files.length, files: manifest, stamped }, null, 0) + '\n');
  return { count: files.length, fingerprint };
}
