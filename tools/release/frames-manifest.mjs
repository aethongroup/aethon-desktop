#!/usr/bin/env node
/* ONE LINE PER CAPTURE, IN THE REPOSITORY, SO A PICTURE CAN BE LOOKED UP INSTEAD OF REMEMBERED.
 *
 * Measured 2026-12-26: the provenance of a frame - the release tag, the asset and its sha256, the build id the
 * deployment said it was serving, the width, the frame's own sha256 - was written beside the frame by
 * tools/release/frame-provenance.mjs and then thrown away with the runner. So "which tree were these frames shot
 * from, when, at what width" could only be answered by opening run artifacts one at a time, and an inventory of
 * twenty products could not be built at all. The rule that a picture is of the shipped build was enforced; the
 * record that would let anyone check it later was not kept.
 *
 * This appends one JSON line per capture to a committed manifest. Two rules, both from the owner:
 *
 *   AN EMPTY FIELD IS A FACT, A MISSING FIELD IS A HOLE. A field this run could not fill is written as the
 *   string "unmeasured", never left out - so a later reader can tell "the width was not recorded" from "this
 *   manifest predates widths".
 *
 *   LOSING A FRAME TO A BOOKKEEPING ERROR IS WORSE THAN LOSING A BOOKKEEPING LINE. Nothing here fails a
 *   capture. An unwritable manifest, a missing frame, an unreadable argument: each prints a loud line to
 *   stderr and exits 0, and the capture goes on.
 *
 * Usage:
 *   node tools/release/frames-manifest.mjs --manifest frames-manifest.jsonl --product PRISM \
 *     --tree <sha> --tag prism-web-vcfbb1ee --asset prism-vcfbb1ee-web.zip --asset-sha256 <hex> \
 *     --build-id vcfbb1ee --width 1440 --frame shots/w1440/served-1440.png [--run 51913154277] [--when <iso>]
 *   node tools/release/frames-manifest.mjs --selftest
 *
 * Exit: always 0 except --selftest, which is 0 only when every case holds.
 */
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const UNMEASURED = 'unmeasured';
const FIELDS = ['product', 'tree_sha', 'tag', 'asset', 'asset_sha256', 'build_id', 'width', 'frame_sha256', 'run_id', 'at'];

const args = process.argv.slice(2);
const opt = (name) => {
  // Read from process.argv every time: --selftest drives this module through several argument sets, and a
  // value captured once at import would make every case after the first run against the first case's flags.
  const a = process.argv.slice(2);
  const i = a.indexOf('--' + name);
  return i >= 0 && a[i + 1] !== undefined ? String(a[i + 1]) : '';
};
const say = (msg) => process.stderr.write(msg + '\n');

function frameHash(file) {
  if (!file) return UNMEASURED;
  try {
    if (!existsSync(file)) return UNMEASURED;
    return createHash('sha256').update(readFileSync(file)).digest('hex');
  } catch {
    return UNMEASURED;
  }
}

function build() {
  const frame = opt('frame');
  const row = {
    product: opt('product') || UNMEASURED,
    tree_sha: opt('tree') || UNMEASURED,
    tag: opt('tag') || UNMEASURED,
    asset: opt('asset') || UNMEASURED,
    asset_sha256: opt('asset-sha256') || UNMEASURED,
    build_id: opt('build-id') || UNMEASURED,
    width: opt('width') || UNMEASURED,
    frame_sha256: frameHash(frame),
    run_id: opt('run') || process.env.GITHUB_RUN_ID || UNMEASURED,
    at: opt('when') || new Date().toISOString(),
  };
  if (frame && row.frame_sha256 === UNMEASURED) {
    say(`frames-manifest: the frame at ${frame} could not be read, so its sha256 is written as ${UNMEASURED}`);
  }
  return row;
}

function append() {
  const manifest = opt('manifest');
  const row = build();
  if (!manifest) {
    say('frames-manifest: no --manifest given, so this capture was not recorded - the capture itself is unaffected');
    return 0;
  }
  try {
    appendFileSync(manifest, JSON.stringify(row) + '\n', { encoding: 'utf8' });
    process.stdout.write(`frames-manifest: recorded ${row.product} ${row.tag} width ${row.width} at ${row.at}\n`);
  } catch (e) {
    // Loud, and never fatal: a capture must not die because a line could not be written.
    say(`FAIL: the capture line was not written to ${manifest} (${e.message}) - the capture itself is unaffected, ` +
        `and this frame has no manifest entry`);
  }
  return 0;
}

if (args.includes('--selftest')) {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fm-'));
  let bad = 0;
  const ok = (cond, msg) => { if (!cond) { bad += 1; say('FAIL ' + msg); } else { process.stdout.write('ok   ' + msg + '\n'); } };

  // a full row
  const frame = path.join(dir, 'frame.png');
  fs.writeFileSync(frame, 'not really a png');
  const manifest = path.join(dir, 'frames-manifest.jsonl');
  process.argv = ['node', 'x', '--manifest', manifest, '--product', 'PRISM', '--tree', 'abc123', '--tag', 't-1',
                  '--asset', 'a.zip', '--asset-sha256', 'ff', '--build-id', 'v1', '--width', '1440', '--frame', frame];
  append();
  const line = JSON.parse(fs.readFileSync(manifest, 'utf8').trim());
  ok(Object.keys(line).sort().join(',') === [...FIELDS].sort().join(','), 'a full capture writes every field');
  ok(line.frame_sha256 !== UNMEASURED, 'the frame hash is computed from the file, not typed');
  ok(line.product === 'PRISM' && line.width === '1440', 'the values are the ones passed in');

  // an empty field is written, not left out
  process.argv = ['node', 'x', '--manifest', manifest, '--product', 'LUCID', '--tag', 't-2'];
  append();
  const rows = fs.readFileSync(manifest, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  ok(rows.length === 2, 'the manifest is append-only: the second capture adds a line and leaves the first');
  ok(Object.keys(rows[1]).sort().join(',') === [...FIELDS].sort().join(','), 'a partial capture still writes every field');
  ok(rows[1].width === UNMEASURED && rows[1].build_id === UNMEASURED, 'what the capture could not fill is written as unmeasured');
  ok(rows[0].tag === 't-1', 'the earlier line is unchanged');

  // an unwritable manifest is loud and does not fail the capture
  const locked = path.join(dir, 'locked');
  fs.mkdirSync(locked);
  process.argv = ['node', 'x', '--manifest', locked, '--product', 'X'];
  const rc = append();
  ok(rc === 0, 'an unwritable manifest exits 0, so a bookkeeping error never loses a frame');

  fs.rmSync(dir, { recursive: true, force: true });
  if (bad) { say(`SELFTEST FAIL (${bad} case(s))`); process.exit(1); }
  process.stdout.write('SELFTEST PASS: a full row, an append-only manifest, unmeasured written rather than omitted, and an unwritable manifest that does not fail the capture\n');
  process.exit(0);
}

process.exit(append());
