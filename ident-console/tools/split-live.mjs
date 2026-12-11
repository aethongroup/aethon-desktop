#!/usr/bin/env node
/* Split the live Worker script back into src/, so build.mjs can rebuild it byte for byte.
 *
 * The rule the lane runs on: src/ is the deployed script split at real top-level boundaries, and
 * build.mjs joins the pieces back in name order with one newline between them. So a split is correct
 * only when joining it reproduces the live bytes exactly - this refuses to write anything unless it can
 * prove that, by rebuilding in memory and comparing the sha256 with the input.
 *
 * usage: node tools/split-live.mjs <live.mjs> <out-dir> [--apply]
 * Exit 0 the split reproduces the input, 1 it does not (nothing written).
 */
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [src, outDir] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const apply = process.argv.includes('--apply');
if (!src || !outDir) { console.error('usage: split-live.mjs <live.mjs> <out-dir> [--apply]'); process.exit(3); }

const live = readFileSync(src, 'utf8');
const lines = live.split('\n');

// A top-level boundary: a line that starts a new declaration at column 0. Anything else stays with the
// piece it belongs to. The split never needs to be pretty - it needs to be reversible.
const BOUNDARY = /^(function\s|async function\s|const\s|let\s|var\s|class\s|\(function|\(\(\)|\(async|!function|export\s|import\s)/;

const starts = [0];
for (let i = 1; i < lines.length; i++) {
  if (BOUNDARY.test(lines[i])) {
    // Never start a piece with a line that closes the previous one.
    if (lines[i - 1].trim() !== '') starts.push(i);
  }
}
const pieces = [];
for (let k = 0; k < starts.length; k++) {
  const from = starts[k];
  const to = k + 1 < starts.length ? starts[k + 1] : lines.length;
  pieces.push(lines.slice(from, to).join('\n'));
}

const rebuilt = pieces.join('\n');
const sha = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
const want = sha(live), got = sha(rebuilt);
console.log('live:    %d bytes, sha256 %s', Buffer.byteLength(live), want);
console.log('rebuilt: %d bytes, sha256 %s', Buffer.byteLength(rebuilt), got);
console.log('pieces:  %d', pieces.length);
if (got !== want) {
  console.error('FAIL: the split does not reproduce the live script; nothing written');
  process.exit(1);
}
if (!apply) { console.log('PASS: the split reproduces the live bytes (dry run, nothing written)'); process.exit(0); }

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith('.mjs')) rmSync(join(outDir, f));
const width = String(pieces.length).length;
pieces.forEach((body, i) => {
  const hint = (body.match(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)/) || body.match(/^(?:const|let|var|class)\s+([A-Za-z0-9_$]+)/) || [null, 'part'])[1];
  const name = String(i + 1).padStart(Math.max(3, width), '0') + '-' + hint.slice(0, 24).replace(/[^A-Za-z0-9_$]/g, '') + '.mjs';
  writeFileSync(join(outDir, name), body);
});
console.log('wrote %d pieces to %s', pieces.length, outDir);
