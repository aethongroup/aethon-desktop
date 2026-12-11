#!/usr/bin/env node
/**
 * Read a launch capture and say what a person would have seen.
 *
 * The opening screen has one job: cover the moment between the window appearing and the page painting.
 * It has one way to be wrong that matters - a blank frame between the two, which is the gap it exists
 * to hide and the thing a bad splash exposes. This reads the frames of one launch and answers three
 * questions in order:
 *
 *   did a splash frame appear at all,
 *   did the page arrive,
 *   and was there a blank frame between them.
 *
 * Frames are classified by their own pixels, not by a log line:
 *   blank  - one flat colour across the frame (the window background and nothing else)
 *   splash - the window background with a small cluster of non-background pixels near the centre, and
 *            nothing else
 *   page   - anything else: text, panels, the app's own content
 *
 * usage: splash-frames.mjs <frames-dir> [--bg '#05070f']
 * exit:  0 a splash was seen, the page arrived, and no blank frame sat between them
 *        1 the capture shows a blank frame between the splash and the page
 *        3 the capture could not be read, or shows no splash at all - COULD-NOT-RUN, not a pass
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function decodePng(buf) {
  if (buf.subarray(0, 8).compare(SIG) !== 0) throw new Error('not a PNG');
  let off = 8, ihdr = null; const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  if (ihdr.depth !== 8 || ihdr.interlace !== 0) throw new Error('unsupported PNG');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.color];
  if (!ch) throw new Error('unsupported colour type ' + ihdr.color);
  const raw = inflateSync(Buffer.concat(idat));
  const { width: w, height: h } = ihdr;
  const stride = w * ch;
  const out = Buffer.alloc(stride * h);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++];
    const row = raw.subarray(p, p + stride); p += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      else if (f !== 0) throw new Error('filter ' + f);
      cur[i] = v & 0xff;
    }
  }
  return { width: w, height: h, ch, px: out };
}

const rgbAt = (img, x, y) => { const i = (y * img.width + x) * img.ch; return [img.px[i], img.px[i + 1], img.px[i + 2]]; };
const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
// How far a pixel has to be from the product's background to count as something drawn on it. This was 18,
// and the product background #05070f is only 15 away from the black of an empty desktop (5,7,15), so a
// window showing its own background and a display showing nothing were the same frame to this reader:
// xwininfo proved the window was mapped at 1280x820 from four seconds (run 48768685244) while the frames
// were still being read as blank. These are lossless PNGs with no compression noise, so the tolerance
// only has to absorb anti-aliasing: 8 separates the background from black and from the desktop, and it
// is written down here so the next person does not have to rediscover why it is not 18.
const TOL = 8;

function classify(img, bg) {
  // Sample a grid: enough to tell flat from busy, cheap enough for a few hundred frames.
  const stepX = Math.max(1, Math.floor(img.width / 120));
  const stepY = Math.max(1, Math.floor(img.height / 80));
  let off = 0, total = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let y = 0; y < img.height; y += stepY) {
    for (let x = 0; x < img.width; x += stepX) {
      total++;
      if (dist(rgbAt(img, x, y), bg) > TOL) {
        off++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  const frac = off / total;
  // The blank floor: less than 0.2% of the sampled grid differs from the product's background, which
  // means nothing is drawn at all. The number is a floor for "nothing", not a description of a page, and
  // it was measured against a fixture page that was one 16px line - 0.13% of the window - so a frame
  // that was really showing the page read as blank and the row could not go green on this renderer
  // (run 48768113577). The fixture now draws a bordered panel covering most of the window, and the floor
  // stays where it is because all it has to separate is nothing from something.
  const BLANK_FLOOR = 0.002;
  if (frac < BLANK_FLOOR) return { kind: 'blank', frac };
  // The display around the window is not the product's background, so a frame is also blank when one
  // colour covers all but a sliver of it: that is an empty desktop, which is what a capture sees
  // before the app maps a window, and calling it "page" would hide a real gap.
  const counts = new Map();
  for (let y = 0; y < img.height; y += stepY) {
    for (let x = 0; x < img.width; x += stepX) {
      const k = rgbAt(img, x, y).join(',');
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  const dominant = Math.max(...counts.values()) / total;
  // "Blank" means no mark either: on a light background the splash is a white window with a small mark
  // on it, and the mark covers about 0.4% of the display, so a dominant-colour rule alone called the
  // splash blank and the run reported that no opening screen appeared (run 48760922632, EON light).
  // The mark's own shape is what separates the two, so it is measured before the frame is called blank.
  const markW = maxX - minX, markH = maxY - minY;
  const hasMark = off > 0 && Number.isFinite(markW);
  const compact = hasMark && markW < img.width * 0.35 && markH < img.height * 0.35 &&
    minX > img.width * 0.15 && maxX < img.width * 0.85 && minY > img.height * 0.15 && maxY < img.height * 0.85;
  if (dominant > 0.995 && !compact) return { kind: 'blank', frac, dominant };
  // A compact centred block on the product's own background is the opening screen. A compact centred
  // block of some OTHER colour is the opening screen drawn wrong - run 48760922632 produced exactly
  // that: a white rectangle on a #05070f product, which the old rule passed because it only asked
  // whether the frame was blank. The background is part of what the row asserts, not decoration.
  if (compact) {
    // A splash is a window with something on it. The bounding box is sampled for distinct colours: one
    // colour means a window that painted its background and no mark, which is what run 48760922632
    // produced - a white rectangle on a #05070f product - and what the old rule passed because it only
    // asked whether the frame was blank.
    // Inside the window: how much of it is the product's own background, and how much is something
    // else. A splash is the background with a mark on it, so both have to be present. The cursor alone
    // is about 0.3% of this window, which is why the mark's floor is 1%.
    let inner = 0, innerBg = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        inner++;
        if (dist(rgbAt(img, x, y), bg) <= 24) innerBg++;
      }
    }
    const bgShare = innerBg / inner, markShare = 1 - bgShare;
    if (bgShare < 0.20) return { kind: 'splash-wrong', frac, dominant, drawnOn: [0, 0, 0], note: 'the window is not on the product background' };
    if (markShare < 0.01) return { kind: 'splash-empty', frac, dominant };
    let domRGB = bg, best = -1;
    for (const [k, v] of counts) { if (v > best) { best = v; domRGB = k.split(',').map(Number); } }
    if (dist(domRGB, bg) > 40) return { kind: 'splash-wrong', frac, dominant, drawnOn: domRGB };
  }
  // A splash: a small mark, and the pixels it touches are a compact block near the middle.
  const w = maxX - minX, h = maxY - minY;
  const centred = minX > img.width * 0.15 && maxX < img.width * 0.85 && minY > img.height * 0.15 && maxY < img.height * 0.85;
  if (frac < 0.12 && centred && w < img.width * 0.7 && h < img.height * 0.7) return { kind: 'splash', frac };
  return { kind: 'page', frac };
}

const args = process.argv.slice(2);
const dir = args[0];
const windowPng = (() => { const i = args.indexOf('--window'); return i >= 0 ? args[i + 1] : ''; })();
const appStartArg = (() => { const i = args.indexOf('--app-start'); return i >= 0 ? Number(args[i + 1]) : 0; })();
const capStartArg = (() => { const i = args.indexOf('--cap-start'); return i >= 0 ? Number(args[i + 1]) : 0; })();
const fpsArg = (() => { const i = args.indexOf('--fps'); return i >= 0 ? Number(args[i + 1]) : 20; })();
const bgArg = (args[args.indexOf('--bg') + 1] || '#05070f');
const bg = [parseInt(bgArg.slice(1, 3), 16), parseInt(bgArg.slice(3, 5), 16), parseInt(bgArg.slice(5, 7), 16)];

if (!dir) { console.error('usage: splash-frames.mjs <frames-dir> [--bg #rrggbb]'); process.exit(3); }

let files;
try {
  files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
} catch (e) {
  console.error(`COULD-NOT-RUN: ${dir} could not be read (${e.message}), so no launch was examined`);
  process.exit(3);
}
if (!files.length) { console.error(`COULD-NOT-RUN: ${dir} holds no frames, so nothing was examined`); process.exit(3); }

const rows = [];
for (const f of files) {
  try { rows.push({ f, ...classify(decodePng(readFileSync(join(dir, f))), bg) }); }
  catch (e) { console.error(`COULD-NOT-RUN: ${f} could not be decoded (${e.message})`); process.exit(3); }
}

// Which frames came before the app existed. A blank frame before the app started is the harness, not
// the product, and the two must never be reported as one thing.
let appStartFrame = -1;
if (appStartArg && capStartArg) {
  appStartFrame = Math.max(0, Math.round(((appStartArg - capStartArg) / 1000) * fpsArg));
  console.log(`app started at frame ~${appStartFrame} of ${rows.length} (${appStartArg - capStartArg}ms into the capture)`);
} else {
  console.log('NOTE: no app-start marker was given, so frames cannot be attributed to before or after the app existed');
}

const seq = rows.map((r) => r.kind[0]).join('');
console.log(`frames: ${rows.length}  sequence: ${seq}`);
const firstSplash = rows.findIndex((r) => r.kind === 'splash');
const firstPage = rows.findIndex((r) => r.kind === 'page');
console.log(`first splash frame: ${firstSplash < 0 ? 'none' : files[firstSplash]}`);
console.log(`first page frame:   ${firstPage < 0 ? 'none' : files[firstPage]}`);

// A frame that shows a window is not a gap, whatever colour the window happens to paint on screen. The
// window's own contents are judged from --window, below; the screen frames are here for one thing only:
// whether the screen ever went empty between the splash and the page.
const isWindowUp = (r) => r.kind === 'splash' || r.kind === 'splash-wrong' || r.kind === 'splash-empty';
// The three states, named separately, because collapsing them is how a crash reads as a slow start.
const from = appStartFrame >= 0 ? appStartFrame : 0;
const firstWindow = rows.findIndex((r, i) => i >= from && isWindowUp(r));
const firstPageFrame = rows.findIndex((r, i) => i >= from && r.kind === 'page');
if (appStartArg && firstPageFrame < 0) {
  console.error('FAIL: the app started and painted nothing - the marker says it was running from frame ~' + appStartFrame + ', and no frame after that shows a page.');
  console.error('  That is not a slow start and not a missing app: the process existed and nothing came of it.');
  process.exit(1);
}
if (!appStartArg && firstPageFrame < 0) {
  console.error('COULD-NOT-RUN: no frame shows a page and no start marker was given, so "the app painted nothing" cannot be told from "the app never started"');
  process.exit(3);
}
if (firstWindow >= 0 && firstPageFrame > firstWindow) {
  const gap = rows.slice(firstWindow + 1, firstPageFrame).filter((r) => r.kind === 'blank');
  if (gap.length) {
    console.error(`FAIL: the screen went empty for ${gap.length} frame(s) between the opening screen and the page: ${gap.map((r) => r.f).join(', ')}`);
    process.exit(1);
  }
}

if (windowPng) {
  let winImg;
  try { winImg = decodePng(readFileSync(windowPng)); }
  catch (e) { console.error(`COULD-NOT-RUN: the window capture ${windowPng} could not be read (${e.message}), so how the opening screen looks was not measured`); process.exit(3); }
  const wr = classify(winImg, bg);
  if (wr.kind === 'splash' || wr.kind === 'page') {
    console.log(`PASS: the opening screen itself is the product's background with a mark on it (window capture ${windowPng})`);
  } else {
    console.error(`FAIL: the opening screen's own window is ${wr.kind === 'blank' ? 'one flat colour' : 'not the product background with a mark'} (window capture ${windowPng}, kind ${wr.kind}${wr.note ? ', ' + wr.note : ''})`);
    process.exit(1);
  }
}

if (firstSplash < 0 && firstWindow < 0) {
  console.error('COULD-NOT-RUN: no frame in this capture shows a window before the page, so whether an opening screen appears was not measured. Either the capture missed it or the shell did not draw it; this row cannot tell which, and it is not a pass.');
  process.exit(3);
}
if (firstPage < 0) {
  console.error('COULD-NOT-RUN: no frame in this capture shows the page, so the handover was never reached');
  process.exit(3);
}
const between = rows.slice(firstSplash + 1, firstPage).filter((r) => r.kind === 'blank');
if (between.length) {
  console.error(`FAIL: ${between.length} blank frame(s) between the opening screen and the page: ${between.map((r) => r.f).join(', ')}`);
  console.error('  That is the gap the opening screen exists to cover, and it was visible.');
  process.exit(1);
}
console.log(`PASS: an opening screen was drawn, the page followed, and no blank frame sat between them (${firstPage - firstSplash} frame(s) from splash to page)`);
process.exit(0);
