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
                    p += 1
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
                else:
                    val = str(dval)
                attrs[aname] = val
            yield strings[name_i], attrs
        pos += size


def main(argv):
    if len(argv) < 2:
        print(__doc__.strip().splitlines()[-1])
        return 2
    path = argv[1]
    with zipfile.ZipFile(path) as z:
        data = z.read('AndroidManifest.xml')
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
