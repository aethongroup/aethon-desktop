// Fails when any entry of an .ico has planes != 1, an unreadable image, or a size that does not
// match its declared size. Usage: node check-ico.mjs file.ico [more.ico]
import fs from 'node:fs';
let bad = 0;
for (const f of process.argv.slice(2)) {
  const d = fs.readFileSync(f);
  const n = d.readUInt16LE(4);
  if (d.readUInt16LE(0) !== 0 || d.readUInt16LE(2) !== 1 || n < 1) { console.log(`FAIL ${f}: not an icon header`); bad++; continue; }
  for (let i = 0; i < n; i++) {
    const o = 6 + 16 * i;
    const w = d[o] || 256, h = d[o + 1] || 256, planes = d.readUInt16LE(o + 4), size = d.readUInt32LE(o + 8), off = d.readUInt32LE(o + 12);
    const png = d.slice(off, off + 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    let ok = planes === 1 && off + size <= d.length;
    let iw = 0, ih = 0;
    if (png) { iw = d.readUInt32BE(off + 16); ih = d.readUInt32BE(off + 20); }
    else { iw = d.readInt32LE(off + 4); ih = d.readInt32LE(off + 8) / 2; }
    if (iw !== w || ih !== h) ok = false;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${f} entry ${i}: ${w}x${h} planes=${planes} ${png ? 'PNG' : 'BMP'} image=${iw}x${ih}`);
    if (!ok) bad++;
  }
}
process.exit(bad ? 1 : 0);
