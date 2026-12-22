#!/usr/bin/env node
/* The identity of a web tree, produced rather than asserted - for the products whose trees carry no manifest.
 *
 * Why this file exists. tools/release/restamp-stale-trees.mjs re-stamps a tree through the product's own
 * writeManifest module, because the manifest writer belongs to the product and not to the release tools. Only
 * CORTEX ships one (cortex/site-src/tools/stamp-manifest.mjs), so ident-web and lucid-web were outside the hook
 * entirely: their carriers went stale and nothing re-stamped them in the commit that moved their bytes, which is
 * how ident-web sat at v43f2f8f while its own bytes derived v0275d27.
 *
 * What it is not. It is not a second implementation of the carrier rule. i18n_restamp.mjs writes sw.js,
 * index.html and version.json, addressing each field through the pattern products.json declares, and it still
 * does - the rule that a restamp addresses fields rather than scanning for a token was learned on CORTEX
 * (v8b4096e -> vbab3df1) and is not duplicated here. Nor does it add a manifest to a tree that has none: an
 * artifact nobody reads is a product change dressed as tooling, and CORTEX's manifest-files.json has readers
 * (deploy-cortex.sh, mirror-live.mjs, derive-list.mjs) that ident-web and lucid-web do not.
 *
 * What it does, in two parts:
 *   1. It computes the file list and a fingerprint over it, for any tree. That is the number a lane prints and
 *      compares; it costs nothing and it is the same rule CORTEX's manifest uses.
 *   2. It writes manifest-files.json only when the tree already has one, and then it verifies that the carriers
 *      name the id it was given and that the manifest describes the files on disk. A tree whose carriers or
 *      manifest disagree with its bytes is refused, with the file and both values named.
 *
 * Usage: imported by tools/release/i18n_restamp.mjs as the product's writeManifest, declared per product in
 * products.json as web.build.stamp_manifest. `node tools/release/stamp-identity.mjs --self-test` proves it.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const sha = (b) => createHash('sha256').update(b).digest('hex');

/* The files a package must match: everything the tree serves, with control files Pages reads at deploy time
 * left out (their bytes on the wire are not their bytes on disk) and the manifest itself left out because it
 * cannot describe its own hash. The same rule CORTEX's module applies, and the same exclusions. */
function fileList(dir) {
  /* The commit's files, not the disk's. This walked the directory, which is how CORTEX's manifest came to
     describe the machine that stamped it - 268 files where a fresh clone had 164 - and the same shape was
     waiting here for the first product that ships a manifest. A file is in the list only if git tracks it;
     outside a work tree this refuses rather than walking, because a walk is the freedom being removed. */
  const top = spawnSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (top.status !== 0) {
    throw new Error(`stamp-identity: ${dir} is not inside a git work tree, so the file list is not the commit's. A directory walk would describe this machine.`);
  }
  const ls = spawnSync('git', ['-C', dir, 'ls-files', '-z', '--', '.'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ls.status !== 0) throw new Error(`stamp-identity: git could not list ${dir}`);
  const present = ls.stdout.split('\0').filter(Boolean).filter((f) => {
    try { return statSync(join(dir, f)).isFile(); } catch (e) { return false; }
  });
  return present.filter((f) => f !== 'manifest-files.json' && !/^_/.test(f.split('/').pop())).sort();
}

/* The id-bearing fields, as this tool reads them back. Reading is not writing: the write belongs to
 * i18n_restamp.mjs, which addresses each field through products.json. This only answers "do the carriers name
 * the id I was given", and it answers with the file and both values when they do not. */
function carrierIds(dir) {
  const out = [];
  const page = join(dir, 'index.html');
  if (existsSync(page)) {
    const m = readFileSync(page, 'utf8').match(/<meta\s+name="build"\s+content="([^"]*)"/);
    out.push({ where: 'index.html', id: m ? m[1] : null });
  }
  const sw = join(dir, 'sw.js');
  if (existsSync(sw)) {
    const m = readFileSync(sw, 'utf8').match(/v[0-9a-f]{7,8}/);
    out.push({ where: 'sw.js', id: m ? m[0] : null });
  }
  const ver = join(dir, 'version.json');
  if (existsSync(ver)) {
    let id = null;
    try { id = (JSON.parse(readFileSync(ver, 'utf8')) || {}).build || null; } catch (e) { id = null; }
    out.push({ where: 'version.json', id });
  }
  return out;
}

