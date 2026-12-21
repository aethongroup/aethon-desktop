#!/usr/bin/env node
// Refuse a build whose adaptive foreground is the same as the previous release's, and name which layer changed when it does.
//
// 2026-12-21: the icon fix that shipped in 1.0.45 put the blue gradient ground in and left the foreground cut from the
// store's brown mark, so the home screen still showed the old flat brown mark on a new blue plate. A gate row passed -
// "the launcher icon is not the old app's artwork: 36864 of 36864 pixels differ" - and it was telling the truth about
// the bitmap it read, because the ground underneath had changed. Every check agreed with itself and the picture was
// wrong.
//
// WHY THIS COMPARES THE TREE'S GENERATED LAYERS AND NOT THE PACKAGE'S BYTES. The APK's resource paths are obfuscated
// (res/Bl.png, res/_q.png), so a name cannot say which PNG is the adaptive foreground, and aapt re-encodes the PNGs
// while packaging, so the bytes inside the package are not the bytes the generator wrote. A byte comparison against the
// APK therefore reports "not in the package" for files that are in it - measured on the 1.0.45 APK, all ten of them.
// So the check holds the build's own generated layers to a recorded baseline of the previous release's layers, and the
// outside confirmation stays where it belongs: the gate reads the icon the device actually draws.
//
//   node tools/ci/almahdy-icon-foreground.mjs --res DIR --against-version 1.0.45 [--baseline tools/release/almahdy-icon-baseline.json]
//   node tools/ci/almahdy-icon-foreground.mjs --res DIR --record --version 1.0.46 [--baseline FILE]
//   node tools/ci/almahdy-icon-foreground.mjs --self-test
//
// Exit 0 at least one adaptive layer differs from the baseline, 1 every one of them is identical (the refusal, and it
// names the version it compared against), 3 could not run: no res directory, no layer in it, or no baseline for the
// version it was told to compare against. A missing baseline is could-not-run, never a pass.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const DEFAULT_BASELINE = 'tools/release/almahdy-icon-baseline.json';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function layers(resDir) {
  const out = {};
  for (const d of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!d.isDirectory() || !/^mipmap-/.test(d.name)) continue;
    for (const f of fs.readdirSync(path.join(resDir, d.name))) {
      if (!/^ic_launcher_(foreground|monochrome)\.png$/.test(f)) continue;
      const p = path.join(resDir, d.name, f);
      out[`${d.name}/${f}`] = sha(fs.readFileSync(p));
    }
  }
  return out;
}

function compare({ res, againstVersion, baselineFile }) {
  if (!res || !fs.existsSync(res)) return { code: 3, line: `COULD-NOT-RUN: ${res || '(no --res)'} is not a directory, so no adaptive layer was measured` };
  if (!againstVersion) return { code: 3, line: 'COULD-NOT-RUN: --against-version names no release, so there is nothing to compare against' };
  const now = layers(res);
  const names = Object.keys(now);
  if (!names.length) return { code: 3, line: `COULD-NOT-RUN: ${res} holds no ic_launcher_foreground or ic_launcher_monochrome layer, so the foreground was not measured` };
  let doc;
  try { doc = JSON.parse(fs.readFileSync(baselineFile, 'utf8')); } catch (e) { return { code: 3, line: `COULD-NOT-RUN: ${baselineFile} could not be read (${e.message})` }; }
  const base = doc && doc[againstVersion];
  if (!base) return { code: 3, line: `COULD-NOT-RUN: ${baselineFile} holds no baseline for ${againstVersion}, so "unchanged from ${againstVersion}" cannot be decided` };
  const same = [], moved = [], added = [];
  for (const n of names) {
    if (!(n in base)) { added.push(n); continue; }
    if (base[n] === now[n]) same.push(n); else moved.push(n);
  }
  const gone = Object.keys(base).filter((n) => !(n in now));
  if (!moved.length && !added.length && !gone.length) {
    return { code: 1, line: `FAIL: foreground unchanged from ${againstVersion} - all ${names.length} adaptive layer(s) are byte-identical to that release's:\n  ` + same.join('\n  ') };
  }
  const bits = [];
  if (moved.length) bits.push(`changed: ${moved.join(', ')}`);
  if (added.length) bits.push(`new: ${added.join(', ')}`);
  if (gone.length) bits.push(`dropped: ${gone.join(', ')}`);
  return { code: 0, line: `PASS: the adaptive foreground differs from ${againstVersion} - ${bits.join('; ')}\n  unchanged: ${same.length ? same.join(', ') : 'none'}` };
}

