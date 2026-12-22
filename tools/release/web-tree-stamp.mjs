#!/usr/bin/env node
/* A web tree whose bytes moved carries a stamp that is that tree.
 *
 * Why this exists. CORTEX served a stale title and a stale build stamp for hours on 11 Dec: a commit changed
 * the page's bytes and did not re-stamp, so the tree's carriers still said one build while the bytes derived
 * another. The product's own guard refused it correctly - and the deploy was the only place that guard ran,
 * so nothing forced the re-stamp until somebody ran the build by hand. This is that check, at the push, for
 * every tree that carries a stamp, so the commit that breaks it is the run that says so.
 *
 * One tool, one descriptor per tree, and the caller passes the tree. Three copies of this logic would be
 * three places to fix the next time a carrier is added or a cache name changes shape.
 *
 * What it measures, per tree: every carrier that exists has to name the same build - the page's
 * <meta name="build">, the service worker's cache name, version.json's build, and manifest-files.json's
 * build where the tree has one. A carrier that is absent is printed rather than passed over, because a tree
 * with no service worker is not a tree that agrees, it is a tree that cannot disagree there.
 *
 * It does not compare against a content-addressed id. That comparison needs the tree's own derivation (which
 * fields are blanked before hashing is the product's decision), and it stays where it is: the product's
 * guard, which this check runs first for CORTEX.
 *
 *   node tools/release/web-tree-stamp.mjs --tree lucid-web
 *   node tools/release/web-tree-stamp.mjs --tree all
 *   node tools/release/web-tree-stamp.mjs --selftest
 *
 * Exit: 0 every tree agrees, 1 a tree disagrees, 3 nothing was measured.
 */
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

/* The descriptor is the one place that knows a tree's file names. cachePrefix is what the service worker
   puts in front of the build id; CORTEX names its cache cortex-<build> and the others do not prefix. */
export const TREES = {
  'cortex/site-src': { page: 'public/index.html', sw: 'public/sw.js', cachePrefix: 'cortex-', version: 'public/version.json', manifest: 'public/manifest-files.json', deriveProduct: 'cortex' },
  'lucid-web': { page: 'index.html', sw: 'sw.js', cachePrefix: '', version: 'version.json', deriveProduct: 'lucid' },
  // IDENT's tree: generated from ident-console/src by ident-web/build.mjs, so the page and the console the
  // Worker serves are one source; its cache name is ident-<build> and the page's meta carries the same id.
  'ident-web': { page: 'index.html', sw: 'sw.js', cachePrefix: '', version: 'version.json', deriveProduct: 'ident' },
  // FORGE declares content_addressed false: its build id is a number it types, so there is nothing to derive
  // and this tree is checked on its carriers alone.
  'forge-site': { page: 'index.html', sw: 'sw.js', cachePrefix: '', version: 'version.json', deriveProduct: null },
  // EON's cache name is eon-<build>-<fingerprint>, so the build is not what remains after the prefix: it is
  // the first segment after it. Without cacheBuild this descriptor compared 'eon-0.90-36611659' against a
  // page that says '0.90' and called a correct tree a disagreement.
  // Two shapes, because EON is moving from a hand-typed build to a content id: the old cache name was
  // eon-<typed build>-<fingerprint>, the new one is eon-<id> with the id carrying the fingerprint itself.
  // cacheBuild reads the old shape; a remainder that is already an id is taken as it is, so the commit
  // that stamps the tree does not turn this check red on the way through.
  // EON's served tree. Both cache shapes are read: the old eon-<typed build>-<fingerprint> and the
  // content id eon-<id> that replaced it, so the commit that re-stamps does not turn this red.
  // GENERATED, not a tree: eon-android-build.yml:179-180 does `rm -rf eon-android-src/www` and copies
  // eon-tree/web/public at the ref being built, so the committed copy is never what ships. On 13 December it
  // was reported as a third stale tree - it carries eon-v228b68e and derives 773143d7 - and the report was
  // half right: the copy is out of step, and it is out of step by construction because it is a snapshot of an
  // older build that the next build overwrites. Re-stamping it would write a correct id onto an old payload
  // and make it look right, which is the shape this repository keeps paying for; refreshing it would recreate
  // the same trap for the next reader. So it is named here as generated, with the reason, and every check
  // that reads a tree as truth skips it by name instead of measuring a file that is not evidence.
  // eon-android-src/www is GONE, and that is the fix: it was a committed copy of aethongroup/eon's web tree
  // that eon-android-build.yml deletes and recreates from eon-tree/web/public at the ref being built. A
  // descriptor here said "generated, never read as evidence", and six i18n gates and the oauth check read
  // it anyway. A file that must never be read as evidence is better deleted than labelled; the readers now
  // resolve aethongroup/eon through tools/release/eon-tree.mjs, and eon-android-src/GENERATED-www.md keeps
  // the explanation of what used to be here.
  // The reconstruction, kept until its readers are moved: it is not the served tree.
  // The reconstruction is not the served tree, so a derivation over it would describe bytes nothing ships.
  'eon-web': { page: 'index.html', sw: 'sw.js', cachePrefix: 'eon-', cacheMarker: 'v', cacheBuild: '^([0-9]+\\.[0-9]+)-', version: 'version.json', deriveProduct: null },
};

