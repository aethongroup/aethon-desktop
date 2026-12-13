#!/usr/bin/env node
/* Is the editor inside the exported file?
 *
 * Why: PRISM's WebM path used to record the editor's preview canvas, so every overlay the preview painted
 * landed inside the file, and a dashed selection box shipped in an export that way. A check that greps the
 * source for a function name is a check on a string: it goes green or red on a comment. This looks at the
 * picture instead - it decodes the file and looks for the mark only the editor draws.
 *
 * The mark, and why it is separable from a caption: the selection box is a DASHED white outline, 8 px on
 * and 6 px off, over hundreds of pixels, on a perfectly straight row. Letters have irregular gaps; a dash
 * pattern repeats at a constant period.
 *
 *   node tools/release/export-clean-check.mjs <video> [--fps 2]
 *
 * Endings, the fleet contract: 0 clean, 1 the editor is in the file, 3 could not measure (no ffmpeg or
 * ffprobe, an undecodable file, no video stream, no frames). A usage refusal is 2 - its own number, and not
 * shared with could-not-measure, because a caller that cannot tell "you called me wrong" from "I could not
 * see" is the defect this contract exists to remove: measured 2026-12-13, this tool used 2 for both.
 */
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
/* ---- the cases --------------------------------------------------------------------------------------
 * A fixture that cannot measure must produce 3, and it must be distinguishable from a real failure's 1.
 * That is the one direction this change could be got wrong in, so it is a case rather than a claim: an
 * undecodable file and a shell with no ffmpeg both have to end 3 while a file carrying the mark ends 1.
 */
if (args.includes('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const { writeFileSync, mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const self = new URL(import.meta.url).pathname;
  const T = mkdtempSync(join(tmpdir(), 'expclean-'));
  let F = 0;
  const ok = (m) => console.log('PASS self-test: ' + m);
  const bad = (m) => { console.log('SELF-TEST FAIL: ' + m); F++; };

  const build = (out, mark) => {
    const W = 640, H = 360, N = 20, frame = Buffer.alloc(W * H * 3);
    for (let p = 0; p < frame.length; p += 3) { frame[p] = 18; frame[p + 1] = 8; frame[p + 2] = 24; }
    const frames = [];
    for (let i = 0; i < N; i++) {
      const f = Buffer.from(frame);
      if (mark) for (const y of [60, 61, 62]) for (let x = 20; x < W - 20; x += 14)
        for (let k = 0; k < 8 && x + k < W - 20; k++) { const o = (y * W + x + k) * 3; f[o] = 255; f[o + 1] = 255; f[o + 2] = 255; }
      frames.push(f);
    }
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H,
      '-r', '10', '-i', '-', '-c:v', 'libvpx', '-b:v', '200k', out], { input: Buffer.concat(frames) });
    return r.status === 0;
  };
  const run = (target, env) => spawnSync(process.execPath, [self, ...(target ? [target] : [])],
    { env: env || process.env, encoding: 'utf8' }).status;

  const clean = join(T, 'clean.webm'), marked = join(T, 'marked.webm'), junk = join(T, 'not-a-video.txt');
  writeFileSync(junk, 'this is not a video\n');
  const built = build(clean, false) && build(marked, true);
  if (!built) {
    // No encoder on this machine: the three cases that do not need one still run, and the two that do say
    // they were not run rather than passing quietly.
    console.log('SKIP self-test: ffmpeg could not encode the fixtures here, so the clean and marked cases were not run');
  }

  let rc = run(null);
  rc === 2 ? ok('a usage refusal is 2, its own number') : bad('usage wanted 2, got ' + rc);
  rc = run(junk);
  rc === 3 ? ok('an undecodable file is 3, not 1') : bad('undecodable wanted 3, got ' + rc);
  rc = run(clean, { ...process.env, PATH: '/nonexistent' });
  rc === 3 ? ok('a shell with no ffmpeg is 3, not 1') : bad('no-ffmpeg wanted 3, got ' + rc);
  if (built) {
    rc = run(clean);
    rc === 0 ? ok('a clean file passes (0)') : bad('clean wanted 0, got ' + rc);
    rc = run(marked);
    rc === 1 ? ok('a file carrying the mark fails (1) and is not 3') : bad('marked wanted 1, got ' + rc);
  }
  rmSync(T, { recursive: true, force: true });
  console.log(F === 0 ? 'PASS self-test: the endings are distinct' : 'FAIL self-test: ' + F + ' case(s)');
  process.exit(F === 0 ? 0 : 1);
}

