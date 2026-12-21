#!/usr/bin/env python3
"""Read versionCode, versionName and package out of an APK's own AndroidManifest.xml.

Why: nothing in this repository can read a versionCode off a published APK. apk-behind-fleet.sh
prints "versionCode unread" for every family, and the only question that decides whether an APK
installs over the one already on a phone is whether its versionCode is higher - not its
versionName. Measured 2026-12-21: CORTEX's published APK says 5.87.9 while its tree says 5.162.20
and its site 5.162.21, and no tool could say which code either carries.

The manifest inside an APK is Android binary XML (AXML), not text, so it is parsed here: the
string pool, the resource map, and the attributes of the <manifest> element. versionCode and
versionName are read by their framework resource ids (0x0101021b, 0x0101021c) when the resource
map carries them, and by attribute name otherwise, so a manifest written without a resource map
is still read rather than reported as unreadable.

Usage
  python3 tools/release/apk-versioncode.py <file.apk> [<file.apk> ...]
  python3 tools/release/apk-versioncode.py --self-test

Output, one line per APK, machine-readable:
  <path>\tpackage=<pkg>\tversionCode=<n>\tversionName=<v>

Exit: 0 every APK was read / 1 an APK could not be read (named) / 3 nothing could be measured
(no argument, or a self-test failure - a reader that cannot prove itself is not a reader).
"""
import struct
import sys
import zipfile

RES_VERSION_CODE = 0x0101021B
RES_VERSION_NAME = 0x0101021C
TYPE_STRING = 0x03
TYPE_INT_DEC = 0x10
TYPE_INT_HEX = 0x11


class AxmlError(Exception):
    pass


def _string_pool(buf, off):
    """RES_STRING_POOL_TYPE: the strings every index in the chunk refers to."""
    if struct.unpack_from('<H', buf, off)[0] != 0x0001:
        raise AxmlError('no string pool where one must be')
    header_size = struct.unpack_from('<H', buf, off + 2)[0]
    chunk_size = struct.unpack_from('<I', buf, off + 4)[0]
    count, _styles, flags, strings_start, _styles_start = struct.unpack_from('<IIIII', buf, off + 8)
    utf8 = bool(flags & 0x100)
    offsets = struct.unpack_from('<%dI' % count, buf, off + header_size)
    base = off + strings_start
    out = []
    for o in offsets:
        p = base + o
        if utf8:
            # utf16 length (1 or 2 bytes), then utf8 byte length (1 or 2 bytes), then the bytes
            n = buf[p]
            if n & 0x80:
                p += 2
            else:
                p += 1
            n = buf[p]
            if n & 0x80:
                n = ((n & 0x7F) << 8) | buf[p + 1]
                p += 2
            else:
                p += 1
            out.append(buf[p:p + n].decode('utf-8', 'replace'))
        else:
            n = struct.unpack_from('<H', buf, p)[0]
            p += 2
            if n & 0x8000:
                n = ((n & 0x7FFF) << 16) | struct.unpack_from('<H', buf, p)[0]
                p += 2
            out.append(buf[p:p + n * 2].decode('utf-16-le', 'replace'))
    return out


def read_manifest(axml):
    """(package, versionCode, versionName) from the first <manifest> start element."""
    if len(axml) < 8:
        raise AxmlError('manifest is %d bytes, too short to be binary XML' % len(axml))
    if struct.unpack_from('<H', axml, 0)[0] != 0x0003:
        raise AxmlError('not Android binary XML (first chunk type is 0x%04x, not 0x0003)'
                        % struct.unpack_from('<H', axml, 0)[0])
    strings = None
    resmap = []
    off = struct.unpack_from('<H', axml, 2)[0]
    end = min(len(axml), struct.unpack_from('<I', axml, 4)[0])
    while off + 8 <= end:
        ctype, hsize, csize = struct.unpack_from('<HHI', axml, off)
        if csize == 0:
            raise AxmlError('a chunk claims zero length at offset %d' % off)
        if ctype == 0x0001:
            strings = _string_pool(axml, off)
        elif ctype == 0x0180:
            n = (csize - hsize) // 4
            resmap = list(struct.unpack_from('<%dI' % n, axml, off + hsize))
        elif ctype == 0x0102:  # RES_XML_START_ELEMENT_TYPE
            if strings is None:
                raise AxmlError('an element appears before the string pool')
            ns_i, name_i, attr_start, attr_size, attr_count = struct.unpack_from('<IIHHH', axml, off + hsize)
            tag = strings[name_i]
            if tag != 'manifest':
                off += csize
                continue
            pkg = vcode = vname = None
            a = off + hsize + attr_start
            for _ in range(attr_count):
                _ns, name, raw, _size, _res0, dtype, data = struct.unpack_from('<IIIHBBI', axml, a)
                a += attr_size
                if pkg is None and strings[name] == 'package':
                    pkg = strings[data] if dtype == TYPE_STRING else str(data)
                rid = resmap[name] if name < len(resmap) else 0
                is_code = rid == RES_VERSION_CODE or (rid == 0 and strings[name] == 'versionCode')
                is_name = rid == RES_VERSION_NAME or (rid == 0 and strings[name] == 'versionName')
                if is_code:
                    vcode = data if dtype in (TYPE_INT_DEC, TYPE_INT_HEX) else None
                    if vcode is None and dtype == TYPE_STRING:
                        vcode = int(strings[data])
                elif is_name:
                    vname = strings[data] if dtype == TYPE_STRING else str(data)
            return pkg, vcode, vname
        off += csize
    raise AxmlError('no <manifest> element in the binary XML')


