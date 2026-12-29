// Builds the library page the site serves, from the two files the tree holds.
//
// The page is one document: a committed source of record (web/index.html, the bytes the live host served when we
// captured it) plus the language layer (web/app.lang.js). This step swaps script block 2 - the app - in the
// source for the layer and emits dist/index.html. Nothing else in the document may move: the fonts, the article
// prose, window.LIB, window.DL and the mounts are carried through untouched, and the build fails if they do.
//
// It names what it built: bytes, sha256 and the document's own build id. The workflow compares those against what
// the host serves afterwards, because a deploy that lands nowhere looks exactly like one that worked.
//
// Exit codes: 0 built, 2 refused (the tree is not what PROVENANCE says it is), 3 could not measure.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, 'web');
const dist = join(here, 'dist');

const refuse = (why) => { console.error('REFUSED: ' + why); process.exit(2); };
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

const source = readFileSync(join(web, 'index.html'));
const layer = readFileSync(join(web, 'app.lang.js'));
const prov = JSON.parse(readFileSync(join(web, 'PROVENANCE.json'), 'utf8'));

// 1. The source of record is the document PROVENANCE captured, byte for byte. A changed source is a new
//    capture that has to say so, not a silent edit under the same name.
const sourceSha = sha(source);
const expected = (prov.source && prov.source.sha256) || prov.sha256;
if (!expected) refuse('PROVENANCE.json names no source sha256 (neither source.sha256 nor a top-level sha256)');
if (sourceSha !== expected) refuse(`web/index.html is ${sourceSha}, PROVENANCE says ${expected} - a changed source of record needs a new capture, not an edit`);

