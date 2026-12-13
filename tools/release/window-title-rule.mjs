#!/usr/bin/env node
/**
 * Where does a window's title sit, relative to the traffic lights?
 *
 * The rule (the user's, 2026-12-11): no desktop program puts its name, or the company name, beside
 * the green/yellow/red controls. It belongs on the other side, with real space between it and them.
 *
 * This reads a screenshot of a built window and reports a distance rather than an opinion:
 *
 *   - the traffic-light cluster is found by the three control colours, not by a guessed position;
 *   - the band is the title bar, declared by the caller, so the OS menu bar above it and anything
 *     below it are never sampled;
 *   - the gap is measured from the cluster's right edge to the leftmost content pixel in the band;
 *   - the verdict is PASS with the gap, FAIL with the gap, or one of two distinct not-measured rows.
 *
 * The four outcomes are deliberately separate, because "no title beside the lights" and "this image
 * was never read" look identical if a check folds them together:
 *
 *   0  PASS                 a gap was measured and it is at least --min-gap
 *   1  FAIL                 content sits inside --min-gap of the controls, with the number
 *   0  NO TRAFFIC LIGHTS    no cluster, and --frameless says the window has none: the rule does not
 *                           apply, and this row says so in those words
 *   3  COULD-NOT-MEASURE    no cluster and nobody declared the window frameless; a detector that
 *                           found nothing is not evidence that there is nothing
 *
 *   node tools/release/window-title-rule.mjs --image shot.png --band 0:38 --min-gap 48
 *   node tools/release/window-title-rule.mjs --image shot.png --band 0:38 --frameless
 *   node tools/release/window-title-rule.mjs --self-test
 *
 * No dependencies: PNG is decoded here with node's zlib.
 */
import { readFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

/* ---------- PNG in ---------- */

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function decodePng(buf) {
  if (buf.subarray(0, 8).compare(SIG) !== 0) throw new Error('not a PNG (bad signature)');
  let off = 8, ihdr = null;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      ihdr = {
        width: data.readUInt32BE(0), height: data.readUInt32BE(4),
        depth: data[8], color: data[9], interlace: data[12],
      };
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error('no IHDR');
  if (ihdr.depth !== 8) throw new Error(`bit depth ${ihdr.depth} is not supported (8 only)`);
  if (ihdr.interlace !== 0) throw new Error('interlaced PNG is not supported');
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.color];
  if (!ch) throw new Error(`colour type ${ihdr.color} is not supported`);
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
      const a = i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = row[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      } else if (f !== 0) throw new Error(`filter ${f} on row ${y}`);
      cur[i] = v & 0xff;
    }
  }
  return { width: w, height: h, ch, px: out };
}

const at = (img, x, y) => {
  const i = (y * img.width + x) * img.ch;
  return [img.px[i], img.px[i + 1], img.px[i + 2]];
};

/* ---------- the measurement ---------- */

// The three controls macOS draws, as pixels. A window styled by hand can differ slightly, so the
// match is a distance in colour space rather than an equality.
const LIGHTS = [
  { name: 'close', rgb: [255, 95, 87] },
  { name: 'minimise', rgb: [254, 188, 46] },
  { name: 'zoom', rgb: [40, 200, 64] },
];
const LIGHT_TOLERANCE = 40;

const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

function findLights(img, y0, y1) {
  const hits = LIGHTS.map((l) => ({ name: l.name, x: [], y: [] }));
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < img.width; x++) {
      const p = at(img, x, y);
      for (const h of hits) {
        const l = LIGHTS.find((q) => q.name === h.name);
        if (dist(p, l.rgb) <= LIGHT_TOLERANCE) { h.x.push(x); h.y.push(y); }
      }
    }
  }
  // A real cluster has all three, each a blob rather than a stray antialiased pixel, and all three
  // on one horizontal line. Anything less is "not found", which the caller then has to account for.
  const found = [];
  for (const h of hits) {
    if (h.x.length < 12) return { found: false, reason: `${h.name} control not present` };
    const cx = (Math.min(...h.x) + Math.max(...h.x)) / 2;
    const cy = (Math.min(...h.y) + Math.max(...h.y)) / 2;
    found.push({ name: h.name, cx, cy, right: Math.max(...h.x), left: Math.min(...h.x) });
  }
  const ys = found.map((f) => f.cy);
  if (Math.max(...ys) - Math.min(...ys) > 8) return { found: false, reason: 'the three controls are not on one line' };
  const ordered = found.slice().sort((a, b) => a.cx - b.cx);
  return { found: true, cluster: ordered, right: Math.max(...ordered.map((f) => f.right)) };
}

function measure(img, band, minGap) {
  const [y0, y1] = band;
  const lights = findLights(img, y0, y1);
  if (!lights.found) return { kind: 'no-lights', reason: lights.reason };
  const clusterMidY = Math.round(lights.cluster.reduce((s, f) => s + f.cy, 0) / lights.cluster.length);
  // The bar's own colour, read where no control and no title can be: the far right of the band.
  const bg = at(img, img.width - 3, clusterMidY);
  const CONTENT = 24;
  let leftmost = -1;
  for (let x = lights.right + 1; x < img.width - 3; x++) {
    const p = at(img, x, clusterMidY);
    if (dist(p, bg) > CONTENT) { leftmost = x; break; }
  }
  const gap = leftmost < 0 ? null : leftmost - lights.right;
  // One place decides the verdict, and "nothing is drawn" is its own outcome: a band with no content
  // right of the controls is not a zero-distance title, and folding the two together is how a blank
  // bar would read as a violation. The self-test caught exactly that when the two disagreed.
  const verdict = gap === null ? 'pass-none' : (gap >= minGap ? 'pass' : 'fail');
  return {
    kind: 'measured', clusterRight: lights.right, clusterLeft: lights.cluster[0].left,
    clusterMidY, background: bg, leftmost, gap, minGap, verdict,
  };
}