const metaBuild = (html) => {
  const m = html.match(/<meta\s+name="build"\s+content="([^"]*)"/);
  return m ? m[1] : null;
};
/* var, let or const. The first version accepted only `const`, so EON's `var CACHE = 'eon-0.90-36611659';`
   read as "names no cache version" - the carrier was there and the tool could not see it, which turns a
   present stamp into an absent one and lets a genuinely missing cache name pass on any product that
   declares it with var. */
const swCache = (sw) => {
  const m = sw.match(/(?:var|let|const)\s+C(?:ACHE)?\s*=\s*['"]([^'"]+)['"]/);
  return m ? m[1] : null;
};
const jsonBuild = (text) => {
  try {
    const d = JSON.parse(text);
    return d && typeof d.build === 'string' ? d.build : null;
  } catch {
    return { unparseable: true };
  }
};

/* The tree's own derivation, from its own bytes. The carriers agreeing with each other is not the same as the
 * carriers being right: 6fa1bdbab's message names it - four carriers can agree with each other and all be
 * wrong. That is exactly what IDENT's tree did on 13 December: index.html, sw.js and version.json all said
 * v43f2f8f while build-id.py derived v027d27, and every check in this file passed. */
function deriveTree(product, root, tree, d) {
  const rel = d.page.includes('/') ? d.page.slice(0, d.page.lastIndexOf('/')) : '.';
  const where = join(root, tree, rel);
  const script = join(process.cwd(), 'tools', 'release', 'build-id.py');
  const r = spawnSync('python3', [script, product, '--from-tree', where], { encoding: 'utf8' });
  if (r.status !== 0) {
    return { error: (r.stderr || r.stdout || 'no output').trim().split('\n').slice(-1)[0] };
  }
  return { id: (r.stdout || '').trim() };
}

