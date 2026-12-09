#!/usr/bin/env python3
"""pe-icon.py - read the icon resource out of a Windows .exe and write it as .ico files.

Why this exists: the launcher icon a person sees is whatever icon resource the shipped binary
carries, and a build input that says "icon.ico" proves nothing about it. IDENT 2.2.17 was installed
with an icon that was not the mark, and the way to answer that is to read the pixels out of the
binary that was published, not to read package.json.

Usage:
  pe-icon.py <file.exe> <outdir> [--expect <icon.ico>]

Writes <outdir>/group<id>.ico for every RT_GROUP_ICON in the file (normally one), prints the group
ids and the size of every image in each, and with --expect compares the largest image of each group
against the largest image of the named .ico and prints whether they are the same pixels.

Pure standard library: it parses the PE headers and the .rsrc section directly, so it runs anywhere
python3 does, including a Windows runner with no extra packages.
"""
import hashlib
import os
import struct
import sys


def u16(b, o):
    return struct.unpack_from('<H', b, o)[0]


def u32(b, o):
    return struct.unpack_from('<I', b, o)[0]


def parse_pe(d):
    if d[:2] != b'MZ':
        raise SystemExit('FAIL: not a PE file (no MZ header)')
    pe = u32(d, 0x3c)
    if d[pe:pe + 4] != b'PE\0\0':
        raise SystemExit('FAIL: not a PE file (no PE signature at 0x%x)' % pe)
    nsec = u16(d, pe + 6)
    optsz = u16(d, pe + 20)
    opt = pe + 24
    magic = u16(d, opt)
    dd = opt + (112 if magic == 0x20b else 96)
    rsrc_rva = u32(d, dd + 2 * 8)
    if rsrc_rva == 0:
        raise SystemExit('FAIL: the file has no resource directory, so it carries no icon')
    sec = opt + optsz
    secs = []
    for i in range(nsec):
        s = sec + i * 40
        secs.append((u32(d, s + 8), u32(d, s + 12), u32(d, s + 16), u32(d, s + 20)))
    rsrc_off = None
    for vsz, va, rawsz, raw in secs:
        if va <= rsrc_rva < va + max(vsz, rawsz):
            rsrc_off = rsrc_rva - va + raw
    if rsrc_off is None:
        raise SystemExit('FAIL: the resource directory is not inside any section')
    return d, secs, rsrc_off


def rva_to_off(secs, rva):
    for vsz, va, rawsz, raw in secs:
        if va <= rva < va + rawsz:
            return rva - va + raw
    return None


def entries(d, off):
    out = []
    nnamed = u16(d, off + 12)
    nid = u16(d, off + 14)
    for i in range(nnamed + nid):
        e = off + 16 + i * 8
        out.append((u32(d, e), u32(d, e + 4)))
    return out


def extract(path, outdir):
    d = open(path, 'rb').read()
    d, secs, rsrc = parse_pe(d)
    groups, icons = {}, {}
    for name, ptr in entries(d, rsrc):
        if not ptr & 0x80000000:
            continue
        rtype = name & 0xffff
        for name2, ptr2 in entries(d, rsrc + (ptr & 0x7fffffff)):
            if not ptr2 & 0x80000000:
                continue
            for _name3, ptr3 in entries(d, rsrc + (ptr2 & 0x7fffffff)):
                de = rsrc + (ptr3 & 0x7fffffff)
                rva, sz = u32(d, de), u32(d, de + 4)
                fo = rva_to_off(secs, rva)
                if fo is None:
                    continue
                blob = d[fo:fo + sz]
                if rtype == 14:
                    groups[name2 & 0xffff] = blob
                elif rtype == 3:
                    icons[name2 & 0xffff] = blob
    os.makedirs(outdir, exist_ok=True)
    out = []
    for gid, g in groups.items():
        n = u16(g, 4)
        imgs = []
        for i in range(n):
            e = 6 + i * 14
            imgs.append((u16(g, e + 12), g[e], g[e + 1], u16(g, e + 6), u32(g, e + 8)))
        hdr = struct.pack('<HHH', 0, 1, n)
        ents, blob, off = b'', b'', 6 + 16 * n
        for iid, w, h, bpp, sz in imgs:
            data = icons.get(iid, b'')
            ents += struct.pack('<BBBBHHII', w if w < 256 else 0, h if h < 256 else 0, 0, 0, 1, bpp, len(data), off + len(blob))
            blob += data
        ico = os.path.join(outdir, 'group%d.ico' % gid)
        open(ico, 'wb').write(hdr + ents + blob)
        out.append((gid, imgs, ico))
    return out


def largest_image(ico_path):
    """Return (width, bytes) of the largest image in an .ico, read straight from the directory."""
    b = open(ico_path, 'rb').read()
    n = u16(b, 4)
    best = None
    for i in range(n):
        e = 6 + i * 16
        w = b[e] or 256
        sz = u32(b, e + 8)
        off = u32(b, e + 12)
        if best is None or w > best[0]:
            best = (w, b[off:off + sz])
    return best


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    expect = None
    if '--expect' in sys.argv:
        expect = sys.argv[sys.argv.index('--expect') + 1]
        if expect in args:
            args.remove(expect)
    if len(args) != 2:
        raise SystemExit(__doc__.strip().splitlines()[0] + '\nusage: pe-icon.py <file.exe> <outdir> [--expect <icon.ico>]')
    path, outdir = args
    groups = extract(path, outdir)
    if not groups:
        raise SystemExit('FAIL: %s carries no icon group at all' % path)
    for gid, imgs, ico in groups:
        sizes = ','.join('%dx%d' % (w or 256, h or 256) for _i, w, h, _b, _s in imgs)
        print('%s: group %d, %d image(s) %s -> %s' % (os.path.basename(path), gid, len(imgs), sizes, ico))
        w, data = largest_image(ico)
        print('  largest %dpx sha256 %s' % (w, hashlib.sha256(data).hexdigest()))
    if expect:
        if not os.path.exists(expect):
            print('FAIL: --expect file %s does not exist' % expect)
            return 1
        got = {gid: hashlib.sha256(largest_image(ico)[1]).hexdigest() for gid, _i, ico in groups}
        want = hashlib.sha256(largest_image(expect)[1]).hexdigest()
        same = [gid for gid, h in got.items() if h == want]
        print('expected (largest image of %s): sha256 %s' % (expect, want))
        if same:
            print('SAME: group %s matches the expected icon' % ','.join(str(g) for g in same))
        else:
            print('DIFFERENT: no group in %s matches the expected icon' % path)
            return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