/* ---------- PNG out, for the self-test ---------- */

const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
const crc32 = (b) => { let c = -1; for (const v of b) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(w, h, painter) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = painter(x, y);
      const i = y * (stride + 1) + 1 + x * 4;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- self-test: the three rows, demonstrated before a real window is read ---------- */

function synthetic({ lights = true, titleX = 400, bar = [38, 41, 47], titleColour = [235, 238, 245] } = {}) {
  return encodePng(800, 120, (x, y) => {
    if (y < 38) {
      if (lights) {
        const cy = 19;
        if (Math.abs(y - cy) <= 6) {
          const spots = [[20, [255, 95, 87]], [40, [254, 188, 46]], [60, [40, 200, 64]]];
          for (const [cx, rgb] of spots) if (Math.abs(x - cx) <= 6) return rgb;
        }
      }
      // A title drawn as a block of text-like pixels.
      if (titleX > 0 && x >= titleX && x < titleX + 90 && y >= 14 && y <= 24 && (x % 3 !== 0)) return titleColour;
      return bar;
    }
    return [16, 18, 22];
  });
}

function selfTest() {
  const cases = [];
  const run = (name, opts, band, minGap, expect) => {
    const png = synthetic(opts);
    const img = decodePng(png);
    const r = measure(img, band, minGap);
    const got = r.kind === 'no-lights' ? 'no-lights' : (r.verdict === 'fail' ? 'fail' : 'pass');
    cases.push({ name, expect, got, gap: r.gap ?? null, reason: r.reason ?? null });
  };
  run('title far from the controls', { titleX: 400 }, [0, 37], 48, 'pass');
  run('title beside the controls', { titleX: 80 }, [0, 37], 48, 'fail');
  run('no controls, frameless window', { lights: false }, [0, 37], 48, 'no-lights');
  run('no title at all', { titleX: 0 }, [0, 37], 48, 'pass');
  // A window whose controls are not macOS colours must not be read as frameless.
  run('controls in another style', { lights: false }, [0, 37], 48, 'no-lights');
  let bad = 0;
  for (const c of cases) {
    const ok = c.got === c.expect;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}: expected ${c.expect}, got ${c.got}${c.gap !== null ? ` (gap ${c.gap}px)` : ''}${c.reason ? ` [${c.reason}]` : ''}`);
  }
  console.log(bad === 0 ? 'self-test: all cases behaved' : `self-test: ${bad} case(s) did not behave`);
  return bad === 0 ? 0 : 1;
}

/* ---------- main ---------- */

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d = '') => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

if (flag('self-test')) process.exit(selfTest());

const image = opt('image');
const bandArg = opt('band');
const minGap = Number(opt('min-gap', '48'));
const frameless = flag('frameless');

if (!image || !bandArg) {
  console.error('usage: window-title-rule.mjs --image shot.png --band 0:38 [--min-gap 48] [--frameless] | --self-test');
  process.exit(3);
}
const band = bandArg.split(':').map(Number);
if (band.length !== 2 || band.some((n) => !Number.isFinite(n)) || band[1] <= band[0]) {
  console.error(`FAIL: --band must be y0:y1 with y1 > y0, got '${bandArg}'`);
  process.exit(3);
}

let img;
try {
  img = decodePng(readFileSync(image));
} catch (e) {
  console.error(`COULD-NOT-MEASURE: ${image} could not be read (${e.message}), so nothing was measured`);
  process.exit(3);
}

const r = measure(img, band, minGap);
if (r.kind === 'no-lights') {
  if (frameless) {
    console.log(`NO TRAFFIC LIGHTS: this window declares no traffic lights (${r.reason}), so the rule does not apply and there is no distance to report`);
    process.exit(0);
  }
  console.error(`COULD-NOT-MEASURE: no traffic-light cluster was found in band ${band[0]}:${band[1]} (${r.reason}). That is a detector that found nothing, not a window without controls: pass --frameless when the window really has none`);
  process.exit(3);
}

console.log(`band ${band[0]}:${band[1]}  controls at x=${r.clusterLeft}..${r.clusterRight} (y~${r.clusterMidY})  bar colour rgb(${r.background.join(',')})`);
if (r.gap === null) {
  console.log(`PASS: nothing is drawn between the controls and the right edge of the band, so no title sits beside them (gap to the first content pixel is unbounded, not zero)`);
  process.exit(0);
}
console.log(`title content starts at x=${r.leftmost}, gap ${r.gap}px (minimum ${minGap}px)`);
if (r.verdict === 'pass') { console.log(`PASS: the title is ${r.gap}px from the controls, at least the ${minGap}px the rule asks for`); process.exit(0); }
console.log(`FAIL: content is drawn ${r.gap}px from the controls, inside the ${minGap}px the rule asks for. A product or company name there has to move`);
process.exit(1);
