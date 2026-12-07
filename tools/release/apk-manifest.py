#!/usr/bin/env python3
"""Read package/versionCode/versionName/minSdkVersion out of an APK's binary AndroidManifest.xml.

Usage: python3 tools/release/apk-manifest.py path/to/app.apk [more.apk ...]

Why this exists: the build workflow asserts these values, but a report that says "the build says so"
is not a measurement. An APK is the only thing that ships, so its own manifest is the thing to read.
The manifest is Android binary XML (AXML), not text, so `grep` and `unzip -p` find nothing useful and
the numbers get copied from the workflow instead of measured. This prints them from the file.

Exit code is 1 if a requested attribute is missing, so it can gate a check rather than only inform one.
"""
import struct
import sys
import zipfile

WANT = ("package", "versionCode", "versionName", "minSdkVersion", "targetSdkVersion")


def u32(d, o):
    return struct.unpack("<I", d[o:o + 4])[0]


def strings_of(d, off):
    """Decode the AXML string pool that starts at off."""
    _t, _hs, csize = struct.unpack("<HHI", d[off:off + 8])
    strcount, _stylecount, flags, strstart, _stylestart = struct.unpack("<IIIII", d[off + 8:off + 28])
    utf8 = bool(flags & 0x100)
    base = off + strstart
    out = []
    for i in range(strcount):
        o = base + u32(d, off + 28 + i * 4)
        if utf8:
            n = d[o]
            o += 2 if (n & 0x80) else 1
            n = d[o]
            o += 2 if (n & 0x80) else 1
            out.append(d[o:o + n].decode("utf-8", "replace"))
        else:
            n = struct.unpack("<H", d[o:o + 2])[0]
            o += 2
            out.append(d[o:o + n * 2].decode("utf-16-le", "replace"))
    return out, csize


def read_manifest(apk):
    with zipfile.ZipFile(apk) as z:
        d = z.read("AndroidManifest.xml")
    off = 8  # the XML chunk header
    strings, csize = strings_of(d, off)
    p = off + csize
    found = {}
    while p < len(d) - 8:
        t, _hs, cs = struct.unpack("<HHI", d[p:p + 8])
        if cs <= 0:
            break
        if t == 0x0102:  # RES_XML_START_ELEMENT
            # header 16 bytes, then ResXMLTree_attrExt: ns, name, attributeStart, attributeSize,
            # attributeCount, idIndex, classIndex, styleIndex. Attributes follow at p+16+attributeStart.
            _ns, name, astart, asize, acount = struct.unpack("<IIHHH", d[p + 16:p + 30])
            el = strings[name]
            for a in range(acount):
                ao = p + 16 + astart + a * asize
                _ans, an, _raw, _vsize, _res0, vtype, vdata = struct.unpack("<IIIHBBI", d[ao:ao + 20])
                aname = strings[an]
                if aname not in WANT:
                    continue
                if vtype == 0x03:      # string pool reference
                    val = strings[vdata]
                elif vtype == 0x10:    # int dec
                    val = vdata
                elif vtype == 0x11:    # int hex
                    val = vdata
                else:
                    val = vdata
                found[aname] = val
        p += cs
    return found


def main(argv):
    if len(argv) < 2:
        print(__doc__.strip().splitlines()[2])
        return 2
    bad = 0
    for apk in argv[1:]:
        try:
            got = read_manifest(apk)
        except Exception as e:  # a corrupt or non-APK file is a result, not a crash
            print("%s: could not read AndroidManifest.xml (%s)" % (apk, e))
            bad += 1
            continue
        print(apk)
        for k in WANT:
            print("  %-18s %s" % (k, got.get(k, "MISSING")))
        if any(k not in got for k in ("package", "versionCode", "versionName")):
            bad += 1
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
