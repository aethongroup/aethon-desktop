#!/usr/bin/env node
/* frame-provenance.mjs - a picture we send is a picture of the artefact that was published.
 *
 * The rule (owner, 2026-12-19): "these pictures are of the shipped build". Nothing enforced it. The estate has
 * seven capture harnesses and every one of them produces a frame with no release in its provenance, so a frame
 * from a preview tree and a frame from the shipped build are indistinguishable a week later. Audit row 25b.
 *
 * So a frame carries its provenance in two places: the file name and a sidecar beside it. The sidecar names the
 * release tag, the asset, the sha256 of that asset, the BUILD ID THE DEPLOYMENT SAID IT WAS SERVING (read by
 * served-build-id.mjs, never typed in by the caller), the width, and the sha256 of the frame itself. A delivery
 * step calls --check and refuses a directory where any frame is missing its sidecar, where the sidecar names a
 * different asset than the bytes on disk, or where the frame's own hash is not the one recorded - so a picture
 * cannot be swapped after the fact either.
 *
 * Usage:
 *   frame-provenance.mjs --write --dir shots --tag ident-v2.2.77 --asset IDENT-Setup-2.2.77.exe \
 *     --asset-sha256 <hex> --build-id v70e850a27fdf --width 1440 --asset-file /tmp/artefact.exe
 *   frame-provenance.mjs --check --dir shots [--asset-file /tmp/artefact.exe] [--build-id <id>]
 *   frame-provenance.mjs --selftest
 *
 * Exit: 0 everything named and consistent, 1 a frame is unattributed or disagrees, 3 nothing to check.
 */
import { readFileSync, writeFileSync, readdirSync, renameSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, extname, basename } from 'node:path';
import { tmpdir } from 'node:os';

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function frames(dir) {
  return readdirSync(dir).filter((f) => IMAGE.has(extname(f).toLowerCase())).sort();
}

function write(dir, meta, assetFile) {
  const out = [];
  if (assetFile) meta.asset_sha256_measured = sha256(readFileSync(assetFile));
  for (const f of frames(dir)) {
    const stem = basename(f, extname(f));
    const want = `${meta.tag}_${meta.asset}_b${meta.build_id}_${meta.width}_${stem}${extname(f)}`;
    const to = join(dir, want);
    if (to !== join(dir, f)) renameSync(join(dir, f), to);
    const sidecar = {
      ...meta,
      frame: want,
      frame_sha256: sha256(readFileSync(to)),
      recorded_at: new Date().toISOString(),
    };
    writeFileSync(join(dir, want + '.provenance.json'), JSON.stringify(sidecar, null, 2) + '\n');
    out.push(want);
  }
  return out;
}

function check(dir, assetFile, wantBuild) {
  const fs_ = frames(dir);
  if (!fs_.length) return { code: 3, problems: ['no frames in ' + dir], frames: 0 };
  const problems = [];
  const measured = assetFile ? sha256(readFileSync(assetFile)) : null;
  for (const f of fs_) {
    const side = join(dir, f + '.provenance.json');
    if (!existsSync(side)) { problems.push(`${f}: no sidecar, so nothing says which release this picture is of`); continue; }
    let meta;
    try { meta = JSON.parse(readFileSync(side, 'utf8')); } catch { problems.push(`${f}: the sidecar is not JSON`); continue; }
    for (const k of ['tag', 'asset', 'asset_sha256', 'build_id', 'width', 'frame_sha256']) {
      if (!meta[k]) problems.push(`${f}: the sidecar names no ${k}`);
    }
    if (wantBuild && meta.build_id && meta.build_id !== wantBuild) problems.push(`${f}: the sidecar names build ${meta.build_id} and the deployment serves ${wantBuild}`);
    if (meta.frame !== f) problems.push(`${f}: the sidecar describes ${meta.frame || '(nothing)'}`);
    const now = sha256(readFileSync(join(dir, f)));
    if (meta.frame_sha256 && meta.frame_sha256 !== now) problems.push(`${f}: the picture is ${now.slice(0, 12)} and the sidecar recorded ${String(meta.frame_sha256).slice(0, 12)} - it was changed after it was attributed`);
    if (measured && meta.asset_sha256 && meta.asset_sha256 !== measured) problems.push(`${f}: the sidecar names asset sha256 ${String(meta.asset_sha256).slice(0, 12)} and the artefact here is ${measured.slice(0, 12)}`);
  }
  return { code: problems.length ? 1 : 0, problems, frames: fs_.length };
}