if (!file) { console.error('usage: export-clean-check.mjs <video> [--fps 2]'); process.exit(2); }
const fps = Number(opt('fps', 2));

const probe = await new Promise((res) => {
  const p = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', file]);
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.on('close', (c) => {
    if (c !== 0) return res(null);
    try { const s = JSON.parse(out).streams[0]; res(s && s.width ? { w: s.width, h: s.height } : null); }
    catch (e) { res(null); }
  });
  p.on('error', () => res(null));
});
if (!probe) { console.error('CANNOT MEASURE [export clean]: no video stream could be read from ' + file + ', so nothing was graded'); process.exit(3); }
const { w, h } = probe;
const frameBytes = w * h * 3;

const isLight = (f, i) => f[i] > 200 && f[i + 1] > 200 && f[i + 2] > 200;

/* A dashed outline: light runs of 2-12 px separated by a steady 10-20 px period. Text strokes produce a
   handful of these; a selection box produces dozens in a row, which is the difference this relies on. */
function dashedRow(f, rowBase) {
  const starts = [], lens = [];
  let x = 0;
  while (x < w) {
    if (isLight(f, rowBase + x * 3)) {
      let run = 0;
      while (x + run < w && isLight(f, rowBase + (x + run) * 3)) run++;
      if (run >= 2 && run <= 12) { starts.push(x); lens.push(run); }
      x += run;
    } else x++;
  }
  if (starts.length < 8) return 0;
  let best = 0, cur = 1;
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i] - starts[i - 1];
    if (gap >= 10 && gap <= 20 && Math.abs(lens[i] - lens[i - 1]) <= 3) { cur++; if (cur > best) best = cur; }
    else cur = 1;
  }
  return best >= 8 ? best : 0;   /* reported, so a near miss is visible in the log */
}

const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${fps}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
let buf = Buffer.alloc(0), frames = 0, dashRows = 0, dashFrame = -1, dashRun = 0;
const done = new Promise((res, rej) => {
  p.stdout.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= frameBytes) {
      const f = buf.subarray(0, frameBytes);
      let hits = 0;
      for (let y = 0; y < h; y++) {
        const n = dashedRow(f, y * w * 3);
        if (n > dashRun) dashRun = n;
        if (n) hits++;
      }
      if (hits && dashFrame < 0) dashFrame = frames;
      dashRows += hits;
      frames++;
      buf = buf.subarray(frameBytes);
    }
  });
  p.on('error', rej);
  p.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg exited ' + c))));
});
await done.catch((e) => { console.error('CANNOT MEASURE [export clean]: ' + e.message + ', so nothing was graded'); process.exit(3); });
if (!frames) { console.error('CANNOT MEASURE [export clean]: no frames decoded from ' + file + ', so nothing was graded'); process.exit(3); }

console.log(`${file}: ${frames} frames decoded at ${fps}/s (${w}x${h}); longest dash run ${dashRun}, rows with a dash pattern ${dashRows}` + (dashFrame >= 0 ? `, first at frame ${dashFrame}` : ''));
if (dashRun >= 25) {   /* letters give short runs (14 measured); the selection box gives 40+ */
  console.error('FAIL [export clean]: a dashed outline is inside the exported file - that is the editor\'s selection box, which means the file was recorded from a surface the editor draws on');
  process.exit(1);
}
console.log('VERDICT PASS [export clean]: nothing the editor draws is in the file');
