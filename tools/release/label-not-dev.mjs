#!/usr/bin/env node
// A tree at a release number may not carry DEV anywhere a deploy can read it.
//
// 2026-12-21: the Al-Mahdi number moved to 1.0.46 and the page was rebuilt without a label, so the tree said
// version 1.0.46 and "b": "DEV". Nothing in that repository noticed. The gate store noticed, one workflow later,
// with "the vendored version.json carries no build label ('DEV'), so this gate cannot know which build it is
// publishing" - and by then the cut had already been dispatched.
//
// The rule belongs in front of the build, for every product, not in one store's gate:
//
//   node tools/release/label-not-dev.mjs --version-file DIR/version.json [--sw DIR/sw.js] [--page DIR/index.html]
//   node tools/release/label-not-dev.mjs --self-test
//
// What it refuses, each with a planted case in --self-test:
//   - a release version (x.y.z) whose version label is empty, DEV, or does not name the version
//   - a release version whose service worker cache carries DEV or does not name the version
//   - a release version whose built page still contains the DEV token
// A tree that is not at a release number (0.0.0, DEV, a train name) is a development tree and DEV is allowed
// there: this is a rule about cuts, not a ban on the word.
//
// Exit 0 clean, 1 the rule was broken (and the line names the file and what it found), 3 could not read a file
// it was asked to check - a check that could not read its evidence is not a pass.
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const RELEASE = /^\d+\.\d+\.\d+$/;

function check({ versionFile, sw, page }) {
  const bad = [];
  let version = '', label = '';
  try {
    const doc = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
    version = String(doc.version || '');
    label = String(doc.b || doc.label || doc.build_label || '');
  } catch (e) {
    return { code: 3, line: `COULD-NOT-RUN: ${versionFile} could not be read as a version document (${e.message})` };
  }
  if (!RELEASE.test(version)) {
    return { code: 0, line: `PASS: ${versionFile} is not at a release number ("${version}"), so a DEV label is allowed here` };
  }
  if (!label) bad.push(`${versionFile} names version ${version} and carries no label at all`);
  else if (/dev/i.test(label)) bad.push(`${versionFile} names version ${version} and its label is "${label}"`);
  else if (!label.includes(version)) bad.push(`${versionFile} names version ${version} and its label "${label}" does not name it`);

  if (sw) {
    let s;
    try { s = fs.readFileSync(sw, 'utf8'); } catch (e) { return { code: 3, line: `COULD-NOT-RUN: ${sw} could not be read (${e.message})` }; }
    const m = s.match(/const\s+C\s*=\s*['"]([^'"]*)['"]/);
    const cache = m ? m[1] : '';
    if (!cache) bad.push(`${sw} declares no cache label this check can read`);
    else if (/dev/i.test(cache)) bad.push(`${sw} carries cache label "${cache}" on a ${version} tree`);
    else if (!cache.includes(version)) bad.push(`${sw} carries cache label "${cache}", which does not name ${version}`);
  }
  if (page) {
    let p;
    try { p = fs.readFileSync(page, 'utf8'); } catch (e) { return { code: 3, line: `COULD-NOT-RUN: ${page} could not be read (${e.message})` }; }
    const n = (p.match(/\bDEV\b/g) || []).length;
    if (n) bad.push(`${page} still contains the DEV token ${n} time(s) on a ${version} tree`);
  }
  if (bad.length) return { code: 1, line: `FAIL: a tree at release ${version} carries DEV where a deploy reads it:\n  ` + bad.join('\n  ') };
  return { code: 0, line: `PASS: ${versionFile} is at release ${version} and its label, service worker and page all name it` };
}

if (argv.includes('--self-test')) {
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labeldev-'));
  const w = (name, body) => { const p = path.join(dir, name); fs.writeFileSync(p, body); return p; };
  let n = 0, failed = 0;
  const check_ = (name, cond) => { n += 1; if (cond) console.log(`ok   ${name}`); else { failed += 1; console.log(`FAIL ${name}`); } };
  const run = (a) => {
    const r = check({ versionFile: a.v, sw: a.s, page: a.p });
    return r;
  };
  const good = run({ v: w('v1.json', '{"version":"1.0.46","b":"almahdy-1.0.46"}'),
    s: w('s1.js', "const C='mahdy-almahdy-1.0.46';"), p: w('p1.html', '<html>almahdy-1.0.46</html>') });
  check_('a release tree whose label, cache and page all name it passes', good.code === 0);
  const devLabel = run({ v: w('v2.json', '{"version":"1.0.46","b":"DEV"}'), s: w('s2.js', "const C='mahdy-almahdy-1.0.46';"), p: w('p2.html', 'ok') });
  check_('a release tree whose label is DEV is refused', devLabel.code === 1 && /label is "DEV"/.test(devLabel.line));
  const devSw = run({ v: w('v3.json', '{"version":"1.0.46","b":"almahdy-1.0.46"}'), s: w('s3.js', "const C='mahdy-DEV';"), p: w('p3.html', 'ok') });
  check_('a release tree whose cache label is DEV is refused', devSw.code === 1 && /cache label "mahdy-DEV"/.test(devSw.line));
  const devPage = run({ v: w('v4.json', '{"version":"1.0.46","b":"almahdy-1.0.46"}'), s: w('s4.js', "const C='mahdy-almahdy-1.0.46';"), p: w('p4.html', 'build DEV here') });
  check_('a release tree whose built page still says DEV is refused', devPage.code === 1 && /DEV token/.test(devPage.line));
  const noLabel = run({ v: w('v5.json', '{"version":"2.0.0"}') });
  check_('a release tree with no label at all is refused', noLabel.code === 1 && /no label at all/.test(noLabel.line));
  const mismatch = run({ v: w('v6.json', '{"version":"1.0.46","b":"almahdy-1.0.45"}') });
  check_('a label naming another version is refused', mismatch.code === 1 && /does not name it/.test(mismatch.line));
  const devTree = run({ v: w('v7.json', '{"version":"DEV","b":"DEV"}'), s: w('s7.js', "const C='mahdy-DEV';"), p: w('p7.html', 'DEV') });
  check_('a development tree is allowed to say DEV', devTree.code === 0);
  const missing = run({ v: path.join(dir, 'nope.json') });
  check_('a version document that is not there is could-not-run, not a pass', missing.code === 3);
  if (failed) { console.log(`SELF-TEST FAILED: ${failed} of ${n}`); process.exit(1); }
  console.log(`SELF-TEST PASS: ${n} cases - DEV refused on a release tree in the label, the cache and the page, allowed on a development tree, and an unreadable document is could-not-run`);
  process.exit(0);
}

const versionFile = opt('version-file');
if (!versionFile) { console.error('FAIL: --version-file is required (or --self-test)'); process.exit(2); }
const r = check({ versionFile, sw: opt('sw'), page: opt('page') });
console.log(r.line);
process.exit(r.code);
