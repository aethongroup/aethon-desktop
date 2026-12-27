// PAYLOAD-STAMP.json: the record of which web build a desktop package carries.
//
// Why this exists. The publish job reads cortex/desk-src/app/PAYLOAD-STAMP.json to write build-identity-<container>.json,
// and on 2026-12-27 run 52098174220 it was absent:
//   COULD-NOT-RUN: no cortex/desk-src/app/PAYLOAD-STAMP.json, so which site build this package carries was not read
//   and no identity was written
// The stamp is written by tools/release/desk-copy.mjs, which the 584 packaging path never calls - it mirrors the site
// tree with tools/release/mirror-live.mjs instead. So the package went out "build unlabelled": it could say the
// version was 5.162.33 and could not say which web build it packaged. That is the same family as a hand-cut release:
// bytes nobody can tie to a source.
//
// This tool writes the stamp from the site tree the package was mirrored from, and - once the payload exists - adds
// the digest of the packaged payload. The stamp names the site build, the source commit, the site version and the
// payload digest, so a release can answer "which web build is in this installer" with three values instead of a note.
//
// Usage:
//   node tools/release/payload-stamp.mjs --site-tree cortex-site-tree --app cortex/desk-src/app
//   node tools/release/payload-stamp.mjs --site-tree cortex-site-tree --app cortex/desk-src/app \
//     --payload work/dist/win-unpacked/resources/app.asar --expect-site-build <id>
//   node tools/release/payload-stamp.mjs --self-test
// Exit: 0 written and read back, 1 refused (a fact about the tree), 3 could not measure (a missing input).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};
const has = (name) => args.includes(name);

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const readJson = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};

function build({ siteTree, app, payload, expectSiteBuild, quiet }) {
  const say = (s) => { if (!quiet) console.log(s); };
  const siteVersion = readJson(join(siteTree, 'version.json'));
  if (!siteVersion) {
    console.error(`COULD-NOT-RUN: no readable ${join(siteTree, 'version.json')}, so which web build this package carries cannot be named`);
    return 3;
  }
  const siteBuild = String(siteVersion.build || '').trim();
  const sourceCommit = String(siteVersion.source_commit || '').trim();
  const siteVersionNumber = String(siteVersion.version || '').trim();
  if (!siteBuild) {
    console.error(`FAIL: ${join(siteTree, 'version.json')} names no build, so a stamp written from it would say nothing`);
    return 1;
  }
  if (!sourceCommit) {
    console.error(`FAIL: ${join(siteTree, 'version.json')} names no source_commit, so the web build ${siteBuild} could not be tied to a tree`);
    return 1;
  }
  if (expectSiteBuild && siteBuild !== expectSiteBuild) {
    console.error(`FAIL: this package was asked for site build ${expectSiteBuild} and the tree carries ${siteBuild}`);
    return 1;
  }
  const indexHtml = join(siteTree, 'index.html');
  if (!existsSync(indexHtml)) {
    console.error(`COULD-NOT-RUN: no ${indexHtml}, so the bytes the package carries could not be digested`);
    return 3;
  }
  const stamp = {
    what: 'the CORTEX site build this desk package was mirrored from',
    site_build: siteBuild,
    source_commit: sourceCommit,
    site_version: siteVersionNumber || null,
    site_index_sha256: sha256(indexHtml),
    site_index_bytes: statSync(indexHtml).size,
  };
  if (payload) {
    if (!existsSync(payload)) {
      console.error(`COULD-NOT-RUN: no packaged payload at ${payload}, so the digest of the package is not in the stamp`);
      return 3;
    }
    stamp.payload_path = payload.split(/[\\/]/).slice(-3).join('/');
    stamp.payload_sha256 = sha256(payload);
    stamp.payload_bytes = statSync(payload).size;
  }
  const out = join(app, 'PAYLOAD-STAMP.json');
  writeFileSync(out, JSON.stringify(stamp, null, 2) + '\n');
  // READ IT BACK. A record nobody read back is a record nobody knows the shape of, and the publish job reads three
  // fields by name: site_build, source_commit, and - for the identity note - the digest.
  const back = readJson(out);
  for (const key of ['site_build', 'source_commit']) {
    if (!back || back[key] !== stamp[key]) {
      console.error(`FAIL: ${out} was written and does not read back with ${key}=${stamp[key]}`);
      return 1;
    }
  }
  say(`stamp: ${out} names site_build ${stamp.site_build}, source_commit ${stamp.source_commit}` +
      (stamp.payload_sha256 ? `, payload sha256 ${stamp.payload_sha256} (${stamp.payload_bytes} bytes)` : ', no payload digest yet'));
  return 0;
}

