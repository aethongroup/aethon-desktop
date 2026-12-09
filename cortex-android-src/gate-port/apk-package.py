#!/usr/bin/env python3
"""The package id the APK itself declares, read from its binary manifest.

The gate used to default PKG to a guess. A wrong guess still runs: the locale call and the launch
target a package that is not installed, the strip comes back empty or full of the wrong screen, and
the result reads like a measurement. So the caller reads the id from the APK and passes it in.

usage: apk-package.py SOME.apk   ->  com.example.app   (empty output + exit 1 if it cannot be read)
"""
import sys, zipfile, struct

def parse(data):
    # AXML: file header (type 0x0003, headerSize, size), then chunks.
    assert struct.unpack_from('<H', data, 0)[0] == 0x0003, 'not an AXML manifest'
    off = struct.unpack_from('<H', data, 2)[0]
    strings, resmap = [], []
    while off < len(data):
        ctype, hsize, csize = struct.unpack_from('<HHI', data, off)
        if csize == 0:
            break
        if ctype == 0x0001:  # string pool
            count, _styles, flags, sstart, _sstyles = struct.unpack_from('<IIIII', data, off + 8)
            utf8 = bool(flags & 0x100)
            offs = struct.unpack_from('<%dI' % count, data, off + hsize)
            base = off + sstart
            for o in offs:
                p = base + o
                if utf8:
                    n = data[p]
                    p += 2 if n & 0x80 else 1
                    n = data[p]
                    p += 2 if n & 0x80 else 1
                    strings.append(data[p:p + n].decode('utf-8', 'replace'))
                else:
                    n = struct.unpack_from('<H', data, p)[0]
                    p += 2
                    if n & 0x8000:
                        n = ((n & 0x7fff) << 16) | struct.unpack_from('<H', data, p)[0]
                        p += 2
                    strings.append(data[p:p + 2 * n].decode('utf-16-le', 'replace'))
        elif ctype == 0x0180:  # resource map
            n = (csize - hsize) // 4
            resmap = list(struct.unpack_from('<%dI' % n, data, off + hsize))
        elif ctype == 0x0102:  # start tag
            ext = off + hsize
            _ns, name_i, astart, asize, acount = struct.unpack_from('<IIHHH', data, ext)
            if strings[name_i] == 'manifest':
                for i in range(acount):
                    a = ext + astart + i * asize
                    _ans, aname_i, raw_i, _sz, _res0, dtype, ddata = struct.unpack_from('<IIIHBBI', data, a)
                    if strings[aname_i] == 'package' and dtype == 0x03:
                        return strings[ddata]
            return None
        off += csize
    return None

def main():
    if len(sys.argv) != 2:
        sys.stderr.write('usage: apk-package.py SOME.apk\n')
        return 2
    try:
        with zipfile.ZipFile(sys.argv[1]) as z:
            pkg = parse(z.read('AndroidManifest.xml'))
    except Exception as e:
        sys.stderr.write('could not read the manifest: %s\n' % e)
        return 1
    if not pkg:
        sys.stderr.write('the manifest declares no package id\n')
        return 1
    print(pkg)
    return 0


if __name__ == '__main__':
    sys.exit(main())
