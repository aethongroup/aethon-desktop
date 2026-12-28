#!/usr/bin/env node
import { whyFailed } from '../ci/child-failure.mjs';
/* Stamp the served page with the build it belongs to.
 *
 * NAME COLLISION, and it cost a wrong instruction on 2026-12-13: there is a second stamp-build.mjs in this
 * repository - ferry/tools/stamp-build.mjs, on the ferry branch - which stamps FERRY's own id from FERRY's own
 * tree and carries --print and --verify. This file is the shared tool for products whose page is served from a
 * web directory, and it has --src, --out and --product and no --verify. A note that says "run stamp-build
 * --verify" is therefore ambiguous, and the wrong reading is a usage refusal at best. If you are looking for a
 * mode this file does not list in its usage line below, you are probably in the wrong file.
 *
 *
 * The point of <meta name="build"> is that anyone can ask a browser which build it is holding and get an
 * answer that came from the build, not from a release note. That only works if the value is written when
 * the build is made. A number typed into index.html drifts the first time someone bumps the service worker
 * cache name and forgets the meta, and then the stamp lies in the one situation it exists for.
 *
 * So: the build id is read from the service worker's own cache name, which is the same field the payload
 * manifest and products.json treat as the build, and the meta is rewritten from it. The source tree keeps a
 * placeholder; every deployed and every packaged copy carries the real value.
 *
 * WHAT A RESTAMP MAY CHANGE, and why the default is now the narrow one (2026-12-19). This tool's job is to make
 * the build id derive from the bytes, not to regenerate the bytes it is describing. It used to do both: a run on
 * lucid-web wrote the id, the meta and version.json, and ALSO re-emitted every i18n pack from i18n-src.json,
 * which rewrote lucid-web/i18n/ar.js - 303 lines added, 310 removed - a file whose own header says it was written
 * by hand in Egyptian Arabic. A commit labelled "restamp" would have shipped a translation rewrite, and the next
 * person to run this tool would not have read the diff as carefully as the person who caught it. So the packs are
 * emitted only when --emit-packs is passed, and version.json keeps every field it already carried: a build id that
 * changes is one field changing, and anything else moving in the same write is a content change wearing a
 * restamp's name.
 *
 * ONE THING THAT LOOKS LIKE A BUG IN THE ID AND IS NOT. If a restamp is run twice and the two ids differ, do not
 * conclude that the id derives from itself. Measured 2026-12-19: two runs on lucid-web produced vafc52e3 then
 * v0008a0f, which reads exactly like a self-referential identity; the cause was the old behaviour still rewriting
 * lucid-web/i18n/ar.js between the runs, so the second run hashed different bytes. With the narrow default the same
 * tree stamps to the same id every time. A non-deterministic id and an id disturbed by a stale write look identical
 * from the outside, and the stale write is the likelier of the two - check what else is writing before touching the
 * derivation, which is the one part of this that cannot be wrong quietly.
 *
 * Usage:
 *   node tools/release/stamp-build.mjs --src prism/desk-src/app --out /tmp/deploy
 *   node tools/release/stamp-build.mjs --src prism/desk-src/app          (stamps in place)
 *   node tools/release/stamp-build.mjs --src <dir> --product <name>      (when the tree is not at its web.dir)
 *   node tools/release/stamp-build.mjs --src <dir> --emit-packs          (also regenerate the locale packs)
 *   node tools/release/stamp-build.mjs --src <dir> --source-commit <sha> (record a commit that is not HEAD)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { emitPacks } from '../i18n/pack_source.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
if (argv.includes('--self-test')) process.exit(selfTest());
const src = opt('--src');
const out = opt('--out') || src;
if (!src) { console.error('usage: stamp-build.mjs --src <app dir> [--out <dir>] [--product <name>]'); process.exit(2); }

/* Which product's tree is this, and where does that product keep its build id?
 *
 * This tool used to answer both questions with PRISM: it derived a PRISM id and rewrote PRISM's
 * `CACHE="prism-static-..."` line, whatever tree it was handed. Handed a CORTEX tree - whose service
 * worker says `const CACHE = 'cortex-<id>'` - it found no line, and products.json's own note recorded
 * the consequence: the fleet invariant could not stamp CORTEX at all, so CORTEX's content_addressed
 * stayed false on a tree that could be re-derived, purely because this tool could not write its field.
 * A shared tool that knows one product's shape is the same defect as five copies of a gate rule: it
 * works exactly until the second product uses it.
 *
 * So the shape comes from products.json (web.dir to recognise the tree, web.build.file and
 * web.build.regex to find and write the field), and a product with no entry stops the run with the
 * entry it needs named - a no-op stamp is a payload that ships a cache name shared by every build,
 * which is exactly the failure the stamp exists to prevent. */
const toolsDir = path.dirname(new URL(import.meta.url).pathname);

/* THE DECLARED ID WIDTH, READ ONCE, AT MODULE SCOPE, FROM THE ONE FILE THAT DECLARES IT.
 * Three places in this file check a hex id for its shape: the derived id, the server id, and every carrier
 * the stray scan finds. Each of them was a literal seven typed here at some point, and each of those literals
 * refused a correct twelve-hex id after the fleet moved to twelve (2026-12-27: "the derivation gave
 * 've7ca0f0e4238', which is not a content id" from fast-lints' prism-label-from-feed fixture, and "the server
 * id ... is neither a content id nor none" from the fleet test). The width lives in tools/release/content-id.json
 * and nowhere else; a declaration that cannot be read is a failure, not a guess. */
const declaredHexWidth = () => {
  let n = 0;
  try { n = Number(JSON.parse(fs.readFileSync(path.join(toolsDir, 'content-id.json'), 'utf8')).hex); } catch (e) { n = 0; }
  if (!Number.isInteger(n) || n < 7) {
    console.error('FAIL [stamp-build]: tools/release/content-id.json gave no usable width, so an id cannot be checked for its shape');
    process.exit(1);
  }
  return n;
};
const products = JSON.parse(fs.readFileSync(path.join(toolsDir, 'products.json'), 'utf8'));
const matchesTree = (dir, declared) => {
  if (!declared) return false;
  const flat = (x) => path.resolve(x).split(path.sep).join('/');
  const tail = '/' + String(declared).split(path.sep).join('/').replace(/^\.?\/+/, '');
  return flat(dir).endsWith(tail);
};
const resolveProduct = (dir, flag) => {
  if (flag) {
    if (!products[flag]) { console.error(`FAIL [stamp-build]: --product ${flag} is not in products.json`); process.exit(1); }
    return flag;
  }
  // Compared on the tail of the path, not on an absolute one: a caller may hand this a tree outside the
  // repo (a staged payload, a checkout on another machine), and an absolute comparison would then match
  // nothing and report "no product" for a tree that is one. The web.dir is the product's own path in the
  // repo, so it is the tail that identifies it either way.
  const hits = Object.keys(products).filter((p) => matchesTree(dir, products[p]?.web?.dir)
    || matchesTree(dir, products[p]?.desktop?.stamp_app));
  if (hits.length === 1) return hits[0];
  console.error(hits.length === 0
    ? `FAIL [stamp-build]: ${dir} matches no product's web.dir in products.json, so this tool has no field to read a build id from. Add the product's web.dir and web.build.file/regex, or pass --product <name> if the entry exists under another name.`
    : `FAIL [stamp-build]: ${dir} matches more than one product in products.json (${hits.join(', ')}); pass --product <name>`);
  process.exit(1);
};
const product = resolveProduct(src, opt('--product'));
/* Two tools in this repository call themselves stamping, and they do different amounts of work. This one
 * writes the build id into the id-bearing field and the page's meta; LUCID's page is also stamped by
 * tools/release/lucid-stamp.mjs, which cache-busts its asset references and writes version.json down to the
 * fields it owns - and LUCID's gate restamps with THAT tool and requires no file to change. On 2026-12-21
 * 1.10.110 was stamped with this one: the id was right, the tree still moved under the gate, and the red
 * said "the committed tree does not carry the id its own bytes derive" about a tree whose id was correct.
 * So say it here, where the wrong tool is being run, instead of leaving it for the gate to explain.
 */
if (String(product) === 'lucid') {
  console.warn('NOTE [stamp-build]: LUCID\'s web page is stamped by tools/release/lucid-stamp.mjs, which also '
    + 'cache-busts the page\'s asset references and writes version.json. This tool writes the id only, and '
    + 'LUCID\'s gate restamps with lucid-stamp.mjs and requires no file to change, so a tree stamped here will '
    + 'fail that gate. Run: node tools/release/lucid-stamp.mjs --dir lucid-web --build <id>');
}
const spec = products[product].web && products[product].web.build;
if (!spec || !spec.file || !spec.regex) {
  console.error(`FAIL [stamp-build]: products.json has no web.build.file and web.build.regex for ${product}, so there is nothing here that knows where its build id lives. Add the entry: a shared tool that guesses one product's field stamps nothing on the next.`);
  process.exit(1);
}
const buildFileSrc = path.join(src, spec.file);
if (!fs.existsSync(buildFileSrc)) { console.error(`FAIL [stamp-build]: no ${spec.file} in ${src}, so there is no build id to read`); process.exit(1); }