export function checkTree(root, tree, opts = {}) {
  const d = TREES[tree];
  if (!d) return { tree, ok: false, couldNotRun: `no descriptor for ${tree} - this tool does not know its file names` };
  /* A generated directory is not evidence of anything: a build replaces it, so its carriers can be older than
     its content and both are true at once. Measured and reported as generated, never as agreeing or failing. */
  if (d.generated) return { tree, generated: d.generated };
  const at = (f) => join(root, tree, f);
  const carriers = [];
  const absent = [];
  const read = (f) => {
    try { return readFileSync(at(f), 'utf8'); } catch { return null; }
  };

  const page = read(d.page);
  if (page === null) return { tree, ok: false, couldNotRun: `${tree}/${d.page} could not be read, so nothing was measured` };
  const pageBuild = metaBuild(page);
  if (pageBuild) carriers.push({ where: d.page, build: pageBuild });
  else absent.push(`${d.page} carries no <meta name="build">`);

  if (d.sw) {
    const sw = read(d.sw);
    if (sw === null) absent.push(`${d.sw} is not in the tree`);
    else {
      const cache = swCache(sw);
      if (!cache) absent.push(`${d.sw} names no cache version`);
      else {
        const stripped = d.cachePrefix && cache.startsWith(d.cachePrefix) ? cache.slice(d.cachePrefix.length) : cache;
        if (d.cachePrefix && !cache.startsWith(d.cachePrefix)) {
          return { tree, ok: false, fails: [`${d.sw} cache is ${cache}, which is not named ${d.cachePrefix}<build>`] };
        }
        // A cache name that carries more than the build (EON appends a fingerprint) names the build in its
        // own shape. The descriptor says how to read it; a name that does not yield one is a failure, not a
        // silently absent carrier.
        const byShape = d.cacheBuild ? ((new RegExp(d.cacheBuild).exec(stripped) || [])[1] || null) : null;
        /* A cache named <prefix>v<id> names the build <id>: the "v" is the cache-name convention's marker,
           not part of the id. Measured 2026-12-16 on eon-web, whose three carriers are consistent with each
           other - version.json's cache is "eon-v0d347d9d", sw.js's CACHE is 'eon-v0d347d9d', and both the
           page and version.json name the build "0d347d9d" - and this line called the tree a stamp that is
           not itself, because it kept the marker and compared "v0d347d9d" with "0d347d9d". The check was
           the wrong half; the tree was right. */
        /* A cache name may carry a marker between the prefix and the id, and whether it does is a
           property of the tree's own stamping, not of the shape - which is why it is the descriptor's to
           state and not this line's to guess. Measured 2026-12-16: eon-web's three carriers agree with
           each other - version.json's cache is "eon-v0d347d9d", sw.js's CACHE is 'eon-v0d347d9d', and
           both the page and version.json name the build "0d347d9d" - and this line called that a stamp
           that is not itself, because it kept the "v" and compared "v0d347d9d" with "0d347d9d". The
           check was the wrong half. Stripping it for every tree would be the other wrong half:
           cortex/site-src and ident-web name builds that begin with "v" themselves, and their own
           self-test case catches exactly that. */
        const noMarker = d.cacheMarker && stripped.startsWith(d.cacheMarker) ? stripped.slice(d.cacheMarker.length) : stripped;
        /* When the descriptor declared the marker and it was there, what follows IS the id - that is what
           declaring it means - so it is taken as it is rather than re-tested against the id shape. */
        const build = byShape || (d.cacheMarker && stripped.startsWith(d.cacheMarker) ? noMarker
          : (/^v[0-9a-z]+$/.test(noMarker) ? noMarker : (d.cacheBuild ? null : noMarker)));
        if (!build) {
          return { tree, ok: false, fails: [`${d.sw} cache is ${cache}, which does not carry a build in the shape this tree names its cache`] };
        }
        carriers.push({ where: d.sw, build });
      }
    }
  }

  for (const key of ['version', 'manifest']) {
    if (!d[key]) continue;
    const text = read(d[key]);
    if (text === null) { absent.push(`${d[key]} is not in the tree`); continue; }
    const b = jsonBuild(text);
    if (b && b.unparseable) return { tree, ok: false, fails: [`${d[key]} is not JSON`] };
    if (!b) absent.push(`${d[key]} carries no build field`);
    else carriers.push({ where: d[key], build: b });
  }

  if (carriers.length === 0) return { tree, ok: false, couldNotRun: `${tree} carries no build stamp at all, so there is nothing to disagree with and nothing to check` };
  const values = [...new Set(carriers.map((c) => c.build))];
  if (values.length > 1) {
    return {
      tree,
      ok: false,
      fails: [`${tree}: the carriers disagree - ${carriers.map((c) => `${c.where} says ${c.build}`).join(', ')}`],
      carriers,
      absent,
    };
  }
  /* The carriers agree. Whether they are RIGHT is a separate question, and this is the only place that asks
   * it at a push: the agreed value against a fresh derivation of the tree's own bytes. */
  const product = Object.prototype.hasOwnProperty.call(d, 'deriveProduct') ? d.deriveProduct : null;
  if (product) {
    const got = opts.derive ? opts.derive(product, root, tree) : deriveTree(product, root, tree, d);
    if (!got || got.error) {
      return {
        tree, ok: false, carriers, absent,
        couldNotRun: `${tree}: its carriers agree on ${values[0]}, and the tree's own bytes could not be derived (${got && got.error ? got.error : 'no answer'}), so whether they are right was not measured`,
      };
    }
    if (got.id !== values[0]) {
      return {
        tree, ok: false, carriers, absent,
        fails: [`${tree}: every carrier agrees on ${values[0]} and the tree's own bytes derive ${got.id} - they agree with each other and are wrong together. Re-stamp the tree from its bytes, or put the carriers back.`],
      };
    }
  }
  return { tree, ok: true, build: values[0], carriers, absent };
}

