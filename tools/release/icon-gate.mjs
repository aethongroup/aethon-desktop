#!/usr/bin/env node
/* icon-gate.mjs - the icon a desktop build names has to exist, and be a real icon.
 *
 * Why: on 2026-12-11 another lane found that LUCID's electron-builder config pointed mac, win and
 * linux at build/icon.icns, build/icon.ico and build/icon.png, and none of the three files existed.
 * electron-builder does not fail on a missing icon: it ships Electron's default one. So every LUCID
 * desktop build carried the framework's icon, and the thing a person sees first - in the Start menu,
 * in Applications - said "Electron" instead of the product's name. Nothing in any gate looked at it,
 * because every check read the bytes inside the package and none read the picture on the box.
 *
 * What it checks, per icon the package names:
 *   .png  - exists, is a PNG, square, at least 512
 *   .ico  - exists, is an ICO container, carries more than one size, largest at least 256
 *   .icns - exists, is an ICNS container, carries more than one size, largest at least 512
 *
 * Usage:
 *   node tools/release/icon-gate.mjs --package work/app
 *   node tools/release/icon-gate.mjs --self-test
 *
 * Exit: 0 every named icon exists and is usable; 1 an icon is missing or unusable; 3 the package
 * names no icon at all, so electron-builder's default is what ships and this gate measured nothing.
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname, basename, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };

const MIN_PNG = 512;
const MIN_ICO = 256;
const MIN_ICNS = 512;

/* electron-builder's own field names. Every one of them is a path relative to the package dir, and a
   path it cannot find is silently replaced by the default icon - which is the whole defect. */
const FIELDS = [
  ['build.icon', b => b.icon],
  ['build.mac.icon', b => b.mac && b.mac.icon],
  ['build.win.icon', b => b.win && b.win.icon],
  ['build.linux.icon', b => b.linux && b.linux.icon],
  ['build.nsis.installerIcon', b => b.nsis && b.nsis.installerIcon],
  ['build.nsis.uninstallerIcon', b => b.nsis && b.nsis.uninstallerIcon],
  ['build.dmg.icon', b => b.dmg && b.dmg.icon],
];

const pngSize = (buf) => {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
};

const icoSizes = (buf) => {
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const n = buf.readUInt16LE(4);
  if (!n || buf.length < 6 + 16 * n) return null;
  const out = [];
  for (let i = 0; i < n; i++) {
    const w = buf[6 + 16 * i];
    out.push(w === 0 ? 256 : w);
  }
  return out;
};

const ICNS_SIZES = { icp4: 16, icp5: 32, icp6: 64, ic07: 128, ic08: 256, ic09: 512, ic10: 1024, ic11: 32, ic12: 64, ic13: 256, ic14: 512 };
const icnsSizes = (buf) => {
  if (buf.length < 8 || buf.toString('ascii', 0, 4) !== 'icns') return null;
  const declared = buf.readUInt32BE(4);
  if (declared !== buf.length) return null;
  const out = [];
  let off = 8;
  while (off + 8 <= buf.length) {
    const type = buf.toString('ascii', off, off + 4);
    const len = buf.readUInt32BE(off + 4);
    if (len < 8 || off + len > buf.length) return null;
    if (ICNS_SIZES[type]) out.push(ICNS_SIZES[type]);
    off += len;
  }
  return out;
};

