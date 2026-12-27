#!/usr/bin/env node
// Build a product's payloads from one web build, in one run, with one manifest.
//
// The reason this exists: web, desktop and android payloads used to be assembled by hand, one
// after another. That is how an android payload kept v73's web while the web payload moved to
// v73d - nothing in the process forbade it, so a parity gate had to catch it afterwards. Here the
// single web tree is the only source of web bytes, the build id is read out of that tree instead of
// being typed in, and the android tree is compared against it before anything is written.
//
//
// Two things that cost an hour each to learn, written here so they are not learned again:
//   - A tar is not reproducible. tar.gz carries mtimes, so two runs over the same tree produce
//     different bytes and different sha256s. The manifest and the assets must therefore come from
//     the SAME run: re-upload one without the other and the workflow's hash check fails, correctly.
//   - The payload release tag is lucide-payload-vNNN, with the 'e' in "lucide" - the same spelling
//     as the other lucide-* releases. The manifest's own payload_tag field must equal that tag
//     exactly; a run built with --tag lucid-payload-v73p (no 'e') produces a manifest that names a
//     release nobody can download from.
//
// It is one script for every product. What differs between products - the web files a complete
// build must carry, how that build names itself, which desktop shell wraps it, how the android
// tree is shaped, what the published files are called - lives in products.json beside this file.
// A second product is a new entry there, not a second copy of this script: copies drift, and the
// drift is exactly what these checks exist to catch.
//
// Usage:
//   node tools/release/make-payload.mjs --product lucid \
//     --web stage/v73d --version 1.9.12 --tag lucid-payload-v73e --out dist/payload
//
//   node tools/release/make-payload.mjs --product prism \
//     --web prism/desk-src/app --version 1.0.62 --tag prism-payload-v95 --out dist/payload
//
// --desktop and --android override the product's directories for a one-off run.
// Output: <payload tag>-web.zip, <payload tag>-web.tar.gz, <payload tag>-desktop.tar.gz,
//         and for a tree-shaped android product <payload tag>-android.tar.gz,
//         plus the product's manifest file.

import { createHash } from 'node:crypto';
import { emitPacks } from '../i18n/pack_source.mjs';
import { stripComments } from './strip-comments.mjs';
import { tagStatesVersion } from './tag-family.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAssetRefs } from './asset-refs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const fail = (m) => { console.error(`FAIL: ${m}`); process.exit(1); };
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const walk = (dir, base = dir) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
};
const copyTree = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const rel of walk(from)) { fs.mkdirSync(path.dirname(path.join(to, rel)), { recursive: true }); fs.copyFileSync(path.join(from, rel), path.join(to, rel)); } };


// The page can be asked which build it is, and the answer has to come from the build. The source tree
// carries <meta name="build" content="unstamped">; every tree this script packages gets the real build
// written into it, so the number cannot drift from the artifact. Products whose page carries no such meta
// are left alone rather than failed - the stamp is a property of pages that opt in by carrying it.
const stampPage = (dir, build) => {
  const page = path.join(dir, 'index.html');
  if (!fs.existsSync(page)) return null;
  const html = fs.readFileSync(page, 'utf8');
  const re = /<meta name="build" content="[^"]*">/;
  if (!re.test(html)) return null;
  const out = html.replace(re, `<meta name="build" content="${build}">`);
  fs.writeFileSync(page, out);
  const found = [...out.matchAll(/<meta name="build" content="([^"]*)">/g)].map((x) => x[1]);
  if (found.length !== 1 || found[0] !== build) fail(`the build stamp in ${page} did not take: ${JSON.stringify(found)}`);
  return build;
};
const PRODUCTS = JSON.parse(fs.readFileSync(path.join(HERE, 'products.json'), 'utf8'));
// lucid is the default because it is the only product that was calling this before it took a name.
const P = args.product || 'lucid';
const CFG = PRODUCTS[P];
if (!CFG) fail(`no product named ${P} in products.json (have: ${Object.keys(PRODUCTS).filter((k) => !k.startsWith('_')).join(', ')})`);
for (const need of ['web', 'version', 'tag', 'out']) if (!args[need]) fail(`--${need} is required`);
if (CFG.web && CFG.web.from && !args['page-commit']) {
  fail(`${P} packs its page from ${CFG.web.from.repo}, so --page-commit is required: a payload that does not name the page commit cannot be compared with the site it is served from`);
}

const WEB = path.resolve(args.web);
/* The page this payload carries comes from the product's own tree (CFG.web.from), never from a copy of an
   app that happens to sit in this repository. aethon-desktop carried forge-desk-src/app, a smaller and
   older FORGE, and building the export from it produced APKs that wrapped a different app from the one the
   site serves. A web build inside the desktop source is refused here rather than trusted by convention. */