/* THE DOCUMENT'S OWN NAME FOR ITS TREE. A version document that names a commit and not the repository the
 * commit is in forces every reader to guess one, and on 2026-12-21 a check guessed and reported a page 1604
 * commits behind the repository it had been published from all along. GITHUB_REPOSITORY is the identity of
 * the job writing the file, so it cannot drift the way a literal can; the literal is the fallback for a run
 * outside CI (a person stamping a tree on their own machine), and it names this repository because that is
 * the only tree this tool is run from.
 *
 * version.json is blanked out of the tree id (build-id.py), so writing this field cannot move the id - which
 * is why it can be added to every product's document without re-cutting anything. */
/* A FIELD THE DEPLOY OWNS IS NOT THIS TOOL'S TO WRITE, in one function so --self-test drives the rule the
 * run applies rather than a copy of it. */
function dropDeployOwned(doc, owns) {
  const dropped = [];
  for (const k of owns) { if (k in doc) { delete doc[k]; dropped.push(k); } }
  return dropped;
}
/* THE CACHE NAME IS THE ID, SO THIS TOOL WRITES IT. It is derived, not carried: the service worker's own
 * CACHE is where the id is read FROM, so a version.json that carries a cache the id did not produce is the
 * same field written twice with two answers. Measured 2026-12-26 on a planted tree: version.json carried
 * "cache": "eon-vSTALE000", a restamp wrote build ve734d3e8 and sw.js CACHE 'eon-ve734d3e8', and this tool
 * printed "kept ... cache from the file that was there" over the contradiction and called it a successful
 * write. A tool that prints two carriers disagreeing is worse than one that writes neither. */
export function cacheNameFor(product, build) {
  return `${product}-${build}`;
}

/* THE CACHE STRING THE SERVICE WORKER ITSELF CARRIES WINS, because that is where the id is read from and a
 * reconstruction is a second opinion. EON proved it within the hour: its sw.js says 'eon-ve734d3e8' while the
 * id this tool reports is e734d3e8 - the v is in the cache name and not in the id - so a cache built from
 * `${product}-${build}` would have written eon-e734d3e8 and created the very disagreement this fix removes.
 * The reconstruction stays only as a fallback for a tree whose regex names no quoted cache string. */
export function cacheField({ product, build, swCache }) {
  const got = (swCache == null ? '' : String(swCache)).trim();
  return got || cacheNameFor(product, build);
}

/* What a restamp writes and what it merely carries, in one function so --self-test drives the code the run
 * uses. Everything the id produces is written; a field the tool cannot derive is carried and NAMED, because
 * a silent carry is how the cache contradiction survived - nothing in the output said the value came from
 * the tree rather than from the id. */
/* WHEN THE PACKAGE WAS CUT. A package has to be able to say when it was made, because that is the only way to
 * answer "is this download older than the page" from the artefact itself instead of by comparing release dates.
 * The site documents now carry the same field (cortex's build.mjs, version-document.py for forge), so the two
 * shapes of this file stay one shape.
 *
 * Written at the write site and not inside versionDoc: everything this tool DERIVES stays a function of the
 * tree, and only the file on disk carries a clock. That keeps the id derivation and the document merge
 * deterministic, which is what lets a planted fixture hold them. */
/* The committer date of the commit these bytes come from, as a Date. */
export function commitStamp(sha) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', String(sha || 'HEAD')], { encoding: 'utf8' }).trim();
    const d = new Date(out);
    if (!Number.isNaN(d.getTime())) return d;
  } catch (e) { /* fall through to the fixed epoch */ }
  return new Date(0);
}

export function withBuiltAt(doc, now = new Date()) {
  const out = { ...((doc && typeof doc === 'object' && !Array.isArray(doc)) ? doc : {}) };
  out.builtAt = now.toISOString();
  return out;
}

export function mergeVersionDoc(carried, version) {
  const source = (carried && typeof carried === 'object' && !Array.isArray(carried)) ? carried : {};
  const own = new Set(Object.keys(version));
  const kept = Object.keys(source).filter((k) => !own.has(k));
  const replaced = Object.keys(source).filter((k) => own.has(k) && source[k] !== version[k]);
  return { merged: { ...source, ...version }, kept, replaced };
}

function versionDoc({ product, build, version, sourceCommit, server, idDef, repo, cache }) {
  return {
    product,
    repository: (repo && String(repo).trim()) || 'aethongroup/aethon-desktop',
    build,
    cache: cache,
    version,
    source_commit: sourceCommit,
    server,
    id_def: Number(idDef),
  };
}

/* The rule the version check applies, in one function so --self-test drives the same code the run does: a
 * fixture for a rule the production path never calls is not a fixture for the production path. */
/* Who owns the number, in one function for the same reason versionVerdict is one: the run and the
 * fixtures must drive the same code. A stamp that preserves whatever it finds cannot notice that the thing
 * it preserves is behind - on 2026-12-13 the desk source said 2.2.40 while ident-web's stamp said 2.2.38,
 * and the tool wrote 2.2.38. So the caller names the authority, or says the tree is the only place the
 * number lives, and saying neither is a refusal rather than a silent preserve. */
export function versionAuthority({ fromFlag, fromPath, authorityVersion, existingVersion, treeIsAuthority, acceptChange, versionFileTracked = true }) {
  if (fromFlag && treeIsAuthority) {
    return { code: 1, message: 'FAIL [stamp-build]: --version-from and --version-authority-is-this-tree contradict each other; name one authority, not two' };
  }
  if (!fromFlag && !treeIsAuthority) {
    return { code: 1, message: `FAIL [stamp-build]: no version authority was named. This tool used to preserve whatever version.json already carried${existingVersion ? ` (${existingVersion} here)` : ''}, which cannot notice that the number is behind its own product. Pass --version-from <package.json> for a product whose number has an authority, or --version-authority-is-this-tree for a tree that is the only place the number lives. Nothing was written.` };
  }
  if (treeIsAuthority) return { code: 0, message: 'the tree is the only place this number lives; preserving it' };
  if (!authorityVersion) {
    return { code: 1, message: `FAIL [stamp-build]: --version-from ${fromPath} carries no version field, so there is no authority to take the number from` };
  }
  /* A placeholder is not an advertised number. PRISM's tree carries "unstamped" until a deploy writes the
   * real one, and refusing to replace it would stop every first stamp of every tree - the refusal exists
   * for a number that people are reading, not for a marker that says there is none yet. */
  const advertised = existingVersion && /^\d+\.\d+\.\d+$/.test(String(existingVersion));
  /* An ignored stamp file is derived state, not an advertised number. Refusing to move it is what let a
   * cortex tree sit at 5.162.41 describing a 5.162.42 package until the deploy's step 1 caught it: nobody
   * had re-run the stamp, and the run they would have made refused without a flag. The number people read
   * is the one in the committed package.json; the stamp is written from it every time this runs. */
  if (advertised && existingVersion !== authorityVersion && !acceptChange && !versionFileTracked) {
    return { code: 0, message: `the stamp said ${existingVersion} and the authority ${fromPath} says ${authorityVersion}; the stamp file is not tracked by git, so the number is derived and is written from the authority` };
  }
  if (advertised && existingVersion !== authorityVersion && !acceptChange) {
    return { code: 1, message: `FAIL [stamp-build]: the stamp says ${existingVersion} and the authority ${fromPath} says ${authorityVersion}. That is a change of the advertised number, so it is refused rather than written: pass --accept-version-change once you mean it, or fix whichever of the two is wrong. Nothing was written.` };
  }
  return { code: 0, message: existingVersion && existingVersion !== authorityVersion ? `the stamp said ${existingVersion} and the authority ${fromPath} says ${authorityVersion}; writing the authority's number` : `the number comes from ${fromPath}: ${authorityVersion}` };
}

export function versionVerdict(treeVersion, servedVersion, versionPath) {
  const semver = (v) => (/^\d+\.\d+\.\d+$/.test(String(v || '')) ? String(v).split('.').map(Number) : null);
  const served = semver(servedVersion);
  if (!served) return { code: 1, message: `FAIL [stamp-build]: --served-version ${JSON.stringify(servedVersion)} is not x.y.z` };
  if (!treeVersion) return { code: 0, message: `no version in the tree to compare with the served ${servedVersion}; this writes null and the payload pack fills it` };
  const mine = semver(treeVersion);
  if (!mine) return { code: 1, message: `FAIL [stamp-build]: the tree's version.json carries ${JSON.stringify(treeVersion)}, which is not x.y.z` };
  const behind = mine[0] < served[0] || (mine[0] === served[0] && (mine[1] < served[1] || (mine[1] === served[1] && mine[2] < served[2])));
  if (behind) {
    return { code: 1, message: `FAIL [stamp-build]: the tree's version.json says ${treeVersion} and the site serves ${servedVersion}. Writing ${treeVersion} would move the advertised version backwards, so nothing was written. Put ${servedVersion} in ${versionPath} first - that is the tree catching up with what is live - then stamp.` };
  }
  return { code: 0, message: `version ${treeVersion} is not behind the served ${servedVersion}` };
}

