#!/usr/bin/env python3
"""Read drawable densities straight out of a built APK's resource table.

Usage: restable.py <apk> <drawable-name> [<drawable-name> ...]

Why not aapt2: `aapt2 dump resources` prints a `resource 0x... drawable/name`
line and, depending on the build-tools version and the resource, nothing under
it - so a check that reads that text can report "no configurations" for a
resource that is plainly in the APK (that happened twice tonight, on Mahdy
1.0.10 and on CORTEX 5.16.3). resources.arsc is the table itself: this reads
the entry for each name and the density out of every configuration it appears
in, which is the fact the check is supposed to prove.

Exit status 0 when every named drawable has mdpi, hdpi, xhdpi, xxhdpi and
xxxhdpi; 1 otherwise, with what it found printed.
"""
import struct
import sys
import zipfile

RES_TABLE_TYPE = 0x0002
RES_STRING_POOL_TYPE = 0x0001
RES_TABLE_PACKAGE_TYPE = 0x0200
RES_TABLE_TYPE_TYPE = 0x0201

DENSITIES = {120: 'ldpi', 160: 'mdpi', 213: 'tvdpi', 240: 'hdpi',
             320: 'xhdpi', 480: 'xxhdpi', 640: 'xxxhdpi'}
WANT = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']


def read_string_pool(data, off):
    typ, header_size, size = struct.unpack_from('<HHI', data, off)
    assert typ == RES_STRING_POOL_TYPE, 'not a string pool at %d' % off
    count, style_count, flags, strings_start, styles_start = struct.unpack_from('<IIIII', data, off + 8)
    utf8 = bool(flags & 0x100)
    offsets = struct.unpack_from('<%dI' % count, data, off + header_size)
    out = []
    for o in offsets:
        p = off + strings_start + o
        if utf8:
            # utf16 length, then utf8 length, each 1 or 2 bytes
            n = data[p]
            p += 2 if n & 0x80 else 1
            m = data[p]
            if m & 0x80:
                m = ((m & 0x7f) << 8) | data[p + 1]
                p += 2
            else:
                p += 1
            out.append(data[p:p + m].decode('utf-8', 'replace'))
        else:
            n = struct.unpack_from('<H', data, p)[0]
            p += 2
            if n & 0x8000:
                n = ((n & 0x7fff) << 16) | struct.unpack_from('<H', data, p)[0]
                p += 2
            out.append(data[p:p + n * 2].decode('utf-16-le', 'replace'))
    return out


def chunks(data, start, end):
    p = start
    while p + 8 <= end:
        typ, header_size, size = struct.unpack_from('<HHI', data, p)
        if size < 8:
            break
        yield typ, p, header_size, size
        p += size


def densities_in_apk(apk_path, names):
    with zipfile.ZipFile(apk_path) as z:
        data = z.read('resources.arsc')
    found = {n: set() for n in names}
    typ, header_size, size = struct.unpack_from('<HHI', data, 0)
    assert typ == RES_TABLE_TYPE, 'resources.arsc does not start with a table'
    for ctype, p, chdr, csize in chunks(data, header_size, size):
        if ctype != RES_TABLE_PACKAGE_TYPE:
            continue
        # ResTable_package: header, id(4), name(128*2), typeStrings(4),
        # lastPublicType(4), keyStrings(4), lastPublicKey(4), typeIdOffset(4)
        type_strings_off, last_type, key_strings_off = struct.unpack_from('<III', data, p + 8 + 4 + 256)
        type_names = read_string_pool(data, p + type_strings_off)
        key_names = read_string_pool(data, p + key_strings_off)
        for ttype, tp, thdr, tsize in chunks(data, p + chdr, p + csize):
            if ttype != RES_TABLE_TYPE_TYPE:
                continue
            type_id, flags, reserved, entry_count, entries_start = struct.unpack_from('<BBHII', data, tp + 8)
            cfg_off = tp + 20
            cfg_size = struct.unpack_from('<I', data, cfg_off)[0]
            density = struct.unpack_from('<H', data, cfg_off + 14)[0]
            type_name = type_names[type_id - 1] if 0 < type_id <= len(type_names) else ''
            if type_name != 'drawable':
                continue
            table = tp + thdr
            for i in range(entry_count):
                eo = struct.unpack_from('<I', data, table + i * 4)[0]
                if eo == 0xffffffff:
                    continue
                ep = tp + entries_start + eo
                esize, eflags = struct.unpack_from('<HH', data, ep)
                if eflags & 0x0008:  # FLAG_COMPACT: key index is in esize
                    key_index = esize
                else:
                    key_index = struct.unpack_from('<I', data, ep + 4)[0]
                if key_index >= len(key_names):
                    continue
                kname = key_names[key_index]
                if kname in found:
                    found[kname].add(DENSITIES.get(density, str(density)))
    return found


def main(argv):
    if len(argv) < 3:
        print('usage: restable.py <apk> <drawable> [<drawable> ...]')
        return 2
    apk, names = argv[1], argv[2:]
    found = densities_in_apk(apk, names)
    ok = True
    for n in names:
        got = sorted(found[n])
        print('drawable/%s: %s' % (n, ', '.join(got) if got else 'not in the table'))
        if not got:
            print('FAIL: drawable/%s is not in the APK resource table at all' % n)
            ok = False
            continue
        missing = [d for d in WANT if d not in found[n]]
        if missing:
            print('FAIL: drawable/%s has no %s in the APK' % (n, ', '.join(missing)))
            ok = False
    if ok:
        print('PASS: %s at all five densities (mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi)'
              % ' and '.join(names))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv))