if (CFG.desktop && CFG.desktop.dir) {
  const deskRoot = path.resolve(CFG.desktop.dir);
  if (WEB === deskRoot || WEB.startsWith(deskRoot + path.sep)) {
    fail(`the web build is ${WEB}, inside the desktop source ${deskRoot}. The page must be built from ${CFG.web && CFG.web.from ? CFG.web.from.repo + '/' + CFG.web.from.path : 'the product tree'}, not from a copy of an app in this repository.`);
  }
}
const DESK = path.resolve(args.desktop || CFG.desktop.dir);
const AND = path.resolve(args.android || CFG.android.dir);
const OUT = path.resolve(args.out);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. The web build must be a complete build, and it names itself. The build id is read here, never
//    passed in, so a payload label cannot disagree with the bytes inside it.
/* version.json IS THE ONE REQUIRED FILE THE PAYLOAD WRITES ITSELF, so it is not required of the source.
 * CORTEX's site tree does not carry one - build.mjs writes it, deploy-cortex.sh stamps it, and .gitignore says
 * nothing commits it - and it cannot be committed: it is inside the tree's own hash despite products.json listing
 * it as excluded (with it the tree derives v87f006a, without it vebc445b, which is what sw.js carries). This
 * check ran before the payload's own writer and refused every CORTEX cut with "the web build has no
 * version.json", which is why two runs died seventeen seconds in. Everything else in the list is still required
 * of the source, and the writer below fills the version in. */
for (const must of CFG.web.required) {
  if (must === 'version.json') continue;
  if (!fs.existsSync(path.join(WEB, must))) fail(`the web build has no ${must}`);
}