/* Does the version follow the build? In one function, for the same reason the two rules above are: the run
 * and --self-test drive the same code, or the self-test proves a rule the run does not use.
 *
 * Measured 2026-12-19: two deploys landed on orion-2t5 in one afternoon while its version stayed 0.5.7, and
 * apk-vs-site.py's verdict on the newest APK was "order unreadable, version not bumped" - a person holding two
 * downloads could not tell which was newer. The label, not the reader, was the defect.
 *
 * Where the tree is the only place its number lives, the patch steps by one when the content moves. Where the
 * number has an authority that other surfaces also carry (IDENT's desk package, PRISM's), a bump here would
 * split one product's number across its surfaces, so this REFUSES and names the file instead: whoever ships
 * the product moves the number once, for every surface. And a version never moves backwards, either way.
 */
export function versionFollowsTheBuild({ treeIsAuthority, treeVersion, servedVersion, servedBuild, treeBuild, authorityPath, versionPath }) {
  if (!servedBuild) {
    return { code: 0, version: treeVersion, message: `note: --served-build was not given, so whether the content moved since the site's build was not measured and the version was left as the tree carries it (${treeVersion})` };
  }
  if (treeBuild === servedBuild) {
    return { code: 0, version: treeVersion, message: `version ${treeVersion} stands: the tree derives ${treeBuild} and the site serves that same build, so the content has not moved` };
  }
  const moved = `the tree derives ${treeBuild} and the site serves ${servedBuild}, so the content has moved`;
  /* parsed here rather than through the module's semver(), which is declared further down this file: a const
     is not hoisted, and a self-test that dies on the ordering proves nothing about the rule. */
  const parts = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '')); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
  const tree = parts(treeVersion);
  const served = parts(servedVersion);
  /* BACKWARDS FIRST. A tree behind the served version is the one case that must never be written, and it
     also looks like "the number has already moved" - the order of these two checks decides which answer a
     person gets, and only one of them is true. */
  if (tree && served && (tree[0] < served[0] || (tree[0] === served[0] && (tree[1] < served[1] || (tree[1] === served[1] && tree[2] < served[2]))))) {
    return { code: 1, message: `FAIL [stamp-build]: ${moved}, and the tree's version ${treeVersion} is behind the served ${servedVersion}. A version never moves backwards.` };
  }
  if (treeVersion && servedVersion && treeVersion !== servedVersion) {
    return { code: 0, version: treeVersion, message: `version ${treeVersion} stands: ${moved}, and the number has already moved off the served ${servedVersion}` };
  }
  if (!treeIsAuthority) {
    return { code: 1, message: `FAIL [stamp-build]: ${moved}, and the version has not moved (it is still ${treeVersion || 'unset'}, the same as the site serves). This product's number is not this tree's to move: ${authorityPath || 'the authority file'} carries it for every surface. Move it there once, commit, then stamp - a bump written into ${versionPath} alone would split the product's number across its surfaces.` };
  }
  if (!tree) {
    return { code: 1, message: `FAIL [stamp-build]: ${moved}, and the tree's version (${JSON.stringify(treeVersion)}) is not x.y.z, so the next one cannot be derived from it.` };
  }
  const nextParts = [tree[0], tree[1], tree[2] + 1];
  const next = nextParts.join('.');
  const below = served && (nextParts[0] < served[0] || (nextParts[0] === served[0] && (nextParts[1] < served[1] || (nextParts[1] === served[1] && nextParts[2] < served[2]))));
  if (below) {
    return { code: 1, message: `FAIL [stamp-build]: ${moved}, and the version this would derive (${next}) sorts below the served ${servedVersion}. A version never moves backwards.` };
  }
  return { code: 0, version: next, message: `version ${treeVersion} -> ${next}: ${moved} and the number had not, so the patch steps by one - derived, not typed` };
}