export function writeManifest(dir, stamp) {
  if (!stamp || !/^v[0-9a-z]+$/.test(stamp)) {
    throw new Error(`stamp-identity: ${JSON.stringify(stamp)} is not a build id, so there is nothing to stamp the tree with`);
  }
  const files = fileList(dir);
  if (!files.length) throw new Error(`stamp-identity: ${dir} holds no files, so it has no identity`);

  const manifest = {};
  for (const f of files) manifest[f] = sha(readFileSync(join(dir, f)));
  const fingerprint = sha(files.map((f) => f + ':' + manifest[f]).join('\n'));

  const carriers = carrierIds(dir);
  const wrong = carriers.filter((c) => c.id !== stamp);
  if (wrong.length) {
    throw new Error(`stamp-identity: the carriers do not name ${stamp} - `
      + wrong.map((c) => `${c.where} says ${JSON.stringify(c.id)}`).join(', ')
      + ', so this tree would ship an id its own bytes do not derive');
  }

  const manifestPath = join(dir, 'manifest-files.json');
  if (existsSync(manifestPath)) {
    /* Only where the artifact already exists and has readers. A manifest that disagrees with the files beside
     * it is refused rather than silently rewritten: that state means something wrote the tree without stamping
     * it, and rewriting would hide the write. */
    let prev = null;
    try { prev = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch (e) { prev = null; }
    if (prev && prev.files) {
      const stale = Object.keys(prev.files).filter((f) => manifest[f] !== prev.files[f]);
      const gone = Object.keys(prev.files).filter((f) => !(f in manifest));
      if (stale.length || gone.length) {
        throw new Error(`stamp-identity: ${join(dir, 'manifest-files.json')} describes files this tree no longer has`
          + (stale.length ? ` - ${stale.slice(0, 3).join(', ')} ${stale.length === 1 ? 'hashes' : 'hash'} differently` : '')
          + (gone.length ? ` - ${gone.slice(0, 3).join(', ')} ${gone.length === 1 ? 'is' : 'are'} gone` : '')
          + ', so the manifest was written by something that did not stamp the tree');
      }
    }
    writeFileSync(manifestPath, JSON.stringify({ build: stamp, fingerprint, count: files.length, files: manifest }, null, 0) + '\n');
  }
  return { count: files.length, fingerprint };
}

export function selfTest() {
  const root = mkdtempSync(join(tmpdir(), 'stamp-identity-'));
  const mk = (name, files) => {
    const d = join(root, name);
    mkdirSync(d, { recursive: true });
    for (const [rel, body] of Object.entries(files)) {
      const p = join(d, rel);
      mkdirSync(join(p, '..'), { recursive: true });
      writeFileSync(p, body);
    }
    /* The tool's file list is the commit's now, so a fixture has to be a commit. Without this the self-test
       would be testing the refusal on every case and calling it a pass - which is what it did for one run. */
    spawnSync('git', ['-C', d, 'init', '-q'], { encoding: 'utf8' });
    spawnSync('git', ['-C', d, 'add', '-A'], { encoding: 'utf8' });
    return d;
  };
  const cases = [];
  const case_ = (name, fn) => { try { fn(); cases.push([true, name]); } catch (e) { cases.push([false, name + ' -> ' + e.message.slice(0, 160)]); } };
  const throws = (fn, words) => {
    let threw = null;
    try { fn(); } catch (e) { threw = e; }
    if (!threw) throw new Error('it did not refuse');
    for (const w of words) if (!threw.message.includes(w)) throw new Error(`the refusal never said ${w}: ${threw.message.slice(0, 120)}`);
  };
  try {
    const tree = { 'index.html': '<meta name="build" content="vabc1234">', 'sw.js': 'const C="vabc1234";', 'version.json': '{"build":"vabc1234"}' };
    case_('a tree whose carriers name the id it is stamped with is accepted, and no manifest is invented', () => {
      const d = mk('plain', tree);
      const r = writeManifest(d, 'vabc1234');
      if (r.count !== 3) throw new Error('count was ' + r.count);
      if (existsSync(join(d, 'manifest-files.json'))) throw new Error('it wrote a manifest into a tree that had none');
      if (!/^[0-9a-f]{64}$/.test(r.fingerprint)) throw new Error('no fingerprint');
    });
    case_('the same tree stamped twice gives the same fingerprint', () => {
      const d = mk('twice', tree);
      const a = writeManifest(d, 'vabc1234');
      const b = writeManifest(d, 'vabc1234');
      if (a.fingerprint !== b.fingerprint) throw new Error(`${a.fingerprint} then ${b.fingerprint}`);
    });
    case_('carriers that do not name the id are refused, naming the file and both values', () => {
      const d = mk('stale', { ...tree, 'sw.js': 'const C="vffff9999";' });
      throws(() => writeManifest(d, 'vabc1234'), ['sw.js', 'vffff9999', 'vabc1234']);
    });
    case_('a tree that already has a manifest gets it rewritten, and a second run writes identical bytes', () => {
      const d = mk('manifest', tree);
      writeFileSync(join(d, 'manifest-files.json'), JSON.stringify({ build: 'vabc1234', files: {} }));
      writeManifest(d, 'vabc1234');
      const first = readFileSync(join(d, 'manifest-files.json'), 'utf8');
      writeManifest(d, 'vabc1234');
      if (readFileSync(join(d, 'manifest-files.json'), 'utf8') !== first) throw new Error('the second run wrote different bytes');
      const doc = JSON.parse(first);
      if (doc.build !== 'vabc1234' || doc.count !== 3) throw new Error('the manifest does not describe the tree');
    });
    case_('a manifest whose entry disagrees with the file on disk is refused, not rewritten', () => {
      const d = mk('corrupt', tree);
      writeFileSync(join(d, 'manifest-files.json'), JSON.stringify({ build: 'vabc1234', files: { 'index.html': '0'.repeat(64) } }));
      throws(() => writeManifest(d, 'vabc1234'), ['no longer has', 'index.html']);
    });
    case_('a manifest naming a file that is gone is refused', () => {
      const d = mk('gone', tree);
      writeFileSync(join(d, 'manifest-files.json'), JSON.stringify({ build: 'vabc1234', files: { 'vanished.js': '0'.repeat(64) } }));
      throws(() => writeManifest(d, 'vabc1234'), ['vanished.js', 'gone']);
    });
    case_('a tree that holds no files is refused', () => {
      const d = mk('empty', {});
      throws(() => writeManifest(d, 'vabc1234'), ['holds no files']);
    });
  } finally {
    try { rmSync(root, { recursive: true, force: true }); } catch (e) {}
  }
  const bad = cases.filter((c) => !c[0]);
  for (const [ok, name] of cases) console.log((ok ? 'ok    ' : 'FAIL  ') + name);
  console.log(bad.length ? `SELF-TEST FAIL: ${bad.length} of ${cases.length}` : `SELF-TEST PASS: ${cases.length} cases`);
  return bad.length ? 1 : 0;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest());
