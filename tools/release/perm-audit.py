#!/usr/bin/env python3
"""Every permission a shipped APK actually declares, read out of its binary manifest.

The merged manifest is the truth: library manifests add permissions the app's own AndroidManifest.xml
never mentions, and an app's source tree cannot tell you what it shipped. REDLINE declared 27
permissions and used 7, template leftovers included SMS, contacts, camera, location and all-files,
and each one also had a row on the app's Permissions screen inviting the user to grant it.

Usage: perm-audit.py <apk> [--json]
"""
import json
import struct
import sys
import zipfile

WANT = ("uses-permission", "uses-permission-sdk-23", "uses-feature")


def axml(data):
    """Yield (element_name, {attr_name: value}) for every start element in a binary XML file."""
    assert data[:4] == b'\x03\x00\x08\x00', 'not a binary XML manifest'
    pos = 8
    strings = []
    while pos < len(data):
        t, hsize, size = struct.unpack_from('<HHI', data, pos)
        if t == 0x0001:
            cnt, _sty, flags, sstart, _stystart = struct.unpack_from('<IIIII', data, pos + 8)
            offs = [struct.unpack_from('<I', data, pos + 28 + 4 * i)[0] for i in range(cnt)]
            utf8 = (flags & (1 << 8)) != 0
            base = pos + sstart
            for o in offs:
                p = base + o
                if utf8:
                    # THE LENGTH COMES FIRST. This branch skipped one byte before reading it, so a pool whose
                    # header sets the UTF-8 flag decoded from the wrong offset and every string came back
                    # wrong - found 2026-12-14 by the self-test fixture below, which is the first thing in
                    # this repository to hand this reader a UTF-8 pool (all four real manifests here are
                    # UTF-16LE, flags 0x0). apk-manifest.py, the other decoder in this tree, reads the length
                    # first as well.
                    n = data[p]; p += 1
                    if n & 0x80:
                        n = ((n & 0x7f) << 8) | data[p]; p += 1
                    strings.append(data[p:p + n].decode('utf-8', 'replace'))
                else:
                    n = struct.unpack_from('<H', data, p)[0]; p += 2
                    if n & 0x8000:
                        n = ((n & 0x7fff) << 16) | struct.unpack_from('<H', data, p)[0]; p += 2
                    strings.append(data[p:p + 2 * n].decode('utf-16-le', 'replace'))
        elif t == 0x0102:
            _ns, name_i, astart, asize, acount = struct.unpack_from('<IIHHH', data, pos + hsize)
            attrs = {}
            for i in range(acount):
                a = pos + hsize + astart + i * asize
                _ns2, an, raw, _vsize, _r0, dtype, dval = struct.unpack_from('<IIIHBBI', data, a)
                aname = strings[an]
                if dtype == 0x03:
                    # TYPE_STRING: the index can be in raw or, when raw is -1, in
                    # the data word. Reading only raw dropped real permissions -
                    # LUCID's served 1.9.35 declares android.permission.DUMP and
                    # this walker reported four permissions without it (the pool
                    # held the string, no element appeared to reference it).
                    idx = raw if raw != 0xffffffff else dval
                    val = strings[idx] if idx < len(strings) else None
                elif dtype == 0x12:
                    val = bool(dval)
                elif dtype == 0x01:
                    val = 'ref:%d' % dval
                elif dtype in (0x10, 0x11):
                    # TYPE_INT_DEC and TYPE_INT_HEX come back as numbers, not as the number printed as a
                    # string. Every other type here is text and stays text, but an integer attribute is a
                    # number, and str() over it was the origin of a publish that died on "if code > top:"
                    # with a str on one side on 2026-12-15: the APK's versionCode arrived as '20256'.
                    val = int(dval)
                else:
                    val = str(dval)
                attrs[aname] = val
            yield strings[name_i], attrs
        pos += size


def declares(data, needle):
    """Does the decoded manifest name <needle>, as an element name or an attribute value? Pure over bytes.

    This is the question every manifest check in this tree actually asks - "does the APK declare X" - and it
    has to be answered from the decoded pool, never from a grep over the file: on 2026-12-14 the same
    10,304-byte AndroidManifest.xml answered False to b'REQUEST_INSTALL_PACKAGES' in data and True once the
    pool was decoded, because the pool is UTF-16LE unless its header sets the UTF-8 flag."""
    # A SHORT NAME MATCHES THE CLASS, NOT ANY SUBSTRING. 'OmniNotifications' is the last segment of
    # 'com.aethon.omniverse.OmniNotifications' and callers that ask about a component use the short form; a
    # value has to end with '.<needle>' to match, so 'OmniNotifications' never matches 'OmniNotificationsX'.
    # Anything with a dot in it is compared exactly.
    def hit(v):
        return isinstance(v, str) and (v == needle or ('.' not in needle and v.endswith('.' + needle)))

    for name, attrs in axml(data):
        if hit(name):
            return True
        for v in attrs.values():
            if hit(v):
                return True
    return False


def _pool(entries, utf8):
    data = b''
    offs = []
    for e in entries:
        offs.append(len(data))
        if utf8:
            n = len(e)
            data += (bytes([(n >> 8) | 0x80, n & 0xff]) if n > 0x7f else bytes([n])) + e.encode('utf-8') + b'\x00'
        else:
            n = len(e)
            data += (struct.pack('<HH', (n >> 16) | 0x8000, n & 0xffff) if n > 0x7fff
                     else struct.pack('<H', n)) + e.encode('utf-16-le') + b'\x00\x00'
    while len(data) % 4:
        data += b'\x00'
    hdr = 28
    strings_start = hdr + 4 * len(entries)
    size = strings_start + len(data)
    out = struct.pack('<HHI', 0x0001, hdr, size)
    out += struct.pack('<IIIII', len(entries), 0, (1 << 8) if utf8 else 0, strings_start, 0)
    out += b''.join(struct.pack('<I', o) for o in offs)
    return out + data


