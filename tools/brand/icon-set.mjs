#!/usr/bin/env node
/* The icons a surface serves, read from the brand set at build time - never a copy kept beside the code.
 *
 * Why this exists. ident-console/src/063-console_default.mjs held a `var ICONS = {...}` of four base64 PNGs.
 * ident-web/build.mjs read those same strings to write ident-web/icon-*.png, so the embedded copy was the
 * master of the web tree as well as of the Worker's own routes. On 2026-12-22 the brand set had moved to the
 * bare mark and the embedded copy had not: the console served 192/512 at 100% opaque with a mean colour of
 * (22,32,46) - a dark plate - while brand/icons/sentrix/icon-512.png is 20.6% opaque on transparency. The
 * deploy refused (run 51014669841, step "The web tree is what this console produces") because the tree no
 * longer matched the build of its own sources. Regenerating would have put the plate back: the disagreement
 * was the symptom, and the second copy was the cause.
 *
 * So there is one master - the file tools/icon-mark-check.py judges every shipped icon against - and the
 * surfaces derive from it at build time. A copy that is not read from the master cannot be current, and the
 * way to stop it going stale is to stop keeping it.
 *
 * What is derived here and what is read:
 *   icon-192, icon-512, icon-maskable   read byte for byte from brand/icons/<product>/
 *   icon-180 (apple-touch-icon)         box-resampled from icon-512, because the brand set has no 180 and
 *                                       an Apple touch icon declared at 180 must be 180 pixels
 *
 * The resample is premultiplied, so a transparent edge does not darken toward black on the way down.
 * No dependencies: PNG is decoded and encoded with node's zlib.
 */
import { readFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/* ---------- PNG in ---------- */

export function decodePng(buf, what = 'PNG') {
  if (buf.subarray(0, 8).compare(SIG) !== 0) throw new Error(`${what}: not a PNG (bad signature)`);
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
  if (!ihdr) throw new Error(`${what}: no IHDR`);
  if (ihdr.depth !== 8) throw new Error(`${what}: bit depth ${ihdr.depth} is not supported (8 only)`);
  if (ihdr.interlace !== 0) throw new Error(`${what}: interlaced PNG is not supported`);
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ihdr.color];
  if (!ch) throw new Error(`${what}: colour type ${ihdr.color} is not supported (grey, RGB, grey+alpha, RGBA)`);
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
      } else if (f !== 0) throw new Error(`${what}: unknown row filter ${f} at row ${y}`);
      cur[i] = v & 0xff;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += ch) {
    if (ch === 4) { rgba[i * 4] = out[j]; rgba[i * 4 + 1] = out[j + 1]; rgba[i * 4 + 2] = out[j + 2]; rgba[i * 4 + 3] = out[j + 3]; }
    else if (ch === 3) { rgba[i * 4] = out[j]; rgba[i * 4 + 1] = out[j + 1]; rgba[i * 4 + 2] = out[j + 2]; rgba[i * 4 + 3] = 255; }
    else if (ch === 2) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = out[j]; rgba[i * 4 + 3] = out[j + 1]; }
    else { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = out[j]; rgba[i * 4 + 3] = 255; }
  }
  return { width: w, height: h, rgba };
}

/* ---------- PNG out ---------- */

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

export function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- the one derived size ---------- */

/* Area-average (box) resample on premultiplied colour: every destination pixel is the weighted mean of the
 * source area it covers, so a 512 -> 180 downscale neither drops rows nor darkens the transparent edge. */
export function resizeRgba({ width: sw, height: sh, rgba: src }, size) {
  const dst = Buffer.alloc(size * size * 4);
  const span = (n) => {
    const out = [];
    for (let i = 0; i < size; i++) {
      const x0 = (i * n) / size, x1 = ((i + 1) * n) / size;
      const parts = [];
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) parts.push([x, Math.min(x1, x + 1) - Math.max(x0, x)]);
      out.push(parts);
    }
    return out;
  };
  const xs = span(sw), ys = span(sh);
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (const [sx, wx] of xs[dx]) {
        for (const [sy, wy] of ys[dy]) {
          const w = wx * wy;
          const i = (sy * sw + sx) * 4;
          const al = src[i + 3] / 255;
          r += src[i] * al * w; g += src[i + 1] * al * w; b += src[i + 2] * al * w;
          a += src[i + 3] * w; wsum += w;
        }
      }
      const o = (dy * size + dx) * 4;
      const alpha = a / wsum;
      const unpremul = alpha > 0 ? 255 / alpha : 0;
      dst[o] = Math.min(255, Math.round((r / wsum) * unpremul));
      dst[o + 1] = Math.min(255, Math.round((g / wsum) * unpremul));
      dst[o + 2] = Math.min(255, Math.round((b / wsum) * unpremul));
      dst[o + 3] = Math.min(255, Math.round(alpha));
    }
  }
  return { width: size, height: size, rgba: dst };
}

/* ---------- the set a surface serves ---------- */

/* What the brand set must hold for a product, and the size each file is declared at. A file that is the
 * wrong size is refused here rather than served: the manifest names 192 and 512, and a 256 under a 512 name
 * is the kind of disagreement that reads as fine everywhere except on a phone. */
export const SOURCES = {
  'icon-192': { file: 'icon-192.png', size: 192 },
  'icon-512': { file: 'icon-512.png', size: 512 },
  'icon-maskable': { file: 'icon-maskable.png', size: 512 },
};
export const DERIVED = { 'icon-180': { from: 'icon-512', size: 180 } };

/* root may be a file URL or a directory path; both callers here pass their own idea of the repo root. */
export function brandDir(product, root = new URL('../..', import.meta.url)) {
  const base = root instanceof URL ? root
    : pathToFileURL(root.endsWith('/') ? root : root + '/');
  return new URL(`brand/icons/${product}/`, base);
}

/* Returns { 'icon-192'|'icon-512'|'icon-maskable'|'icon-180': base64 } - the shape the console and the web
 * tree already speak, so neither of them has to change how it uses the set, only where it comes from. */
export function productIcons(product = 'sentrix', root = new URL('../..', import.meta.url)) {
  const dir = brandDir(product, root);
  const out = {};
  const decoded = {};
  for (const [key, { file, size }] of Object.entries(SOURCES)) {
    const buf = readFileSync(new URL(file, dir));
    const img = decodePng(buf, `brand/icons/${product}/${file}`);
    if (img.width !== size || img.height !== size) {
      throw new Error(`brand/icons/${product}/${file} is ${img.width}x${img.height} and is served as ${size}x${size}`);
    }
    decoded[key] = img;
    out[key] = buf.toString('base64');
  }
  for (const [key, { from, size }] of Object.entries(DERIVED)) {
    out[key] = encodePng(size, size, resizeRgba(decoded[from], size).rgba).toString('base64');
  }
  return out;
}

/* Ink coverage: the share of pixels that are more than half opaque. Used by the test to say whether a set is
 * a bare mark or a plate without needing a reference drawing. */
export function inkShare({ width, height, rgba }) {
  let ink = 0;
  for (let i = 3; i < width * height * 4; i += 4) if (rgba[i] > 127) ink++;
  return ink / (width * height);
}