function selfTest() {
  const cases = [
    // (label, tree, served, want_code)
    ['a tree behind the site', '1.10.17', '1.10.18', 1],
    ['a tree level with the site', '1.10.18', '1.10.18', 0],
    ['a tree ahead of the site', '1.10.19', '1.10.18', 0],
    ['a major bump ahead', '2.0.0', '1.99.99', 0],
    ['a major bump behind', '1.99.99', '2.0.0', 1],
    ['no version in the tree', null, '1.10.18', 0],
    ['a served version that is not x.y.z', '1.10.18', 'nightly', 1],
    ['a tree version that is not x.y.z', '1.10', '1.10.18', 1],
  ];
  let bad = 0;
  /* HOW MANY CASES SHOULD HAVE RUN. A suite that returns before its cases cannot tell "all passed" from
     "none ran", and on 2026-12-19 this one printed PASS over six cases stranded behind an early return.
     So the count is declared here and a shortfall is a failure with the numbers in it. */
  let ran = 0;
  for (const [label, tree, served, want] of cases) {
    ran++;
    const got = versionVerdict(tree, served, 'lucid-web/version.json');
    if (got.code !== want) { console.log(`FAIL: ${label} returned ${got.code}, expected ${want} (${got.message})`); bad = 1; continue; }
    if (want === 1 && !/backwards|not x\.y\.z/.test(got.message)) { console.log(`FAIL: ${label} refused without saying why (${got.message})`); bad = 1; continue; }
    console.log(`PASS ${label} -> ${got.code}`);
  }
  /* THE STAMP'S OWN WRITE MUST NOT LEAVE THE ID ONE DERIVATION BEHIND. Measured 2026-12-28 on ident-web: the id
   * was minted from a version.json that still said the old number, then the version was written, and the tree main
   * carried derived an id no carrier named. The verdict below is what refuses that, and the second case is the
   * defect itself: the two ids differ exactly because a write landed after the derivation. */
  {
    ran++;
    const ok = finishedTreeVerdict('vfea099d8b85b', 'vfea099d8b85b');
    if (ok.code !== 0) { console.log(`FAIL: a finished tree that derives the id it carries was refused (${ok.message})`); bad = 1; }
    else console.log('PASS a finished tree that derives the id it carries');
  }
  {
    ran++;
    const moved = finishedTreeVerdict('vfea099d8b85b', 'v8b4d220509cc');
    if (moved.code !== 1 || !/vfea099d8b85b/.test(moved.message) || !/v8b4d220509cc/.test(moved.message)) {
      console.log(`FAIL: a finished tree that derives another id was not refused by name (${moved.code}: ${moved.message})`);
      bad = 1;
    } else console.log('PASS a finished tree that derives another id is refused, with both ids in the sentence');
  }
  /* The authority fixtures. The first is the defect itself: on 2026-12-13 the tree's stamp said 2.2.38,
   * the desk source said 2.2.40, and the tool preserved 2.2.38 because nobody had told it who owned the
   * number. A run that names no authority now refuses instead of preserving. */
  const authCases = [
    ['no authority named refuses and names the number it would have preserved',
      { fromFlag: false, fromPath: null, authorityVersion: null, existingVersion: '2.2.38', treeIsAuthority: false, acceptChange: false }, 1, /no version authority was named.*2\.2\.38/],
    ['the tree as the only authority preserves, when it is said out loud',
      { fromFlag: false, fromPath: null, authorityVersion: null, existingVersion: '2.2.38', treeIsAuthority: true, acceptChange: false }, 0, /preserving/],
    ['an authority that disagrees with the stamp refuses and names both',
      { fromFlag: true, fromPath: 'sentrix-desk-src/package.json', authorityVersion: '2.2.40', existingVersion: '2.2.38', treeIsAuthority: false, acceptChange: false }, 1, /stamp says 2\.2\.38.*sentrix-desk-src\/package\.json says 2\.2\.40/],
    ['the same disagreement is written once the change is accepted',
      { fromFlag: true, fromPath: 'sentrix-desk-src/package.json', authorityVersion: '2.2.40', existingVersion: '2.2.38', treeIsAuthority: false, acceptChange: true }, 0, /writing the authority's number/],
      /* the ignored-stamp rule: an untracked stamp file is derived state, so a stale number in it is rewritten
         without a flag; a tracked one still refuses, which the fixture above keeps true */
    ['an ignored stamp file is derived state, so a stale number in it is rewritten without a flag',
      { fromFlag: true, fromPath: 'cortex/site-src/package.json', authorityVersion: '5.162.42', existingVersion: '5.162.41', treeIsAuthority: false, acceptChange: false, versionFileTracked: false }, 0, /not tracked by git.*written from the authority/],
    ['a tracked stamp file is a number people read, so the same disagreement still refuses',
      { fromFlag: true, fromPath: 'cortex/site-src/package.json', authorityVersion: '5.162.42', existingVersion: '5.162.41', treeIsAuthority: false, acceptChange: false, versionFileTracked: true }, 1, /refused rather than written/],
    ['a placeholder in the tree is replaced without asking',
      { fromFlag: true, fromPath: 'prism/desk-src/package.json', authorityVersion: '1.0.126', existingVersion: 'unstamped', treeIsAuthority: false, acceptChange: false }, 0, /writing the authority's number/],
    ['an authority that agrees writes quietly',
      { fromFlag: true, fromPath: 'sentrix-desk-src/package.json', authorityVersion: '2.2.40', existingVersion: '2.2.40', treeIsAuthority: false, acceptChange: false }, 0, /the number comes from/],
    ['an authority with no number refuses rather than writing null',
      { fromFlag: true, fromPath: 'sentrix-desk-src/package.json', authorityVersion: null, existingVersion: '2.2.40', treeIsAuthority: false, acceptChange: false }, 1, /carries no version field/],
    ['two authorities named at once refuse',
      { fromFlag: true, fromPath: 'p.json', authorityVersion: '2.2.40', existingVersion: '2.2.40', treeIsAuthority: true, acceptChange: false }, 1, /contradict each other/],
  ];
  const authorityFailures = [];
  for (const [label, args, want, re] of authCases) {
    ran++;
    const got = versionAuthority(args);
    if (got.code !== want) { authorityFailures.push(`${label} returned ${got.code}, expected ${want} (${got.message})`); continue; }
    if (!re.test(got.message)) { authorityFailures.push(`${label} refused without naming what it saw (${got.message})`); continue; }
    console.log(`PASS ${label} -> ${got.code}`);
  }
  for (const f of authorityFailures) { console.log(`FAIL: ${f}`); bad = 1; }
  /* the version follows the build: six planted shapes, each one a case the rule exists for. Declared and run
     BEFORE the early return, or the suite reports PASS over a rule it never graded - which is the failure
     mode this whole file keeps writing itself against. */
  const followCases = [
    ['tree authority, content moved, number did not -> one patch up',
      { treeIsAuthority: true, treeVersion: '1.10.77', servedVersion: '1.10.77', servedBuild: 'vAAAAAAA', treeBuild: 'vBBBBBBB', versionPath: 'lucid-web/version.json' }, 0, '1.10.78'],
    ['a person already moved the number -> it stands',
      { treeIsAuthority: true, treeVersion: '1.11.0', servedVersion: '1.10.77', servedBuild: 'vAAAAAAA', treeBuild: 'vBBBBBBB', versionPath: 'x/version.json' }, 0, '1.11.0'],
    ['the derived number would sort below the served one -> refused',
      { treeIsAuthority: true, treeVersion: '1.10.9', servedVersion: '1.10.17', servedBuild: 'vAAAAAAA', treeBuild: 'vBBBBBBB', versionPath: 'x/version.json' }, 1, null],
    ['a shared authority and an unmoved number -> refused, naming the file',
      { treeIsAuthority: false, treeVersion: '2.2.71', servedVersion: '2.2.71', servedBuild: 'vAAAAAAA', treeBuild: 'vBBBBBBB', authorityPath: 'sentrix-desk-src/package.json', versionPath: 'ident-web/version.json' }, 1, null],
    ['the same bytes again -> the version stands',
      { treeIsAuthority: true, treeVersion: '1.10.77', servedVersion: '1.10.77', servedBuild: 'vAAAAAAA', treeBuild: 'vAAAAAAA', versionPath: 'x/version.json' }, 0, '1.10.77'],
    ['no served build given -> stands, and says it was not measured',
      { treeIsAuthority: true, treeVersion: '1.10.77', servedVersion: '1.10.77', servedBuild: null, treeBuild: 'vBBBBBBB', versionPath: 'x/version.json' }, 0, '1.10.77'],
  ];
  for (const [label, args, want, wantVersion] of followCases) {
    ran++;
    const got = versionFollowsTheBuild(args);
    if (got.code !== want) { console.log(`FAIL  ${label}: exit ${got.code}, expected ${want} - ${got.message}`); bad = 1; }
    else if (wantVersion !== null && got.version !== wantVersion) { console.log(`FAIL  ${label}: wrote ${got.version}, expected ${wantVersion}`); bad = 1; }
  }
  if (!bad) console.log(`ok    the version follows the build: ${followCases.length} cases - one patch up when the content moves and the tree owns its number, stands when a person already moved it, refused when it would sort below the served one, refused when the number has a shared authority, stands on the same bytes, and says so when no served build was given`);
  /* counted here, where all three case lists are in scope: the first version of this line sat above the
     lists it reads and died on a temporal dead zone, which is at least a loud way to be wrong. */
  /* THE DOCUMENT NAMES ITS TREE. Two cases, because the fallback is the half that can silently be wrong: a
     document that carries GITHUB_REPOSITORY must name it, and a run outside CI must name this repository
     rather than an empty string or a guess. */
  const docCases = [
    ['a document written in CI names the repository the job ran in', 'aethongroup/aethon-desktop', 'aethongroup/aethon-desktop'],
    ['a document written outside CI names this repository rather than nothing', '', 'aethongroup/aethon-desktop'],
    ['and a repository with spaces around it is trimmed', '  aethongroup/eon  ', 'aethongroup/eon'],
  ];
  for (const [label, repo, want] of docCases) {
    ran++;
    const got = versionDoc({ product: 'lucid', build: 'v1', version: '1.0.0', sourceCommit: 'abc', server: 'v2', idDef: 4, repo }).repository;
    if (got !== want) { console.log(`FAIL  ${label}: wrote ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); bad = 1; }
  }
  if (!bad) console.log(`ok    the version document names its tree: ${docCases.length} cases - the repository from the job, this repository outside CI, and a value with spaces around it trimmed`);
  const ownCases = [
    ['a deploy-owned field is not written by the stamper', ['source_commit'], ['source_commit']],
    ['a field no deploy owns is written', [], []],
  ];
  for (const [label, owns, want] of ownCases) {
    ran++;
    const doc = { build: 'v1', version: '1.0.0', source_commit: 'abc' };
    const dropped = dropDeployOwned(doc, owns);
    const ok = JSON.stringify(dropped) === JSON.stringify(want) && ('source_commit' in doc) === (want.length === 0);
    if (!ok) { console.log(`FAIL  ${label}: dropped ${JSON.stringify(dropped)} and the document is ${JSON.stringify(doc)}`); bad = 1; }
    else console.log(`ok    ${label}: dropped ${JSON.stringify(dropped)}`);
  }
  /* THE PLANTED STALE CACHE, as a fixture. This is the defect the merge above was: a tree carried
   * "cache": "eon-vSTALE000", a restamp wrote build ve734d3e8 and sw.js CACHE 'eon-ve734d3e8', and
   * version.json kept the stale value while the tool printed that it had kept it - two carriers it exists to
   * keep in step, disagreeing, over the word "wrote". The fixture plants exactly that and requires the id's
   * cache to win, and the field the tool cannot derive to be carried and named rather than lost. */
  const carrierCases = [
    ['the cache string the worker carries wins', cacheField({ product: 'cortex', build: 'vaaa4dd8', swCache: 'cortex-vaaa4dd8' }), 'cortex-vaaa4dd8'],
    ['eon: the v lives in the cache name, not in the id', cacheField({ product: 'eon', build: 'e734d3e8', swCache: 'eon-ve734d3e8' }), 'eon-ve734d3e8'],
    ['a tree with no quoted cache string falls back to product and id', cacheField({ product: 'eon', build: 'e734d3e8', swCache: null }), 'eon-e734d3e8'],
  ];
  for (const [label, got, want] of carrierCases) {
    ran++;
    if (got !== want) { console.log(`FAIL  ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); bad = 1; }
    else console.log(`ok    ${label}: ${got}`);
  }
  {
    ran++;
    const carried = { cache: 'eon-vSTALE000', build: 've6eca25e7', packs: 'f0bcf3638b27f7b7' };
    const version = { build: 've734d3e8', cache: cacheField({ product: 'eon', build: 'e734d3e8', swCache: 'eon-ve734d3e8' }), version: '1.12.35' };
    const { merged, kept, replaced } = mergeVersionDoc(carried, version);
    const ok = merged.cache === 'eon-ve734d3e8' && merged.cache !== carried.cache
      && kept.join(',') === 'packs' && replaced.includes('cache') && replaced.includes('build');
    if (!ok) { console.log(`FAIL  a planted stale cache is replaced by the id and the underivable field is kept: merged ${JSON.stringify(merged)}, kept ${JSON.stringify(kept)}, replaced ${JSON.stringify(replaced)}`); bad = 1; }
    else console.log(`ok    a planted stale cache (${carried.cache}) is replaced by the id (${merged.cache}), and ${kept.join(', ')} is carried and named`);
  }
  {
    /* THE SENTENCE NAMES THE FIELD. The case that produced this fix: build agreed and source_commit did not, and
       the old verdict printed "reads … build v98cb3ca …, expected build v98cb3ca". Driven here in both directions,
       so a future edit that collapses back to naming build alone fails. */
    ran++;
    const want = { build: 'v98cb3ca', product: 'prism', version: '1.0.157', server: 'v9346792', id_def: 5, source_commit: 'aaa111' };
    const same = { build: 'v98cb3ca', product: 'prism', version: '1.0.157', server: 'v9346792', id_def: 5, source_commit: 'aaa111' };
    const moved = { ...same, source_commit: 'bbb222' };
    const clean = fieldDiffs(same, want, Object.keys(same));
    const named = fieldDiffs(moved, want, Object.keys(moved));
    const ok = clean.length === 0 && named.length === 1
      && named[0].includes('source_commit') && named[0].includes('bbb222') && named[0].includes('aaa111')
      && !named[0].startsWith('build:');
    if (!ok) { console.log(`FAIL  a disagreement names its field with both values: clean ${JSON.stringify(clean)}, moved ${JSON.stringify(named)}`); bad = 1; }
    else console.log(`ok    a disagreement names the field, not the build: ${named[0]}`);
    /* AND THE CLOCK THE WRITE ADDS IS NOT AN EXTRA FIELD. This is the case that turned IDENT's web deploy red on
       2026-12-27: withBuiltAt adds builtAt at write time, and a comparison run against the pre-clock document
       called it a field the run did not write. Driven with the real shape - clean when the written keys include
       it, flagged when they do not - so the guard stays honest in both directions. */
    ran++;
    const withClock = { ...same, builtAt: '2026-12-27T13:35:00.000Z' };
    const okKeys = fieldDiffs(withClock, want, [...Object.keys(same), 'builtAt']);
    const badKeys = fieldDiffs(withClock, want, Object.keys(same));
    if (!(okKeys.length === 0 && badKeys.some((d) => d.includes('builtAt')))) {
      console.log(`FAIL  the clock the write adds is an extra field only when it is not declared: ok ${JSON.stringify(okKeys)}, undeclared ${JSON.stringify(badKeys)}`);
      bad = 1;
    } else console.log('ok    builtAt is expected when the write declares it and is named as extra when it does not');
  }
  {
    ran++;
    const once = withBuiltAt({ build: 've734d3e8', version: '1.12.35' }, new Date('2026-12-27T12:00:00.000Z'));
    const again = withBuiltAt(once, new Date('2026-12-27T12:00:05.000Z'));
    const same = once.build === again.build && once.version === again.version;
    const moved = once.builtAt === '2026-12-27T12:00:00.000Z' && again.builtAt === '2026-12-27T12:00:05.000Z';
    const added = withBuiltAt({ build: 'v1' }, new Date('2026-12-27T00:00:00.000Z')).builtAt === '2026-12-27T00:00:00.000Z';
    if (!(same && moved && added)) { console.log(`FAIL  the build time is written and nothing else moves: ${JSON.stringify({ once, again })}`); bad = 1; }
    else console.log('ok    the package says when it was cut, and the clock touches no derived field');
  }
  {
    ran++;
    /* THE STAMP IS A FACT ABOUT THE COMMIT, NOT ABOUT THE MINUTE. Two reads of one commit's committer date
       must agree, or a committed copy can never match a fresh build of the same commit. */
    const a = commitStamp('HEAD'), b = commitStamp('HEAD');
    if (!(a.getTime() === b.getTime() && a.getTime() > 0)) {
      console.log(`FAIL  the build stamp is not reproducible from the commit: ${a.toISOString()} then ${b.toISOString()}`);
      bad = 1;
    } else console.log('ok    two reads of one commit stamp the same build time: ' + a.toISOString());
  }
  const expected = cases.length + authCases.length + followCases.length + docCases.length + ownCases.length + carrierCases.length + 7;
  if (ran !== expected) {
    console.log(`FAIL  ${ran} case(s) ran and ${expected} are declared, so "all passed" is not something this run can say`);
    return 1;
  }
  if (bad) return 1;
  console.log(`stamp-build self-test: ${ran} cases ran and passed (${cases.length} version, ${authCases.length} authority, ${followCases.length} build-follows, ${carrierCases.length + 1} carrier): a tree behind the site refuses and names the file, level and ahead pass, a version that cannot be ordered refuses, the version authority is named rather than guessed, the version follows the build or refuses to move it, and the document names the repository that wrote it`);
  return 0;
}

if (out !== src) fs.cpSync(src, out, { recursive: true });

/* The version check runs before any stamp is written. It used to sit after the page was stamped, so a
 * refusal printed "nothing was written" over a tree whose page had already been rewritten - a message that
 * was false in the one case it existed for. */
let productVersion = null;
try {
  const prev = JSON.parse(fs.readFileSync(path.join(out, 'version.json'), 'utf8'));
  if (prev && typeof prev.version === 'string' && prev.version) productVersion = prev.version;
} catch (e) { /* no previous version.json, or not JSON: null is the honest answer */ }

/* Where the number comes from, when a caller names it. This tool preserves the version already in the
 * tree, which is right for a tree that is the only place the number lives - and wrong for a product
 * whose number has an authority elsewhere. IDENT's does: sentrix-desk-src/package.json is what ships,
 * and the APK guard says so in as many words ("the store build carries the product's number: bump the
 * tree, commit it, then release"). On 2026-12-13 the desk source said 2.2.40 and this tool wrote
 * 2.2.38, because 2.2.38 was what the tree already carried: a preserve tool cannot notice that the
 * thing it preserves is behind. So a caller can name the source, and the number it writes is that
 * one - still refusing to move backwards when --served-version says what the site serves. */
const versionFrom = opt('--version-from');
const treeIsAuthority = argv.includes('--version-authority-is-this-tree');
const acceptChange = argv.includes('--accept-version-change');
let authorityVersion = null;
if (versionFrom) {
  try { authorityVersion = JSON.parse(fs.readFileSync(versionFrom, 'utf8')).version || null; }
  catch (e) { console.error(`FAIL [stamp-build]: --version-from ${versionFrom} could not be read (${e.code || e.message}), so there is no authority to take the number from. Nothing was written.`); process.exit(1); }
}
/* Decided before anything is written: a refusal that comes after the page has been rewritten says
 * "nothing was written" over a tree that has already changed, and this file's history has one of those. */
/* Is the stamp file a fact the repository carries, or state this tool derives? A tracked version.json is a
 * number people read out of a clone, so moving it is a reviewed change; an ignored one is derived state and
 * moving it is the whole point of a restamp. */
const trackedInGit = (file) => {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', path.relative(process.cwd(), path.resolve(file))], { stdio: 'ignore' });
    return true;
  } catch (e) { return false; }
};
const versionFileTracked = trackedInGit(path.join(out, 'version.json'));
const authority = versionAuthority({ fromFlag: !!versionFrom, fromPath: versionFrom, authorityVersion, existingVersion: productVersion, treeIsAuthority, acceptChange, versionFileTracked });
if (authority.code !== 0) { console.error(authority.message); process.exit(1); }
console.log(authority.message);
if (versionFrom && authorityVersion) productVersion = authorityVersion;

/* The version this tool preserves is the one already in the tree, and a tree can be behind the site it
 * deploys to. On 12 Dec LUCID's tree carried 1.10.17 while the site served 1.10.18, so a person following a
 * FIX line that named this stamper would have written 1.10.17 into version.json and moved the advertised
 * version backwards - through the tool that exists to prevent exactly that. So the caller can say what the
 * site serves, and a version that would go backwards refuses instead of writing. Without that argument the
 * run says it did not compare, because silence here reads as agreement. */
const servedVersion = opt('--served-version');
if (servedVersion) {
  const v = versionVerdict(productVersion, servedVersion, path.join(out, 'version.json'));
  if (v.code !== 0) { console.error(v.message); process.exit(1); }
  console.log(v.message);
} else {
  console.log('note: --served-version was not given, so the version this writes was not compared with what the site serves');
}

/* When products.json says this product's id is content-addressed - PRISM's is - the id is a hash of the
 * tree's own bytes, written here rather than read from a constant someone typed. That is what makes two
 * different builds unable to carry the same id: change one page file and the id moves, so a cache keyed on
 * it cannot serve yesterday's page under today's name. The derivation blanks the field it is about to
 * write, so the id does not depend on itself and stamping twice leaves the same id and the same bytes. */
/* The packs are generated before the id is derived, because they are part of the tree the id names: a
 * derivation that ran first would hash a tree that did not yet hold its own packs, and the second stamp
 * would disagree with the first. */
const prodCfg = (JSON.parse(fs.readFileSync(path.join(toolsDir, 'products.json'), 'utf8')) || {})[product] || {};
const specEmitPackScripts = !matchesTree(src, prodCfg.desktop?.stamp_app) && prodCfg.web?.emit_pack_scripts !== false;
/* A product whose page loads i18n/<code>.json (products.json emit_pack_scripts: false) must not have .js
 * packs written into its tree: running this stamper over FORGE's source tree put 98 untracked .js files
 * there, one commit away from being committed. The emission is skipped for those products outright. */
/* Read the commit before anything is written. A stamp that refuses after it has already rewritten index.html
 * leaves a half-stamped tree behind, and the next run cannot tell that from a tree that was stamped. */
let buildCommit = '';
let revParseWhy = '';
/* --source-commit is for one caller: one that already knows which commit these bytes came from and whose own
 * HEAD is not it. desk-copy.mjs is that caller - it records the site commit a desk copy was synced from, and
 * the build that runs the sync is not necessarily that commit. Reading HEAD there wrote a fact about the
 * build machine into a committed record, and no commit can hold that in step with the build: measured
 * 2026-12-24 on aethon-desktop 61c2c0a, the whole difference between the committed tree and the build was
 * this one field, twice, and the second-tree job was red for it. */
const askedCommit = String(opt('--source-commit') || '').trim();
if (askedCommit) {
  buildCommit = askedCommit;
} else {
  try { buildCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) { revParseWhy = whyFailed(e); }
}
if (!/^[0-9a-f]{40}$/.test(buildCommit)) {
  const where = askedCommit
    ? `--source-commit was given as ${JSON.stringify(askedCommit)}, which is not a commit sha`
    : (revParseWhy ? 'git said: ' + revParseWhy : 'git named no commit');
  console.error(`FAIL [stamp-build]: could not read the commit these bytes were built from (got ${JSON.stringify(buildCommit)}; ${where}), so a later deploy could not tell whether it moves the site forward`);
  process.exit(1);
}
/* The sha has to exist for a reader, not only for the machine that wrote it - and this guard must not cry
 * wolf on a good tree, because a red nobody believes is worse than no check. Measured twice on 2026-12-15:
 * a lane stamped from a throwaway local commit and ident-web/version.json carried f0f32fa4, which no clone
 * can resolve; then the first version of this guard refused a good commit on a runner whose checkout had
 * not fetched the branch that commit lives on. So: look in the local refs, then ask the remote for that
 * exact commit and read its answer, and only then decide. A commit the remote says it does not hold is a
 * failure; a remote that could not be asked at all is COULD-NOT-MEASURE (exit 3) and nothing is written. */
/* A git call with a wall bound that actually stops it. `execFileSync({timeout})` looks like a bound and is
 * not one: it signals the child it started, and a git that has started a helper of its own leaves that helper
 * alive holding the pipes, so the call waits for it. Measured 2026-12-16 while bounding exactly this: a
 * 2000ms timeout on a fetch whose child outlived the signal ran for the full 60s of the outer test. So the
 * child gets its own process group and the group is killed, the same shape as tools/release/bounded-call.sh. */
function runBounded(args, ms) {
  return new Promise((resolve) => {
    let child;
    try { child = spawn('git', args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { resolve({ ok: false, err: whyFailed(e), timedOut: false }); return; }
    let out = '', err = '', settled = false, timedOut = false;
    const finish = (ok, why) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok, out: out.trim(), err: (err || why || '').trim(), timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { try { child.kill('SIGKILL'); } catch (e2) {} }
    }, ms);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => finish(false, whyFailed(e)));
    child.on('close', (code) => finish(code === 0, code === 0 ? '' : `git ${args[0]} exited ${code}`));
  });
}