function selfTest() {
  const { mkdtempSync, mkdirSync } = require('node:fs');
  const { tmpdir } = require('node:os');
  let bad = 0;
  const casePass = (name, ok) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}`); };
  const mk = (version) => {
    const d = mkdtempSync(join(tmpdir(), 'stamp-'));
    mkdirSync(join(d, 'site'), { recursive: true });
    mkdirSync(join(d, 'app'), { recursive: true });
    writeFileSync(join(d, 'site', 'index.html'), '<html>CORTEX</html>');
    if (version !== null) writeFileSync(join(d, 'site', 'version.json'), JSON.stringify(version));
    return d;
  };
  let d = mk({ build: '202612271107', source_commit: 'abcdef123456', version: '5.162.33' });
  casePass('a tree with a build and a commit writes a stamp that reads back',
    build({ siteTree: join(d, 'site'), app: join(d, 'app'), quiet: true }) === 0 &&
    readJson(join(d, 'app', 'PAYLOAD-STAMP.json')).site_build === '202612271107');
  d = mk({ source_commit: 'abcdef123456' });
  casePass('a tree with no build is refused', build({ siteTree: join(d, 'site'), app: join(d, 'app'), quiet: true }) === 1);
  d = mk({ build: '202612271107' });
  casePass('a tree with no source_commit is refused', build({ siteTree: join(d, 'site'), app: join(d, 'app'), quiet: true }) === 1);
  d = mk(null);
  casePass('a tree with no version.json is could-not-measure', build({ siteTree: join(d, 'site'), app: join(d, 'app'), quiet: true }) === 3);
  d = mk({ build: '202612271107', source_commit: 'abcdef123456' });
  casePass('a payload that is not there is could-not-measure',
    build({ siteTree: join(d, 'site'), app: join(d, 'app'), payload: join(d, 'nope.asar'), quiet: true }) === 3);
  writeFileSync(join(d, 'app.asar'), 'payload bytes');
  casePass('a payload that is there lands its digest in the stamp',
    build({ siteTree: join(d, 'site'), app: join(d, 'app'), payload: join(d, 'app.asar'), quiet: true }) === 0 &&
    /^[0-9a-f]{64}$/.test(readJson(join(d, 'app', 'PAYLOAD-STAMP.json')).payload_sha256 || ''));
  d = mk({ build: '202612271107', source_commit: 'abcdef123456' });
  casePass('a tree that is not the build the run asked for is refused',
    build({ siteTree: join(d, 'site'), app: join(d, 'app'), expectSiteBuild: '999', quiet: true }) === 1);
  console.log(bad === 0 ? 'SELF-TEST PASS: 7 cases, and every refusal is a distinct exit' : `SELF-TEST FAIL: ${bad} case(s)`);
  return bad === 0 ? 0 : 1;
}

if (has('--self-test')) {
  const { createRequire } = await import('node:module');
  globalThis.require = createRequire(import.meta.url);
  process.exit(selfTest());
}
const siteTree = opt('--site-tree');
const app = opt('--app');
if (!siteTree || !app) {
  console.error('usage: payload-stamp.mjs --site-tree <dir> --app <dir> [--payload <file>] [--expect-site-build <id>] | --self-test');
  process.exit(3);
}
process.exit(build({ siteTree, app, payload: opt('--payload'), expectSiteBuild: opt('--expect-site-build') }));