function judge(pkgDir) {
  const pjPath = join(pkgDir, 'package.json');
  if (!existsSync(pjPath)) return { rc: 3, lines: [`NOT MEASURED: there is no ${pjPath}, so no icon path was read and electron-builder's default is whatever ships`] };
  let pj;
  try { pj = JSON.parse(readFileSync(pjPath, 'utf8')); }
  catch (e) { return { rc: 1, lines: [`FAIL: ${pjPath} is not JSON (${String(e).slice(0, 120)}), so the icon this package names could not be read`] }; }
  const build = pj.build || {};
  const named = [];
  for (const [label, get] of FIELDS) {
    const v = get(build);
    if (typeof v === 'string' && v.trim()) named.push([label, v.trim()]);
  }
  if (!named.length) {
    return { rc: 3, lines: [`NOT MEASURED: ${pjPath} names no icon (none of ${FIELDS.map(f => f[0]).join(', ')}), so electron-builder ships its default icon and this gate has nothing to judge`] };
  }
  const lines = [];
  let bad = 0;
  const seen = new Set();
  for (const [label, rel] of named) {
    const p = resolve(pkgDir, rel);
    const ext = extname(p).toLowerCase();
    if (!existsSync(p)) {
      bad++;
      lines.push(`FAIL: ${label} names ${rel} and there is no ${p}. electron-builder does not fail on this - it packages Electron's default icon, so every build would carry the framework's mark instead of the product's`);
      continue;
    }
    const buf = readFileSync(p);
    if (seen.has(p)) { lines.push(`ok   ${label} names ${rel} (${buf.length} bytes), already read above`); continue; }
    seen.add(p);
    if (ext === '.png') {
      const s = pngSize(buf);
      if (!s) { bad++; lines.push(`FAIL: ${label} names ${rel}, which is not a PNG (first bytes ${buf.subarray(0, 8).toString('hex')})`); continue; }
      if (s.w !== s.h) { bad++; lines.push(`FAIL: ${label} names ${rel}, which is ${s.w}x${s.h} - an icon has to be square`); continue; }
      if (s.w < MIN_PNG) { bad++; lines.push(`FAIL: ${label} names ${rel}, which is ${s.w}x${s.h} - under ${MIN_PNG} it is upscaled on every HiDPI screen`); continue; }
      lines.push(`ok   ${label} -> ${rel} (PNG ${s.w}x${s.h})`);
    } else if (ext === '.ico') {
      const sizes = icoSizes(buf);
      if (!sizes) { bad++; lines.push(`FAIL: ${label} names ${rel}, which is not an ICO container`); continue; }
      if (sizes.length < 2) { bad++; lines.push(`FAIL: ${label} names ${rel}, which carries one size (${sizes.join(', ')}) - Windows asks for 16 through 256 and scales whatever it does not find`); continue; }
      const max = Math.max(...sizes);
      if (max < MIN_ICO) { bad++; lines.push(`FAIL: ${label} names ${rel}, whose largest frame is ${max} - under ${MIN_ICO} the taskbar and Alt-Tab get an upscaled bitmap`); continue; }
      lines.push(`ok   ${label} -> ${rel} (ICO ${sizes.length} sizes, largest ${max})`);
    } else if (ext === '.icns') {
      const sizes = icnsSizes(buf);
      if (!sizes) { bad++; lines.push(`FAIL: ${label} names ${rel}, which is not an ICNS container (macOS then shows a generic document icon)`); continue; }
      if (sizes.length < 2) { bad++; lines.push(`FAIL: ${label} names ${rel}, which carries one size (${sizes.join(', ')}) - Finder and the Dock ask for 16 through 1024`); continue; }
      const max = Math.max(...sizes);
      if (max < MIN_ICNS) { bad++; lines.push(`FAIL: ${label} names ${rel}, whose largest frame is ${max} - under ${MIN_ICNS} the Dock upscales it`); continue; }
      lines.push(`ok   ${label} -> ${rel} (ICNS ${sizes.length} sizes, largest ${max})`);
    } else {
      bad++;
      lines.push(`FAIL: ${label} names ${rel}, and this gate does not know what ${ext || 'an extensionless file'} is - it can only judge .png, .ico and .icns`);
    }
  }
  return { rc: bad ? 1 : 0, lines };
}