async function upstreamSays(sha) {
  /* A git call that fails has to say how it ended and what it printed. This catch used to reach for
   * e.stderr || e.message, so a git that exited without a word produced the shell's own "Command failed:"
   * line, and a git killed by a signal produced nothing useful at all. whyFailed names the status and says
   * plainly when both streams were empty (tools/ci/child-failure.mjs). */
  const GIT_TIMEOUT_MS = Number(process.env.STAMP_GIT_TIMEOUT_MS || 60000);
  const run = (args) => runBounded(args, GIT_TIMEOUT_MS);
  const contained = await run(['branch', '-r', '--contains', sha]);
  if (contained.ok && contained.out) return { state: 'exists', how: 'a remote-tracking branch contains it' };
  /* The local refs cannot answer this on a runner: actions/checkout fetches one commit by sha and creates
   * no remote-tracking branch at all, so `branch -r --contains` is empty there for every commit, good or
   * bad. Measured 2026-12-15 on PRISM site deploy 49592149948: the checkout had just fetched 51c67298 from
   * origin by sha, and this guard still called it unmeasured and stopped the deploy. So ask the remote for
   * that exact commit and read its answer: a fetch of a commit the remote does not hold fails with
   * "not our ref" / "couldn't find remote ref", which is the commit being absent, not the instrument. */
  console.error(`asking the remote whether it holds ${sha} (bounded at ${GIT_TIMEOUT_MS}ms)`);
  const fetched = await run(['fetch', '--no-tags', '--depth=1', 'origin', sha]);
  if (fetched.ok) return { state: 'exists', how: 'the remote served that commit when it was asked for it' };
  /* A fetch that never answered is not evidence about the commit: it is the instrument failing. Classifying it
   * as absent would refuse a good tree, so it is unmeasured - exit 3, nothing written. */
  if (fetched.timedOut) {
    return { state: 'unmeasured', why: `the remote did not answer within ${GIT_TIMEOUT_MS}ms, which says nothing about whether that commit exists` };
  }
  const err = fetched.err || '';
  if (/not our ref|couldn't find remote ref|could not find remote ref/i.test(err)) {
    return { state: 'absent', why: 'the remote answered that it does not hold that commit' };
  }
  return { state: 'unmeasured', why: `the remote could not be asked (${err.split('\n')[0]})` };
}
const upstream = await upstreamSays(buildCommit);
if (upstream.state === 'absent') {
  console.error(`FAIL [stamp-build]: the commit ${buildCommit} is not one the remote holds - ${upstream.why} - so a reader who clones this repository could not resolve the build identity this tree would carry`);
  process.exit(1);
}
if (upstream.state === 'unmeasured') {
  console.error(`NOT MEASURED [stamp-build]: whether the commit ${buildCommit} exists upstream could not be determined - ${upstream.why}. Nothing was written, and this is not a failure: run this where the commit is reachable, or push it first.`);
  process.exit(3);
}