function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'web-stamp-'));
  const make = (tree, files) => {
    for (const [rel, body] of Object.entries(files)) {
      const p = join(dir, tree, rel);
      mkdirSync(join(p, '..'), { recursive: true });
      writeFileSync(p, body);
    }
  };
  let bad = 0;
  /* The derivation is stubbed here: these cases are about the carriers, and a temp directory is not a git work
     tree, so the real derivation would answer "could not run" for every one of them. The case that is about
     the derivation passes its own answer, and there is one where the carriers agree and it disagrees. */
  const expect = (label, tree, wantOk, wantText, derivedId) => {
    const got = checkTree(dir, tree, { derive: () => ({ id: derivedId === undefined ? 'vstub' : derivedId }) });
    const ok = got.ok === wantOk && (!wantText || JSON.stringify(got).includes(wantText));
    if (!ok) { console.error(`FAIL: ${label} -> ${JSON.stringify(got).slice(0, 200)}`); bad = 1; }
    else console.log(`PASS ${label}`);
  };
  try {
    make('lucid-web', {
      'index.html': '<meta name="build" content="vabc">',
      'sw.js': 'const C = "vabc";',
      'version.json': '{"build":"vabc"}',
    });
    expect('a tree whose carriers agree', 'lucid-web', true, 'vabc', 'vabc');

    /* The state that passed on 13 December and should not have: every carrier says one id, and the tree's own
       bytes derive another. This is IDENT's tree as it stood (v43f2f8f everywhere, v027d27 derived). */
    make('ident-web', {
      'index.html': '<meta name="build" content="v43f2f8f">',
      'sw.js': 'const C = "v43f2f8f";',
      'version.json': '{"build":"v43f2f8f"}',
    });
    expect('carriers that agree with each other and disagree with the bytes', 'ident-web', false, 'wrong together', 'v027d27');
    expect('carriers that agree with each other and with the bytes', 'ident-web', true, 'v43f2f8f', 'v43f2f8f');

    make('forge-site', {
      'index.html': '<meta name="build" content="forge-v2">',
      'sw.js': 'const C="forge-v1";',
      'version.json': '{"build":"forge-v1"}',
    });
    expect('a page that moved and a stamp that did not', 'forge-site', false, 'disagree');

    make('eon-web', { 'index.html': '<meta name="build" content="0.86">', 'version.json': '{"build":"0.85"}' });
    expect('two carriers disagreeing with no service worker present', 'eon-web', false, 'disagree');

    /* EON's current shape, and the state that redded a hygiene run on 2026-12-16: a cache named
       <prefix>v<id> where the page and version.json name <id>. The marker is not part of the id. */
    make('eon-web', {
      'index.html': '<meta name="build" content="0d347d9d">',
      'sw.js': "var CACHE = 'eon-v0d347d9d';",
      'version.json': '{"build":"0d347d9d","cache":"eon-v0d347d9d"}',
    });
    expect('a cache named <prefix>v<id> agrees with a build of <id>', 'eon-web', true, '0d347d9d', '0d347d9d');

    // EON declares its cache with var and appends a fingerprint, so both halves of this descriptor are
    // exercised: the declaration is read, and the build is taken out of the middle of the name.
    make('eon-web', {
      'index.html': '<meta name="build" content="0.90">',
      'sw.js': "var CACHE = 'eon-0.90-36611659';",
      'version.json': '{"build":"0.90"}',
    });
    expect('a cache declared with var, carrying a fingerprint after the build', 'eon-web', true, '0.90', '0.90');

    make('eon-web', { 'sw.js': "var CACHE = 'eon-0.86-fd0156e0';" });
    expect('a var cache whose build is not the page\'s', 'eon-web', false, 'disagree');

    make('eon-web', { 'sw.js': "var CACHE = 'eon-fd0156e0';" });
    expect('a cache name with no build in it', 'eon-web', false, 'does not carry a build');

    make('cortex/site-src', {
      'public/index.html': '<meta name="build" content="v024123d">',
      'public/sw.js': "const CACHE = 'cortex-v024123d';",
      'public/version.json': '{"build":"v024123d"}',
      'public/manifest-files.json': '{"build":"v024123d"}',
    });
    expect('a tree whose cache name carries a prefix', 'cortex/site-src', true, 'v024123d', 'v024123d');

    make('cortex/site-src', { 'public/sw.js': "const CACHE = 'wrongname-v024123d';" });
    expect('a cache that is not named <prefix><build>', 'cortex/site-src', false, 'cortex-<build>');

    if (bad) return 1;
    console.log('web-tree-stamp self-test: agreement, disagreement, a prefixed cache, a wrongly named cache, and carriers that agree with each other while disagreeing with the bytes all behave');
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/* Only run as a command when this file IS the command.
 *
 * restamp-stale-trees.mjs imports TREES and checkTree from here, and without this guard the import ran
 * the whole CLI: it exited 3 with "no --tree given" before the importer had done anything. A module that
 * cannot be imported without acting is a module that cannot be reused, and the tell is an exit code from
 * a file nobody executed.
 */
const asCommand = import.meta.url === pathToFileURL(process.argv[1] || '').href;
const args = asCommand ? process.argv.slice(2) : [];
const opt = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };

