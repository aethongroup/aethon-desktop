/* The file list the site publishes about itself: every file the COMMIT carries, with its sha256, written
 * last so it covers everything above. This is the only implementation of that list. build.mjs calls it, and so
 * does tools/release/i18n_restamp.mjs, so a lane that writes a pack and a full build cannot disagree
 * about what the list says - which is what a second copy of this rule would have allowed.
 *
 * Two numbers, labelled apart: `files` hashes the bytes a mirror will receive, `stamped` hashes the same
 * bytes with the build id neutralised for the three files that carry it, and `fingerprint` is computed
 * over `stamped` so it describes the code rather than the moment it was built. Publishing the normalised
 * hash inside `files` was wrong once: a CORTEX Windows build compared it against the served bytes and
 * found three files different on a site serving exactly what it had built.
 */
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export function writeManifest(dir, stamp) {
  /* WHICH FILES. The commit's, not the machine's.
   *
   * This walked the directory until 2026-12-14, so the list described whatever happened to be on disk - and
   * public/i18n/*.js are generated and gitignored, so a tree that had them and a tree that did not produced
   * two different manifests. The manifest is part of the build id, so the id became a fact about the machine:
   * measured that day, the committed CORTEX tree derived v1bf74d5 on the machine that stamped it and v8c7048a
   * in a fresh clone, and every deploy refused at guard-build-stamp with "the page says v1bf74d5, the bytes
   * derive v8c7048a". The rule the id already follows applies here too: a file is in the list only if git
   * tracks it. A built copy outside a repository has no index to ask, and then this refuses rather than
   * walking - a walk is how the two lists diverged in the first place. */
  const fromGit = () => {
    const r = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
    if (r.status !== 0) return null;
    const top = r.stdout.trim();
    const ls = spawnSync('git', ['-C', dir, 'ls-files', '-z', '--', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (ls.status !== 0) return null;
    const abs = dir.replace(/\\/g, '/');
    const prefix = abs.startsWith(top.replace(/\\/g, '/')) ? abs.slice(top.replace(/\\/g, '/').length + 1) : '';
    const out = [];
    for (const p of ls.stdout.split('\0')) {
      if (!p) continue;
      const rel = prefix && p.startsWith(prefix + '/') ? p.slice(prefix.length + 1) : (prefix ? null : p);
      if (!rel) continue;
      try { if (!statSync(dir + '/' + rel).isFile()) continue; } catch { continue; }
      out.push(rel);
    }
    return out;
  };
  const walked = fromGit();
  if (!walked) {
    throw new Error(`stamp-manifest: ${dir} is not inside a git work tree, so the file list the site publishes about itself cannot be the commit's. A directory walk would describe the machine, and the manifest is part of the build id.`);
  }
  const walk = () => walked;
  /* Control files Pages reads at deploy time rather than serving as content: their bytes on the wire
     are not their bytes on disk, so they are not part of what a package must match. */
  /* version.json is not in this list, and it cannot be. A manifest cannot describe a file whose bytes are
     defined to change after the manifest is written: version.json carries source_commit, the sha of the
     commit the build ran at, so its raw bytes differ on every build, its hash in `files` moved every time,
     and the fingerprint derived from it moved with it. Regenerating the committed manifest could never
     converge - the commit was stale the moment it landed, and the second-tree check named it on every run.
     Nothing goes unchecked by this: version.json is still compared byte for byte by the second-tree check
     in tools/release/second-tree.sh, with source_commit exempted there for the same reason, because a file
     cannot carry the sha of the commit that contains it. It is checked in one place instead of two, and
     the one that survives is the one that can actually give a verdict. */
  const files = walk().filter((f) => f !== 'manifest-files.json' && f !== 'version.json' && !/^_/.test(f.split('/').pop())).sort();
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
  writeFileSync(dir + '/manifest-files.json', JSON.stringify({ build: stamp, fingerprint, count: files.length, files: manifest, stamped }, null, 0) + '\n');
  return { count: files.length, fingerprint };
}