const emitPacksAsked = argv.includes('--emit-packs');
if (!specEmitPackScripts) {
  console.log('locale packs: this product loads the .json form, so no .js pack was generated');
} else if (emitPacksAsked) {
  emitPacks(out);
} else {
  console.log('locale packs: NOT regenerated - a restamp changes the id, not the translations it describes. Pass --emit-packs when the pack text itself should move.');
}
const buildFilePath = path.join(out, spec.file);
const specRe = new RegExp(spec.regex);
/* THE VERSION THIS RUN WILL WRITE GOES INTO THE TREE BEFORE THE ID IS DERIVED, OR THE ID NAMES A TREE THAT NO
 * LONGER EXISTS. build-id.py reads a tree's version from its own version.json first, and this tool then writes
 * that same file from the desk package - so deriving first and writing after minted an id for 2.2.98 and left a
 * tree that says 2.2.99. Measured 2026-12-28 on ident-web at 54f8a4307: sw.js carried vfea099d8b85b and the
 * committed tree derived v8b4d220509cc, which blocked the web deploy at its first invariant. version.json is
 * excluded from the bytes hash, so writing its version here moves nothing the derivation counts except the
 * version it reads - which is the point. */
if (spec.content_addressed && productVersion !== null) {
  let provisional = {};
  try { provisional = JSON.parse(fs.readFileSync(path.join(out, 'version.json'), 'utf8')) || {}; } catch (e) { provisional = {}; }
  if (provisional.version !== productVersion) {
    provisional.version = productVersion;
    fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify(provisional, null, 2) + '\n');
    console.log(`version.json: version set to ${productVersion} before the id is derived, so the id is derived from the tree this run will leave behind`);
  }
}
if (spec.content_addressed) {
  // The output directory is not a git tree, and it must not pretend to be one: the bytes hashed are the
  // output's, and the list of files that belong in the build comes from the source tree's git. Without
  // this the derivation refuses on the very directory the stamp just wrote (PRISM deploy 49161849435).
  const derived = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), product, '--from-tree', out, '--file-list-from', src], { encoding: 'utf8' }).trim();
  /* The shape comes from the product's declaration when it has one: eon publishes 8 hex, every other product
     7, and a reader that types 7 into itself refuses eon's correct id as "not a content id" (measured on
     13 December 2026, the first time this stamper was run over eon's tree). */
  /* THE FALLBACK IS THE ONE DECLARATION, NOT A SEVEN TYPED HERE. This literal was the last place in the
     deploy path that refused a correct twelve-hex id: fast-lints' prism-label-from-feed fixture failed with
     "the derived id ve7ca0f0e4238 is not a content id (expected /^v[0-9a-f]{7}$/)" on 2026-12-27, after the
     fleet moved to twelve hex. A product that declares id_pattern still wins; everything else reads
     tools/release/content-id.json, and a declaration that cannot be read is a failure rather than a guess. */
  const declaredHex = declaredHexWidth();
  const idPattern = new RegExp((spec && ((spec.fingerprint && spec.fingerprint.id_pattern) || spec.id_pattern)) || `^v[0-9a-f]{${declaredHex}}$`);
  if (!idPattern.test(derived)) { console.error(`FAIL [stamp-build]: the derived id ${JSON.stringify(derived)} is not a content id (expected ${idPattern})`); process.exit(1); }
  const before = fs.readFileSync(buildFilePath, 'utf8');
  const hit = before.match(specRe);
  if (!hit) { console.error(`FAIL [stamp-build]: ${spec.file} carries no line matching ${spec.regex} (products.json, ${product}) to write the derived id into`); process.exit(1); }
  const after = before.replace(hit[0], hit[0].replace(hit[1], derived));
  if (!after.includes(derived)) { console.error(`FAIL [stamp-build]: writing ${derived} into ${spec.file} did not put it there`); process.exit(1); }
  fs.writeFileSync(buildFilePath, after);
  console.log(`the id is the tree's own bytes: ${derived}`);
}
const stampedFile = fs.readFileSync(buildFilePath, 'utf8');
const m = stampedFile.match(specRe);
if (!m) { console.error(`FAIL [stamp-build]: ${spec.file} carries no line matching ${spec.regex} (products.json, ${product})`); process.exit(1); }
const build = m[1];
/* The service worker's own cache string, taken from the line the id was just read out of - the quoted string,
   not a reconstruction of it. See cacheField above for why the difference is load-bearing. */