if (asCommand && args.includes('--selftest')) process.exit(selfTest());
if (!asCommand) {
  // imported: expose the descriptors and the reader, run nothing
} else {

const want = opt('tree');
if (!want) { console.log('COULD-NOT-RUN: no --tree given (or --tree all), so no web tree was measured'); process.exit(3); }
const trees = want === 'all' ? Object.keys(TREES) : [want];
let failed = 0;
let couldNot = 0;
/* Counted, not assumed: a green run has to be evidence of looking, and "no output" is what silence looks like.
   measured = compared and agreed; generated = a build replaces it, so it is not evidence; byDesign = the tree
   has no content id to compare against (FORGE types a number, eon-web is a reconstruction); absent = not in
   this checkout. */
let measured = 0, generated = 0, byDesign = 0, absent = 0;
for (const t of trees) {
  if (!existsSync(join(process.cwd(), t))) { console.log(`note: ${t} is not in this checkout, so it was not measured`); absent++; continue; }
  const r = checkTree(process.cwd(), t);
  if (r.generated) { console.log(`generated: ${t} is not measured - ${r.generated}`); generated++; continue; }
  if (r.couldNotRun) { console.log(`COULD-NOT-RUN: ${r.couldNotRun}`); couldNot++; continue; }
  for (const a of r.absent || []) console.log(`note: ${a}`);
  if (!r.ok) { for (const f of r.fails || []) console.log(`FAIL: ${f}`); failed++; continue; }
  if (TREES[t].deriveProduct) measured++;
  else { byDesign++; console.log(`by design: ${t} carries no content id to derive, so it is checked on its carriers alone`); }
  console.log(`web tree stamp: ${t} agrees on ${r.build} across ${r.carriers.map((c) => c.where).join(', ')}`);
}
console.log(`covered: ${trees.length} tree(s) in the table - ${measured} measured against their own bytes, `
  + `${generated} generated so not evidence, ${byDesign} with no content id by design, ${absent} not in this checkout`
  + (failed ? `, ${failed} carrying a stamp that is not the tree` : '')
  + (couldNot ? `, ${couldNot} that could not be measured` : ''));
if (failed) { console.log(`FAIL: ${failed} web tree(s) carry a stamp that is not the tree. The build that writes all the carriers is named by each product's own build script; for CORTEX it is \`npm ci && npm run build\` in cortex/site-src.`); process.exit(1); }
if (couldNot) { console.log(`COULD-NOT-RUN: ${couldNot} web tree(s) could not be measured, which is not the same as agreeing`); process.exit(3); }
process.exit(0);
}
