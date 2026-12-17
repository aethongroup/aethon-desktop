#!/usr/bin/env python3
"""Does a dex carry a string? Read the string table, never grep the file.

    The checks this replaces piped classes.dex through `strings` and grepped the result. That has two ways to
    answer "not present" about something that is there: `strings` is not installed, and the answer becomes an
    empty stream; or the string is stored in a way `strings` does not print. Dex keeps its strings in a
    dedicated table as MUTF-8 with a uleb128 length in front, so reading the table is both simpler and exact.

    usage: dex-strings.py <file.dex|file.apk>                 every string, one per line
           dex-strings.py --has <substring> <file.dex|file.apk>  exit 0 present, 1 absent, 3 could not read
           dex-strings.py --self-test

    Exit 3 is "could not read the table" and never "absent": a reader that cannot run must not be read as an
    answer about the artifact.
"""
import sys
import zipfile


def _uleb128(data, p):
    result = shift = 0
    while True:
        b = data[p]
        p += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, p
        shift += 7


def strings_of(data):
    """Every string in a dex's string table, in table order."""
    if len(data) < 0x70 or data[:4] != b'dex\n':
        raise ValueError('not a dex (magic %r)' % data[:8])
    count = int.from_bytes(data[56:60], 'little')
    table = int.from_bytes(data[60:64], 'little')
    if count == 0:
        return []
    if table + 4 * count > len(data):
        raise ValueError('the string id table runs past the end of the file')
    out = []
    for i in range(count):
        off = int.from_bytes(data[table + 4 * i:table + 4 * i + 4], 'little')
        if off >= len(data):
            raise ValueError('string %d points past the end of the file' % i)
        _n, p = _uleb128(data, off)
        end = data.find(b'\x00', p)
        if end < 0:
            raise ValueError('string %d is not terminated' % i)
        out.append(data[p:end].decode('utf-8', 'replace'))
    return out


def read_any(path):
    """A dex, or an APK whose first classes*.dex is read. An APK with no dex is a could-not-read."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if n.startswith('classes') and n.endswith('.dex')]
            if not names:
                raise ValueError('%s carries no classes*.dex, so there is no string table to read' % path)
            names.sort()
            data = z.read(names[0])
    else:
        with open(path, 'rb') as f:
            data = f.read()
    return strings_of(data)


def build_dex(strings):
    """A minimal dex whose string table holds <strings>, for the self-test: header, id table, then the data.

    The checksum and signature are zero on purpose - this reader does not verify them, and a fixture that
    pretended to would suggest it does."""
    import struct
    data = b''
    offs = []
    for s in strings:
        offs.append(len(data))
        b = s.encode('utf-8')
        n = len(s)
        length = b''
        while True:
            x = n & 0x7F
            n >>= 7
            length += bytes([x | (0x80 if n else 0)])
            if not n:
                break
        data += length + b + b'\x00'
    header = bytearray(0x70)
    header[0:8] = b'dex\n035\x00'
    table_off = 0x70
    struct.pack_into('<I', header, 56, len(strings))       # string_ids_size
    struct.pack_into('<I', header, 60, table_off)          # string_ids_off
    struct.pack_into('<I', header, 32, 0x70)               # file_size (not verified)
    table = b''.join(struct.pack('<I', table_off + 4 * len(strings) + o) for o in offs)
    return bytes(header) + table + data


def self_test():
    ok = total = 0
    dex = build_dex(['hello', 'setWebContentsDebuggingEnabled', 'http://10.0.2.2:8080'])
    total += 1
    if 'setWebContentsDebuggingEnabled' in strings_of(dex):
        ok += 1
        print('ok   the reader finds a string that IS in the table')
    else:
        print('FAIL the reader missed a string that is in the table')
    total += 1
    if not any('datum-dl' in s for s in strings_of(dex)):
        ok += 1
        print('ok   the reader does not invent a string that is absent')
    else:
        print('FAIL the reader reported a string that is not there')
    total += 1
    if 'http://10.0.2.2:8080' in strings_of(dex):
        ok += 1
        print('ok   a URL with punctuation survives the table read')
    else:
        print('FAIL a URL was mangled')
    total += 1
    try:
        strings_of(b'not a dex at all')
        print('FAIL a non-dex was read as a dex')
    except ValueError:
        ok += 1
        print('ok   a non-dex is a could-not-read, not an empty string list')
    total += 1
    # The measured pair: an ASCII search of the raw bytes finds the same strings here, which is why dex greps
    # usually work - the point is not the encoding, it is that the answer must come from the table and not
    # from whether `strings` happens to be installed.
    if b'setWebContentsDebuggingEnabled' in dex and 'setWebContentsDebuggingEnabled' in strings_of(dex):
        ok += 1
        print('ok   the table read agrees with the bytes on a plain ASCII string')
    else:
        print('FAIL the fixture disagrees with itself')
    print('dex-strings self-test: %d of %d' % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    if len(argv) > 1 and argv[1] == '--self-test':
        return self_test()
    want = None
    args = argv[1:]
    if '--has' in args:
        i = args.index('--has')
        if i + 1 >= len(args):
            print('--has needs the substring to look for')
            return 2
        want = args[i + 1]
        del args[i:i + 2]
    if len(args) != 1:
        print(__doc__.strip().splitlines()[-1])
        return 2
    path = args[0]
    try:
        strings = read_any(path)
    except (OSError, ValueError, zipfile.BadZipFile) as e:
        print('COULD-NOT-RUN: %s could not be read as a dex or an APK carrying one (%s), so whether it contains '
              'anything was not measured' % (path, e))
        return 3
    if want is not None:
        hits = [s for s in strings if want in s]
        if hits:
            print('%s: carries %r (%d string(s) match, first: %r)' % (path, want, len(hits), hits[0]))
            return 0
        print('%s: does NOT carry %r, read from the dex string table (%d strings)' % (path, want, len(strings)))
        return 1
    for s in strings:
        print(s)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