const swCache = (m[0].match(/['"]([^'"]+)['"]/) || [])[1] || null;
/* The packs' .js are generated here, not tracked. The page loads i18n/<code>.js as a script tag and
 * keeps the .json as its fetch fallback, so the two used to be hand-maintained copies that drifted:
 * a fix written into one of them reached half the readers. Generating at the moment the payload is
 * made is what keeps the thing that ships identical to the thing the gates read. */
/* (the packs were emitted above, before the id was derived) */
const page = path.join(out, 'index.html');
const html = fs.readFileSync(page, 'utf8');
const re = /<meta name="build" content="[^"]*">/;
if (!re.test(html)) { console.error('FAIL [stamp-build]: index.html carries no <meta name="build" content="..."> to stamp'); process.exit(1); }
let stamped = html.replace(re, `<meta name="build" content="${build}">`);
/* Every other meta whose name ends in -build is a second copy of the same number, and leaving one behind is
 * how a gate goes red and stays red after the documented fix runs. LUCID's page carries
 * <meta name="lucid-build">, which tools/release/build-stamp-gate.mjs compares against this one; the stamper
 * did not write it, so the gate reported a disagreement no run of the stamper could clear. Any *-build meta
 * that exists is stamped here, and the names are printed so the next one is visible rather than assumed. */
const extra = [...stamped.matchAll(/<meta name="([A-Za-z0-9_-]+-build)" content="[^"]*">/g)].map((m) => m[1]);
for (const name of extra) {
  stamped = stamped.replace(new RegExp(`<meta name="${name}" content="[^"]*">`), `<meta name="${name}" content="${build}">`);
}
if (extra.length) console.log(`also stamped ${extra.map((n) => `<meta name="${n}">`).join(', ')} from the same build id`);
fs.writeFileSync(page, stamped);

/* Prove it took, and that it is the only stamp in the file. */
const found = [...stamped.matchAll(/<meta name="build" content="([^"]*)">/g)].map((x) => x[1]);
if (found.length !== 1 || found[0] !== build) {
  console.error(`FAIL [stamp-build]: expected exactly one build meta reading ${build}, found ${JSON.stringify(found)}`);
  process.exit(1);
}
const bytes = Buffer.byteLength(stamped);
console.log(`stamped ${page} with build ${build} (${bytes} bytes, sha256 ${(await import('node:crypto')).createHash('sha256').update(stamped).digest('hex')})`);

/* /version.json, written from the same build id as the page stamp and the cache name.
 *
 * A drift check needs a machine-readable answer. Without this file the site's own fallback serves
 * index.html for /version.json: a 200 with 640 KB of HTML, which reads as a hit and parses as nothing.
 * The build id comes from the service worker's cache name, the same source the meta stamp uses, so the
 * two can never be written from different numbers. */
/* The product version comes from package.json next to the app tree (prism/desk-src/package.json), the same
 * file the desktop and Android builds are held to, so every platform reports one number and nobody types
 * it here. A tree with no readable semver fails the build rather than publishing a null. */
/* The app version is NOT the page stamper's business. It belongs to the payload pack, which is the only
 * thing that knows what version it is packing, and make-payload writes it into this file. The stamper owns
 * the page's content id. Asking the page's package.json for a version failed FORGE outright - the page repo
 * carries no version, because the version belongs to the app - and the answer is not to invent one here.
 * An existing `version` field is preserved untouched; a missing one is written as null, not demanded. */
/* The commit these bytes were built from. A content id is a hash, so it carries no order: publish time
 * says which deploy came last, not which tree is newer, and a cut that wraps an older tree would then
 * become latest by being pushed last. The commit is the only thing that can answer "is this newer than
 * what is published", so a build that cannot name it fails here instead of publishing a row nothing can
 * order. */
/* The second half of the identity: the files the host reads as configuration (_worker.js, _routes.json,
 * _redirects, _headers). build-id.py leaves them out of the content id on purpose - Pages never serves
 * _headers, so a tree pulled back from the live site cannot contain it and the round trip could never
 * pass - but they still ship, and a change to the worker alone moves what the site does without moving
 * the id. So the identity is the pair, and the guard keys on both. Same definition as the id: this calls
 * build-id.py rather than hashing here, so there is one implementation and not two. */
const server = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), product, '--server-of', out, '--file-list-from', src], { encoding: 'utf8' }).trim();
/* Same literal, same defect, one line later: the server id is derived by the same build-id.py at the same
   declared width, so a seven here refuses a correct twelve-hex server id (measured 2026-12-27:
   "the server id v934679246349 is neither a content id nor none"). */
if (!new RegExp(`^(v[0-9a-f]{${declaredHexWidth()}}|none)$`).test(server)) { console.error(`FAIL [stamp-build]: the server id ${JSON.stringify(server)} is neither a content id nor "none"`); process.exit(1); }
/* The definition the id came from, written beside it. A derivation is only comparable with another id
 * produced by the same definition, and 0e8a4b68 changed it on 2026-12-09 - so an id with no definition
 * recorded cannot be checked against a fresh derivation. The number comes from build-id.py, not from a
 * copy here: one definition, in one file.
 *
 * --resolved-def, NOT --current-def. They answer different questions: --current-def says which definition
 * this tool knows newest, --resolved-def says which one this product's id is derived under (its declared
 * id_def, else the tool's). The derivation in build-id.py asks the second question, so a carrier stamped
 * with the first names a rule that did not produce its id. Measured 2026-12-26: ident-web/version.json
 * carried build v00b9415 with id_def 6, derived under 4, and the deploy rewrote the served record to 4 -
 * the repository and the site labelling one id two ways. tools/release/carrier-id-def.py is the assertion
 * that now refuses that. */
const idDef = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), product, '--resolved-def'], { encoding: 'utf8' }).trim();
if (!/^[0-9]+$/.test(idDef)) { console.error(`FAIL [stamp-build]: build-id.py reported the id definition as ${JSON.stringify(idDef)}, which is not a number`); process.exit(1); }
/* The field that records the source commit is called source_commit, not commit, and the build id is the
 * only identity in this file. Two builds of one payload record different source commits, so a reader who
 * took the old name for identity concluded two different payloads had been served (the store lane hit
 * exactly that on v0f12550). The writer refuses to emit the old name so the next product cannot
 * reintroduce it by copying this template. */
/* THE VERSION FOLLOWS THE BUILD. Decided here, where the id is known and before version.json is written:
 * a rule that runs after the document it judges is a rule that reports on a file it can no longer change. */
const servedBuild = opt('--served-build') || null;
{
  const follow = versionFollowsTheBuild({
    treeIsAuthority,
    treeVersion: productVersion,
    servedVersion,
    servedBuild,
    treeBuild: build,
    authorityPath: versionFrom || path.join(out, 'version.json'),
    versionPath: path.join(out, 'version.json'),
  });
  if (follow.code !== 0) { console.error(follow.message); process.exit(1); }
  console.log(follow.message);
  if (follow.version && follow.version !== productVersion) {
    productVersion = follow.version;
    /* version.json is blanked out of the id (build-id.py), so writing the number cannot move the id. That is
       a property of the derivation, so it is checked rather than trusted - the same shape as the re-derive
       after stamping, and for the same reason. */
    const after = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), product, '--from-tree', out, '--file-list-from', src], { encoding: 'utf8' }).trim();
    if (after !== build) {
      console.error(`FAIL [stamp-build]: writing version ${productVersion} moved the tree id (${build} -> ${after}), so the version is still part of what the id names. Nothing was written.`);
      process.exit(1);
    }
  }
}
/* FIELDS THE DEPLOY OWNS ARE NOT THIS TOOL'S TO WRITE. A deploy that writes a field into the copy it uploads,
 * and never commits it back, is the only writer that can know it: source_commit names the commit a running
 * deploy shipped, so a stamper writing it produces a value that is wrong before the deploy runs - and a deploy
 * guard that refuses a committed copy is right to. Measured 2026-12-26: ident's carrier carried a stamped
 * source_commit, ident-web-deploy refused it and wrote its own, and every bump failed once at the deploy after
 * the number had already moved. The declaration is products.json's web.build.deploy_owns. */
const deployOwns = new Set(((spec && spec.deploy_owns) || []).map(String));
const version = versionDoc({ product, build, version: productVersion, sourceCommit: buildCommit, server, idDef, repo: process.env.GITHUB_REPOSITORY, cache: cacheField({ product, build, swCache }) });
for (const k of dropDeployOwned(version, deployOwns)) console.log(`version.json: ${k} belongs to the deploy, so this tool does not write it`);
if ('commit' in version) { console.error('FAIL [stamp-build]: version.json would carry a field called commit; the source commit is recorded as source_commit and the build id is the identity'); process.exit(1); }
const versionPath = path.join(out, 'version.json');
/* MERGE, not replace. A tree's version.json may carry fields this tool knows nothing about - lucid-web carried
 * "web": "v3e37b6e" - and dropping them in a restamp is a shape change nobody asked for and a consumer may read.
 * The fields this tool owns are overwritten; everything else is carried through untouched. The one exception is
 * the forbidden old name: a file that still carries "commit" has it removed here rather than passed along, because
 * two names for one identity is the defect the writer refuses to emit. */