function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const dir = mkdtempSync(join(tmpdir(), 'fp-'));
  try {
    const asset = join(dir, 'artefact.bin');
    writeFileSync(asset, 'the published bytes');
    writeFileSync(join(dir, 'shot-1440.png'), 'pixels-at-1440');
    writeFileSync(join(dir, 'shot-390.png'), 'pixels-at-390');
    const meta = { tag: 'ident-v2.2.77', asset: 'IDENT-Setup-2.2.77.exe', asset_sha256: sha256(readFileSync(asset)), build_id: 'v70e850a27fdf', width: 1440 };
    const wrote = write(dir, meta, asset);
    want(wrote.length === 2, 'both frames are attributed');
    want(wrote.every((f) => f.includes('ident-v2.2.77') && f.includes('IDENT-Setup-2.2.77.exe')), 'the tag and the asset are in the file name');
    want(wrote.every((f) => f.includes('b v70e850a27fdf'.replace(' ', ''))), 'the build id the deployment served is in the file name');
    want(check(dir, asset, 'v70e850a27fdf').code === 0, 'a set attributed to the build the deployment serves passes');
    want(check(dir, asset, 'vSOMETHINGELSE').code === 1, 'a set attributed to another build than the one served is refused');
    want(check(dir, asset).code === 0, 'a complete set passes');

    writeFileSync(join(dir, 'loose.png'), 'a picture with no provenance');
    const r1 = check(dir, asset);
    want(r1.code === 1 && r1.problems.some((p) => p.includes('no sidecar')), 'a frame with no sidecar is refused, by name');

    const other = join(dir, 'other.bin'); writeFileSync(other, 'some other bytes');
    const r2 = check(dir, other);
    want(r2.code === 1 && r2.problems.some((p) => p.includes('asset sha256')), 'a sidecar naming a different sha than the bytes is refused');

    const target = join(dir, wrote[0]);
    writeFileSync(target, 'pixels that were swapped afterwards');
    const r3 = check(dir, asset);
    want(r3.code === 1 && r3.problems.some((p) => p.includes('changed after it was attributed')), 'a picture changed after attribution is refused');

    const empty = mkdtempSync(join(tmpdir(), 'fp-empty-'));
    want(check(empty, null).code === 3, 'a directory with no frames is could-not-run, not a pass');
    rmSync(empty, { recursive: true, force: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing the network`);
  return 0;
}

if (has('selftest')) process.exit(selftest());
const dir = arg('dir');
if (!dir) { console.error('usage: frame-provenance.mjs --write|--check --dir <shots> [--tag --asset --asset-sha256 --build-id --width --asset-file] | --selftest'); process.exit(2); }
if (has('write')) {
  const meta = { tag: arg('tag'), asset: arg('asset'), asset_sha256: arg('asset-sha256'), build_id: arg('build-id'), width: arg('width') };
  if (!meta.tag || !meta.asset || !meta.asset_sha256 || !meta.build_id || !meta.width) { console.error('FAIL: --write needs --tag, --asset, --asset-sha256, --build-id and --width - a picture with no build id cannot say which deployment it is of'); process.exit(1); }
  for (const f of write(dir, meta, arg('asset-file'))) console.log('attributed ' + f);
  process.exit(0);
}
const r = check(dir, arg('asset-file'), arg('build-id'));
for (const p of r.problems) console.log('FAIL: ' + p);
if (r.code === 0) console.log(`PASS: ${r.frames} frame(s), each naming its release, its asset, the build the deployment serves and its own hash`);
if (r.code === 3) console.log('COULD-NOT-RUN: ' + r.problems.join('; '));
process.exit(r.code);