def read_apk(path):
    with zipfile.ZipFile(path) as z:
        try:
            data = z.read('AndroidManifest.xml')
        except KeyError:
            raise AxmlError('the archive carries no AndroidManifest.xml, so it is not an APK')
    return read_manifest(data)


def _fixture(vcode, vname, pkg='dev.example.fixture'):
    """A minimal but real AXML document: string pool, resource map, one <manifest> start element."""
    strings = ['versionCode', 'versionName', 'package', 'manifest', pkg, vname]
    utf16 = b''.join(struct.pack('<H', len(s)) + s.encode('utf-16-le') for s in strings)
    offsets, pos = [], 0
    for s in strings:
        offsets.append(pos)
        pos += 2 + len(s) * 2
    sp_data = b''.join(struct.pack('<I', o) for o in offsets) + utf16
    sp_hdr = 28
    sp = struct.pack('<HHIIIIII', 0x0001, sp_hdr, sp_hdr + len(sp_data), len(strings), 0, 0,
                     sp_hdr + 4 * len(strings), 0) + sp_data
    resmap = struct.pack('<HHI', 0x0180, 8, 8 + 4 * 2) + struct.pack('<II', 0, 0)
    attrs = b''
    for name_i, raw, dtype, data in ((0, 0xFFFFFFFF, TYPE_INT_DEC, vcode),
                                     (1, 5, TYPE_STRING, 5),
                                     (2, 4, TYPE_STRING, 4)):
        attrs += struct.pack('<IIIHBBI', 0xFFFFFFFF, name_i, raw, 8, 0, dtype, data)
    el_hdr = 16
    el = struct.pack('<HHIII', 0x0102, el_hdr, el_hdr + 20 + len(attrs), 1, 0xFFFFFFFF) \
        + struct.pack('<IIHHHHHH', 0xFFFFFFFF, 3, 20, 20, 3, 0, 0, 0) + attrs
    body = sp + resmap + el
    return struct.pack('<HHI', 0x0003, 8, 8 + len(body)) + body


def self_test():
    bad = 0

    def ok(cond, name, detail=''):
        nonlocal bad
        if not cond:
            bad += 1
            print('FAIL ' + name + ((' :: ' + detail) if detail else ''))

    pkg, vc, vn = read_manifest(_fixture(10057, '1.0.57'))
    ok(pkg == 'dev.example.fixture', 'the package is read', str(pkg))
    ok(vc == 10057, 'versionCode is read from the resource id, not from the name', str(vc))
    ok(vn == '1.0.57', 'versionName is read', str(vn))
    pkg, vc, vn = read_manifest(_fixture(20280, '2.2.80'))
    ok(vc == 20280 and vn == '2.2.80', 'a second number reads as itself', '%s/%s' % (vc, vn))
    try:
        read_manifest(b'not an apk at all')
        ok(False, 'a non-AXML body is refused')
    except AxmlError:
        ok(True, 'a non-AXML body is refused')
    try:
        read_manifest(_fixture(1, '1')[0:12])
        ok(False, 'a truncated document is refused')
    except AxmlError:
        ok(True, 'a truncated document is refused')
    if bad:
        print('self-test FAILED: %d case(s)' % bad)
        return 3
    print('self-test: 6 checks passed')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    paths = [a for a in argv[1:] if not a.startswith('-')]
    if not paths:
        print('usage: apk-versioncode.py <file.apk> ... | --self-test')
        return 3
    failed = 0
    for p in paths:
        try:
            pkg, vc, vn = read_apk(p)
        except (AxmlError, zipfile.BadZipFile, OSError) as e:
            print('COULD-NOT-MEASURE: %s :: %s' % (p, e))
            failed += 1
            continue
        print('%s\tpackage=%s\tversionCode=%s\tversionName=%s' % (p, pkg, vc, vn))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