def _element(name_i, attrs):
    body = struct.pack('<II', 0xffffffff, name_i)
    body += struct.pack('<HHHHHH', 20, 20, len(attrs), 0, 0, 0)
    for an, av in attrs:
        body += struct.pack('<II', 0xffffffff, an) + struct.pack('<I', 0xffffffff)
        body += struct.pack('<HBB', 8, 0, 0x03) + struct.pack('<I', av)
    # The chunk header is 16 bytes - type, header size, size, line number, comment - and the element body
    # starts after all of it. Writing only the first 8 put the reader's attribute window inside the body.
    return struct.pack('<HHIII', 0x0102, 16, 16 + len(body), 0xffffffff, 0xffffffff) + body


def build_manifest(perms, utf8=False):
    """A minimal binary manifest declaring <perms>, in either pool encoding. For the self-test, so the
    reader is proved against a file that has a permission IN it rather than only against one that does not."""
    entries = ['manifest', 'package', 'uses-permission', 'name', 'com.example.app']
    for p in perms:
        if p not in entries:
            entries.append(p)
    idx = {e: i for i, e in enumerate(entries)}
    chunks = _pool(entries, utf8)
    chunks += _element(idx['manifest'], [(idx['package'], idx['com.example.app'])])
    for p in perms:
        chunks += _element(idx['uses-permission'], [(idx['name'], idx[p])])
    return struct.pack('<HHI', 0x0003, 0x0008, 8 + len(chunks)) + chunks


def self_test():
    ok = total = 0
    for utf8 in (False, True):
        label = 'utf-8 pool' if utf8 else 'utf-16le pool'
        m = build_manifest(['android.permission.REQUEST_INSTALL_PACKAGES'], utf8=utf8)
        total += 1
        if declares(m, 'android.permission.REQUEST_INSTALL_PACKAGES'):
            ok += 1; print('ok   the reader sees a permission that IS declared (%s)' % label)
        else:
            print('FAIL the reader missed a declared permission (%s)' % label)
        total += 1
        if not declares(m, 'android.permission.CAMERA'):
            ok += 1; print('ok   the reader does not invent a permission that is absent (%s)' % label)
        else:
            print('FAIL the reader claimed an absent permission (%s)' % label)
    # The measured pair, kept as a case: the ASCII search misses what the reader sees, in the encoding the
    # shipped manifests use. If a future edit makes the reader a grep, this fails.
    m16 = build_manifest(['android.permission.REQUEST_INSTALL_PACKAGES'])
    total += 1
    if b'REQUEST_INSTALL_PACKAGES' not in m16 and declares(m16, 'android.permission.REQUEST_INSTALL_PACKAGES'):
        ok += 1; print('ok   an ASCII search of the file misses the permission the reader finds (the false red)')
    else:
        print('FAIL the fixture no longer shows the encoding difference, so the case proves nothing')
    total += 1
    if declares(m16, 'REQUEST_INSTALL_PACKAGES') and not declares(m16, 'REQUEST_INSTALL_PACKAGES_X'):
        ok += 1; print('ok   a short name matches the class it names and nothing longer')
    else:
        print('FAIL the short-name rule matched too much or too little')
    print('perm-audit self-test: %d of %d' % (ok, total))
    return 0 if ok == total else 1


def main(argv):
    if len(argv) < 2:
        print(__doc__.strip().splitlines()[-1])
        return 2
    if argv[1] == '--self-test':
        return self_test()
    want = None
    args = [a for a in argv[1:]]
    if '--has' in args:
        i = args.index('--has')
        if i + 1 >= len(args):
            print('--has needs the name to look for')
            return 2
        want = args[i + 1]
        del args[i:i + 2]
    path = args[0]
    try:
        with zipfile.ZipFile(path) as z:
            data = z.read('AndroidManifest.xml')
    except (zipfile.BadZipFile, OSError) as e:
        print('COULD-NOT-RUN: %s could not be read as an APK (%s), so whether it declares anything was not '
              'measured' % (path, e))
        return 3
    except KeyError:
        print('COULD-NOT-RUN: %s carries no AndroidManifest.xml, so whether it declares anything was not '
              'measured' % path)
        return 3
    try:
        if want is not None:
            if declares(data, want):
                print('%s: declares %s' % (path, want))
                return 0
            print('%s: does NOT declare %s (read from the decoded pool, both encodings)' % (path, want))
            return 1
    except AssertionError as e:
        print('COULD-NOT-RUN: %s does not carry a binary XML manifest (%s), so nothing was measured'
              % (path, e))
        return 3
    pkg = None
    perms = []
    features = []
    for name, attrs in axml(data):
        if name == 'manifest':
            pkg = attrs.get('package')
        elif name in ('uses-permission', 'uses-permission-sdk-23'):
            p = attrs.get('name')
            if p:
                perms.append(p)
        elif name == 'uses-feature':
            f = attrs.get('name')
            if f:
                features.append(f)
    perms = sorted(set(perms))
    features = sorted(set(features))
    if '--json' in argv:
        print(json.dumps({'apk': path, 'package': pkg, 'permissions': perms, 'features': features}, indent=1))
        return 0
    print('package: %s' % pkg)
    print('declared permissions: %d' % len(perms))
    for p in perms:
        print('  ' + p)
    if features:
        print('declared features: %d' % len(features))
        for f in features:
            print('  ' + f)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