// 2. Exactly three script blocks, and block 2 is the one this step owns.
const blocks = [...source.toString('utf8').matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
if (blocks.length !== 3) refuse(`expected 3 script blocks in the source of record, found ${blocks.length} - refusing to guess which one is the app`);

const s = source.toString('utf8');
const b = blocks[2];
// The opening tag through its '>', and the closing tag onward: the closing tag belongs to the document, not to
// the block, so it is carried across rather than rebuilt.
const openEnd = b.index + b[0].indexOf('>') + 1;
const closeStart = b.index + b[0].lastIndexOf('<');
const head = Buffer.from(s.slice(0, openEnd), 'utf8');
const tail = Buffer.from(s.slice(closeStart), 'utf8');
const appWas = Buffer.from(b[2], 'utf8');

if (prov.app_script && prov.app_script.sha256 && sha(appWas) !== prov.app_script.sha256) {
  refuse(`script block 2 is ${sha(appWas)}, PROVENANCE says ${prov.app_script.sha256} - the block this step replaces is not the one it was told about`);
}

// 3. Assemble, then check the claim the build makes about itself.
const out = Buffer.concat([head, layer, tail]);
const outText = out.toString('utf8');

const after = [...outText.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
if (after.length !== 3) refuse(`built document has ${after.length} script blocks, not 3`);
if (sha(Buffer.from(after[2][2], 'utf8')) !== sha(layer)) refuse('the built document does not carry app.lang.js in block 2');

// Everything outside block 2 must be the source's bytes, unchanged.
// Compare bytes, not characters: the document is Arabic-heavy, so a string slice by a byte length lands in the
// wrong place. Buffer.equals is the comparison that means what the check says.
if (!out.subarray(0, head.length).equals(head)) refuse('the head of the built document differs from the source');
if (!out.subarray(out.length - tail.length).equals(tail)) refuse('the tail of the built document differs from the source');

// No external references: the page is one file and stays one file.
const ext = outText.match(/<(?:script|link|img)[^>]+(?:src|href)\s*=\s*["'](?:https?:)?\/\//gi) || [];
if (ext.length) refuse(`built document has ${ext.length} external reference(s): ${ext.slice(0, 3).join(' ')}`);

const buildId = (outText.match(/<meta name="build" content="([^"]+)"/) || [])[1];
if (!buildId) refuse('built document carries no <meta name="build">, so a read-back cannot name what it served');
if (out.length < source.length) refuse(`built document is ${out.length} bytes, smaller than the ${source.length}-byte source of record`);

// 4. The build id derives from the content it names. A document that keeps the id of the document it was made
//    from makes two different builds indistinguishable to the download page, to a cache check and to a reader
//    looking at the meta - the three-numbers problem in its newest place. So the id is the first 12 hex of the
//    sha256 of the assembled document with this one value emptied, which anyone can recompute from the emitted
//    file: empty the content attribute, hash, take 12 characters.
const META = /(<meta name="build" content=")([^"]*)(")/;
const stamp = (doc) => {
  const emptied = doc.replace(META, (m, a, v, b) => a + b);
  const id = sha(Buffer.from(emptied, 'utf8')).slice(0, 12);
  return { id, doc: doc.replace(META, (m, a, v, b) => a + id + b) };
};
const stamped = stamp(outText);
if (stamp(stamped.doc).id !== stamped.id) refuse('the build id does not survive its own derivation, so it does not name this content');
const finalDoc = Buffer.from(stamped.doc, 'utf8');

// The two regions this step owns, and the proof that nothing else moved: empty the build id and put the source's
// own app block back, and what is left must be the source of record's bytes exactly.
const unbuilt = finalDoc.toString('utf8')
  .replace(META, (m, a, v, b) => a + b)
  .replace(/<script([^>]*)>[\s\S]*?<\/script>/g, '');
const sourceBlank = s
  .replace(META, (m, a, v, b) => a + b)
  .replace(/<script([^>]*)>[\s\S]*?<\/script>/g, '');
if (unbuilt !== sourceBlank) refuse('the built document differs from the source outside the build meta and the first script block');
if (!META.test(finalDoc.toString('utf8'))) refuse('the built document carries no build meta to name it by');

// 5. Emit, and write down what was emitted so the workflow compares against a record rather than a memory.
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, 'index.html'), finalDoc);
const outSha = sha(finalDoc);
writeFileSync(join(dist, 'build.json'), JSON.stringify({
  build_id: stamped.id,
  build_id_rule: 'first 12 hex of sha256 over this document with the build meta content emptied; recomputable from the emitted file',
  build_id_was: buildId,
  bytes: finalDoc.length,
  sha256: outSha,
  source_sha256: sourceSha,
  source_bytes: source.length,
  app_script_sha256: sha(layer),
  app_script_bytes: layer.length,
  app_script_was_sha256: sha(appWas),
  app_script_was_bytes: appWas.length,
  assembled_by: 'maktab-library/build.mjs',
}, null, 2) + '\n');

// THE IDENTITY DOCUMENT THE SITE ANSWERS AT /version.json, WRITTEN BY THE THING THAT BUILT THE PAGE. Measured
// 2026-12-29: the first dashboard deploy of this document served the page and 404'd /version.json, because this
// pipeline wrote build.json and nothing else - the other writer in the fleet (the maktab-library repository's
// library/build.js) describes ITS page, not this one. The file had to be derived by hand to keep a live site with
// an identity, and a derived file is a file somebody has to derive again. So the pipeline emits it.
//
// Every value here is measured from the document this run wrote, or derived by the rule build.json states: no
// field is typed. The shape is the one the live site already served - product, build, buildDigest, version,
// bytes, sha256, builtAt - so a reader that parsed the old file parses this one.
writeFileSync(join(dist, 'version.json'), JSON.stringify({
  product: 'maktab-library',
  build: stamped.id,
  buildDigest: stamped.id,
  version: stamped.id,
  bytes: finalDoc.length,
  sha256: outSha,
  builtAt: new Date().toISOString(),
}, null, 1) + '\n');

console.log(`BUILT bytes=${finalDoc.length} sha256=${outSha} build=${stamped.id}`);
console.log(`  source ${source.length} bytes ${sourceSha}`);
console.log(`  app block ${appWas.length} -> ${layer.length} bytes, replaced inside block 2 only`);
