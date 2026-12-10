#!/usr/bin/env node
/* Stamp the served page with the build it belongs to.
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
 * Usage:
 *   node tools/release/stamp-build.mjs --src prism/desk-src/app --out /tmp/deploy
 *   node tools/release/stamp-build.mjs --src prism/desk-src/app          (stamps in place)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { emitPacks } from '../i18n/pack_source.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const src = opt('--src');
const out = opt('--out') || src;
if (!src) { console.error('usage: stamp-build.mjs --src <app dir> [--out <dir>]'); process.exit(2); }

const swPath = path.join(src, 'sw.js');
if (!fs.existsSync(swPath)) { console.error(`FAIL [stamp-build]: no sw.js in ${src}, so there is no build id to read`); process.exit(1); }

if (out !== src) fs.cpSync(src, out, { recursive: true });

/* When products.json says this product's id is content-addressed - PRISM's is - the id is a hash of the
 * tree's own bytes, written here rather than read from a constant someone typed. That is what makes two
 * different builds unable to carry the same id: change one page file and the id moves, so a cache keyed on
 * it cannot serve yesterday's page under today's name. The derivation blanks the field it is about to
 * write, so the id does not depend on itself and stamping twice leaves the same id and the same bytes. */
/* The packs are generated before the id is derived, because they are part of the tree the id names: a
 * derivation that ran first would hash a tree that did not yet hold its own packs, and the second stamp
 * would disagree with the first. */
emitPacks(out);
const toolsDir = path.dirname(new URL(import.meta.url).pathname);
const products = JSON.parse(fs.readFileSync(path.join(toolsDir, 'products.json'), 'utf8'));
const swOutPath = path.join(out, 'sw.js');
if (products.prism?.web?.build?.content_addressed) {
  const derived = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), 'prism', '--from-tree', out], { encoding: 'utf8' }).trim();
  if (!/^v[0-9a-f]{7}$/.test(derived)) { console.error(`FAIL [stamp-build]: the derived id ${JSON.stringify(derived)} is not a content id`); process.exit(1); }
  const before = fs.readFileSync(swOutPath, 'utf8');
  const after = before.replace(/const CACHE="prism-static-v[0-9a-z]*"/, `const CACHE="prism-static-${derived}"`);
  if (after === before && !before.includes(`prism-static-${derived}`)) { console.error('FAIL [stamp-build]: sw.js carries no CACHE="prism-static-..." line to write the derived id into'); process.exit(1); }
  fs.writeFileSync(swOutPath, after);
  console.log(`the id is the tree's own bytes: ${derived}`);
}
const sw = fs.readFileSync(swOutPath, 'utf8');
const m = sw.match(/CACHE="prism-static-([^"]+)"/);
if (!m) { console.error('FAIL [stamp-build]: sw.js carries no CACHE="prism-static-..." line'); process.exit(1); }
const build = m[1];
/* The packs' .js are generated here, not tracked. The page loads i18n/<code>.js as a script tag and
 * keeps the .json as its fetch fallback, so the two used to be hand-maintained copies that drifted:
 * a fix written into one of them reached half the readers. Generating at the moment the payload is
 * made is what keeps the thing that ships identical to the thing the gates read. */
/* (the packs were emitted above, before the id was derived) */
const page = path.join(out, 'index.html');
const html = fs.readFileSync(page, 'utf8');
const re = /<meta name="build" content="[^"]*">/;
if (!re.test(html)) { console.error('FAIL [stamp-build]: index.html carries no <meta name="build" content="..."> to stamp'); process.exit(1); }
const stamped = html.replace(re, `<meta name="build" content="${build}">`);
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
const pkgPath = path.join(src, '..', 'package.json');
let productVersion = '';
try { productVersion = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || ''; } catch (e) { /* reported below */ }
if (!/^\d+\.\d+\.\d+$/.test(productVersion)) {
  console.error(`FAIL [stamp-build]: ${pkgPath} carries no x.y.z version (read ${JSON.stringify(productVersion)}), so /version.json would publish none`);
  process.exit(1);
}
/* The commit these bytes were built from. A content id is a hash, so it carries no order: publish time
 * says which deploy came last, not which tree is newer, and a cut that wraps an older tree would then
 * become latest by being pushed last. The commit is the only thing that can answer "is this newer than
 * what is published", so a build that cannot name it fails here instead of publishing a row nothing can
 * order. */
let buildCommit = '';
try { buildCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) { /* reported below */ }
if (!/^[0-9a-f]{40}$/.test(buildCommit)) {
  console.error(`FAIL [stamp-build]: could not read the commit these bytes were built from (got ${JSON.stringify(buildCommit)}), so a later deploy could not tell whether it moves the site forward`);
  process.exit(1);
}
/* The second half of the identity: the files the host reads as configuration (_worker.js, _routes.json,
 * _redirects, _headers). build-id.py leaves them out of the content id on purpose - Pages never serves
 * _headers, so a tree pulled back from the live site cannot contain it and the round trip could never
 * pass - but they still ship, and a change to the worker alone moves what the site does without moving
 * the id. So the identity is the pair, and the guard keys on both. Same definition as the id: this calls
 * build-id.py rather than hashing here, so there is one implementation and not two. */
const server = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), 'prism', '--server-of', out], { encoding: 'utf8' }).trim();
if (!/^(v[0-9a-f]{7}|none)$/.test(server)) { console.error(`FAIL [stamp-build]: the server id ${JSON.stringify(server)} is neither a content id nor "none"`); process.exit(1); }
/* The definition the id came from, written beside it. A derivation is only comparable with another id
 * produced by the same definition, and 0e8a4b68 changed it on 2026-12-09 - so an id with no definition
 * recorded cannot be checked against a fresh derivation. The number comes from build-id.py, not from a
 * copy here: one definition, in one file. */
const idDef = execFileSync('python3', [path.join(toolsDir, 'build-id.py'), 'prism', '--current-def'], { encoding: 'utf8' }).trim();
if (!/^[0-9]+$/.test(idDef)) { console.error(`FAIL [stamp-build]: build-id.py reported the id definition as ${JSON.stringify(idDef)}, which is not a number`); process.exit(1); }
/* The field that records the source commit is called source_commit, not commit, and the build id is the
 * only identity in this file. Two builds of one payload record different source commits, so a reader who
 * took the old name for identity concluded two different payloads had been served (the store lane hit
 * exactly that on v0f12550). The writer refuses to emit the old name so the next product cannot
 * reintroduce it by copying this template. */
const version = { product: 'prism', build, version: productVersion, source_commit: buildCommit, server, id_def: Number(idDef) };
if ('commit' in version) { console.error('FAIL [stamp-build]: version.json would carry a field called commit; the source commit is recorded as source_commit and the build id is the identity'); process.exit(1); }
const versionPath = path.join(out, 'version.json');
fs.writeFileSync(versionPath, JSON.stringify(version, null, 2) + '\n');
const reread = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
if (reread.build !== build || reread.product !== 'prism' || reread.version !== productVersion || reread.source_commit !== buildCommit || reread.server !== server || reread.id_def !== Number(idDef) || 'commit' in reread) {
  console.error(`FAIL [stamp-build]: version.json reads ${JSON.stringify(reread)}, expected build ${build}`);
  process.exit(1);
}
console.log(`wrote ${versionPath} with build ${build}, server ${server}, version ${productVersion}, id definition ${idDef}`);