if (argv.includes('--self-test')) {
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iconfg-'));
  const mkRes = (name, bodies) => {
    const r = path.join(dir, name);
    for (const [p, body] of Object.entries(bodies)) {
      fs.mkdirSync(path.dirname(path.join(r, p)), { recursive: true });
      fs.writeFileSync(path.join(r, p), body);
    }
    return r;
  };
  const F = 'mipmap-xxxhdpi/ic_launcher_foreground.png';
  const M = 'mipmap-xxxhdpi/ic_launcher_monochrome.png';
  const H = 'mipmap-hdpi/ic_launcher_foreground.png';
  const brown = mkRes('brown', { [F]: 'brown-fg', [M]: 'brown-mono', [H]: 'brown-hdpi' });
  const white = mkRes('white', { [F]: 'white-fg', [M]: 'white-mono', [H]: 'brown-hdpi' });
  const same = mkRes('same', { [F]: 'brown-fg', [M]: 'brown-mono', [H]: 'brown-hdpi' });
  const baseFile = path.join(dir, 'baseline.json');
  const doc = { '1.0.45': layers(brown) };
  fs.writeFileSync(baseFile, JSON.stringify(doc, null, 2));
  let n = 0, failed = 0;
  const check_ = (name, cond) => { n += 1; if (cond) console.log(`ok   ${name}`); else { failed += 1; console.log(`FAIL ${name}`); } };
  const r1 = compare({ res: same, againstVersion: '1.0.45', baselineFile: baseFile });
  check_('a foreground identical to the baseline is refused, naming the version', r1.code === 1 && /foreground unchanged from 1\.0\.45/.test(r1.line));
  const r2 = compare({ res: white, againstVersion: '1.0.45', baselineFile: baseFile });
  check_('a changed layer passes and is named, and the untouched density is listed as unchanged', r2.code === 0 && r2.line.includes(F) && r2.line.includes(M) && /unchanged: mipmap-hdpi/.test(r2.line));
  const r3 = compare({ res: white, againstVersion: '1.0.99', baselineFile: baseFile });
  check_('no baseline for the named version is could-not-run, not a pass', r3.code === 3 && /no baseline for 1\.0\.99/.test(r3.line));
  const r4 = compare({ res: path.join(dir, 'nope'), againstVersion: '1.0.45', baselineFile: baseFile });
  check_('a res directory that is not there is could-not-run', r4.code === 3);
  const emptyRes = mkRes('empty', { 'mipmap-xxxhdpi/ic_launcher.png': 'tile' });
  const r5 = compare({ res: emptyRes, againstVersion: '1.0.45', baselineFile: baseFile });
  check_('a tree with no adaptive layer is could-not-run', r5.code === 3 && /holds no ic_launcher_foreground/.test(r5.line));
  if (failed) { console.log(`SELF-TEST FAILED: ${failed} of ${n}`); process.exit(1); }
  console.log(`SELF-TEST PASS: ${n} cases - identical refused with the version named, a changed layer passes and is named, and three could-not-run cases`);
  process.exit(0);
}

const baselineFile = opt('baseline', DEFAULT_BASELINE);
const res = opt('res');
if (!res) { console.error('FAIL: --res is required (or --self-test)'); process.exit(2); }
if (argv.includes('--record')) {
  const v = opt('version');
  if (!v) { console.error('FAIL: --record needs --version'); process.exit(2); }
  let doc = {};
  try { doc = JSON.parse(fs.readFileSync(baselineFile, 'utf8')); } catch (e) {}
  doc[v] = layers(res);
  fs.writeFileSync(baselineFile, JSON.stringify(doc, null, 2) + '\n');
  console.log(`recorded ${Object.keys(doc[v]).length} adaptive layer(s) for ${v} in ${baselineFile}`);
  process.exit(0);
}
const r = compare({ res, againstVersion: opt('against-version'), baselineFile });
console.log(r.line);
process.exit(r.code);