function selfTest() {
  let bad = 0;
  const dir = mkdtempSync(join(tmpdir(), 'icon-gate-'));
  const pkg = (obj) => {
    const d = mkdtempSync(join(dir, 'pkg-'));
    mkdirSync(join(d, 'build'), { recursive: true });
    writeFileSync(join(d, 'package.json'), JSON.stringify(obj));
    return d;
  };
  const png = (d, px) => {
    // A real PNG header plus IHDR is enough for this gate: it reads dimensions, not pixels.
    const sig = Buffer.from('89504e470d0a1a0a', 'hex');
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0); ihdr.write('IHDR', 4, 'ascii');
    ihdr.writeUInt32BE(px, 8); ihdr.writeUInt32BE(px, 12);
    writeFileSync(join(d, 'build', 'icon.png'), Buffer.concat([sig, ihdr]));
  };
  const ico = (d, sizes) => {
    const h = Buffer.alloc(6 + 16 * sizes.length);
    h.writeUInt16LE(0, 0); h.writeUInt16LE(1, 2); h.writeUInt16LE(sizes.length, 4);
    sizes.forEach((s, i) => { h[6 + 16 * i] = s === 256 ? 0 : s; });
    writeFileSync(join(d, 'build', 'icon.ico'), h);
  };
  const icns = (d, types) => {
    const parts = types.map(t => { const b = Buffer.alloc(8); b.write(t, 0, 'ascii'); b.writeUInt32BE(8, 4); return b; });
    const body = Buffer.concat(parts);
    const head = Buffer.alloc(8); head.write('icns', 0, 'ascii'); head.writeUInt32BE(8 + body.length, 4);
    writeFileSync(join(d, 'build', 'icon.icns'), Buffer.concat([head, body]));
  };
  const cases = [];
  // 1. The product that is right.
  {
    const d = pkg({ build: { icon: 'build/icon.png', mac: { icon: 'build/icon.icns' }, win: { icon: 'build/icon.ico' } } });
    png(d, 512); ico(d, [16, 32, 48, 256]); icns(d, ['ic07', 'ic08', 'ic09', 'ic10']);
    cases.push(['all three real', d, 0]);
  }
  // 2. The defect that happened: the paths are named and the files are not there.
  {
    const d = pkg({ build: { mac: { icon: 'build/icon.icns' }, win: { icon: 'build/icon.ico' }, linux: { icon: 'build/icon.png' } } });
    cases.push(['LUCID as it was, nothing on disk', d, 1]);
  }
  // 3. A png too small to be an icon.
  {
    const d = pkg({ build: { icon: 'build/icon.png' } });
    png(d, 128);
    cases.push(['png under 512', d, 1]);
  }
  // 4. An ico with a single frame.
  {
    const d = pkg({ build: { win: { icon: 'build/icon.ico' } } });
    ico(d, [256]);
    cases.push(['ico with one size', d, 1]);
  }
  // 5. A file named .icns that is not one.
  {
    const d = pkg({ build: { mac: { icon: 'build/icon.icns' } } });
    writeFileSync(join(d, 'build', 'icon.icns'), Buffer.from('not an icns at all'));
    cases.push(['a fake icns', d, 1]);
  }
  // 6. A package that names no icon: measured nothing, not a pass.
  {
    const d = pkg({ name: 'x' });
    cases.push(['no icon declared', d, 3]);
  }
  for (const [label, d, want] of cases) {
    const got = judge(d).rc;
    const ok = got === want;
    if (!ok) bad++;
    console.log(`  ${label.padEnd(34)} exit ${got}, wanted ${want}  ${ok ? 'ok' : 'WRONG'}`);
  }
  rmSync(dir, { recursive: true, force: true });
  if (bad) { console.log('FAIL: the self-test did not behave; a gate nobody has watched fail is a gate nobody has watched'); return 1; }
  console.log(`icon-gate: ${cases.length} of ${cases.length} planted cases behave`);
  return 0;
}

if (argv.includes('--self-test')) process.exit(selfTest());

const pkgDir = resolve(arg('package', '.'));
const { rc, lines } = judge(pkgDir);
for (const l of lines) console.log(l);
if (rc === 1) console.log(`FAIL: ${lines.filter(l => l.startsWith('FAIL')).length} icon(s) named by ${pkgDir} are missing or unusable. electron-builder does not stop for a missing icon - it packages the default one, so this build would carry Electron's mark instead of the product's.`);
process.exit(rc);