let previousVersion = null;
try { previousVersion = JSON.parse(fs.readFileSync(versionPath, 'utf8')); } catch (e) { previousVersion = null; }
const carried = (previousVersion && typeof previousVersion === 'object' && !Array.isArray(previousVersion)) ? previousVersion : {};
if ('commit' in carried) { console.log('version.json: dropping the field named commit - the source commit is recorded as source_commit and the build id is the identity'); delete carried.commit; }
for (const k of dropDeployOwned(carried, deployOwns)) console.log(`version.json: dropping ${k} - the deploy owns it, and a committed copy of it is a value that is wrong before the deploy runs`);
const { merged, kept, replaced } = mergeVersionDoc(carried, version);
for (const k of replaced) console.log(`version.json: ${k} was written from the id (${JSON.stringify(version[k])}), replacing the value the tree carried (${JSON.stringify(carried[k])})`);
for (const k of kept) console.log(`version.json: carried ${k} from the tree - this tool cannot derive it from the id, so it was not rewritten`);
/* THE DOCUMENT THAT IS WRITTEN IS THE ONE THE RE-READ IS COMPARED AGAINST. Measured 2026-12-27: the re-read
 * check compared against `merged`, and withBuiltAt adds builtAt at write time - so the file carried a field the
 * comparison did not expect and IDENT's web deploy went red at the step that re-derives the stamp (run
 * 52116462503, step 10). The written document is built once here and used for both. */
/* THE CLOCK IS THE COMMIT'S. withBuiltAt stamped new Date(), so the file a committed copy carries could never
 * match a fresh build of the same commit - the only difference was this line, and it made the tree-vs-build
 * comparison red on honest trees. The commit's committer date is a fact about the tree, so two builds of one
 * commit write one document. A tree with no resolvable commit keeps a fixed epoch rather than a clock. */
const writtenDoc = withBuiltAt(merged, commitStamp(buildCommit));
fs.writeFileSync(versionPath, JSON.stringify(writtenDoc, null, 2) + '\n');

/* Every carrier of the id this tool did not write, named before anything is called done. Measured 2026-12-14:
 * CORTEX's manifest-files.json carries a "build" field, this stamper wrote sw.js, index.html and version.json,
 * and left the manifest holding the previous id - so a tree left here had one carrier disagreeing, and the
 * guard at the deploy refused a tree that the documented fix could not clear. A restamp that fixes the first
 * thing it can see and leaves the rest is the same defect as a check that reports one red and hides three.
 * So it names every carrier it could not re-derive and fails, rather than leaving them to be found later. */
const owned = new Set([path.resolve(buildFilePath), path.resolve(page), path.resolve(versionPath)]);
const strays = [];
const scan = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && !e.name.startsWith('.')) scan(p); continue; }
    if (owned.has(path.resolve(p))) continue;
    if (!/\.(json|html|js|mjs)$/.test(e.name)) continue;
    const txt = fs.readFileSync(p, 'utf8');
    const mm = txt.match(/"build"\s*:\s*"([^"]+)"|<meta name="build" content="([^"]+)"/);
    // A carrier already holding this id is not a stray: it agrees, and the stamper has nothing to re-derive.
    const val = mm ? (mm[1] || mm[2]) : null;
    /* Only a value shaped like an id is a carrier. Two false positives, both measured on 2026-12-14:
     * ident-web/build.mjs writes JSON with a build field, so it contains this scan's own pattern as source
     * text and the scan read the pattern back as a carrier holding "[^"; and eon's i18n/af.js holds a
     * translation whose key is "build" and whose value is the untranslated word "build", so it was read as
     * a carrier holding "build". Both sent the next person to a file that carries no id. The shape is the
     * product's own id_pattern from products.json - the same one the derivation writes - so a carrier that
     * really holds a stale id is still named, and a file that merely mentions the word is not. */
    /* The carrier check's fallback, same defect as the tree id's: seven typed here refuses a correct
       twelve-hex carrier id. The declared width is read once near the top of this file. */
    const idShape = new RegExp((spec && ((spec.fingerprint && spec.fingerprint.id_pattern) || spec.id_pattern)) || `^v[0-9a-f]{${declaredHexWidth()}}$`);
    if (val && !idShape.test(val)) continue;
    if (val && val !== build) strays.push([path.relative(out, p), val]);
  }
};
scan(out);
if (strays.length) {
  for (const [rel, val] of strays) {
    console.error(`FAIL [stamp-build]: ${rel} carries build ${val} and this tool cannot re-derive it, so the tree would leave here with two carriers disagreeing`);
  }
  console.error(`FAIL [stamp-build]: ${strays.length} carrier(s) this stamper does not write carry a build id. Run the product's own build for them, or teach this tool to write them; nothing here is left to be discovered at a deploy.`);
  process.exit(1);
}
/* THE DISAGREEMENT IS NAMED, FIELD BY FIELD, AND IT IS A FUNCTION SO THE SUITE CAN DRIVE IT. Measured
 * 2026-12-27, payload run 52116094824: this check refused a version.json that read build v98cb3ca against
 * "expected build v98cb3ca" - two identical numbers in one sentence - because the field that disagreed was
 * source_commit and the sentence only knew how to talk about build. A reader cannot act on that, and a defect in
 * the sentence looks exactly like a defect in the product. Each disagreement now names its field with both
 * values; the field set is compared by name, so a missing or extra key says which one it is; and an undefined
 * expectation means the deploy owns that field and it is not compared at all. */
function fieldDiffs(got, want, wroteKeys) {
  const out = [];
  for (const [k, v] of Object.entries(want)) {
    if (v === undefined) continue;
    if (String(got[k]) !== String(v)) out.push(`${k}: reads ${JSON.stringify(got[k] ?? null)}, expected ${JSON.stringify(v)}`);
  }
  if ('commit' in got) out.push('a field named commit: present, and it must not be - the source commit is recorded as source_commit');
  if (Array.isArray(wroteKeys)) {
    const wrote = [...wroteKeys].sort(), have = Object.keys(got).sort();
    const extra = have.filter((k) => !wrote.includes(k)), missing = wrote.filter((k) => !have.includes(k));
    if (extra.length) out.push(`extra field(s) the run did not write: ${extra.join(', ')}`);
    if (missing.length) out.push(`field(s) the run wrote that are not in the file: ${missing.join(', ')}`);
  }
  return out;
}
const reread = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
/* A VERDICT MUST NAME THE FIELD IT IS ABOUT. Measured 2026-12-27, payload run 52116094824: this check refused a
 * version.json that read build v98cb3ca against "expected build v98cb3ca" - two identical numbers in one sentence,
 * because the field that disagreed was source_commit and the sentence only knew how to talk about build. A reader
 * cannot act on that, and a defect in the sentence looks exactly like a defect in the product. Each disagreement
 * now names its field with both values, and the field set is compared by name rather than by count so a missing or
 * extra key says which one it is. */
const diffs = fieldDiffs(reread, {
  build, product, version: productVersion, server, id_def: Number(idDef),
  source_commit: deployOwns.has('source_commit') ? undefined : buildCommit,
}, Object.keys(writtenDoc));
if (diffs.length) {
  console.error(`FAIL [stamp-build]: ${versionPath} does not carry what this run wrote - ${diffs.join('; ')}`);
  process.exit(1);
}
/* DERIVE, WRITE, RE-DERIVE, AND REFUSE TO FINISH UNLESS THE TWO AGREE. Every write this tool makes changes the
 * tree it just hashed, and the one that bit us on 2026-12-28 was the version: the id was minted from a version.json
 * that still said the old number. A stamp that finishes without asking the finished tree what it derives is a stamp
 * that can leave a carrier one derivation behind, which is what main carried for three commits. */
export function finishedTreeVerdict(build, rederived) {
  if (build === rederived) return { code: 0, message: `the finished tree derives ${rederived}, which is the id this run wrote` };
  return {
    code: 1,
    message: `FAIL [stamp-build]: this run wrote ${build} and the finished tree derives ${rederived}. The stamp's own `
      + `writes moved the bytes the id is derived from, so the id it wrote describes a tree that no longer exists. `
      + `Nothing here is a finished stamp: the derivation and the writes are out of order, and running it again would `
      + `write another id one derivation behind.`,
  };
}
if (spec.content_addressed) {
  const rederived = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), product, '--from-tree', out, '--file-list-from', src], { encoding: 'utf8' }).trim();
  const verdict = finishedTreeVerdict(build, rederived);
  if (verdict.code !== 0) { console.error(verdict.message); process.exit(1); }
  console.log(verdict.message);
}
console.log(`wrote ${versionPath} with build ${build}, server ${server}, version ${productVersion === null ? 'none (the payload pack writes it)' : productVersion}, id definition ${idDef}`);