// The page's own files are derived from the page, not declared.
//
// products.json used to carry a hand-kept list of files a complete build must have, and on
// 2026-12-09 it still required aethon-auth.js after the shell had moved to datum-oauth.js.
// That blocked every LUCID payload for days and left its APK 57 builds behind, on a site
// that was serving a complete build the whole time. A list that cannot go stale is the fix:
// index.html names its own scripts and styles, and a build that does not have one of them is
// missing a file the page asks for. Only what the page does not name - the worker, the
// headers, the manifest - still comes from products.json.
const indexHtml = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const pageRefs = new Set();
for (const ref of indexHtml.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/g)) {
  let u = ref[1].trim();
  if (!u || /^(?:[a-z]+:|\/\/|#)/i.test(u)) continue;   // absolute, protocol-relative, anchor
  if (/['+`]/.test(u)) continue;                          // the page builds this name at runtime
  u = u.split('?')[0].split('#')[0].replace(/^\.\//, '');
  if (!/\.(?:js|css|webmanifest|json|png|svg|ico|woff2?)$/i.test(u)) continue;
  pageRefs.add(u);
}
for (const ref of [...pageRefs].sort()) {
  if (!fs.existsSync(path.join(WEB, ref))) fail(`the page loads ${ref} and the web build does not have it`);
}
console.log(`page files: ${pageRefs.size} named by index.html, all present`);

// 1b. No file in the build may name a file it does not carry, and no reference that wants a file
//     may land on a page.
//
//     The check above only reads index.html, and only the extensions it lists. That leaves the rest
//     of the tree unread: a script loaded from viewer.html, a url() in a stylesheet, an import in a
//     module. On a host that answers unknown paths with the shell, a miss comes back as index.html
//     with a 200 - /aethon-auth.js arrived as HTML, parsed as JavaScript and threw, while every
//     deploy log and status code said the site was fine. This is the build-side half of that fix:
//     the payload refuses to be written if any reference in it resolves to nothing, or to a page
//     where a script, stylesheet, image or font was asked for.
const refs = checkAssetRefs(WEB, { quiet: true });
if (refs.problems.length) {
  for (const p of refs.problems) {
    console.error(p.kind === 'deny-list'
      ? `FAIL ${p.file}: ${p.why} (${p.ref})`
      : `FAIL ${p.file} asks for ${p.ref} (${p.kind}): ${p.why}`);
  }
  fail(`${refs.problems.length} reference(s) in the web build resolve to nothing or to an HTML page`);
}
console.log(`asset refs: ${refs.checked} checked, every one resolves to a file the build carries`);
const sw = fs.readFileSync(path.join(WEB, CFG.web.build.file), 'utf8');
const m = sw.match(new RegExp(CFG.web.build.regex));
if (!m) fail(`the web build ${CFG.web.build.file} carries no build id (${CFG.web.build.regex})`);
/* The id is the hash of this tree's bytes, derived the same way the site deploy derives it, and never a
 * number read out of a file. Reading the stamp out of sw.js recorded an id no deploy ever produces: on
 * 1.10.22 the payload said vcb48c96 while the tree hashed to v2572a53 and the site served v2572a53, so
 * all four legs refused the payload as a shell the site had already replaced. A packer that stamps its
 * own copy with a fresh id records a number that exists nowhere else, which is worse than a stale one -
 * a stale id can at least be matched to a deploy.
 *
 * THIS IS A SHARED TOOL: every product's payload is packed through this file, so this rule applies to all
 * of them, not only to LUCID. The sw.js read above stays as a check that the file carries an id at all;
 * its value is no longer trusted. */
let BUILD = execFileSync('python3', [path.join(HERE, 'build-id.py'), P, '--from-tree', WEB], { encoding: 'utf8' }).trim();
/* The shape is the product's own declaration, defaulting to the fleet's 7 hex: eon publishes 8, and a packer
   that types 7 into itself refuses eon's correct id as "not a content id". */
const DECLARED_HEX = (() => { try { return Number(JSON.parse(fs.readFileSync(path.join(HERE, 'content-id.json'), 'utf8')).hex); } catch { return 0; } })();
if (!Number.isInteger(DECLARED_HEX) || DECLARED_HEX < 7) fail('tools/release/content-id.json gave no usable width, so an id cannot be checked for its shape');
if (!new RegExp((CFG.web && CFG.web.build && CFG.web.build.fingerprint && CFG.web.build.fingerprint.id_pattern) || (CFG.web && CFG.web.build && CFG.web.build.id_pattern) || `^v[0-9a-f]{${DECLARED_HEX}}$`).test(BUILD)) fail(`the derivation over ${WEB} gave ${JSON.stringify(BUILD)}, which is not a content id`);
console.log(`the id is the tree's own bytes: ${BUILD}`);

const webFiles = walk(WEB);
if (webFiles.length < CFG.web.min_files) fail(`the web build has only ${webFiles.length} files, not the ${CFG.web.min_files} a full build has`);

// 2. Desktop: the shell plus the same web bytes. The shell must carry the gates this product needs.
for (const must of CFG.desktop.files) {
  if (!fs.existsSync(path.join(DESK, must))) fail(`the desktop tree has no ${must}`);
}
for (const [file, needles] of Object.entries(CFG.desktop.must_contain || {})) {
  const body = fs.readFileSync(path.join(DESK, file), 'utf8');
  for (const needle of needles) if (!body.includes(needle)) fail(`the desktop ${file} does not contain ${needle}`);
}
const deskPkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
if (deskPkg.version !== args.version) fail(`the desktop package.json says ${deskPkg.version}, not ${args.version}`);
// Visible copy only: the author's address may carry the old spelling, the name shown to people may not.
const visible = String(deskPkg.author || '').replace(/<[^>]*>/g, '').trim();
if (/aethon/i.test(String(deskPkg.description || ''))) fail(`the desktop package.json description still says AETHON: ${deskPkg.description}`);
if (/aethon/i.test(visible)) fail(`the desktop package.json author name still says AETHON: ${visible}`);

// 3. Android. Two shapes are in use: a Capacitor tree (native project plus a hand-kept www mirror
//    plus native.js) and a plain Gradle wrapper whose assets are the web build. The shape is data.
let stageAnd = null;
if (CFG.android.layout === 'tree') {
  for (const must of CFG.android.required) {
    if (!fs.existsSync(path.join(AND, must))) fail(`the android tree has no ${must}`);
  }
} else {
  for (const must of CFG.android.required) {
    if (!fs.existsSync(path.join(AND, must))) fail(`the android tree has no ${must}`);
  }
}

// Desktop and Android both carry a package.json at their tar root, and they are different files,
// so they get their own staging trees so one cannot overwrite the other.
const stageDesk = path.join(OUT, '.desk');
copyTree(WEB, path.join(stageDesk, CFG.desktop.web_dir));
for (const must of CFG.desktop.files) {
  /* A file the package names can live in a subdirectory - build/after-install.sh is what electron-builder
     resolves deb.afterInstall against, and build/icon.ico is what the NSIS installer draws. copyFileSync
     does not create directories, so a nested entry would have thrown ENOENT here or, worse, been left out
     of a payload that then could not build a deb: on 14 Dec the Linux leg died on
     work/build/after-install.sh and no desktop package could be cut from that payload. */
  const dst = path.join(stageDesk, must);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(DESK, must), dst);
}

/* WHAT THE DESKTOP PROGRAM LOADS, IT MUST CARRY.
   The staging loop above copies exactly CFG.desktop.files, so a module main.js requires is in the payload
   only if products.json names it - and on 2026-12-21 three of four desktop payloads could not start:
   prism-payload-v2714 died on "Cannot find module ./drive-auth" and v2713 and v2711 on the same and on
   ./tools/drive-chain-selftest and ./updatelog.cjs, cortex-payload-vddb9633 on ./auth-main and
   ./updater.cjs, forge-payload-v1.0.53 on ./updatelog.cjs. LUCID started because its main.js has no
   unresolved relative require. The packer was faithful and the declaration was incomplete, so the
   declaration is what gets checked: every relative require and every __dirname-joined file the staged
   program names must exist in the staged tree, and a payload that would die at require time does not get
   packed. This reads the STAGED tree, not the source, so it can only pass on what the payload really carries. */
{
  /* A require in a comment is not a require. LUCID's updatelog.cjs opens with a header that shows how the
     shared module is used - require('../../tools/desktop/shell/updatelog.cjs') - and this scanner read that
     example as a dependency the payload had to carry, so on 2026-12-21 lucid 1.10.110's payload was refused
     with "updatelog.cjs requires ../../tools/desktop/shell/updatelog.cjs" while that file's only real
     requires are fs and path. The tree was right and the check was wrong, and a check that refuses every
     payload of a product because of a line of its documentation stops the product shipping at all.
     Comments are stripped before scanning: block comments whole, and line comments where // follows the line
     start or whitespace and is not preceded by a quote or a colon, so "https://..." inside a string keeps
     its // and a line that merely documents a require is not read as one. A require that is really there
     is still found - the check's own failure is what proves it, and the planted case is a staged file with
     an unresolved relative require, which this does not touch. */
  const seen = new Set();
  const missing = [];
  const scan = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const full = path.join(stageDesk, rel);
    if (!fs.existsSync(full)) return;
    const body = stripComments(fs.readFileSync(full, 'utf8'));
    for (const m of body.matchAll(/require\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g)) {
      const want = m[1];
      const base = path.resolve(path.dirname(full), want);
      const cands = [base, base + '.js', base + '.cjs', base + '.json', path.join(base, 'index.js')];
      const hit = cands.find((c) => fs.existsSync(c));
      if (!hit) { missing.push(`${rel} requires ${want}, and the payload does not carry it`); continue; }
      if (hit.startsWith(stageDesk + path.sep) && /\.(js|cjs)$/.test(hit)) scan(path.relative(stageDesk, hit));
    }
    /* The other shape: a file the program names by path rather than by require - a preload script for a
       WebContentsView, or a card a window loads. forge-desk-src/main.js names barpreload.js and ota-card.js
       that way, and a require-only check would have called that payload complete. */
    for (const m of body.matchAll(/path\.join\(\s*__dirname\s*,\s*['"]([^'"]+)['"]\s*\)/g)) {
      const rel2 = m[1];
      if (!fs.existsSync(path.join(path.dirname(full), rel2))) missing.push(`${rel} loads ${rel2} from __dirname, and the payload does not carry it`);
    }
  };
  scan('main.js');
  if (missing.length) fail(`this payload's desktop program cannot start from what it carries: ${missing.join('; ')}. Name each file in products.json's desktop.files for this product, or stop the program requiring it.`);
  console.log(`desktop requires: ${seen.size} file(s) walked from main.js, every one of them present in the payload`);
}

if (CFG.android.layout === 'tree') {
  stageAnd = path.join(OUT, '.and');
  copyTree(WEB, path.join(stageAnd, CFG.android.web_dir));
  // The files the app carries that the web does not: the native bridge the app injects.
  for (const ex of CFG.android.extra || []) {
    fs.mkdirSync(path.dirname(path.join(stageAnd, ex.to)), { recursive: true });
    fs.copyFileSync(path.join(AND, ex.from), path.join(stageAnd, ex.to));
  }
  copyTree(path.join(AND, 'android'), path.join(stageAnd, 'android'));
  fs.copyFileSync(path.join(AND, 'package.json'), path.join(stageAnd, 'package.json'));

  // The android tree's own web directory is a hand-kept mirror of the web build. It is NOT what
  // ships: the payload's copy is written from the web build, with the extras on top. So the one
  // thing worth checking is that the mirror has not drifted from the web it claims to mirror.
  // Compare the tree in the repo against the web build. The old check compared the staging tree
  // against the web build, which is the web build compared with the copy just made from it: it
  // could never fail, and it reported success while that tree carried an auth client two host
  // changes out of date.
  const allow = new Set((CFG.android.mirror && CFG.android.mirror.allow) || []);
  const mirrorDir = path.join(AND, (CFG.android.mirror && CFG.android.mirror.dir) || CFG.android.web_dir);
  const mirrorFiles = walk(mirrorDir);
  const strays = mirrorFiles.filter((rel) => !allow.has(rel) && !webFiles.includes(rel));
  if (strays.length) {
    const list = strays.slice(0, 5).join(', ') + (strays.length > 5 ? ` (+${strays.length - 5} more)` : '');
    fail(`${P} android mirror carries files that are neither the web build's nor allowed extras: ${list}`);
  }
  const drifted = mirrorFiles.filter((rel) => !allow.has(rel) && sha(path.join(mirrorDir, rel)) !== sha(path.join(WEB, rel)));
  if (drifted.length) {
    const list = drifted.slice(0, 5).join(', ') + (drifted.length > 5 ? ` (+${drifted.length - 5} more)` : '');
    fail(`${P} android mirror has drifted from the web build at ${list}; mirror the web build or keep only the extras`);
  }
  // The staged tree is the web build plus the extras, by construction; assert it once, so a change
  // to how it is assembled cannot pass silently.
  const stagedWeb = path.join(stageAnd, CFG.android.web_dir);
  const stagedExtra = walk(stagedWeb).filter((rel) => !webFiles.includes(rel));
  const expected = (CFG.android.extra || []).map((e) => path.relative(CFG.android.web_dir, e.to));
  if (stagedExtra.length !== expected.length || stagedExtra.some((rel) => !expected.includes(rel))) {
    fail(`the staged android web carries more than the extras: ${stagedExtra.join(', ')}`);
  }
}

// 4. Write the payloads. Names come from the product entry; {p} is the product, {build} the build id.
const nm = (key) => CFG.assets[key].replace('{p}', P).replace('{build}', BUILD).replace('{tag}', String(args.tag));
const webStage = path.join(OUT, '.web');
copyTree(WEB, webStage);
/* The i18n packs ship as i18n/<code>.js on file:// and as i18n/<code>.json on the web, and the .js is
 * generated at build time rather than tracked, so a payload packed straight from the tree carries the
 * .json only. The phone loads the script tag, finds nothing, falls back to fetching the .json, and that
 * fetch fails on file:// - which is how a translated pack becomes an English screen. So every staged
 * web tree gets its packs generated here, at the moment the payload is packed, from the same .json the
 * gates read. */
/* A product whose page never loads the .js form says so in products.json (emit_pack_scripts: false) and gets
 * none: FORGE's page fetches i18n/<code>.json, the Android shell serves that over appassets.androidplatform.net
 * and the desktop shell intercepts /i18n/ from disk, so no file:// origin needs the script form. Emitting it
 * anyway put a second copy of all 98 packs in every FORGE payload - 3,615,776 bytes of .js against 3,614,011 of
 * .json - and the APK grew from 1,984,205 to 4,625,045 bytes the day it started building from the payload. */
const EMIT_PACKS = CFG.web.emit_pack_scripts !== false;
const packsWeb = EMIT_PACKS ? emitPacks(webStage) : { packs: [] };
if (EMIT_PACKS) {
  emitPacks(path.join(stageDesk, CFG.desktop.web_dir));
  if (stageAnd) emitPacks(path.join(stageAnd, CFG.android.web_dir));
}
/* The service worker cache name is the other half of the identity, and it is a hash of the tree: a
 * staged tree left carrying the placeholder would ship a cache name shared by every build, so a phone
 * would keep the old page under the new number. */
const stampCache = (dir) => {
  const f = path.join(dir, CFG.web.build.file);
  if (!fs.existsSync(f)) return;
  const before = fs.readFileSync(f, 'utf8');
  // The cache line is the product's own, read from products.json, not PRISM's written into every pack:
  // a literal here meant CORTEX - whose service worker says `const CACHE = 'cortex-<id>'` - could not be
  // packed at all, which is why it had no payload release while LUCID and PRISM had dozens.
  const re = new RegExp(CFG.web.build.regex);
  const hit = before.match(re);
  if (!hit) fail(`${f} carries no line matching ${CFG.web.build.regex} to write ${BUILD} into`);
  const after = before.replace(hit[0], hit[0].replace(hit[1], BUILD));
  if (after === before && !before.includes(BUILD)) fail(`${f} carries no ${CFG.web.build.file} build id to write ${BUILD} into`);
  fs.writeFileSync(f, after);
  if (!fs.readFileSync(f, 'utf8').includes(BUILD)) fail(`${f} does not carry the derived id ${BUILD} after stamping`);
};
stampCache(webStage);
stampCache(path.join(stageDesk, CFG.desktop.web_dir));
if (stageAnd) stampCache(path.join(stageAnd, CFG.android.web_dir));
/* The payload says which version it is, in the one file the page already reads for its build id.
 *
 * version.json is the only thing a page can learn a version from at runtime, and until now the payload's
 * copy carried the build and deploy ids and nothing else: an APK packed from it could name the page it
 * carries but not the version it is, so the number came from the workflow's --version input rather than
 * from the bytes. Written here, once, and read back. A tree with no version.json, or one that is not a
 * JSON object, fails: a payload that cannot say what it is should not be cut. */
const stampVersion = (dir, version) => {
  const f = path.join(dir, 'version.json');
  if (!fs.existsSync(f)) {
    /* A TREE THAT DOES NOT CARRY ONE GETS ONE WRITTEN HERE. CORTEX's site tree does not: build.mjs writes
     * version.json and deploy-cortex.sh stamps it, and .gitignore says nothing commits it. Committing a
     * placeholder was tried on 2026-12-18 and reverted the same hour, because version.json IS inside the tree's
     * own hash despite products.json listing it as excluded (with it the tree derives v87f006a, without it
     * vebc445b, which is what sw.js carries) - so a committed copy makes the source stale the moment it lands.
     * The payload owns the bytes it ships, so it writes the file into its own staged trees instead of refusing
     * to be cut: this tool already knows the version and the build, which are the two facts the file exists for. */
    const made = { product: P, build: BUILD, version };
    fs.writeFileSync(f, JSON.stringify(made, null, 1) + '\n');
    console.log(`${f}: the tree carried no version.json, so the payload wrote one (build ${BUILD}, version ${version})`);
  }
  let doc;
  try { doc = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail(`${f} is not JSON: ${e.message}`); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) fail(`${f} is not a JSON object: ${JSON.stringify(doc)}`);
  doc.version = version;
  // Where this page came from is the PAGE's commit, not the commit that packed it. A field that answers
  // "where did this come from" with another repository's commit is worse than no field, because it looks
  // authoritative. The packer's own commit gets its own name so the two can never be confused again.
  if (CFG.web && CFG.web.from) {
    // Which tree this page is, answerable from the artifact: repository, ref and path. The derived id and
    // the commit say which build; these say which app.
    doc.source_repo = CFG.web.from.repo;
    doc.source_ref = CFG.web.from.ref || 'main';
    doc.source_path = CFG.web.from.path;
  }
  if (args['page-commit']) doc.source_commit = args['page-commit'];
  /* THE COMMIT THAT PACKED THIS IS NOT PART OF THE PAGE. It was written here until 2026-12-22, and it made
   * one tree pack to a different digest on every run: prism-payload-v2715 and the re-pack of the same served
   * tree at the same version differed in this file alone (297 of 298 files identical, measured), so the
   * provenance guard refused a payload whose content had not moved, and would have refused every re-cut
   * forever. The fact is real and it is kept - in the manifest, next to the other facts about the packing,
   * where a reader looking for "who packed this" goes and where nothing hashes it as page content. */
  if (doc.packed_by_commit) delete doc.packed_by_commit;
  /* A payload packed without being measured against the live site says so in the artifact, not only in the
     run log. The release body carries the same sentence; a manifest that read like a measured one would be
     the quiet version of a check that did not look. */
  if (args['unmeasured-reason']) {
    doc.freshness = 'unmeasured';
    doc.unmeasured_reason = args['unmeasured-reason'];
  }
  fs.writeFileSync(f, JSON.stringify(doc) + '\n');
  const back = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (back.version !== version) fail(`${f} does not carry version ${version} after writing it: ${JSON.stringify(back.version)}`);
  return back;
};
const stampedWeb = stampPage(webStage, BUILD);
const stampedDesk = stampPage(path.join(stageDesk, CFG.desktop.web_dir), BUILD);
if (stageAnd) stampPage(path.join(stageAnd, CFG.android.web_dir), BUILD);
const vWeb = stampVersion(webStage, args.version);
stampVersion(path.join(stageDesk, CFG.desktop.web_dir), args.version);
if (stageAnd) stampVersion(path.join(stageAnd, CFG.android.web_dir), args.version);
console.log(`version ${args.version} written into the payload's version.json: ${JSON.stringify(vWeb)}`);
if (stampedWeb) console.log(`build stamp ${stampedWeb} written into the web and desktop trees`);
else console.log('build stamp: this product\'s page carries no <meta name="build">, nothing stamped');
/* The count that is printed must be the count that was written.
 *
 * make-payload used to print the number it walked and the tarball carried more: emitPacks wrote
 * i18n/<report>.js for LUCID's four report files, the summary said "253 web files" while 257 were packed,
 * and because nothing compared the two numbers nobody saw the four files for weeks. The staged tree is now
 * asserted against the tree plus exactly the packs generated from it, and the number that gets reported is
 * the number of files that went into the archive. */
const stagedWeb = walk(webStage).sort();
/* Like for like. walk() names files from the tree root ("i18n/af.json") and emitPacks names the packs it
   wrote inside i18n/ ("af.js"), so comparing the two lists directly reads 97 generated packs as 97
   missing files and 97 unexpected ones, and refuses a payload that is correct. The pack list is prefixed
   with the directory it was generated in - the same i18n/ that packsIn() requires - before the compare. */
const PACK_DIR = 'i18n';   // the directory packsIn() reads, named relative to the app root
const packsStaged = packsWeb.packs.map((n) => PACK_DIR + '/' + n);
const expectedWeb = [...webFiles, ...packsStaged].sort();
const notStaged = expectedWeb.filter((rel) => !stagedWeb.includes(rel));
/* version.json IS THE PAYLOAD'S OWN FILE, NOT THE TREE'S. The writer above puts one into every staged tree,
   because CORTEX's source tree cannot carry one (it is inside the tree's own hash despite products.json listing
   it as excluded). This comparison then counted that file as "unexpected" and refused the payload - the same
   shape as the required-files check one layer earlier: a check that does not know the payload writes that file.
   products.json already says it, by listing version.json under web.build.excluded. */
const OWN = new Set(['version.json']);
const notExpected = stagedWeb.filter((rel) => !expectedWeb.includes(rel) && !OWN.has(rel));
if (notStaged.length || notExpected.length) {
  fail(`the staged web tree is not the tree plus its generated packs: ${notStaged.length} missing (${notStaged.slice(0, 5).join(', ') || '-'}), ${notExpected.length} unexpected (${notExpected.slice(0, 5).join(', ') || '-'}). ${webFiles.length} in the tree, ${packsWeb.packs.length} pack(s) generated, ${stagedWeb.length} staged`);
}
console.log(EMIT_PACKS
  ? `web tree: ${stagedWeb.length} file(s) staged, ${webFiles.length} from the tree and ${packsWeb.packs.length} pack .js generated from it`
  : `web tree: ${stagedWeb.length} file(s) staged, ${webFiles.length} from the tree and no pack .js generated: this product declares its page loads the .json packs`);
/* THE ARCHIVES ARE REPRODUCIBLE, SO THE DIGEST MEANS CONTENT. This header has said since v73d that a tar
 * is not reproducible because it carries mtimes, and drew the right conclusion for one run and the wrong one
 * across two: prism-payload-v2715 and a re-pack of the same served tree at the same version came out with
 * different asset hashes and therefore different payload digests, with every file inside identical. The
 * provenance guard compares that digest, so its input could never repeat and no re-cut of an unchanged
 * version could ever pass it - a gate that cannot be satisfied is not a gate. The staging trees are stamped
 * with one mtime, and tar and gzip are told to carry no clock, no owner and a sorted order, so the same tree
 * packs to the same bytes on any runner.
 *
 * THE ONE-TIME BREAK, RECORDED WHERE THE NEXT PERSON WILL READ IT: every payload packed before 2026-12-22
 * carries a digest from the old scheme, so the first cut after this change disagrees with its predecessor
 * once even when the content has not moved. That is not a regression and it is not a payload moving under a
 * version: the archives' bytes genuinely changed, from carrying a clock to not carrying one. From here on the
 * digest means content, which is the only reading the provenance guard can act on. */
const FIXED_MTIME = '2020-01-01T00:00:00Z';
const fixTimes = (dir) => { execFileSync('find', [dir, '-exec', 'touch', '-h', '-d', FIXED_MTIME, '{}', '+']); };
const tarReproducible = (out, cwd, entries) => execFileSync('tar', [
  '--sort=name', '--mtime=@0', '--owner=0', '--group=0', '--numeric-owner',
  '--use-compress-program=gzip -n', '-cf', out, ...entries,
], { cwd });
fixTimes(webStage);
execFileSync('zip', ['-qrX', path.join(OUT, `${nm('web')}.zip`), '.'], { cwd: webStage });
tarReproducible(path.join(OUT, `${nm('web')}.tar.gz`), webStage, ['.']);
// What is tarred is what was staged, not a list written here. The list was package.json, preload.js,
// main.js and www by name, so when LUCID's shell grew agent-client.js the file was staged, recorded in the
// manifest with its hash, and left out of the tarball - every LUCID desktop payload from 383fd703 shipped
// a shell that requires a file it does not carry and died before drawing a window. Staging is driven by
// products.json, so a file a product declares is a file that ships.
const deskEntries = fs.readdirSync(stageDesk).sort().map((n) => `./${n}`);
fixTimes(stageDesk);
tarReproducible(path.join(OUT, `${nm('desktop')}.tar.gz`), stageDesk, deskEntries);

const assets = {
  web: { name: `${nm('web')}.tar.gz`, sha256: sha(path.join(OUT, `${nm('web')}.tar.gz`)) },
  desktop: { name: `${nm('desktop')}.tar.gz`, sha256: sha(path.join(OUT, `${nm('desktop')}.tar.gz`)) },
};
if (stageAnd) {
  execFileSync('tar', ['czf', path.join(OUT, `${nm('android')}.tar.gz`), ...CFG.android.tar_root], { cwd: stageAnd });
  assets.android = { name: `${nm('android')}.tar.gz`, sha256: sha(path.join(OUT, `${nm('android')}.tar.gz`)) };
}

/* Which page this payload carries, answered from the artifact alone. Both fields used to be whatever the
   caller passed, and the caller passed nothing: cortex-payload-v391d1df ships page_commit null and
   page_digest null, so a payload built to be compared with a served site could not say which page it
   carried. Neither value is a guess here. The commit is the one the packed tree's own version.json
   names - the page's commit, not the packer's - and the digest is the md5 of the packed page, the same
   md5 tools/release/apk-vs-site.py computes for the site's root, so the two can be paired. */
/* WHICH COMMIT'S TREE THIS IS. The page's own claim comes first; when it carries none, the commit the tree
 * was actually packed from (PACKED_COMMIT, set by the chain when it checks the served commit out) is the
 * honest answer, and the run's own GITHUB_SHA is the wrong one: it names the commit that ran the packer, not
 * the tree that was packed. prism-payload-v2715's manifest named 02bb29f3 while carrying a2f6f8fa's bytes. */
const pageCommit = args['page-commit']
  || (/^[0-9a-f]{40}$/.test(String(vWeb.source_commit || '')) ? vWeb.source_commit : null)
  || (/^[0-9a-f]{40}$/.test(String(process.env.PACKED_COMMIT || '')) ? process.env.PACKED_COMMIT : null);
const pageDigest = args['page-digest'] || (() => {
  const page = path.join(webStage, 'index.html');
  return fs.existsSync(page) ? createHash('md5').update(fs.readFileSync(page)).digest('hex') : null;
})();
if (!pageCommit) console.error(`note [payload]: ${P}'s packed tree carries no 40-character source_commit in version.json, so page_commit stays null; pass --page-commit <sha> to name the page this payload packs`);
if (!pageDigest) console.error(`note [payload]: the packed tree carries no index.html, so page_digest stays null`);

/* A RELEASE TAG CARRIES THE VERSION IT PUBLISHES, FROM 2026-12-25.
 *
 * main's ruling, 2026-12-24: a tag is the one piece of provenance a person can read without a feed, and
 * prism-web-v33b5197 carries none - so the feed could only state "unknown" or drop the row. This refuses a
 * tag cut on or after the cut-off that carries no dotted version. Older tags are left alone: they are honest
 * names for what they published, and this fleet does not rewrite a published tag. The grammar in tag-family.mjs
 * still accepts them for that reason; the rule bites where a tag is cut. */
if (args.tag) {
  const verdict = tagStatesVersion(String(args.tag), new Date().toISOString());
  if (!verdict.ok) {
    console.error('FAIL: ' + verdict.why);
    console.error('FAIL: nothing was packed. Cut it as <family>-v<version>-<id>.');
    process.exit(1);
  }
}

// 5. The manifest is written from the files this run produced, not from memory.
const desktopFiles = {};
for (const rel of walk(stageDesk)) desktopFiles[rel] = sha(path.join(stageDesk, rel));
const manifest = {
  generated: new Date().toISOString(),
  product: P,
  payload_tag: args.tag,
  version: args.version,
  web_build: BUILD,
  // Which page this payload packed, answerable from the artifact alone: the commit the tree came from and
  // the digest of that tree. A payload that cannot say which page it carries is a payload nobody can
  // compare against a served site.
  /* A PRODUCT WHOSE PAGE LIVES IN ITS OWN DESKTOP SOURCE STILL HAS A SOURCE TREE. This was null for every
     such product, so prism-payload-v2714's manifest could not say which commit its bytes came from - the
     provenance rule this repository has been paying for all night, missing from the document that exists to
     answer it. When the page is packed from this repository, the commit is the one the pack ran on, and it
     is read from the job's own environment rather than typed. A local pack with no job behind it stays null:
     a commit nobody can name is not one to invent. */
  source_tree: (CFG.web && CFG.web.from)
    ? { repo: CFG.web.from.repo, ref: CFG.web.from.ref || 'main', path: CFG.web.from.path }
    : ((process.env.PACKED_COMMIT || process.env.GITHUB_SHA)
        ? { repo: process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop', ref: process.env.PACKED_COMMIT || process.env.GITHUB_SHA, path: (CFG.web && CFG.web.dir) || null }
        : null),
  /* WHO PACKED IT. Moved here from the page's version.json on 2026-12-22: a fact about the packing belongs
   * in the manifest, not in a file the digest covers, or the same tree never packs twice to the same bytes. */
  packed_by_commit: args['packer-commit'] || null,
  page_commit: pageCommit,
  page_digest: pageDigest,
  assets,
  desktop_files: desktopFiles,
};
fs.writeFileSync(path.join(OUT, CFG.manifest), JSON.stringify(manifest, null, 2) + '\n');
for (const d of [stageDesk, stageAnd, webStage]) if (d) fs.rmSync(d, { recursive: true, force: true });

console.log(`payload ${args.tag} (${P}): version ${args.version}, web build ${BUILD}, ${stagedWeb.length} web files, ${Object.keys(desktopFiles).length} desktop files, assets ${Object.keys(assets).join(' ')}`);
