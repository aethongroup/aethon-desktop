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
 * Needs ffmpeg and ffprobe on PATH. Exit 0 clean, 1 the editor is in the file, 2 the file could not be read.
 */
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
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
if (!probe) { console.error('FAIL [export clean]: could not read a video stream from ' + file); process.exit(2); }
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
await done.catch((e) => { console.error('FAIL [export clean]: ' + e.message); process.exit(2); });
if (!frames) { console.error('FAIL [export clean]: no frames decoded from ' + file); process.exit(2); }

console.log(`${file}: ${frames} frames decoded at ${fps}/s (${w}x${h}); longest dash run ${dashRun}, rows with a dash pattern ${dashRows}` + (dashFrame >= 0 ? `, first at frame ${dashFrame}` : ''));
if (dashRun >= 25) {   /* letters give short runs (14 measured); the selection box gives 40+ */
  console.error('FAIL [export clean]: a dashed outline is inside the exported file - that is the editor\'s selection box, which means the file was recorded from a surface the editor draws on');
  process.exit(1);
}
console.log('VERDICT PASS [export clean]: nothing the editor draws is in the file');
