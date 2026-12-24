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

const BLANK_FLOOR = 0.002;

function classify(img, bg) {
  // Measure the window, not the screen. Comparing every pixel to the product's background works only
  // while the display around the window happens to be a different colour AND far enough away from it:
  // #05070f is fifteen from black, so with a tolerance of 18 the empty desktop counted as the product's
  // own surface and the window's edge disappeared. The self-test caught the other half of the same bug -
  // with the tolerance tightened, the black desktop became "content" and the opening screen's bounding
  // box covered the whole display, so it was never compact and never recognised as a splash.
  //
  // So: find the desktop (the flat colour that covers most of the frame and is not the product's), take
  // what is left as the window, and judge the window by its own size and its own contents.
  const stepX = Math.max(1, Math.floor(img.width / 120));
  const stepY = Math.max(1, Math.floor(img.height / 80));
  const samples = [];
  for (let y = 0; y < img.height; y += stepY) {
    for (let x = 0; x < img.width; x += stepX) samples.push({ x, y, c: rgbAt(img, x, y) });
  }
  const total = samples.length;
  const counts = new Map();
  for (const s of samples) { const k = s.c.join(','); counts.set(k, (counts.get(k) || 0) + 1); }
  const [domKey, domCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const dominant = domCount / total;
  const domColour = domKey.split(',').map(Number);
  const domIsBg = dist(domColour, bg) <= TOL;
  // Is the product's own surface anywhere in this frame at all?
  const bgSamples = samples.filter((s) => dist(s.c, bg) <= TOL).length;
  const bgPresent = bgSamples / total >= BLANK_FLOOR;
  // The desktop is only a desktop when it is the majority, it is not the product's own surface, and the
  // product's surface is somewhere else in the frame. Without that last condition a window drawn in the
  // wrong colour - the white rectangle on a dark product that cost three runs - is taken as the desktop
  // itself, and everything around it is then read as a page (run 48766962465, LUCID light, frame 43: a
  // #f6f5f4 window on a #f4efe8 product was reported as the page arriving).
  // An empty X display is black, and black is not a window: it is the absence of one.
  const domIsDark = domColour.every((v) => v < 24);
  const desktop = (!domIsBg && dominant > 0.5 && (bgPresent || domIsDark)) ? domColour : null;
  if (!domIsBg && dominant > 0.5 && !bgPresent && !domIsDark) {
    // A flat window in a colour that is neither the product's background nor a desktop with the product
    // in it: the window is drawn wrong, and saying so is the whole point of the row.
    return { kind: 'splash-wrong', frac: dominant, dominant, innerColour: domColour };
  }

  // Without a desktop the whole frame is the window, so what counts as drawn is whatever differs from
  // the window's own flat colour - otherwise a window showing nothing but its background would measure
  // as a full-screen window and be reported as a page.
  const content = samples.filter((s) => (desktop ? dist(s.c, desktop) > TOL : dist(s.c, domColour) > TOL));
  const frac = content.length / total;
  if (!content.length) return { kind: 'blank', frac, dominant };
  if (!desktop) {
    if (frac < BLANK_FLOOR) return { kind: 'blank', frac, dominant };
    // A window that fills the frame: the page if its own surface is the product's background, and a
    // window drawn in the wrong colour if it is not.
    return { kind: domIsBg ? 'page' : 'splash-wrong', frac, dominant, innerColour: domColour };
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of content) {
    if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y;
  }
  const w = maxX - minX + stepX, h = maxY - minY + stepY;
  const screenShare = (w * h) / (img.width * img.height);

  // What is inside the window, measured against the window's own dominant colour.
  const inner = new Map();
  for (const s of content) { const k = s.c.join(','); inner.set(k, (inner.get(k) || 0) + 1); }
  const [innerKey, innerCount] = [...inner.entries()].sort((a, b) => b[1] - a[1])[0];
  const innerColour = innerKey.split(',').map(Number);
  const innerIsBg = dist(innerColour, bg) <= TOL;
  const markShare = 1 - (innerCount / content.length);

  // A window that fills most of the display is the product's own window. Anything drawn inside it is the
  // page; a window with nothing drawn inside is a window that has not painted.
  if (w > img.width * 0.5 && h > img.height * 0.5) {
    if (frac < BLANK_FLOOR) return { kind: 'blank', frac, dominant };
    return { kind: 'page', frac, dominant };
  }
  // A smaller box on the display is the opening screen - or a window that failed to draw its mark.
  if (screenShare > 0.01) {
    if (!innerIsBg) return { kind: 'splash-wrong', frac, dominant, innerColour };
    if (markShare * frac < 0.0005) return { kind: 'splash-empty', frac, dominant };
    return { kind: 'splash', frac, dominant };
  }
  return { kind: 'blank', frac, dominant };
}

const args = process.argv.slice(2);
const dir = args[0];
const windowPng = (() => { const i = args.indexOf('--window'); return i >= 0 ? args[i + 1] : ''; })();
const appStartArg = (() => { const i = args.indexOf('--app-start'); return i >= 0 ? Number(args[i + 1]) : 0; })();
const capStartArg = (() => { const i = args.indexOf('--cap-start'); return i >= 0 ? Number(args[i + 1]) : 0; })();
const fpsArg = (() => { const i = args.indexOf('--fps'); return i >= 0 ? Number(args[i + 1]) : 20; })();
// The background to measure against, and the reason this is not a one-liner. It was:
//   const bgArg = (args[args.indexOf('--bg') + 1] || '#05070f');
// which reads args[0] when --bg is absent, because indexOf answers -1 and -1 + 1 is 0. So
// `--self-test` with no arguments - the way any runner calls a script - measured every frame against
// "--self-test" parsed as a colour: bg came out [NaN, 14, 15]. A NaN channel makes every comparison
// false, so the product's own background stopped being recognised, and the self-test's opening-screen
// case came back splash-wrong while the reader itself was correct. The workflow that runs this always
// passed --bg, so the self-test passed there and the default path was never exercised. A value that is
// not a colour must not become NaN and then classify everything: it is a could-not-run.
const BG_DEFAULT = '#05070f';
const bgFlag = args.indexOf('--bg');
const bgArg = bgFlag >= 0 ? args[bgFlag + 1] : '';
if (bgFlag >= 0 && !bgArg) {
  console.error('COULD-NOT-RUN: --bg was given with no value, so which background to measure against is unknown and no frame was classified');
  process.exit(3);
}
const bgHex = bgArg || BG_DEFAULT;
if (!/^#[0-9a-fA-F]{6}$/.test(bgHex)) {
  console.error(`COULD-NOT-RUN: --bg was given as ${JSON.stringify(bgHex)}, which is not a #rrggbb colour, so no frame was classified`);
  process.exit(3);
}
const bg = [parseInt(bgHex.slice(1, 3), 16), parseInt(bgHex.slice(3, 5), 16), parseInt(bgHex.slice(5, 7), 16)];

// A reader that cannot separate the states it exists to separate is worse than no reader, because it
// reports one of them with confidence. This was learned twice in one afternoon: the blank floor called a
// page blank, and a tolerance of 18 called the product background (#05070f, fifteen away from black)
// identical to an empty display. So before any capture is read, the reader is shown frames whose right
// answer is known - including the two that were confused - and it has to get every one of them right,
// with the numbers printed. If a tolerance ever stops separating black from the product background, this
// fails here instead of in a run.
if (args.includes('--self-test')) {
  const W = 1280, H = 900;
  const frame = (paint) => {
    const px = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) paint(x, y, (o, r, g, b) => { px[o] = r; px[o + 1] = g; px[o + 2] = b; }, (y * W + x) * 3);
    return { width: W, height: H, ch: 3, px };
  };
  const fill = (c) => frame((x, y, put, o) => put(o, c[0], c[1], c[2]));
  const rect = (c, x0, y0, x1, y1) => (x, y, put, o) => {
    const on = x >= x0 && x < x1 && y >= y0 && y < y1;
    const base = on ? c : [0, 0, 0];
    put(o, base[0], base[1], base[2]);
  };
  const cases = [
    // The two states that were confused: an empty display and a window showing the product's own
    // background. They must never come out the same.
    { name: 'empty display (pure black)', img: fill([0, 0, 0]), want: 'blank' },
    { name: 'product background, nothing drawn', img: fill(bg), want: 'blank' },
    // The page as the fixture draws it now: a bordered panel over most of the window. It has to read as
    // a page and it has to sit above the blank floor, or the fixture is a fixture that cannot be seen.
    { name: 'fixture page (bordered panel)', want: 'page', aboveFloor: true,
      img: frame((x, y, put, o) => {
        const inPanel = x >= W * 0.10 && x < W * 0.90 && y >= H * 0.16 && y < H * 0.84;
        const onBorder = inPanel && (x < W * 0.10 + 3 || x >= W * 0.90 - 3 || y < H * 0.16 + 3 || y >= H * 0.84 - 3);
        const c = onBorder ? [238, 242, 255] : bg;
        put(o, c[0], c[1], c[2]);
      }) },
    // A window drawn in the wrong colour: the white rectangle on a dark product that cost three runs.
    // It must never come back as a page.
    { name: 'window drawn in the wrong colour', want: 'splash-wrong',
      img: frame((x, y, put, o) => {
        const inWin = x >= 0 && x < W && y >= 40 && y < 40 + 820;
        const c = inWin ? [246, 245, 244] : [0, 0, 0];
        put(o, c[0], c[1], c[2]);
      }) },
    // The splash on an empty display: a 360x240 window of the product's background with the mark on it,
    // centred. This is the frame the row is named after.
    { name: 'opening screen (mark on a 360x240 window)', want: 'splash',
      img: frame((x, y, put, o) => {
        const wx = (W - 360) / 2, wy = (H - 240) / 2;
        const inWin = x >= wx && x < wx + 360 && y >= wy && y < wy + 240;
        const inMark = x >= wx + 144 && x < wx + 216 && y >= wy + 84 && y < wy + 156;
        const c = inMark ? [238, 242, 255] : (inWin ? bg : [0, 0, 0]);
        put(o, c[0], c[1], c[2]);
      }) }
  ];
  let bad = 0;
  // The background is printed because it is the input every case is judged against: on 2026-12-13 this
  // line said #05070f while the parse above had produced NaN, and the case that failed was blamed on the
  // reader rather than on the colour it was handed.
  const bgIsColour = bg.length === 3 && bg.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);
  if (!bgIsColour) {
    console.error(`SELF-TEST FAIL: the background these cases are judged against is ${JSON.stringify(bg)}, which is not a colour - so every case below is measuring against nothing`);
    process.exit(1);
  }
  console.log(`self-test: can this reader tell the states apart? (background ${bgHex} = ${bg.join(',')})`);
  for (const c of cases) {
    const got = classify(c.img, bg);
    const okKind = got.kind === c.want;
    const okFloor = !c.aboveFloor || got.frac > BLANK_FLOOR;
    const ok = okKind && okFloor;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${c.name}: got ${got.kind}, wanted ${c.want}` +
      ` (off-background ${(got.frac * 100).toFixed(3)}%, blank floor ${(BLANK_FLOOR * 100).toFixed(3)}%` +
      `${got.dominant !== undefined ? ', dominant ' + (got.dominant * 100).toFixed(1) + '%' : ''}` +
      `${c.aboveFloor ? ', must be above the floor' : ''})`);
  }
  if (bad) { console.error(`self-test: ${bad} of ${cases.length} cases wrong - this reader cannot be trusted with a capture`); process.exit(1); }
  console.log(`self-test: all ${cases.length} cases right`);
  process.exit(0);
}

if (!dir) { console.error('usage: splash-frames.mjs <frames-dir> [--bg #rrggbb] [--self-test]'); process.exit(3); }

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
console.log(`first splash frame: ${firstSplash < 0 ? 'none (no frame classified exactly splash)' : files[firstSplash]}`);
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

/* THE COUNT STARTS AT THE WINDOW, NOT AT FRAME ZERO.
 *
 * Measured 2026-12-25 on run 51675451893, EON dark: this block counted from `firstSplash`, which is a
 * strict kind === 'splash' match. That capture's opening screen classified as splash-wrong, so
 * firstSplash was -1, slice(0, firstPage) began at the first frame of the capture, and 117 blank frames
 * were reported as "between the opening screen and the page" - while 89 of them came before the app
 * process existed at all. The app's own start marker put it at frame ~89, 1484ms into the capture, and
 * the log printed that number three lines above the count that ignored it.
 *
 * A number that charges a product for the runner's launch time is worse than no number: it sends
 * someone to fix a splash that is doing its job. So the frames before the app existed are printed as
 * the harness's own time, and the gap is counted from the first frame that shows a window - the same
 * window-aware rule the check above already uses, so the file has one question and not two. */
if (firstWindow < 0 && firstPage < 0) {
  console.error('COULD-NOT-RUN: no frame in this capture shows a window before the page, so whether an opening screen appears was not measured. Either the capture missed it or the shell did not draw it; this row cannot tell which, and it is not a pass.');
  process.exit(3);
}
if (firstPageFrame < 0) {
  console.error('COULD-NOT-RUN: no frame in this capture shows the page, so the handover was never reached');
  process.exit(3);
}
const preLaunch = rows.slice(0, from).filter((r) => r.kind === 'blank').length;
if (preLaunch) {
  console.log(`harness time: ${preLaunch} blank frame(s) before the app process existed (${appStartArg - capStartArg}ms of launch, not the product's)`);
}
/* THE APP'S OWN TIME BEFORE IT DREW ANYTHING, named separately from the harness's. This is the number
   to hold a product to: frames from the start marker to the first frame that shows a window. */
if (appStartArg && firstWindow >= 0) {
  const startToWindow = firstWindow - from;
  console.log(`app start to opening screen: ${startToWindow} frame(s) (~${Math.round((startToWindow / fpsArg) * 1000)}ms) - the app's own time before it drew anything`);
}
const gapFrom = firstWindow >= 0 ? firstWindow : from;
const between = rows.slice(gapFrom + 1, firstPageFrame).filter((r) => r.kind === 'blank');
if (between.length) {
  console.error(`FAIL: ${between.length} blank frame(s) between the opening screen and the page: ${between.map((r) => r.f).join(', ')}`);
  console.error('  That is the gap the opening screen exists to cover, and it was visible.');
  process.exit(1);
}
console.log(`PASS: an opening screen was drawn, the page followed, and no blank frame sat between them (${firstPageFrame - gapFrom} frame(s) from window to page)`);
process.exit(0);
